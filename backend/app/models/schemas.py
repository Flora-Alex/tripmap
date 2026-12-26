"""数据模型定义"""

from typing import Any, Dict, List, Literal, Optional, Union
from pydantic import BaseModel, Field, field_validator, model_validator
from datetime import date


# ============ 请求模型 ============

class CityStay(BaseModel):
    """单城市停留配置"""
    city: str = Field(..., description="城市名称")
    days: int = Field(..., description="在该城市停留天数", ge=1, le=15)


class TripRequest(BaseModel):
    """旅行规划请求"""
    city: str = Field(default="", description="目的地城市(单城市兼容)", example="北京")
    cities: List[CityStay] = Field(default=[], description="多城市行程配置")
    start_date: str = Field(..., description="开始日期 YYYY-MM-DD", example="2025-06-01")
    end_date: str = Field(..., description="结束日期 YYYY-MM-DD", example="2025-06-03")
    travel_days: int = Field(..., description="旅行天数", ge=1, le=30, example=3)
    transportation: str = Field(..., description="交通方式", example="公共交通")
    accommodation: str = Field(..., description="住宿偏好", example="经济型酒店")
    preferences: List[str] = Field(default=[], description="旅行偏好标签", example=["历史文化", "美食"])
    free_text_input: Optional[str] = Field(default="", description="额外要求", example="希望多安排一些博物馆")
    language: Optional[str] = Field(default="zh", description="输出语言(zh/en/ja)", example="en")
    user_id: Optional[str] = Field(default="", description="用户唯一标识(前端生成,用于记忆库)")

    @model_validator(mode='after')
    def normalize_cities(self):
        """兼容处理: 如果只填了 city 没填 cities, 自动转换"""
        if not self.cities and self.city:
            self.cities = [CityStay(city=self.city, days=self.travel_days)]
        if self.cities and not self.city:
            self.city = self.cities[0].city
        return self

    class Config:
        json_schema_extra = {
            "example": {
                "city": "北京",
                "cities": [{"city": "北京", "days": 2}, {"city": "西安", "days": 3}],
                "start_date": "2025-06-01",
                "end_date": "2025-06-05",
                "travel_days": 5,
                "transportation": "公共交通",
                "accommodation": "经济型酒店",
                "preferences": ["历史文化", "美食"],
                "free_text_input": "希望多安排一些博物馆"
            }
        }


class POISearchRequest(BaseModel):
    """POI搜索请求"""
    keywords: str = Field(..., description="搜索关键词", example="故宫")
    city: str = Field(..., description="城市", example="北京")
    citylimit: bool = Field(default=True, description="是否限制在城市范围内")


class RouteRequest(BaseModel):
    """路线规划请求"""
    origin_address: str = Field(..., description="起点地址", example="北京市朝阳区阜通东大街6号")
    destination_address: str = Field(..., description="终点地址", example="北京市海淀区上地十街10号")
    origin_city: Optional[str] = Field(default=None, description="起点城市")
    destination_city: Optional[str] = Field(default=None, description="终点城市")
    route_type: str = Field(default="walking", description="路线类型: walking/driving/transit")


# ============ 响应模型 ============

class Location(BaseModel):
    """地理位置"""
    longitude: float = Field(..., description="经度")
    latitude: float = Field(..., description="纬度")


class Attraction(BaseModel):
    """景点信息"""
    name: str = Field(..., description="景点名称")
    address: str = Field(..., description="地址")
    location: Location = Field(..., description="经纬度坐标")
    visit_duration: int = Field(..., description="建议游览时间(分钟)")
    description: str = Field(..., description="景点描述")
    category: Optional[str] = Field(default="景点", description="景点类别")
    rating: Optional[float] = Field(default=None, description="评分")
    photos: Optional[List[str]] = Field(default_factory=list, description="景点图片URL列表")
    poi_id: Optional[str] = Field(default="", description="POI ID")
    image_url: Optional[str] = Field(default=None, description="图片URL")
    ticket_price: int = Field(default=0, description="门票价格(元)")
    reservation_required: Optional[bool] = Field(default=False, description="是否需要提前预约")
    reservation_tips: Optional[str] = Field(default="", description="预约提示信息")


