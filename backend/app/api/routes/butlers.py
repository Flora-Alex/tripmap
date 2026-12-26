"""行程管家与打卡记录 API 路由"""

import re
import traceback
from datetime import datetime
from typing import Any, Callable, Dict, List, Tuple

from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.routing import APIRoute

from ...models.schemas import (
    ButlerActionsRequest,
    ButlerChatRequest,
    ButlerMessagesRequest,
    ButlerProfileRequest,
    ButlerStopArtRequest,
    ButlerUndoRequest,
    JournalEntryCreateRequest,
    JournalEntryUpdateRequest,
    JournalExhibitCreateRequest,
    JournalExhibitUpdateRequest,
)
from ...services import butler_service
from ...services.butler_ai import ask_butler
from ...services.butler_service import ButlerError, ConflictError, InvalidInputError, NotFoundError
from ...services.chat_service import is_llm_configured
from .trip import _TASKS_DATA_DIR, _build_history_item, _get_task, _serialize_result

_PLAN_ID_RE = re.compile(r"[0-9a-f]{8}")
_ERROR_STATUS = {InvalidInputError: 400, NotFoundError: 404, ConflictError: 409}


def _http_error(status: int, code: str, message: str) -> HTTPException:
    return HTTPException(status_code=status, detail={"code": code, "message": message})


class ButlerRoute(APIRoute):
    """本文件所有接口的错误都在这里转成 {"detail": {"code", "message"}}。"""

    def get_route_handler(self) -> Callable:
        handler = super().get_route_handler()

        async def handle(request: Request) -> Response:
            try:
                return await handler(request)
            except HTTPException:
                raise
            except ButlerError as e:
                raise _http_error(_ERROR_STATUS[type(e)], e.code, str(e)) from e
            except RequestValidationError as e:
                first = e.errors()[0]
                field = ".".join(str(part) for part in first["loc"])
                raise _http_error(400, "bad_request", f"{field}: {first['msg']}") from e
            except Exception as e:
                print(f"❌ 管家接口出错: {e}")
                traceback.print_exc()
                raise _http_error(500, "server_error", "服务出错了，请稍后再试") from e

        return handle


router = APIRouter(prefix="/butlers", tags=["行程管家"], route_class=ButlerRoute)


def _ok(data: Any) -> Dict[str, Any]:
    return {"success": True, "message": "", "data": data}


def _load_plan(plan_id: str) -> Dict[str, Any]:
    """按编号取行程正文。刚生成的任务结果是 Pydantic 对象，要先转成 dict。"""
    if not _PLAN_ID_RE.fullmatch(plan_id):
        raise _http_error(400, "bad_plan_id", "行程编号不对")
    task = _get_task(plan_id)
    result = _serialize_result(task["result"]) if task and task["status"] == "completed" else None
    plan = result.get("data") if isinstance(result, dict) else None
    if not isinstance(plan, dict):
        raise _http_error(404, "plan_not_found", "行程不存在")
    return plan


def _completed_trips(limit: int) -> List[Tuple[Dict[str, Any], Dict[str, Any]]]:
    """按历史计划同样的顺序（最近更新在前）给出 (摘要, 行程正文)。

    任务在启动时已经全部读进内存，这里只看文件时间，不再重读正文。
    """
    if not _TASKS_DATA_DIR.exists():
        return []

    trips = []
    paths = sorted(_TASKS_DATA_DIR.glob("*.json"), key=lambda p: p.stat().st_mtime, reverse=True)
    for path in paths:
        plan_id = path.stem
        if not _PLAN_ID_RE.fullmatch(plan_id):
            continue
        try:
            task = _get_task(plan_id)
            if not task or task["status"] != "completed":
                continue
            result = _serialize_result(task["result"]) or {}
            updated_at = datetime.fromtimestamp(path.stat().st_mtime).isoformat(timespec="seconds")
            item = _build_history_item(plan_id, {**task, "result": result}, updated_at)
            plan = result.get("data")
        except Exception as e:
            print(f"⚠️  读取行程 {plan_id} 失败: {e}")
            continue
        if item and isinstance(plan, dict):
            trips.append(({**item, "plan_id": plan_id}, plan))
        if len(trips) >= limit:
            break
    return trips


@router.get("", summary="管家列表", description="每条已完成的行程一个管家，顺序同历史计划")
@router.get("/", include_in_schema=False)
async def list_butlers(limit: int = 50):
    summaries = []
    for item, plan in _completed_trips(max(1, min(limit, 50))):
        notes = await butler_service.load_notes(item["plan_id"], plan)
        summaries.append(butler_service.build_summary(item, plan, notes))
    return _ok(summaries)


@router.get("/{plan_id}", summary="一条行程的正文、打卡记录和管家")
async def get_butler_trip(plan_id: str):
    plan = _load_plan(plan_id)
    notes = await butler_service.load_notes(plan_id, plan)
    return _ok({
        "plan": plan,
        "notes": butler_service.to_public(notes),
        "ai_available": is_llm_configured(),
    })


@router.post("/{plan_id}/actions", summary="打卡、改记录、换顺序")
async def submit_actions(plan_id: str, payload: ButlerActionsRequest):
    notes = await butler_service.submit_actions(
        plan_id,
        _load_plan(plan_id),
        payload.actions,
        base_revision=payload.base_revision,
        message_id=payload.message_id,
    )
    return _ok(butler_service.to_public(notes))


