/**
 * 首页看板 · 数据适配层
 * ----------------------------------------------------------------------------
 * 【为什么要单独建这个文件】
 * 页面只管渲染，不关心数据从哪来、接口长什么样。接真实接口时只改本文件，
 * home.vue 不用满页面找调用点 —— 2026-11-22 接入真实汇率时正是这么做的。
 *
 * 【当前数据来源（2026-11-22）】
 *  - 汇率（KPI「最新汇率」+「汇率走势」曲线 + 变化率）：真实接口，见 loadExchangeData
 *  - 其它 4 张 KPI、货件运输状态：仍是示例数据（后端暂无统计看板接口），由 USE_MOCK 控制
 *
 * 【为什么汇率复用「参数列表-汇率变化」页的两个既有接口，而不是新写后端】
 *  1) GET /api/dict/exchange-rate 返回 dict_exchange_rate 整张时序表、按日期升序，
 *     就是「参数列表-汇率变化」页画曲线用的同一份数据，7/30 天切片在前端做即可；
 *  2) GET /api/exchange-rate/latest 返回 sys_config.DEFAULT_EXCHANGE_RATE（当前生效值），
 *     是项目 2026-11-10 定案的【所有业务读取唯一入口】，利润测算页也读它；
 *  3) 两个接口都已存在、都已鉴权，不用改 SQL / 不用加 Controller / 不动数据库。
 *  ⚠️ 绝不能只调时序表接口、拿最后一条当「最新汇率」：ExchangeRateController
 *     的注释明确禁止混用两套口径（历史表只记录变化，当前值以全局参数为准）。
 *
 * 【两个开关，别混】
 *  USE_MOCK           其它 KPI / 货件状态的示例数据开关（目前仍为 true）
 *  USE_MOCK_EXCHANGE  汇率是否走示例数据。默认 false（真实接口）；
 *                     不启后端只想看 UI 时临时改 true。接口失败也会自动降级，
 *                     但会在卡片上标注「示例数据」，避免把假数据当真的看。
 */

import request from "@/utils/request.js";
import { getExchangeRates } from "@/api/dict.js";
import { getLatestExchangeRate } from "@/api/exchange-rate.js";

// 其它 KPI / 货件状态仍用示例数据（后端暂无统计接口）
const USE_MOCK = true;

// 汇率数据开关：false = 读真实接口（默认）；true = 纯前端示例序列
const USE_MOCK_EXCHANGE = false;

/** 曲线右上角的时间范围选项。放在数据层，页面不写死「7/30」两个数字 */
export const EXCHANGE_RANGES = [
  { label: "过去 7 天", value: 7 },
  { label: "过去 30 天", value: 30 },
];

/** KPI 指标卡（第一层 5 张）
 *  2026-11-22 改版：卡片只保留两行——上行「图标+名称」，下行「数字+变化率」。
 *  字段说明：
 *   - icon       Element Plus 图标组件名，页面里再做「字符串 → 组件」映射
 *   - value      主数字的**数值**（交给 CountUp 从 0 跳到位）
 *   - decimals   小数位数；CountUp 按它补零，跳动过程中位数稳定不抖
 *   - prefix     数字前缀，只有金额才加 $
 *   - suffix     数字后缀单位
 *   - change     变化率，正数=上涨、负数=下跌；null = 数据不足、不显示胶囊
 *   - accent     绿底块点睛：荧光绿实心底 + 纯黑粗字（平均利润率）
 *   - neonText   绿字点睛：走约定的 .neon-text（亮压深绿 / 暗本体）
 *   - changeTip  可选：该卡专属的 hover 口径说明。真实数据卡用它写清
 *                「较哪一天、什么口径」，示例数据卡仍走默认的「较昨日」。
 *  ⚠️ accent 与 neonText 互斥，一张卡只挂一个。
 */
const mockKpis = [
  {
    key: "sales",
    label: "销售额",
    icon: "Money",
    value: 128.6,
    decimals: 1,
    prefix: "$",
    suffix: "万",
    change: 12.4,
    accent: false,
    neonText: true,
  },
  {
    key: "orders",
    label: "订单量",
    icon: "ShoppingBag",
    value: 1286,
    decimals: 0,
    prefix: "",
    suffix: "",
    change: 8.2,
    accent: false,
    neonText: true,
  },
  {
    key: "profitRate",
    label: "平均利润率",
    icon: "TrendCharts",
    value: 25.0,
    decimals: 1,
    prefix: "",
    suffix: "%",
    change: 1.8,
    accent: true, // 全屏唯一的绿底点睛块
  },
  {
    // 「最新汇率」这张卡的 value / change / changeTip 会被首页用真实数据覆盖，
    // 这里的 7.24 / -0.3 只是「后端没起时」的降级展示值，不再是业务数据源。
    key: "exchangeRate",
    label: "最新汇率",
    icon: "Coin",
    value: 7.24,
    decimals: 2,
    prefix: "",
    suffix: "",
    change: -0.3,
    accent: false,
  },
  {
    key: "onSale",
    label: "在售产品",
    icon: "Goods",
    value: 1024,
    decimals: 0,
    prefix: "",
    suffix: "",
    change: 5.6,
    accent: false,
  },
];

