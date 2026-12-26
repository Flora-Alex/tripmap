"""景点推荐 API 路由（含 7 天本地磁盘缓存）"""

import asyncio
import hashlib
import json
import math
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional

from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.routing import APIRoute

from ...models.schemas import (
    AttractionLocation,
    AttractionRecommendationData,
    AttractionRecommendationItem,
    AttractionRecommendationResponse,
)
from ...services.xhs_service import (
    XHSCookieExpiredError,
    XHSFetchError,
    XHSLLMExtractError,
    XHSLLMNotConfiguredError,
    XHSNotConfiguredError,
    fetch_xhs_attraction_items,
    is_llm_key_configured,
    is_xhs_cookie_configured,
)

_CACHE_TTL_SECONDS = 7 * 86400
_CACHE_DIR = Path(__file__).resolve().parents[3] / "data" / "attraction_cache"
_HASH16_RE = re.compile(r"^[0-9a-f]{16}$")
_SUPPORTED_LANGS = {"zh", "en", "ja"}
_cache_locks: Dict[str, asyncio.Lock] = {}


def _http_error(status: int, code: str, message: str) -> HTTPException:
    return HTTPException(status_code=status, detail={"code": code, "message": message})


class AttractionsRoute(APIRoute):
    """统一将参数校验异常与未捕获异常转为结构化 {"detail": {"code", "message"}}。"""

    def get_route_handler(self) -> Callable:
        handler = super().get_route_handler()

        async def handle(request: Request) -> Response:
            try:
                return await handler(request)
            except HTTPException:
                raise
            except RequestValidationError as e:
                first = e.errors()[0]
                field = ".".join(str(part) for part in first["loc"])
                raise _http_error(400, "bad_request", f"{field}: {first['msg']}") from e
            except Exception as e:
                print(f"❌ 景点推荐接口未预期错误: {e}")
                raise _http_error(500, "server_error", "服务出错了，请稍后再试") from e

        return handle


router = APIRouter(prefix="/attractions", tags=["景点推荐"], route_class=AttractionsRoute)


def _normalize_language(language: Optional[str]) -> str:
    raw = (language or "zh").strip().lower().split("-")[0]
    return raw if raw in _SUPPORTED_LANGS else "zh"


def _build_cache_key(city: str, interest: str, norm_lang: str) -> str:
    payload = json.dumps([city.lower(), interest.lower(), norm_lang], ensure_ascii=False)
    digest = hashlib.sha256(payload.encode("utf-8")).hexdigest()[:16]
    if not _HASH16_RE.fullmatch(digest):
        raise ValueError("Invalid cache key")
    return digest


def _get_cache_lock(cache_key: str) -> asyncio.Lock:
    lock = _cache_locks.get(cache_key)
    if lock is None:
        lock = asyncio.Lock()
        _cache_locks[cache_key] = lock
    return lock


def _cache_file_path(cache_key: str) -> Path:
    if not _HASH16_RE.fullmatch(cache_key):
        raise ValueError("Invalid cache key")
    return _CACHE_DIR / f"{cache_key}.json"


def _parse_duration(value: Any) -> Optional[int]:
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        if math.isfinite(value) and value > 0:
            return int(round(value))
        return None
    if isinstance(value, str):
        text = value.strip()
        if not text:
            return None
        match = re.search(r"\d+", text)
        if match:
            num = int(match.group())
            return num if num > 0 else None
    return None


def _parse_location(raw_loc: Any) -> Optional[AttractionLocation]:
    if not isinstance(raw_loc, dict):
        return None
    raw_lng = raw_loc.get("lng", raw_loc.get("longitude"))
    raw_lat = raw_loc.get("lat", raw_loc.get("latitude"))
    if raw_lng is None or raw_lat is None or isinstance(raw_lng, bool) or isinstance(raw_lat, bool):
        return None
    try:
        lng = float(raw_lng)
        lat = float(raw_lat)
    except (TypeError, ValueError):
        return None
    if not (math.isfinite(lng) and math.isfinite(lat)):
        return None
    if abs(lng) > 180 or abs(lat) > 90 or (lng == 0 and lat == 0):
        return None
    return AttractionLocation(lng=lng, lat=lat)


