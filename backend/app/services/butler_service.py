"""
行程管家与打卡记录服务

一条行程一份 backend/data/trip_notes/{plan_id}.json，记着：哪些景点去过、每天的顺序、管家的样子和聊天。
行程正文由路由层取好，以 dict 传进来；这里不改行程文件，也不认识路由。

几个约定：
- 景点编号 d{第几天}-{当天第几个}，都从 0 起，按行程原文里的位置算，之后挪天、换顺序都不变。
- revision 只在打卡状态或顺序真的变了才加 1；聊天、改资料不加。
- 每份记录一把锁，读、改、写都在锁里；调大模型不要拿着锁。
"""

import asyncio
import copy
import json
import re
import uuid
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any, Dict, List, Optional

MAX_ACTIONS = 60
MAX_MESSAGES = 200
MAX_EXHIBITS = 200
MAX_JOURNAL_ENTRIES = 500
TEXT_MAX = 2000
NOTE_MAX = 200
NAME_MAX = 12
RULES_MAX = 300
EXHIBIT_NAME_MAX = 40
EXHIBIT_PLACE_MAX = 60
ENTRY_TEXT_MAX = 500

VALID_ARTS = frozenset({
    # 原有 21 款
    "torii", "kiyomizu", "lantern", "kinkaku", "rockgarden",
    "bamboo", "castle", "bridge", "ema", "bell",
    "tower", "whaleshark", "console", "matcha", "yudofu",
    "takoyaki", "dango", "ramen", "fan", "foxmask", "omamori",
    # 扩充 15 款（西北敦煌 / 东南亚曼谷 / 通用旅行物，共 36 款）
    "mogao", "crescent", "camel", "apsaras", "skewers",
    "chedi", "tuktuk", "mangorice", "tomyum", "coconut",
    "coffee", "seafood", "postcard", "artifact", "mountainsea",
})

_NOTES_DIR = Path(__file__).resolve().parents[2] / "data" / "trip_notes"
_TASKS_DIR = _NOTES_DIR.parent / "trip_tasks"
_SHAPES = ["circle", "squircle", "drop", "star", "cloud", "leaf"]
_COLORS = ["#3f7fe0", "#17a2a2", "#3fa66b", "#e0a11b", "#e5705f", "#d9679c", "#8a6fd8", "#5f7894"]
_TONES = ["brief", "warm", "playful"]
_DATE_RE = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}")
_TIME_RE = re.compile(r"([01][0-9]|2[0-3]):[0-5][0-9]")
_REQUIRED_FIELDS = {
    "revision": int,
    "stops": dict,
    "layout": dict,
    "butler": dict,
    "messages": list,
    "fired": list,
}

_locks: Dict[str, asyncio.Lock] = {}


# ============ 异常：路由按类型转成 400 / 404 / 409 ============

class ButlerError(Exception):
    """业务上不允许的操作。code 给前端判断，message 给人看。"""

    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


class InvalidInputError(ButlerError):
    """请求本身写得不对。"""


class NotFoundError(ButlerError):
    """要找的东西不在。"""


class ConflictError(ButlerError):
    """请求没错，但和当前状态对不上。"""


# ============ 读行程：哪个字段缺了都不能报错 ============

def as_list(value: Any) -> List[Any]:
    return value if isinstance(value, list) else []


def as_dict(value: Any) -> Dict[str, Any]:
    return value if isinstance(value, dict) else {}


def plan_days(plan: Dict[str, Any]) -> List[Dict[str, Any]]:
    """行程的每一天。坏掉的一天当成空的一天，保证后面的天数不错位。"""
    return [as_dict(day) for day in as_list(plan.get("days"))]


def plan_stops(plan: Dict[str, Any]) -> Dict[str, Dict[str, Any]]:
    """景点编号 → 行程里的景点。"""
    return {
        f"d{day_index}-{stop_index}": as_dict(stop)
        for day_index, day in enumerate(plan_days(plan))
        for stop_index, stop in enumerate(as_list(day.get("attractions")))
    }


def plan_layout(plan: Dict[str, Any]) -> Dict[str, List[str]]:
    """行程原本的排法：第几天（字符串）→ 当天的景点编号。"""
    return {
        str(day_index): [f"d{day_index}-{i}" for i in range(len(as_list(day.get("attractions"))))]
        for day_index, day in enumerate(plan_days(plan))
    }


def day_date(plan: Dict[str, Any], day_index: int) -> str:
    """第几天的日期。行程没写就从出发日往后推，推不出来返回空字符串。"""
    written = plan_days(plan)[day_index].get("date")
    if is_date(written):
        return written
    start = plan.get("start_date")
    if is_date(start):
        return (date.fromisoformat(start) + timedelta(days=day_index)).isoformat()
    return ""


# ============ 校验和清理 ============