class Meal(BaseModel):
    """餐饮信息"""
    type: str = Field(..., description="餐饮类型: breakfast/lunch/dinner/snack")
    name: str = Field(..., description="餐饮名称")
    address: Optional[str] = Field(default=None, description="地址")
    location: Optional[Location] = Field(default=None, description="经纬度坐标")
    description: Optional[str] = Field(default=None, description="描述")
    estimated_cost: int = Field(default=0, description="预估费用(元)")


class Hotel(BaseModel):
    """酒店信息"""
    name: str = Field(..., description="酒店名称")
    address: str = Field(default="", description="酒店地址")
    location: Optional[Location] = Field(default=None, description="酒店位置")
    price_range: str = Field(default="", description="价格范围")
    rating: str = Field(default="", description="评分")
    distance: str = Field(default="", description="距离景点距离")
    type: str = Field(default="", description="酒店类型")
    estimated_cost: int = Field(default=0, description="预估费用(元/晚)")


class DayPlan(BaseModel):
    """单日行程"""
    date: str = Field(..., description="日期 YYYY-MM-DD")
    day_index: int = Field(..., description="第几天(从0开始)")
    city: str = Field(default="", description="当日所在城市")
    is_transfer_day: bool = Field(default=False, description="是否为城际移动日")
    transfer_info: Optional[str] = Field(default="", description="城际交通信息")
    description: str = Field(..., description="当日行程描述")
    transportation: str = Field(..., description="交通方式")
    accommodation: str = Field(..., description="住宿")
    hotel: Optional[Hotel] = Field(default=None, description="推荐酒店")
    attractions: List[Attraction] = Field(default=[], description="景点列表")
    meals: List[Meal] = Field(default=[], description="餐饮列表")


class WeatherInfo(BaseModel):
    """天气信息"""
    date: str = Field(..., description="日期 YYYY-MM-DD")
    city: str = Field(default="", description="所在城市")
    day_weather: str = Field(default="", description="白天天气")
    night_weather: str = Field(default="", description="夜间天气")
    day_temp: Union[int, str] = Field(default=0, description="白天温度")
    night_temp: Union[int, str] = Field(default=0, description="夜间温度")
    wind_direction: str = Field(default="", description="风向")
    wind_power: str = Field(default="", description="风力")

    @field_validator('day_temp', 'night_temp', mode='before')
    @classmethod
    def parse_temperature(cls, v):
        """解析温度,移除°C等单位"""
        if v is None:
            return 0
        if isinstance(v, str):
            # 移除°C, ℃等单位符号
            v = v.replace('°C', '').replace('℃', '').replace('°', '').strip()
            try:
                return int(v)
            except ValueError:
                return 0
        return v


class Budget(BaseModel):
    """预算信息"""
    total_attractions: int = Field(default=0, description="景点门票总费用")
    total_hotels: int = Field(default=0, description="酒店总费用")
    total_meals: int = Field(default=0, description="餐饮总费用")
    total_transportation: int = Field(default=0, description="交通总费用")
    total_inter_city_transport: int = Field(default=0, description="城际交通总费用")
    total: int = Field(default=0, description="总费用")


class TripPlan(BaseModel):
    """旅行计划"""
    city: str = Field(..., description="主城市(兼容)/首个城市")
    cities: List[str] = Field(default=[], description="所有途经城市列表")
    start_date: str = Field(..., description="开始日期")
    end_date: str = Field(..., description="结束日期")
    days: List[DayPlan] = Field(..., description="每日行程")
    weather_info: List[WeatherInfo] = Field(default=[], description="天气信息")
    overall_suggestions: str = Field(..., description="总体建议")
    budget: Optional[Budget] = Field(default=None, description="预算信息")


# ============ 知识图谱数据模型 ============