def _normalize_items(raw_items: Any) -> List[AttractionRecommendationItem]:
    if not isinstance(raw_items, list):
        return []
    result: List[AttractionRecommendationItem] = []
    seen_keys: set[str] = set()

    for raw in raw_items:
        if not isinstance(raw, dict):
            continue
        name = str(raw.get("name") or "").strip()
        if not name:
            continue
        name_zh = str(raw.get("name_zh") or name).strip() or name
        dedup_key = f"{name_zh.lower()}::{name.lower()}"
        if dedup_key in seen_keys:
            continue
        seen_keys.add(dedup_key)

        name_en = str(raw.get("name_en") or "").strip()
        category = str(raw.get("category") or "").strip()
        reason = str(raw.get("reason") or "").strip()
        duration = _parse_duration(raw.get("duration", raw.get("visit_duration")))
        reservation_required = bool(raw.get("reservation_required", False))
        reservation_tips = str(raw.get("reservation_tips") or "").strip()
        location = _parse_location(raw.get("location"))

        result.append(
            AttractionRecommendationItem(
                name=name,
                name_zh=name_zh,
                name_en=name_en,
                category=category,
                reason=reason,
                duration=duration,
                reservation_required=reservation_required,
                reservation_tips=reservation_tips,
                location=location,
            )
        )
    return result


def _is_within_ttl(fetched_at_str: str) -> bool:
    try:
        dt = datetime.fromisoformat(fetched_at_str)
    except ValueError:
        return False
    now = datetime.now(timezone.utc)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=datetime.now().astimezone().tzinfo)
    age_seconds = (now - dt.astimezone(timezone.utc)).total_seconds()
    return age_seconds <= _CACHE_TTL_SECONDS


def _read_valid_cache(
    cache_key: str,
    city: str,
    interest: str,
    norm_lang: str,
) -> Optional[AttractionRecommendationData]:
    path = _cache_file_path(cache_key)
    if not path.is_file():
        return None
    try:
        with open(path, "r", encoding="utf-8") as f:
            payload = json.load(f)
        if not isinstance(payload, dict):
            return None
        fetched_at = str(payload.get("fetched_at") or "").strip()
        if not fetched_at or not _is_within_ttl(fetched_at):
            return None
        items = _normalize_items(payload.get("items"))
        if not items:
            return None
        return AttractionRecommendationData(
            city=city,
            interest=interest,
            language=norm_lang,  # type: ignore[arg-type]
            fetched_at=fetched_at,
            from_cache=True,
            items=items,
        )
    except Exception as e:
        print(f"⚠️ 读取景点推荐缓存失败 ({cache_key}): {e}")
        return None


def _write_cache_atomic(
    cache_key: str,
    data: AttractionRecommendationData,
) -> None:
    if not data.items:
        return
    try:
        _CACHE_DIR.mkdir(parents=True, exist_ok=True)
        target = _cache_file_path(cache_key)
        tmp = _CACHE_DIR / f"{cache_key}.{uuid.uuid4().hex[:6]}.json.tmp"
        payload = {
            "city": data.city,
            "interest": data.interest,
            "language": data.language,
            "fetched_at": data.fetched_at,
            "items": [item.model_dump(mode="json") for item in data.items],
        }
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, indent=2)
        tmp.replace(target)
    except Exception as e:
        print(f"⚠️ 写入景点推荐缓存失败 ({cache_key}): {e}")


def _looks_like_xhs_auth_failure(message: str) -> bool:
    lowered = message.lower()
    return any(
        token in lowered
        for token in ("code=-100", "code=-101", "code=300011", "未登录", "请先登录", "无登录信息", "登录已过期")
    )