def is_date(value: Any) -> bool:
    if not isinstance(value, str) or not _DATE_RE.fullmatch(value):
        return False
    try:
        date.fromisoformat(value)
    except ValueError:
        return False
    return True


def check_date(value: Any) -> str:
    if not is_date(value):
        raise InvalidInputError("bad_date", "日期要写成 YYYY-MM-DD")
    return value


def check_time(value: Any) -> str:
    if not isinstance(value, str) or not _TIME_RE.fullmatch(value):
        raise InvalidInputError("bad_time", "时间要写成 HH:mm")
    return value


def clean_text(value: Any, limit: int) -> str:
    """去首尾空白、截到上限，并去掉写不进 UTF-8 的半个表情。"""
    if not isinstance(value, str):
        raise InvalidInputError("bad_text", "这里要填文字")
    return value.encode("utf-8", "ignore").decode("utf-8").strip()[:limit]


def _check_index(value: Any, message: str, limit: Optional[int] = None) -> int:
    """从 0 起的序号。True / False 在 Python 里也算 int，要单独挡掉。"""
    is_index = isinstance(value, int) and not isinstance(value, bool) and value >= 0
    if not is_index or (limit is not None and value >= limit):
        raise InvalidInputError("bad_index", message)
    return value


def _check_stop_id(plan: Dict[str, Any], value: Any) -> str:
    if not isinstance(value, str) or value not in plan_stops(plan):
        raise InvalidInputError("unknown_stop", "这条行程里没有这个景点")
    return value


def _check_day_num(plan: Dict[str, Any], value: Any) -> int:
    """从 1 起的第几天（1..行程天数）。"""
    day_limit = max(1, len(plan_days(plan)))
    is_valid = isinstance(value, int) and not isinstance(value, bool) and 1 <= value <= day_limit
    if not is_valid:
        raise InvalidInputError("bad_day", "行程里没有这一天")
    return value


def _check_art(value: Any) -> str:
    if not isinstance(value, str) or value not in VALID_ARTS:
        raise InvalidInputError("bad_art", "不认识这个小物件样式")
    return value


def _default_day_date(plan: Dict[str, Any], day_num: int) -> str:
    days = plan_days(plan)
    if 1 <= day_num <= len(days):
        planned = day_date(plan, day_num - 1)
        if planned:
            return planned
    return date.today().isoformat()


def _now() -> str:
    """带时区的当前时间，浏览器在哪个时区都能换算对。"""
    return datetime.now().astimezone().isoformat(timespec="seconds")


# ============ 默认值与校正 ============

def default_profile(plan_id: str) -> Dict[str, Any]:
    """按行程生成的先后轮着取名字、样子和口气，前 8 条的名字和颜色都不重复。存过之后以文件里的为准。"""
    paths = sorted(_TASKS_DIR.glob("*.json"), key=lambda p: (p.stat().st_mtime_ns, p.name))
    seed = next((i for i, p in enumerate(paths) if p.stem == plan_id), 0)
    return {
        "name": "",
        "name_seed": seed,
        "shape": _SHAPES[seed % len(_SHAPES)],
        "color": _COLORS[seed % len(_COLORS)],
        "tone": _TONES[seed % len(_TONES)],
        "proactive": True,
        "rules": "",
    }


def default_notes(plan_id: str, plan: Dict[str, Any]) -> Dict[str, Any]:
    """还没打过卡的行程。updated_at 为空表示从来没存过。"""
    return {
        "plan_id": plan_id,
        "revision": 0,
        "stops": {},
        "layout": plan_layout(plan),
        "butler": default_profile(plan_id),
        "messages": [],
        "fired": [],
        "exhibits": [],
        "journal_entries": [],
        "stop_arts": {},
        "undo": None,
        "updated_at": "",
    }


def reconcile_layout(plan: Dict[str, Any], saved: Dict[str, Any]) -> Dict[str, List[str]]:
    """让顺序正好包含行程的全部天和全部景点：多的、重复的去掉，缺的补到原来那天末尾。"""
    original = plan_layout(plan)
    known = set(plan_stops(plan))
    placed = set()
    layout: Dict[str, List[str]] = {}

    for day in original:
        layout[day] = []
        for stop_id in as_list(saved.get(day)):
            if isinstance(stop_id, str) and stop_id in known and stop_id not in placed:
                layout[day].append(stop_id)
                placed.add(stop_id)

    for day, stop_ids in original.items():
        layout[day].extend(stop_id for stop_id in stop_ids if stop_id not in placed)

    return layout


# ============ 动作：打卡、改记录、换顺序的全部规则 ============