class GraphNode(BaseModel):
    """图谱节点"""
    id: str = Field(..., description="节点ID")
    name: str = Field(..., description="节点名称")
    category: int = Field(default=0, description="分类索引")
    symbolSize: int = Field(default=30, description="节点大小")
    itemStyle: Optional[dict] = Field(default=None, description="节点样式")
    value: Optional[str] = Field(default="", description="附加信息")


class GraphEdge(BaseModel):
    """图谱边"""
    source: str = Field(..., description="源节点ID")
    target: str = Field(..., description="目标节点ID")
    label: str = Field(default="", description="关系标签")


class GraphCategory(BaseModel):
    """图谱分类"""
    name: str = Field(..., description="分类名称")


class KnowledgeGraphData(BaseModel):
    """知识图谱数据"""
    nodes: List[GraphNode] = Field(default=[], description="节点列表")
    edges: List[GraphEdge] = Field(default=[], description="边列表")
    categories: List[GraphCategory] = Field(default=[], description="分类列表")


class TripPlanResponse(BaseModel):
    """旅行计划响应"""
    success: bool = Field(..., description="是否成功")
    message: str = Field(default="", description="消息")
    plan_id: Optional[str] = Field(default=None, description="计划ID（与后端任务ID对齐）")
    data: Optional[TripPlan] = Field(default=None, description="旅行计划数据")
    graph_data: Optional[KnowledgeGraphData] = Field(default=None, description="知识图谱数据")


class POIInfo(BaseModel):
    """POI信息"""
    id: str = Field(..., description="POI ID")
    name: str = Field(..., description="名称")
    type: str = Field(..., description="类型")
    address: str = Field(..., description="地址")
    location: Location = Field(..., description="经纬度坐标")
    tel: Optional[str] = Field(default=None, description="电话")


class POISearchResponse(BaseModel):
    """POI搜索响应"""
    success: bool = Field(..., description="是否成功")
    message: str = Field(default="", description="消息")
    data: List[POIInfo] = Field(default=[], description="POI列表")


class RouteInfo(BaseModel):
    """路线信息"""
    distance: float = Field(..., description="距离(米)")
    duration: int = Field(..., description="时间(秒)")
    route_type: str = Field(..., description="路线类型")
    description: str = Field(..., description="路线描述")


class RouteResponse(BaseModel):
    """路线规划响应"""
    success: bool = Field(..., description="是否成功")
    message: str = Field(default="", description="消息")
    data: Optional[RouteInfo] = Field(default=None, description="路线信息")


class WeatherResponse(BaseModel):
    """天气查询响应"""
    success: bool = Field(..., description="是否成功")
    message: str = Field(default="", description="消息")
    data: List[WeatherInfo] = Field(default=[], description="天气信息")


# ============ 错误响应 ============

class ErrorResponse(BaseModel):
    """错误响应"""
    success: bool = Field(default=False, description="是否成功")
    message: str = Field(..., description="错误消息")
    error_code: Optional[str] = Field(default=None, description="错误代码")


# ============ AI 行程问答模型 ============

class ChatMessage(BaseModel):
    """单条对话消息"""
    role: str = Field(..., description="角色: user / assistant")
    content: str = Field(..., description="消息内容")


class TripChatRequest(BaseModel):
    """行程问答请求"""
    message: str = Field(..., description="用户提问内容")
    trip_plan: dict = Field(..., description="当前旅行计划(JSON对象)")
    history: Optional[List[ChatMessage]] = Field(default=[], description="历史对话记录")


class TripChatResponse(BaseModel):
    """行程问答响应"""
    success: bool = Field(default=True, description="是否成功")
    reply: str = Field(..., description="AI回复内容")


# ============ 行程管家与打卡 ============

class ButlerActionsRequest(BaseModel):
    """打卡动作请求；每个动作的规则见 butler_service.normalize_action"""
    actions: List[Dict[str, Any]] = Field(..., description="动作列表，要么全成要么全不成")
    base_revision: Optional[int] = Field(default=None, description="前端看到的 revision，和当前不同就拒绝")
    message_id: Optional[str] = Field(default=None, description="确认某条提案时，那条消息的编号")