@router.get(
    "/recommend",
    response_model=AttractionRecommendationResponse,
    summary="按城市与兴趣获取小红书游记景点推荐",
    description="支持 7 天本地磁盘缓存；缓存有效时无需在线请求小红书或大模型即可直接返回",
)
async def recommend_attractions(
    city: str = "",
    interest: str = "",
    language: str = "zh",
    refresh: bool = False,
    cache_only: bool = False,
):
    clean_city = (city or "").strip()
    if not clean_city or len(clean_city) > 40:
        raise _http_error(400, "invalid_city", "城市名称长度需在 1～40 个字符之间")

    clean_interest = (interest or "").strip()
    if len(clean_interest) > 24:
        raise _http_error(400, "invalid_interest", "兴趣方向长度不能超过 24 个字符")

    norm_lang = _normalize_language(language)
    cache_key = _build_cache_key(clean_city, clean_interest, norm_lang)

    # 1. refresh=False 时优先查 7 天磁盘缓存（即使未配置 Cookie / LLM Key 也可命中返回）
    if not refresh:
        cached = _read_valid_cache(cache_key, clean_city, clean_interest, norm_lang)
        if cached is not None:
            return AttractionRecommendationResponse(success=True, message="", data=cached)

    if cache_only:
        empty_cached = AttractionRecommendationData(
            city=clean_city,
            interest=clean_interest,
            language=norm_lang,  # type: ignore[arg-type]
            fetched_at=datetime.now().astimezone().isoformat(timespec="seconds"),
            from_cache=False,
            items=[],
        )
        return AttractionRecommendationResponse(success=True, message="cache_miss", data=empty_cached)

    lock = _get_cache_lock(cache_key)
    async with lock:
        if not refresh:
            cached = _read_valid_cache(cache_key, clean_city, clean_interest, norm_lang)
            if cached is not None:
                return AttractionRecommendationResponse(success=True, message="", data=cached)

        # 2. 缓存未命中、过期或 refresh=True：先检查小红书 Cookie 与大模型配置
        if not is_xhs_cookie_configured():
            raise _http_error(
                401,
                "xhs_not_configured",
                "小红书 Cookie 尚未配置，请点击顶部导航栏右上角设置图标完成配置",
            )
        if not is_llm_key_configured():
            raise _http_error(
                503,
                "llm_not_configured",
                "大模型 API Key 尚未配置，请点击顶部导航栏右上角设置图标完成配置",
            )

        # 3. 放入线程池执行阻塞的小红书检索 + 大模型提纯 + 并发地理编码
        try:
            raw_items = await asyncio.to_thread(
                fetch_xhs_attraction_items,
                clean_city,
                clean_interest,
                norm_lang,
            )
        except XHSNotConfiguredError as e:
            raise _http_error(401, "xhs_not_configured", str(e)) from e
        except XHSLLMNotConfiguredError as e:
            raise _http_error(503, "llm_not_configured", str(e)) from e
        except XHSCookieExpiredError as e:
            raise _http_error(401, "xhs_auth_failed", str(e)) from e
        except XHSFetchError as e:
            err_text = str(e)
            if _looks_like_xhs_auth_failure(err_text):
                raise _http_error(401, "xhs_auth_failed", err_text) from e
            raise _http_error(502, "xhs_failed", err_text) from e
        except XHSLLMExtractError as e:
            raise _http_error(502, "llm_failed", str(e)) from e

        items = _normalize_items(raw_items)
        fetched_at = datetime.now().astimezone().isoformat(timespec="seconds")
        data = AttractionRecommendationData(
            city=clean_city,
            interest=clean_interest,
            language=norm_lang,  # type: ignore[arg-type]
            fetched_at=fetched_at,
            from_cache=False,
            items=items,
        )

        # 仅在拿到非空景点列表时落盘，绝不写空/坏缓存
        if items:
            _write_cache_atomic(cache_key, data)

        return AttractionRecommendationResponse(success=True, message="", data=data)