def normalize_action(plan: Dict[str, Any], action: Any) -> Dict[str, Any]:
    """检查一个动作本身写得对不对，只留下认识的字段。

    和当前打卡状态有关的检查（比如“还没有记录”）不在这里，在 _apply_one。
    """
    kind = action.get("type") if isinstance(action, dict) else None
    if kind not in ("visit", "skip", "reset", "edit", "move", "reorder"):
        raise InvalidInputError("bad_action", "不认识的动作")

    day_count = len(plan_days(plan))

    if kind == "reorder":
        return {
            "type": kind,
            "day_index": _check_index(action.get("day_index"), "行程里没有这一天", day_count),
            "stop_ids": [_check_stop_id(plan, stop_id) for stop_id in as_list(action.get("stop_ids"))],
        }

    clean = {"type": kind, "stop_id": _check_stop_id(plan, action.get("stop_id"))}

    if kind == "move":
        clean["to_day"] = _check_index(action.get("to_day"), "行程里没有这一天", day_count)
        if action.get("position") is not None:
            clean["position"] = _check_index(action["position"], "位置要从 0 起")

    if kind in ("visit", "edit"):
        if action.get("date") is not None:
            clean["date"] = check_date(action["date"])
        # time 给了 null 是“不记几点”，和没给不一样，要留着
        if "time" in action:
            clean["time"] = None if action["time"] is None else check_time(action["time"])

    if kind in ("visit", "skip", "edit") and action.get("note") is not None:
        clean["note"] = clean_text(action["note"], NOTE_MAX)

    return clean


def apply_actions(
    plan: Dict[str, Any],
    notes: Dict[str, Any],
    actions: List[Any],
) -> Dict[str, Any]:
    """把一串动作依次作用到打卡记录上，返回新的记录，不改传进来的那份。

    要么全成，要么全不成：任何一个动作不行就抛 ButlerError，调用方手里的 notes 还是原样。
    什么都没变时，返回的就是传进来的 notes。
    """
    if len(actions) > MAX_ACTIONS:
        raise InvalidInputError("too_many_actions", f"一次最多 {MAX_ACTIONS} 个动作")

    # 第一步：在副本上从头到尾试一遍
    stops = copy.deepcopy(notes["stops"])
    layout = copy.deepcopy(notes["layout"])
    for action in actions:
        _apply_one(plan, stops, layout, normalize_action(plan, action))

    # 第二步：没变化就当没发生过
    if stops == notes["stops"] and layout == notes["layout"]:
        return notes

    # 第三步：一次换成新的，并留一份改之前的给撤销用
    revision = notes["revision"] + 1
    return {
        **notes,
        "revision": revision,
        "stops": stops,
        "layout": layout,
        "undo": {"revision": revision, "stops": notes["stops"], "layout": notes["layout"]},
    }


def _apply_one(
    plan: Dict[str, Any],
    stops: Dict[str, Dict[str, Any]],
    layout: Dict[str, List[str]],
    action: Dict[str, Any],
) -> None:
    """执行一个已经检查过格式的动作，直接改 stops 和 layout（都是副本）。"""
    kind = action["type"]

    # 换当天顺序：给的必须正好是当天现有的这些景点
    if kind == "reorder":
        day = str(action["day_index"])
        if sorted(action["stop_ids"]) != sorted(layout[day]):
            raise ConflictError("order_mismatch", "这一天的景点已经变过，顺序对不上了")
        layout[day] = action["stop_ids"]
        return

    stop_id = action["stop_id"]
    record = stops.get(stop_id)

    # 挪到某一天：先从原来那天拿走，再放进去；没说位置就放末尾
    if kind == "move":
        for stop_ids in layout.values():
            if stop_id in stop_ids:
                stop_ids.remove(stop_id)
        target = layout[str(action["to_day"])]
        target.insert(action.get("position", len(target)), stop_id)
        return

    # 回到待去
    if kind == "reset":
        stops.pop(stop_id, None)
        return

    # 改已有的记录：只动给了的字段
    if kind == "edit":
        if not record:
            raise InvalidInputError("no_record", "这个景点还没有打卡记录")
        changed = {
            key: action[key]
            for key in ("date", "time", "note")
            if key in action and action[key] != record.get(key)
        }
        if changed:
            stops[stop_id] = {**record, **changed, "updated_at": _now()}
        return

    # 去过 / 没去成：已经是这个状态就不重写，免得把原来的日期时间盖掉
    status = "visited" if kind == "visit" else "skipped"
    note = action.get("note", record.get("note", "") if record else "")
    if record and record.get("status") == status:
        if kind == "skip" and note != record.get("note", ""):
            stops[stop_id] = {**record, "note": note, "updated_at": _now()}
        return
    stops[stop_id] = {
        "status": status,
        "date": action.get("date") or _planned_date(plan, layout, stop_id),
        "time": action.get("time"),
        "note": note,
        "updated_at": _now(),
    }