/** 变化率的 hover 提示文案
 *  真实数据卡自带 changeTip（口径精确到「较哪一条记录」），优先用它；
 *  其余仍是示例数据的卡沿用固定「较昨日」文案，不受影响。
 */
export function formatChangeTip(kpi) {
  if (kpi.changeTip) return kpi.changeTip;
  if (kpi.change === null || kpi.change === undefined) {
    return "暂无足够历史数据计算变化";
  }
  const direction = kpi.change >= 0 ? "上涨" : "下降";
  return `较昨日变化${direction} ${Math.abs(kpi.change).toFixed(1)}%`;
}

/** 货件运输状态（第二层左卡）
 *  进度条用降饱和状态色，绝不用品牌荧光绿——系统里绿色已经承担了
 *  「已确认送达 / 成功 / 红涨绿跌」几套语义，再叠品牌绿会语义打架。
 */
const mockShipment = [
  { label: "已确认送达", value: 68, tone: "strong" },
  { label: "待配送", value: 24, tone: "medium" },
  { label: "草稿", value: 8, tone: "light" },
];

// ---- 汇率：纯函数（不依赖网络，便于单独验证边界） ---------------------------

/**
 * 把后端实体数组归一化成 [{ date, rate }]。
 *  - 后端全局 Jackson SNAKE_CASE，字段名是 rate_date / rate；
 *  - rate_date 是 LocalDate，序列化成 "yyyy-MM-dd"，取前 10 位兼容带时间的写法；
 *  - rate 是 BigDecimal，JSON 里是数字，统一转 Number 给 ECharts / CountUp 用；
 *  - 过滤非法行（脏数据不能让整张图崩掉）；
 *  - 同一天若出现多条（人工录入 + API 覆盖），留最后一条，避免 x 轴重复刻度；
 *  - 后端已按日期升序，这里再排一次做防御（字典序对 ISO 日期等价于时间序）。
 */