class ButlerUndoRequest(BaseModel):
    """撤销请求"""
    revision: int = Field(..., description="要撤销的那次改动的 revision")


class ButlerProfileRequest(BaseModel):
    """修改管家资料请求，只传要改的字段"""
    name: Optional[str] = Field(default=None, description="名字，最多 12 字，空字符串表示用默认名")
    shape: Optional[Literal["circle", "squircle", "drop", "star", "cloud", "leaf"]] = Field(default=None, description="长相")
    color: Optional[str] = Field(default=None, pattern=r"^#[0-9a-fA-F]{6}$", description="颜色 #rrggbb")
    tone: Optional[Literal["brief", "warm", "playful"]] = Field(default=None, description="口气")
    proactive: Optional[bool] = Field(default=None, description="是否主动说话")
    rules: Optional[str] = Field(default=None, description="用户交代的规矩，最多 300 字")


class ButlerQuickReply(BaseModel):
    """快捷按钮"""
    label: str = Field(..., description="文案 key 后缀")
    params: Optional[Dict[str, Union[str, int, float]]] = Field(default=None, description="文案参数")
    intent: str = Field(..., description="点了之后做什么")


class ButlerProposalInput(BaseModel):
    """前端生成的提案；base_revision 和 status 由后端写"""
    actions: List[Dict[str, Any]] = Field(..., description="动作列表")
    before_m: Optional[float] = Field(default=None, description="改前直线总长(米)")
    after_m: Optional[float] = Field(default=None, description="改后直线总长(米)")


class ButlerMessageInput(BaseModel):
    """前端追加的消息；大模型的回答只能由后端写，所以 source 不收 ai"""
    role: Literal["user", "butler"] = Field(..., description="谁说的")
    source: Literal["user", "rule", "basic"] = Field(..., description="来源")
    text: Optional[str] = Field(default=None, description="原话，最多 2000 字")
    tpl: Optional[str] = Field(default=None, description="规则消息的文案 key 后缀")
    params: Optional[Dict[str, Union[str, int, float]]] = Field(default=None, description="文案参数")
    proposal: Optional[ButlerProposalInput] = Field(default=None, description="提案")
    quick: Optional[List[ButlerQuickReply]] = Field(default=None, description="快捷按钮")

    @model_validator(mode='after')
    def check_source(self):
        """用户说的话 role 和 source 都是 user，不能一半一半"""
        if (self.role == "user") != (self.source == "user"):
            raise ValueError("role 和 source 对不上")
        return self


class ButlerMessagesRequest(BaseModel):
    """追加消息请求"""
    messages: List[ButlerMessageInput] = Field(..., max_length=20, description="要追加的消息")
    fired_key: Optional[str] = Field(default=None, description="主动消息的去重标记，说过就不再追加")


class ButlerChatRequest(BaseModel):
    """和管家聊天请求"""
    message: str = Field(..., description="用户说的话")
    language: str = Field(default="zh-CN", description="界面语言")
    today: str = Field(..., description="用户当地日期 YYYY-MM-DD")
    now: str = Field(..., description="用户当地时间 HH:mm")
    butler_name: str = Field(default="", description="管家现在显示的名字")


# ============ 旅行展柜与日记 ============

class JournalExhibitCreateRequest(BaseModel):
    """新增手动展品请求（可同时附带首条日记）"""
    name: str = Field(..., description="展品名字，1-40 字")
    category: Literal["food", "local"] = Field(..., description="展品类别：food 美食 / local 当地特色")
    day: int = Field(..., ge=1, description="所属第几天（从 1 起）")
    date: Optional[str] = Field(default=None, description="日期 YYYY-MM-DD，缺省取当天行程日期")
    place: str = Field(default="", description="地点，0-60 字")
    art: str = Field(..., description="手绘小物件 key")
    first_entry: Optional[str] = Field(default=None, description="可选首条日记正文，1-500 字")
    entry_date: Optional[str] = Field(default=None, description="首条日记日期 YYYY-MM-DD，缺省同展品日期")