def _still_said(notes: Dict[str, Any]) -> List[str]:
    """撤销或改回待去以后，“说过了”的标记跟着去掉，真去了管家才会再开口。"""
    stops, layout = notes["stops"], notes["layout"]

    def holds(key: str) -> bool:
        kind, _, target = key.partition(":")
        if kind in ("visited", "skipped"):
            return target in stops and stops[target].get("status") == kind
        if kind == "day_done":
            return bool(layout.get(target)) and all(stop_id in stops for stop_id in layout[target])
        if kind == "finished":
            return all(stop_id in stops for stop_ids in layout.values() for stop_id in stop_ids)
        return True

    return [key for key in notes["fired"] if holds(key)]


def _planned_date(plan: Dict[str, Any], layout: Dict[str, List[str]], stop_id: str) -> str:
    """景点现在排在哪天，就用哪天的日期，但不晚于今天；行程没写日期时用今天。"""
    today = date.today().isoformat()
    for day, stop_ids in layout.items():
        if stop_id in stop_ids:
            return min(day_date(plan, int(day)) or today, today)
    return today


# ============ 读写文件 ============

def _lock_for(plan_id: str) -> asyncio.Lock:
    return _locks.setdefault(plan_id, asyncio.Lock())


def _notes_path(plan_id: str) -> Path:
    return _NOTES_DIR / f"{plan_id}.json"


def _load_file(plan_id: str, plan: Dict[str, Any]) -> Dict[str, Any]:
    """读一份记录并按行程校正。没有文件就给默认值，不落盘。"""
    notes = default_notes(plan_id, plan)
    path = _notes_path(plan_id)

    try:
        saved = json.loads(path.read_text(encoding="utf-8"))
        if not isinstance(saved, dict) or not all(
            isinstance(saved.get(key), kind) for key, kind in _REQUIRED_FIELDS.items()
        ):
            raise ValueError("缺字段或类型不对")
    except FileNotFoundError:
        return notes
    except ValueError as e:  # JSON 和编码错误都是 ValueError
        broken = path.with_name(f"{path.name}.{datetime.now():%Y%m%d%H%M%S}.broken")
        path.replace(broken)
        print(f"⚠️  打卡记录 {path.name} 读不出来，已改名为 {broken.name}，重新开始: {e}")
        return notes

    known = plan_stops(plan)
    undo = as_dict(saved.get("undo"))
    day_limit = max(1, len(plan_days(plan)))

    exhibits: List[Dict[str, Any]] = []
    known_exhibits = set()
    for item in as_list(saved.get("exhibits")):
        if not isinstance(item, dict):
            continue
        ex_id = item.get("id")
        ex_name = item.get("name")
        ex_cat = item.get("category")
        if (
            not isinstance(ex_id, str)
            or not ex_id
            or ex_id in known_exhibits
            or not isinstance(ex_name, str)
            or not ex_name.strip()
            or ex_cat not in ("food", "local")
        ):
            continue
        raw_day = item.get("day")
        day_num = raw_day if isinstance(raw_day, int) and not isinstance(raw_day, bool) else 1
        day_num = min(day_limit, max(1, day_num))
        ex_date = item.get("date") if is_date(item.get("date")) else _default_day_date(plan, day_num)
        ex_place = item.get("place") if isinstance(item.get("place"), str) else ""
        ex_art = item.get("art") if item.get("art") in VALID_ARTS else ("ramen" if ex_cat == "food" else "postcard")
        exhibits.append({
            "id": ex_id,
            "name": ex_name.strip()[:EXHIBIT_NAME_MAX],
            "category": ex_cat,
            "day": day_num,
            "date": ex_date,
            "place": ex_place.strip()[:EXHIBIT_PLACE_MAX],
            "art": ex_art,
            "created_at": item.get("created_at") if isinstance(item.get("created_at"), str) else "",
        })
        known_exhibits.add(ex_id)

    journal_entries: List[Dict[str, Any]] = []
    seen_entries = set()
    for entry in as_list(saved.get("journal_entries")):
        if not isinstance(entry, dict):
            continue
        je_id = entry.get("id")
        t_type = entry.get("target_type")
        t_id = entry.get("target_id")
        je_text = entry.get("text")
        if (
            not isinstance(je_id, str)
            or not je_id
            or je_id in seen_entries
            or t_type not in ("spot", "exhibit")
            or not isinstance(t_id, str)
            or not isinstance(je_text, str)
            or not je_text.strip()
        ):
            continue
        if t_type == "spot" and t_id not in known:
            continue
        if t_type == "exhibit" and t_id not in known_exhibits:
            continue
        je_date = entry.get("date") if is_date(entry.get("date")) else date.today().isoformat()
        raw_updated = entry.get("updated_at")
        journal_entries.append({
            "id": je_id,
            "target_type": t_type,
            "target_id": t_id,
            "text": je_text.strip()[:ENTRY_TEXT_MAX],
            "date": je_date,
            "created_at": entry.get("created_at") if isinstance(entry.get("created_at"), str) else "",
            "updated_at": raw_updated if isinstance(raw_updated, str) and raw_updated else None,
        })
        seen_entries.add(je_id)

    stop_arts = {
        k: v
        for k, v in as_dict(saved.get("stop_arts")).items()
        if k in known and isinstance(v, str) and v in VALID_ARTS
    }

    return {
        "plan_id": plan_id,
        "revision": saved["revision"],
        "stops": {k: v for k, v in saved["stops"].items() if k in known and isinstance(v, dict)},
        "layout": reconcile_layout(plan, saved["layout"]),
        "butler": {**notes["butler"], **saved["butler"]},
        "messages": [m for m in saved["messages"] if isinstance(m, dict)],
        "fired": saved["fired"],
        "exhibits": exhibits,
        "journal_entries": journal_entries,
        "stop_arts": stop_arts,
        "undo": undo if undo.keys() >= {"revision", "stops", "layout"} else None,
        "updated_at": saved.get("updated_at") or "",
    }