export function normalizeSeries(rows) {
  if (!Array.isArray(rows)) return [];
  const byDate = new Map();
  for (const row of rows) {
    const date = String(row?.rate_date ?? "").slice(0, 10);
    const rate = Number(row?.rate);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    if (!Number.isFinite(rate) || rate <= 0) continue;
    byDate.set(date, rate);
  }
  return [...byDate.entries()]
    .map(([date, rate]) => ({ date, rate }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * 日期按天偏移，返回 yyyy-MM-dd。
 * ⚠️ 全程用 UTC：东八区用本地 Date 做加减容易在跨日时把窗口算少/算多一天，
 *    这里只操作「日期字符串」，不涉及时刻，UTC 最稳。
 */
function shiftDate(dateStr, deltaDays) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

/**
 * 按「过去 N 天」切片。
 * ⚠️ 锚点取【最后一条数据的日期】而不是今天：汇率是工作日数据，周末/节假日
 *    官方不发值；本机也可能压根没起同步任务。若用今天当锚点，数据稍旧一天
 *    就会筛出 0 条，曲线整片空白 —— 这是接真实数据时最容易踩的坑。
 * 窗口是闭区间 [anchor-(N-1), anchor]，共 N 个自然日；缺口日期不补点，
 * 因为凭空插值会造成「那天有汇率」的错觉。
 */
export function sliceByDays(series, days) {
  if (!series.length) return [];
  const anchor = series[series.length - 1].date;
  const start = shiftDate(anchor, -(days - 1));
  return series.filter(p => p.date >= start && p.date <= anchor);
}

/**
 * 变化率 = (最后一条 - 上一条) / 上一条 × 100。
 * ⚠️ 用时序表自己的两条记录算，不拿 sys_config 当前值去减历史值：
 *    「变化」描述的是历史序列，混进当前值会把两套口径搅在一起。
 *    正常情况下同步任务在一个事务里写两处，两者本来就相等。
 *  ⚠️ 不随 7/30 天选择变化：用户切换的是「看多久的曲线」，
 *    若让「较上一条」随范围漂移，胶囊数字会忽上忽下且口径不可解释。
 * @returns {{change: number|null, baseDate: string, hasBase: boolean}}
 */
export function calcChange(series) {
  if (!series || series.length < 2) {
    return { change: null, baseDate: "", hasBase: false };
  }
  const curr = series[series.length - 1];
  const prev = series[series.length - 2];
  if (!prev.rate) {
    return { change: null, baseDate: prev.date, hasBase: false };
  }
  return {
    change: ((curr.rate - prev.rate) / prev.rate) * 100,
    baseDate: prev.date,
    hasBase: true,
  };
}

/** 示例汇率序列：以今天为锚点造 30 个连续日，让「不启后端」时 7/30 切换都有点可看。
 *  用固定三角函数而不是随机数，保证每次刷新曲线一致，方便比对视觉。
 *  末点固定 7.24，和 mockKpis 里「最新汇率」的降级值对齐，不出现两个数字打架。
 */
function buildMockSeries() {
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const series = Array.from({ length: 30 }, (_, i) => {
    const wave = Math.sin(i / 3.2) * 0.018 + Math.cos(i / 7.5) * 0.012;
    return {
      date: shiftDate(today, i - 29),
      rate: Number((7.21 + wave + i * 0.0006).toFixed(4)),
    };
  });
  series[series.length - 1].rate = 7.24;
  return series;
}

/** 降级用的示例数据包，形状与真实接口返回完全一致，页面不用分支处理两套结构 */
function mockExchange(notice = "示例数据") {
  const series = buildMockSeries();
  return {
    series,
    latestRate: 7.24,
    latestDate: series[series.length - 1].date,
    stale: false,
    isMock: true,
    notice,
  };
}

/**
 * 首页汇率数据的【唯一入口】：KPI 数字、曲线、变化率都从这里出。
 * 页面调一次即可，两处数据天然同源同口径，也不会出现「卡片 7.24、图末点 7.21」。
 *
 * 用 Promise.allSettled 而不是 Promise.all：/latest 偶尔失败（网络抖动）时，
 * /dict/exchange-rate 拿到的真实曲线不该被一起丢掉，KPI 退回序列最后一条即可。
 * request.js 拦截器仍会弹错误提示，用户知道接口有问题，但首页不会白屏。
 */
export async function loadExchangeData() {
  if (USE_MOCK_EXCHANGE) return mockExchange();

  const [rowsRes, latestRes] = await Promise.allSettled([
    getExchangeRates(),
    getLatestExchangeRate(),
  ]);
  const rows = rowsRes.status === "fulfilled" ? rowsRes.value : null;
  const latest = latestRes.status === "fulfilled" ? latestRes.value : null;

  // 两个接口都没拿到 → 纯降级；只有一个拿到 → 尽量用真实的那份
  if (!rows && !latest) return mockExchange("汇率接口不可用");
  const series = normalizeSeries(rows);
  const rate = Number(latest?.rate);
  const fallback = series.length ? series[series.length - 1] : null;
  if (!fallback && !(Number.isFinite(rate) && rate > 0)) {
    return mockExchange("暂无汇率记录");
  }

  return {
    series,
    // 当前值优先 sys_config（业务唯一入口）；接口挂了才退回时序表最后一条
    latestRate: Number.isFinite(rate) && rate > 0 ? rate : fallback.rate,
    latestDate: String(latest?.rate_date ?? "").slice(0, 10) || fallback?.date || "",
    stale: !!latest?.stale,
    isMock: false,
    notice: rowsRes.status === "rejected" ? "曲线接口不可用" : "",
  };
}

// ---- 对外：其它两块仍走示例数据 -------------------------------------------

/**
 * 拉取首页真实业务统计（来自 product 与 profit_calc_result 表）。
 * 接口不可用时返回 null，页面自动降级保留静态占位，避免首页白屏。
 */
export async function loadDashboardSummary() {
  try {
    return await request({
      url: "/api/dashboard/summary",
      method: "get",
    });
  } catch {
    return null;
  }
}

/** 清理邮件摘要中可能残留的模板占位符（如 UPS 的 ##varLangText1##） */
export function cleanMailSnippet(raw) {
  if (!raw) return "";
  return String(raw)
    .replace(/##[^#\s]{1,64}##/g, " ")
    .replace(/(?:\s*\|\s*){2,}/g, " ")
    .replace(/^\s*[|\-–—]+\s*/, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** 取 KPI 卡数据（汇率卡由首页用真实值覆盖） */
export function getKpis() {
  return mockKpis;
}

/** 取货件运输状态 */
export function getShipment() {
  return mockShipment;
}