class JournalExhibitUpdateRequest(BaseModel):
    """修改手动展品请求，只传要改的字段"""
    name: Optional[str] = Field(default=None, description="展品名字，1-40 字")
    category: Optional[Literal["food", "local"]] = Field(default=None, description="展品类别")
    day: Optional[int] = Field(default=None, ge=1, description="所属第几天（从 1 起）")
    date: Optional[str] = Field(default=None, description="日期 YYYY-MM-DD")
    place: Optional[str] = Field(default=None, description="地点，0-60 字")
    art: Optional[str] = Field(default=None, description="手绘小物件 key")


class JournalEntryCreateRequest(BaseModel):
    """新增日记条目请求"""
    target_type: Literal["spot", "exhibit"] = Field(..., description="挂载对象类型：spot 打卡点 / exhibit 手动展品")
    target_id: str = Field(..., description="景点 stop_id 或手动展品 exhibit_id")
    text: str = Field(..., description="日记正文，1-500 字")
    date: str = Field(..., description="记录日期 YYYY-MM-DD")


class JournalEntryUpdateRequest(BaseModel):
    """修改日记条目请求"""
    text: Optional[str] = Field(default=None, description="日记正文，1-500 字")
    date: Optional[str] = Field(default=None, description="记录日期 YYYY-MM-DD")


class ButlerStopArtRequest(BaseModel):
    """设置打卡点手绘物件外观覆盖（传空或 null 恢复自动匹配）"""
    art: Optional[str] = Field(default=None, description="手绘小物件 key，空字符串或 null 表示恢复默认")


# ============ 景点推荐 ============

class AttractionLocation(BaseModel):
    """推荐景点坐标（兼容 {lng, lat} 与 {longitude, latitude}）"""
    lng: float = Field(..., description="经度")
    lat: float = Field(..., description="纬度")

    @model_validator(mode="before")
    @classmethod
    def normalize_coords(cls, v: Any) -> Any:
        if isinstance(v, dict):
            if "lng" not in v and "longitude" in v:
                return {"lng": v["longitude"], "lat": v.get("latitude")}
        return v


class AttractionRecommendationItem(BaseModel):
    """单条小红书游记提纯景点推荐（不编造评分和票价）"""
    name: str = Field(..., description="当前语言展示名")
    name_zh: str = Field(..., description="简体中文名，供 /api/poi/photo 搜图使用")
    name_en: Optional[str] = Field(default="", description="英文名，可选")
    category: Optional[str] = Field(default="", description="景点类别，可选")
    reason: str = Field(default="", description="游记推荐理由/避坑亮点")
    duration: Optional[int] = Field(default=None, description="建议游玩时长（分钟）")
    reservation_required: bool = Field(default=False, description="是否需要提前预约")
    reservation_tips: Optional[str] = Field(default="", description="预约相关提示，可选")
    location: Optional[AttractionLocation] = Field(default=None, description="地理坐标 {lng, lat}，可选")


class AttractionRecommendationData(BaseModel):
    """城市景点推荐结果载荷"""
    city: str = Field(..., description="目标城市")
    interest: str = Field(default="", description="兴趣筛选词（空字符串表示不限）")
    language: Literal["zh", "en", "ja"] = Field(default="zh", description="归一化语言代码")
    fetched_at: str = Field(..., description="抓取时间 ISO-8601")
    from_cache: bool = Field(default=False, description="是否来自 7 天磁盘缓存")
    items: List[AttractionRecommendationItem] = Field(default_factory=list, description="推荐景点列表")


class AttractionRecommendationResponse(BaseModel):
    """城市景点推荐接口标准响应信封"""
    success: bool = Field(default=True, description="是否成功")
    message: str = Field(default="", description="消息")
    data: AttractionRecommendationData = Field(..., description="推荐数据")