def _save_file(plan_id: str, notes: Dict[str, Any]) -> None:
    _NOTES_DIR.mkdir(parents=True, exist_ok=True)
    target = _notes_path(plan_id)
    tmp = target.with_suffix(".json.tmp")
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(notes, f, ensure_ascii=False, indent=2)
    tmp.replace(target)


async def _read(plan_id: str, plan: Dict[str, Any]) -> Dict[str, Any]:
    """要在锁里调：文件坏了会改名，不能和写撞上。"""
    return await asyncio.to_thread(_load_file, plan_id, plan)


async def _write(plan_id: str, notes: Dict[str, Any]) -> None:
    """要在锁里调。"""
    notes["updated_at"] = _now()
    await asyncio.to_thread(_save_file, plan_id, notes)


# ============ 给路由用的操作 ============

def to_public(notes: Dict[str, Any]) -> Dict[str, Any]:
    """返回给前端的样子：内部的 undo 换成 undo_revision。"""
    public = {key: value for key, value in notes.items() if key != "undo"}
    undo = notes["undo"]
    public["undo_revision"] = undo["revision"] if undo and undo["revision"] == notes["revision"] else None
    return public


def build_summary(item: Dict[str, Any], plan: Dict[str, Any], notes: Dict[str, Any]) -> Dict[str, Any]:
    """顶部那一排管家用的摘要。item 是历史计划里的一条。"""
    statuses = [record.get("status") for record in notes["stops"].values()]
    return {
        "plan_id": notes["plan_id"],
        "city": item["city"],
        "cities": item["cities"],
        "start_date": item["start_date"],
        "end_date": item["end_date"],
        "days": len(plan_days(plan)),
        "total": len(plan_stops(plan)),
        "visited": statuses.count("visited"),
        "skipped": statuses.count("skipped"),
        "profile": notes["butler"],
        "updated_at": notes["updated_at"] or item["updated_at"],
    }


async def load_notes(plan_id: str, plan: Dict[str, Any]) -> Dict[str, Any]:
    async with _lock_for(plan_id):
        return await _read(plan_id, plan)


async def submit_actions(
    plan_id: str,
    plan: Dict[str, Any],
    actions: List[Any],
    *,
    base_revision: Optional[int] = None,
    message_id: Optional[str] = None,
) -> Dict[str, Any]:
    """执行动作并保存。带 message_id 表示用户点了那条提案的“就这么改”。"""
    async with _lock_for(plan_id):
        notes = await _read(plan_id, plan)
        proposal = _open_proposal(notes, message_id) if message_id else None

        try:
            if base_revision not in (None, notes["revision"]) or (
                proposal and proposal.get("base_revision") != notes["revision"]
            ):
                raise ConflictError("stale", "行程又变过了，请看最新的再改")
            updated = apply_actions(plan, notes, actions)
        except ConflictError:
            if proposal:
                proposal["status"] = "stale"
                await _write(plan_id, notes)
            raise

        changed = updated is not notes
        updated["fired"] = _still_said(updated)
        if proposal:
            # 没有实际变化时不记 applied_revision，否则“撤销”会撤到上一次别的改动
            proposal["status"] = "applied"
            proposal["applied_revision"] = updated["revision"] if changed else None
        if changed or proposal:
            await _write(plan_id, updated)
        return updated