@router.post("/{plan_id}/undo", summary="撤销最近一次改动")
async def undo_actions(plan_id: str, payload: ButlerUndoRequest):
    notes = await butler_service.undo_actions(plan_id, _load_plan(plan_id), payload.revision)
    return _ok(butler_service.to_public(notes))


@router.put("/{plan_id}/profile", summary="修改管家资料")
async def update_profile(plan_id: str, payload: ButlerProfileRequest):
    patch = payload.model_dump(exclude_none=True)
    notes = await butler_service.update_profile(plan_id, _load_plan(plan_id), patch)
    return _ok(butler_service.to_public(notes))


@router.post("/{plan_id}/messages", summary="追加规则消息或基础模式的对话")
async def append_messages(plan_id: str, payload: ButlerMessagesRequest):
    notes = await butler_service.append_messages(
        plan_id,
        _load_plan(plan_id),
        [message.model_dump() for message in payload.messages],
        fired_key=payload.fired_key,
    )
    return _ok(butler_service.to_public(notes))


@router.post("/{plan_id}/messages/{message_id}/dismiss", summary="不采纳提案")
async def dismiss_proposal(plan_id: str, message_id: str):
    notes = await butler_service.dismiss_proposal(plan_id, _load_plan(plan_id), message_id)
    return _ok(butler_service.to_public(notes))


@router.post("/{plan_id}/chat", summary="和管家聊天（大模型）")
async def chat(plan_id: str, payload: ButlerChatRequest):
    """失败时什么都不追加，由前端改用基础回答。"""
    plan = _load_plan(plan_id)
    today = butler_service.check_date(payload.today)
    now = butler_service.check_time(payload.now)
    message = butler_service.clean_text(payload.message, butler_service.TEXT_MAX)
    if not message:
        raise _http_error(400, "empty_message", "还没写要说的话")
    if not is_llm_configured():
        raise _http_error(503, "ai_not_configured", "还没配置大模型")

    # 等大模型时不拿锁，用户可以继续打卡
    notes = await butler_service.load_notes(plan_id, plan)
    try:
        reply, proposal = await ask_butler(
            plan,
            notes,
            message=message,
            language=payload.language,
            today=today,
            now=now,
            butler_name=payload.butler_name,
        )
    except Exception as e:
        print(f"❌ 管家 {plan_id} 调用大模型失败: {type(e).__name__}: {e}")
        raise _http_error(502, "ai_failed", "大模型暂时没有回应") from e

    notes = await butler_service.append_chat(plan_id, plan, message, reply, proposal)
    return _ok(butler_service.to_public(notes))


# ============ 旅行展柜与日记接口 ============

@router.post("/{plan_id}/exhibits", summary="往收藏盒里放一件美食或当地特色")
async def create_exhibit(plan_id: str, payload: JournalExhibitCreateRequest):
    notes = await butler_service.create_exhibit(
        plan_id,
        _load_plan(plan_id),
        name=payload.name,
        category=payload.category,
        day=payload.day,
        art=payload.art,
        exhibit_date=payload.date,
        place=payload.place,
        first_entry=payload.first_entry,
        entry_date=payload.entry_date,
    )
    return _ok(butler_service.to_public(notes))


@router.put("/{plan_id}/exhibits/{exhibit_id}", summary="修改手动放入的展品信息或外观")
async def update_exhibit(plan_id: str, exhibit_id: str, payload: JournalExhibitUpdateRequest):
    patch = payload.model_dump(exclude_none=True)
    notes = await butler_service.update_exhibit(plan_id, _load_plan(plan_id), exhibit_id, patch)
    return _ok(butler_service.to_public(notes))


@router.delete("/{plan_id}/exhibits/{exhibit_id}", summary="移出手动展品并级联清理其日记")
async def delete_exhibit(plan_id: str, exhibit_id: str):
    notes = await butler_service.delete_exhibit(plan_id, _load_plan(plan_id), exhibit_id)
    return _ok(butler_service.to_public(notes))


@router.post("/{plan_id}/journal-entries", summary="在打卡点或展品底下新增一则日记")
async def create_journal_entry(plan_id: str, payload: JournalEntryCreateRequest):
    notes = await butler_service.create_journal_entry(
        plan_id,
        _load_plan(plan_id),
        target_type=payload.target_type,
        target_id=payload.target_id,
        text=payload.text,
        entry_date=payload.date,
    )
    return _ok(butler_service.to_public(notes))


@router.put("/{plan_id}/journal-entries/{entry_id}", summary="修改单条日记")
async def update_journal_entry(plan_id: str, entry_id: str, payload: JournalEntryUpdateRequest):
    notes = await butler_service.update_journal_entry(
        plan_id,
        _load_plan(plan_id),
        entry_id,
        text=payload.text,
        entry_date=payload.date,
    )
    return _ok(butler_service.to_public(notes))


@router.delete("/{plan_id}/journal-entries/{entry_id}", summary="删除单条日记")
async def delete_journal_entry(plan_id: str, entry_id: str):
    notes = await butler_service.delete_journal_entry(plan_id, _load_plan(plan_id), entry_id)
    return _ok(butler_service.to_public(notes))


@router.put("/{plan_id}/stop-arts/{stop_id}", summary="设置或恢复打卡点的手绘小物件外观")
async def set_stop_art(plan_id: str, stop_id: str, payload: ButlerStopArtRequest):
    notes = await butler_service.set_stop_art(plan_id, _load_plan(plan_id), stop_id, payload.art)
    return _ok(butler_service.to_public(notes))