async def undo_actions(plan_id: str, plan: Dict[str, Any], revision: int) -> Dict[str, Any]:
    """撤销最近一次改动。只恢复打卡状态和顺序，聊天和资料不动。"""
    async with _lock_for(plan_id):
        notes = await _read(plan_id, plan)
        undo = notes["undo"]
        if not undo or not revision == undo["revision"] == notes["revision"]:
            raise ConflictError("cannot_undo", "只能撤销最近一次改动")

        notes["stops"] = undo["stops"]
        notes["layout"] = reconcile_layout(plan, undo["layout"])
        notes["revision"] += 1
        notes["undo"] = None
        notes["fired"] = _still_said(notes)
        for message in notes["messages"]:
            proposal = message.get("proposal")
            if proposal and proposal.get("applied_revision") == revision:
                proposal["status"] = "undone"

        await _write(plan_id, notes)
        return notes


async def update_profile(plan_id: str, plan: Dict[str, Any], patch: Dict[str, Any]) -> Dict[str, Any]:
    """改管家的名字、长相、口气、规矩。形状、颜色、口气由请求模型校验。"""
    patch = dict(patch)
    if "name" in patch:
        patch["name"] = clean_text(" ".join(patch["name"].split()), NAME_MAX)
    if "rules" in patch:
        patch["rules"] = clean_text(patch["rules"], RULES_MAX)

    async with _lock_for(plan_id):
        notes = await _read(plan_id, plan)
        notes["butler"] = {**notes["butler"], **patch}
        await _write(plan_id, notes)
        return notes


async def append_messages(
    plan_id: str,
    plan: Dict[str, Any],
    messages: List[Dict[str, Any]],
    fired_key: Optional[str] = None,
) -> Dict[str, Any]:
    """追加前端按规则生成的消息。fired_key 说过了就不再说。"""
    async with _lock_for(plan_id):
        notes = await _read(plan_id, plan)
        if fired_key and fired_key in notes["fired"]:
            return notes

        added = []
        for message in messages:
            proposal = message.get("proposal")
            if proposal:
                proposal = new_proposal(
                    plan,
                    notes,
                    proposal["actions"],
                    before_m=proposal.get("before_m"),
                    after_m=proposal.get("after_m"),
                )
            added.append(_new_message(**{**message, "proposal": proposal}))

        if fired_key:
            notes["fired"].append(fired_key)
        _add_messages(notes, added)
        await _write(plan_id, notes)
        return notes


async def append_chat(
    plan_id: str,
    plan: Dict[str, Any],
    question: str,
    reply: str,
    proposal: Optional[Dict[str, Any]],
) -> Dict[str, Any]:
    """追加一问一答。等大模型时没拿锁，行程可能变过：变过就在最新记录上再试一次，做不了才作废。"""
    async with _lock_for(plan_id):
        notes = await _read(plan_id, plan)
        if proposal and proposal["base_revision"] != notes["revision"]:
            try:
                usable = apply_actions(plan, notes, proposal["actions"]) is not notes
            except ButlerError:
                usable = False
            proposal = {**proposal, **({"base_revision": notes["revision"]} if usable else {"status": "stale"})}
        added = [
            _new_message("user", "user", question),
            _new_message("butler", "ai", reply, proposal=proposal),
        ]
        _add_messages(notes, added)
        await _write(plan_id, notes)
        return notes


async def dismiss_proposal(plan_id: str, plan: Dict[str, Any], message_id: str) -> Dict[str, Any]:
    async with _lock_for(plan_id):
        notes = await _read(plan_id, plan)
        _open_proposal(notes, message_id)["status"] = "dismissed"
        await _write(plan_id, notes)
        return notes


# ============ 旅行展柜与日记操作 ============

async def create_exhibit(
    plan_id: str,
    plan: Dict[str, Any],
    *,
    name: str,
    category: str,
    day: int,
    art: str,
    exhibit_date: Optional[str] = None,
    place: str = "",
    first_entry: Optional[str] = None,
    entry_date: Optional[str] = None,
) -> Dict[str, Any]:
    """新增手动展品；带 first_entry 时同一把锁里原子写入首条日记。"""
    clean_name = clean_text(name, EXHIBIT_NAME_MAX)
    if not clean_name:
        raise InvalidInputError("empty_name", "请先给展品起个名字")
    if category not in ("food", "local"):
        raise InvalidInputError("bad_category", "展品类别只能是美食或当地特色")
    day_num = _check_day_num(plan, day)
    clean_art = _check_art(art)
    clean_place = clean_text(place, EXHIBIT_PLACE_MAX)
    resolved_date = check_date(exhibit_date) if exhibit_date else _default_day_date(plan, day_num)

    clean_first = clean_text(first_entry, ENTRY_TEXT_MAX) if first_entry is not None else ""
    resolved_entry_date = check_date(entry_date) if entry_date else resolved_date

    async with _lock_for(plan_id):
        notes = await _read(plan_id, plan)
        if len(notes["exhibits"]) >= MAX_EXHIBITS:
            raise InvalidInputError("too_many_exhibits", f"一座收藏盒最多放 {MAX_EXHIBITS} 件手动展品")
        if clean_first and len(notes["journal_entries"]) >= MAX_JOURNAL_ENTRIES:
            raise InvalidInputError("too_many_entries", f"日记最多记录 {MAX_JOURNAL_ENTRIES} 条")

        now = _now()
        exhibit_id = f"ex_{uuid.uuid4().hex[:10]}"
        notes["exhibits"].append({
            "id": exhibit_id,
            "name": clean_name,
            "category": category,
            "day": day_num,
            "date": resolved_date,
            "place": clean_place,
            "art": clean_art,
            "created_at": now,
        })
        if clean_first:
            notes["journal_entries"].append({
                "id": f"je_{uuid.uuid4().hex[:10]}",
                "target_type": "exhibit",
                "target_id": exhibit_id,
                "text": clean_first,
                "date": resolved_entry_date,
                "created_at": now,
                "updated_at": None,
            })
        await _write(plan_id, notes)
        return notes


async def update_exhibit(
    plan_id: str,
    plan: Dict[str, Any],
    exhibit_id: str,
    patch: Dict[str, Any],
) -> Dict[str, Any]:
    """修改手动展品的名字、类别、所属天/日期、地点或小物件样式。"""
    updates: Dict[str, Any] = {}
    if "name" in patch and patch["name"] is not None:
        clean_name = clean_text(patch["name"], EXHIBIT_NAME_MAX)
        if not clean_name:
            raise InvalidInputError("empty_name", "请先给展品起个名字")
        updates["name"] = clean_name
    if "category" in patch and patch["category"] is not None:
        if patch["category"] not in ("food", "local"):
            raise InvalidInputError("bad_category", "展品类别只能是美食或当地特色")
        updates["category"] = patch["category"]
    if "day" in patch and patch["day"] is not None:
        updates["day"] = _check_day_num(plan, patch["day"])
    if "date" in patch and patch["date"] is not None:
        updates["date"] = check_date(patch["date"])
    if "place" in patch and patch["place"] is not None:
        updates["place"] = clean_text(patch["place"], EXHIBIT_PLACE_MAX)
    if "art" in patch and patch["art"] is not None:
        updates["art"] = _check_art(patch["art"])

    async with _lock_for(plan_id):
        notes = await _read(plan_id, plan)
        target = next((item for item in notes["exhibits"] if item["id"] == exhibit_id), None)
        if not target:
            raise NotFoundError("exhibit_not_found", "找不到这件展品")

        if "day" in updates and "date" not in updates and updates["day"] != target["day"]:
            updates["date"] = _default_day_date(plan, updates["day"])

        changed = any(target.get(k) != v for k, v in updates.items())
        if changed:
            target.update(updates)
            await _write(plan_id, notes)
        return notes


async def delete_exhibit(plan_id: str, plan: Dict[str, Any], exhibit_id: str) -> Dict[str, Any]:
    """移出手动展品，并级联清理挂在它底下的全部日记条目。"""
    async with _lock_for(plan_id):
        notes = await _read(plan_id, plan)
        before_len = len(notes["exhibits"])
        notes["exhibits"] = [item for item in notes["exhibits"] if item["id"] != exhibit_id]
        if len(notes["exhibits"]) == before_len:
            raise NotFoundError("exhibit_not_found", "找不到这件展品")

        notes["journal_entries"] = [
            entry
            for entry in notes["journal_entries"]
            if not (entry["target_type"] == "exhibit" and entry["target_id"] == exhibit_id)
        ]
        await _write(plan_id, notes)
        return notes


async def create_journal_entry(
    plan_id: str,
    plan: Dict[str, Any],
    *,
    target_type: str,
    target_id: str,
    text: str,
    entry_date: str,
) -> Dict[str, Any]:
    """在某个打卡点或手动展品底下新增一则日记。"""
    if target_type not in ("spot", "exhibit"):
        raise InvalidInputError("bad_target_type", "日记只能挂在打卡点或展品底下")
    if target_type == "spot":
        _check_stop_id(plan, target_id)
    clean_body = clean_text(text, ENTRY_TEXT_MAX)
    if not clean_body:
        raise InvalidInputError("empty_text", "日记内容不能为空")
    checked_date = check_date(entry_date)

    async with _lock_for(plan_id):
        notes = await _read(plan_id, plan)
        if target_type == "exhibit" and not any(item["id"] == target_id for item in notes["exhibits"]):
            raise NotFoundError("exhibit_not_found", "找不到这件展品")
        if len(notes["journal_entries"]) >= MAX_JOURNAL_ENTRIES:
            raise InvalidInputError("too_many_entries", f"日记最多记录 {MAX_JOURNAL_ENTRIES} 条")

        notes["journal_entries"].append({
            "id": f"je_{uuid.uuid4().hex[:10]}",
            "target_type": target_type,
            "target_id": target_id,
            "text": clean_body,
            "date": checked_date,
            "created_at": _now(),
            "updated_at": None,
        })
        await _write(plan_id, notes)
        return notes


async def update_journal_entry(
    plan_id: str,
    plan: Dict[str, Any],
    entry_id: str,
    *,
    text: Optional[str] = None,
    entry_date: Optional[str] = None,
) -> Dict[str, Any]:
    """修改单条日记的正文或日期。"""
    updates: Dict[str, Any] = {}
    if text is not None:
        clean_body = clean_text(text, ENTRY_TEXT_MAX)
        if not clean_body:
            raise InvalidInputError("empty_text", "日记内容不能为空")
        updates["text"] = clean_body
    if entry_date is not None:
        updates["date"] = check_date(entry_date)

    async with _lock_for(plan_id):
        notes = await _read(plan_id, plan)
        target = next((entry for entry in notes["journal_entries"] if entry["id"] == entry_id), None)
        if not target:
            raise NotFoundError("entry_not_found", "找不到这条日记")

        changed = any(target.get(k) != v for k, v in updates.items())
        if changed:
            target.update(updates)
            target["updated_at"] = _now()
            await _write(plan_id, notes)
        return notes


async def delete_journal_entry(plan_id: str, plan: Dict[str, Any], entry_id: str) -> Dict[str, Any]:
    """删除单条日记。"""
    async with _lock_for(plan_id):
        notes = await _read(plan_id, plan)
        before_len = len(notes["journal_entries"])
        notes["journal_entries"] = [entry for entry in notes["journal_entries"] if entry["id"] != entry_id]
        if len(notes["journal_entries"]) == before_len:
            raise NotFoundError("entry_not_found", "找不到这条日记")

        await _write(plan_id, notes)
        return notes


async def set_stop_art(
    plan_id: str,
    plan: Dict[str, Any],
    stop_id: str,
    art: Optional[str],
) -> Dict[str, Any]:
    """设置或清除打卡点的手绘小物件覆盖。"""
    _check_stop_id(plan, stop_id)
    clean_art = _check_art(art) if art else None

    async with _lock_for(plan_id):
        notes = await _read(plan_id, plan)
        current = notes["stop_arts"].get(stop_id)
        if clean_art is None:
            if stop_id in notes["stop_arts"]:
                notes["stop_arts"].pop(stop_id, None)
                await _write(plan_id, notes)
        elif current != clean_art:
            notes["stop_arts"][stop_id] = clean_art
            await _write(plan_id, notes)
        return notes


# ============ 消息和提案 ============

def new_proposal(
    plan: Dict[str, Any],
    notes: Dict[str, Any],
    actions: List[Any],
    *,
    before_m: Optional[float] = None,
    after_m: Optional[float] = None,
) -> Dict[str, Any]:
    """针对当前 revision 的一张提案卡。只查动作写得对不对，能不能做等用户确认时再试。"""
    if not 0 < len(actions) <= MAX_ACTIONS:
        raise InvalidInputError("bad_proposal", f"提案要有 1 到 {MAX_ACTIONS} 个动作")
    return {
        "actions": [normalize_action(plan, action) for action in actions],
        "base_revision": notes["revision"],
        "status": "open",
        "applied_revision": None,
        "before_m": before_m,
        "after_m": after_m,
    }


def _new_message(
    role: str,
    source: str,
    text: Optional[str] = None,
    tpl: Optional[str] = None,
    params: Optional[Dict[str, Any]] = None,
    proposal: Optional[Dict[str, Any]] = None,
    quick: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    return {
        "id": uuid.uuid4().hex[:12],
        "role": role,
        "source": source,
        "text": clean_text(text, TEXT_MAX) if text else None,
        "tpl": tpl,
        "params": params,
        "proposal": proposal,
        "quick": quick,
        "created_at": _now(),
    }


def _add_messages(notes: Dict[str, Any], added: List[Dict[str, Any]]) -> None:
    """追加消息，只留最近的。来了新的提案，之前还开着的就收起，不让两张卡同时能点。"""
    if any(as_dict(message["proposal"]).get("status") == "open" for message in added):
        for message in notes["messages"]:
            proposal = as_dict(message.get("proposal"))
            if proposal.get("status") == "open":
                proposal["status"] = "dismissed"
    notes["messages"] = (notes["messages"] + added)[-MAX_MESSAGES:]


def _open_proposal(notes: Dict[str, Any], message_id: str) -> Dict[str, Any]:
    """找到还等着用户点的那条提案。"""
    message = next((m for m in notes["messages"] if m.get("id") == message_id), None)
    proposal = message.get("proposal") if message else None
    if not proposal:
        raise NotFoundError("proposal_not_found", "找不到这条提案")
    if proposal.get("status") != "open":
        raise ConflictError("proposal_closed", "这条提案已经处理过了")
    return proposal
