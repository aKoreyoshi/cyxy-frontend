<template>
  <div class="dashboard">
    <!-- ============ 第一层：KPI 指标卡 ============
         5 张卡横排，数字统一等宽、统一 700 粗体。
         荧光绿分两种表现形式，都由数据层的字段控制：
           销售额 / 订单量 → neonText，绿字（亮压深绿 / 暗本体，随主题自动翻转）；
           平均利润率     → accent，同色绿底块 + 纯黑粗字。
         ⚠️ 卡片本身就是一层独立白卡，直接浮在画布上——外层不再套固定大卡。 -->
    <section class="kpi-grid" aria-label="关键指标">
      <article v-for="kpi in kpis" :key="kpi.key" class="kpi-card">
        <!-- 第一行：图标 + 名称。图标走本地组件映射，避免依赖全局注册的名字解析 -->
        <div class="kpi-head">
          <span class="kpi-icon"
            ><el-icon><component :is="iconMap[kpi.icon]" /></el-icon
          ></span>
          <span class="kpi-label">{{ kpi.label }}</span>
        </div>
        <!-- 第二行：数字 + 变化率。
             数字用项目已有的 CountUp 组件从 0 跳到目标值；金额前缀 $ 与单位后缀
             放在 slot 里，这样跳动只影响数字本身，符号不参与动画。
             变化率胶囊只在 hover 时由 tooltip 给出完整口径，卡面保持干净。
             汇率卡的变化率由真实时序数据算出；历史不足 2 条时 change=null，
             显示中性「—」而不是编一个 0.0% 出来。 -->
        <div class="kpi-main">
          <RhCountUp
            class="kpi-figure"
            :class="[
              kpi.accent ? 'kpi-figure--accent neon-block' : '',
              kpi.neonText ? 'kpi-figure--neon neon-text' : '',
            ]"
            :end-val="kpi.value"
            :decimal-places="kpi.decimals"
            :duration="1.4"
          >
            <template #prefix>
              <span v-if="kpi.prefix" class="kpi-affix kpi-affix--prefix">{{
                kpi.prefix
              }}</span>
            </template>
            <template #suffix>
              <span v-if="kpi.suffix" class="kpi-affix kpi-affix--suffix">{{
                kpi.suffix
              }}</span>
            </template>
          </RhCountUp>
          <el-tooltip
            :content="formatChangeTip(kpi)"
            placement="top"
            :show-after="200"
          >
            <span
              v-if="kpi.change !== null && kpi.change !== undefined"
              class="kpi-change"
              :class="kpi.change >= 0 ? 'kpi-change--up' : 'kpi-change--down'"
            >
              {{ kpi.change >= 0 ? "↑" : "↓" }}
              {{ Math.abs(kpi.change).toFixed(1) }}%
            </span>
            <span v-else class="kpi-change kpi-change--flat">—</span>
          </el-tooltip>
        </div>
      </article>
    </section>

    <!-- ============ 第二层：货件运输状态（左，宽） + 汇率折线（右，窄） ============
         用户最新要求：第二排改为「左宽右窄」（原为左窄右宽）。两卡都保持独立
         一层，直接浮在画布上。 -->
    <section class="panel-grid" aria-label="趋势与状态">
      <!-- 左：货件运输状态。进度条用降饱和蓝/灰，不碰品牌荧光绿 -->
      <article class="panel-card shipment-card">
        <h2 class="panel-title">货件运输状态</h2>
        <div class="shipment-list">
          <div v-for="item in shipment" :key="item.label" class="shipment-item">
            <div class="shipment-meta">
              <span class="shipment-label">{{ item.label }}</span>
              <span class="shipment-value">{{ item.value }}%</span>
            </div>
            <div class="shipment-track">
              <div
                class="shipment-fill"
                :class="`shipment-fill--${item.tone}`"
                :style="{ width: item.value + '%' }"
              />
            </div>
          </div>
        </div>
      </article>

      <!-- 右：汇率折线图。整屏唯一一张图，只有末点用荧光绿高亮。
           时间范围沿用 Element Plus 的 el-select（表单能力不重写），只做胶囊皮肤；
           选项、默认 7 天、7/30 切片逻辑都在适配层，页面不写死任何数字。 -->
      <article class="panel-card chart-card">
        <div class="chart-head">
          <h2 class="panel-title">汇率走势</h2>
          <div class="chart-head__tools">
            <span class="chart-subtitle">{{ rangeLabel }}</span>
            <el-select
              v-model="range"
              class="chart-range"
              popper-class="cy-range-popper"
              :aria-label="'汇率时间范围'"
            >
              <template #prefix>
                <el-icon><Calendar /></el-icon>
              </template>
              <el-option
                v-for="opt in EXCHANGE_RANGES"
                :key="opt.value"
                :label="opt.label"
                :value="opt.value"
              />
            </el-select>
          </div>
        </div>
        <div class="chart-box">
          <!-- 真实库里某段时间可能一条记录都没有（周末/未部署），给明确空态，
               别让 ECharts 画一张看似「数据为 0」的空图 -->
          <div
            v-if="!loadingExchange && !visibleSeries.length"
            class="chart-empty"
          >
            所选时间范围内暂无汇率记录
          </div>
          <RhChart v-else :option="exchangeOption" />
        </div>
      </article>
    </section>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from "vue";
import {
  Money,
  ShoppingBag,
  TrendCharts,
  Coin,
  Goods,
  Calendar,
} from "@element-plus/icons-vue";
import RhChart from "@/components/RhChart/index.vue";
import {
  getKpis,
  getShipment,
  formatChangeTip,
  loadExchangeData,
  calcChange,
  sliceByDays,
  EXCHANGE_RANGES,
} from "./dashboardData.js";

// 数据层存图标名、页面存组件引用：数据文件保持纯数据，将来接真实接口不用改页面
const iconMap = { Money, ShoppingBag, TrendCharts, Coin, Goods };

// 其它 4 张 KPI 与货件状态仍是示例数据；汇率部分在下面单独接管
const baseKpis = getKpis();
const shipment = getShipment();

// ---- 汇率真实数据 ----
// 页面只调 loadExchangeData() 一次：KPI 数字、曲线、变化率全部同源，
// 不会出现「卡片 7.24、图末点 7.21」或两处口径不一致。
const exchange = ref({
  series: [],
  latestRate: 0,
  latestDate: "",
  stale: false,
  isMock: true,
  notice: "",
});
const loadingExchange = ref(true);
const range = ref(7); // 用户要求：默认过去 7 天

onMounted(async () => {
  try {
    exchange.value = await loadExchangeData();
  } finally {
    // 无论成功失败都结束 loading：失败时适配层已降级成示例数据并标注
    loadingExchange.value = false;
  }
});

// 5 张卡里只覆盖「最新汇率」那一张。用 map 复制而不是直接改 baseKpis，
// 避免把模块级示例数组改脏（路由缓存复用同一组件时不会残留上一次的值）。
const kpis = computed(() => {
  const list = baseKpis.map(k => ({ ...k }));
  const target = list.find(k => k.key === "exchangeRate");
  if (!target) return list;

  const { series, latestRate, isMock } = exchange.value;
  const { change, baseDate, hasBase } = calcChange(series);
  if (latestRate > 0) target.value = latestRate;
  target.change = change;
  target.changeTip = !hasBase
    ? "暂无足够历史记录计算变化"
    : `${isMock ? "示例数据：" : ""}较 ${baseDate}（上一条记录）变化${
        change >= 0 ? "上涨" : "下降"
      } ${Math.abs(change).toFixed(1)}%`;
  return list;
});

// 按所选范围切片；切换 7/30 只影响曲线，不影响 KPI 的「较上一条记录」口径
const visibleSeries = computed(() =>
  sliceByDays(exchange.value.series, range.value)
);

// 右上角小字：显示数据实际覆盖的日期区间，比写死「近 6 个月」诚实。
// 降级 / 过期都在这里显式标注，避免把示例数据当成线上真实值。
const rangeLabel = computed(() => {
  const points = visibleSeries.value;
  const e = exchange.value;
  const span = points.length
    ? `${points[0].date.slice(5)} ~ ${points[points.length - 1].date.slice(5)}`
    : "暂无数据";
  const flag = e.isMock
    ? `示例数据 · ${e.notice ? e.notice + " · " : ""}`
    : e.stale
      ? "数据可能过期 · "
      : e.notice
        ? e.notice + " · "
        : "";
  return `${flag}${span} · USD/CNY`;
});

// 折线图配置：骨架交给 RhChart 随明暗主题自动翻转，
// 只显式指定「主色蓝 + 末点荧光绿」——前者是交互主色，后者是唯一数据点睛。
// 普通数据点 symbolSize 设为 0 隐藏，只留末点高亮，避免满图小圆点变装饰。
//
// ⚠️ y 轴改成 scale:true 自适应，不再写死 7.1~7.3：真实库里还有 6.68 的基线值，
//    写死会把整条曲线裁到画布外面，看起来像「没数据」。
const exchangeOption = computed(() => {
  const points = visibleSeries.value;
  const rates = points.map((p) => p.rate);
  return {
    // ⚠️ right 必须给足：末点的荧光绿数值标签默认在点上方居中，会向右伸出约
    //    半张标签宽（~22px）；x 轴最后一个日期标签同样居中。containLabel 只按
    //    坐标轴标签估算，管不到 series 的 label，所以原来 12px 会把「11-22」
    //    和数值一起裁在画布右边界外（用户 2026-11-22 截图反馈，亮色也有，
    //    只是浅底上不明显）。这里留 24px，并把末点标签整体左移，双保险。
    grid: { left: 8, right: 24, top: 28, bottom: 4, containLabel: true },
    tooltip: {
      trigger: "axis",
      valueFormatter: (v) => Number(v).toFixed(2),
    },
    xAxis: {
      type: "category",
      // 只有 1 个点时 boundaryGap:false 会把点挤到画布边缘，留白让它居中
      boundaryGap: points.length <= 1,
      // 日粒度数据用 MM-DD 标签；30 天窗口靠 hideOverlap 自动跳标，不叠字
      data: points.map((p) => p.date.slice(5)),
      axisTick: { show: false },
      axisLine: { lineStyle: { color: "rgba(128,128,128,0.35)" } },
      // showMaxLabel 强制显示最后一个日期：类目轴 boundaryGap:false 时，
      // 末标签容易被判为「放不下」而省略，看起来像数据少了一天
      axisLabel: { hideOverlap: true, showMaxLabel: true, margin: 10 },
    },
    yAxis: {
      type: "value",
      scale: true,
      splitNumber: 4,
      axisLabel: { formatter: (v) => Number(v).toFixed(2) },
      // 半透明中性网格线：亮底暗底都能看见，又不抢折线
      splitLine: {
        lineStyle: { color: "rgba(128,128,128,0.15)", type: "dashed" },
      },
    },
    series: [
      {
        name: "汇率",
        type: "line",
        smooth: 0.32,
        symbol: "circle",
        showSymbol: true,
        data: rates.map((rate, idx) =>
          idx === rates.length - 1
            ? {
                value: rate,
                symbolSize: 11,
                // 荧光绿末点 + 深墨描边：绿块上永远深字（对比度铁律）
                itemStyle: {
                  color: "#b4ff39",
                  borderColor: "#10160a",
                  borderWidth: 2,
                },
                label: {
                  show: true,
                  position: "top",
                  distance: 10,
                  // 整张标签左移一个身位：右边缘不再越过画布右边界，
                  // 同时视觉上仍是「挂在末点左上方」，和参考图一致
                  offset: [-20, 0],
                  formatter: Number(rate).toFixed(2),
                  color: "#000000",
                  backgroundColor: "#b4ff39",
                  padding: [5, 9],
                  borderRadius: 6,
                  fontWeight: 700,
                },
              }
            : { value: rate, symbolSize: 0 }
        ),
        lineStyle: { color: "#409eff", width: 2.5 },
        itemStyle: { color: "#409eff" },
        emphasis: { focus: "series" },
      },
    ],
  };
});
</script>

<style lang="scss" scoped>
.dashboard {
  // ⚠️ 2026-11-22 晚：外框 10px 已提升为 card-shell.scss :root 的全站默认值，
  // 首页不再需要专属的 margin 特例（三条 :has 规则已删）。这里仍保持 padding:0：
  // 首页外层大卡透明、卡片直接坐在 10px 净距上，若再垫 24px 就会和外层
  // main-content/main-wrapper 的 12px 累加成 56~64px 的大灰带。
  // 卡片之间的 16px gap 不受影响，仍由各 grid 的 gap 控制。
  padding: 0;
  min-height: 100%;
  box-sizing: border-box;
  // 只做一次入场淡入，不堆叠花哨动画
  animation: dash-in 0.4s ease both;
}

// ---- 第一层：KPI 卡 ----
.kpi-grid {
  display: grid;
  // 由 4 列改 5 列：单卡更窄、信息更聚拢，避免「大卡装少量字」的空旷感
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 16px;
  margin-bottom: 16px;
}

// 卡片现在自己就是独立一层：外层固定大卡已被 card-shell.scss 的 :has(.dashboard)
// 抹成透明，所以这里要用与侧栏卡/顶栏卡完全相同的「独立白卡」皮肤——
// 圆角 16px、卡片面色、发丝线，直接坐在灰画布上，而不是嵌套在另一张卡里。
// 背景从 --el-fill-color-lighter（那是「卡中卡」的浅灰）换成 --cy-card-surface。
.kpi-card {
  padding: 20px;
  border: 1px solid var(--cy-card-line);
  border-radius: var(--cy-card-radius);
  background-color: var(--cy-card-surface);
  transition: border-color 0.16s ease;

  &:hover {
    border-color: var(--el-border-color);
  }
}

// 第一行「图标 + 名称」：图标用中性浅底方块，不上品牌色——
// 品牌荧光绿留在第二行的点睛数字上，一屏只亮一处。
.kpi-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 16px;
}

.kpi-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  flex: 0 0 32px;
  border-radius: 8px;
  background-color: var(--el-fill-color-light);
  color: var(--el-text-color-secondary);
  font-size: 17px;
}

.kpi-label {
  font-size: 15px;
  color: var(--el-text-color-secondary);
}

// 第二行「数字 + 变化率」：数字与胶囊同一基线，胶囊贴右不挤压数字宽度。
.kpi-main {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  min-height: 40px;
}

// CountUp 的根就是 .kpi-figure；prefix/suffix 在组件内部是独立 slot，
// 这里统一字号，再单独把 $ 前缀设为数字同号、单位后缀降一级。
// ⚠️ scoped 无法直接命中组件内部的 <span>，数字本身的字重/等宽由组件
// 根节点继承下去即可；点睛块的颜色必须在 scoped 里显式重声明，
// 原因同下：.kpi-figure--accent[data-v] 特异性高于全局 .neon-block。
.kpi-figure {
  display: inline-flex;
  align-items: baseline;
  gap: 2px;
  min-width: 0;
  font-size: 33px;
  line-height: 1.2;
  font-weight: 700; // 用户要求「加黑变成粗体」：统一 700，层级仍靠字号不靠字重
  // 颜色仍走 Element 原生正文色：亮色 #303133 已接近纯黑，暗色自动翻浅色。
  // ⚠️ 不能写死 #000，否则切到暗色主题时数字会直接消失（之前踩过的对比度坑）。
  color: var(--el-text-color-primary);
  font-variant-numeric: tabular-nums; // 跳动过程中数字等宽，不左右晃
  letter-spacing: -0.01em;
}

.kpi-affix {
  flex: 0 0 auto;
  white-space: nowrap;
}

.kpi-affix--prefix {
  font-size: 0.72em; // $ 比数字小一档，避免喧宾夺主（同参考图的排版节奏）
  font-weight: 700; // 前缀跟着数字一起加粗，视觉上是同一个数
  transform: translateY(-0.15em);
}

.kpi-affix--suffix {
  font-size: 0.5em;
  font-weight: 700;
  color: var(--el-text-color-secondary);
  letter-spacing: 0;
}

// 荧光绿文字点睛（销售额、订单量）—— 2026-11-22 回退到「随主题翻转」版本。
// 【为什么改回来】曾按「恒定为 #b4ff39、不随主题变」改过一版，但实测亮色白底上
// 荧光绿当文字对比度只有约 1.21:1，字形糊成一团看不清（用户截图反馈）；
// 描边兜底也没能解决，反而让粗体数字发脏。所以退回约定的 .neon-text 语义：
// 亮色用压深绿保证可读、暗色用荧光绿本体，两套主题都达标。
// ⚠️ 必须在这里再写一遍 color：全局 .neon-text 特异性只有 (0,1,0)，
// 会被 scoped 的 .kpi-figure[data-v] (0,2,0) 压掉，不补就是普通黑字。
// --neon-ink 由 accent-theme.scss 按主题给值（亮 #3F6B00 / 暗 #B4FF39），
// 所以这里不用自己写 dark 分支，切主题会自动跟着变。
.kpi-figure--neon {
  color: var(--neon-ink);

  // 前后缀也跟着变绿，否则数字绿、$ 和「万」还是灰的，看起来像两截
  .kpi-affix--prefix,
  .kpi-affix--suffix {
    color: var(--neon-ink);
  }
}

// 点睛值：荧光绿底块。⚠️ 必须在 scoped 里显式重声明 color，
// 因为 .kpi-figure--accent[data-v-hash] 的特异性(0,2,0)高于全局 .neon-block(0,1,0)，
// 若不写，字色会被 --el-text-color-primary 覆盖 → 暗色下浅字配绿底看不清。
// 绿底配纯黑粗字（对比度铁律），前缀/后缀都要跟着变黑。
.kpi-figure--accent {
  padding: 2px 8px;
  border-radius: 8px;
  color: var(--neon-on); // #000，锁定不受主题翻转影响
  font-weight: 700;
  letter-spacing: 0;

  .kpi-affix--suffix {
    color: var(--neon-on);
    font-weight: 700;
  }
}

// 变化率胶囊：只承担「上涨/下降」这一件事的语义色，用 Element 原生
// success/danger 浅底，绝不复用品牌荧光绿——否则一屏会出现第二处亮绿。
.kpi-change {
  flex: 0 0 auto;
  padding: 3px 8px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 500;
  line-height: 1.4;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  cursor: default;
}

.kpi-change--up {
  color: var(--el-color-success);
  background-color: var(--el-color-success-light-9);
}

.kpi-change--down {
  color: var(--el-color-danger);
  background-color: var(--el-color-danger-light-9);
}

// 历史不足 2 条时无法算涨跌幅：给中性「—」，不编一个 0.0% 假装没变化
.kpi-change--flat {
  color: var(--el-text-color-placeholder);
  background-color: var(--el-fill-color-light);
}

// ---- 第二层：状态卡（宽） + 图表卡（窄） ----
.panel-grid {
  display: grid;
  // 2026-11-22 用户最新要求：宽度比 3:2，正好和上面 5 张 KPI 卡的栅格对齐
  // （5 列里左卡占 3、右卡占 2；gap 同为 16px，分界线落在第 3/4 卡之间）。
  // 用 3fr 2fr 而非 2fr minmax(340px,1fr)：后者实际约 2.5:1，不是严格 3:2。
  grid-template-columns: 3fr 2fr;
  gap: 16px;
  align-items: stretch;
}

.panel-card {
  padding: 20px;
  // 同 KPI 卡：独立一层白卡皮肤，直接浮在画布上
  border: 1px solid var(--cy-card-line);
  border-radius: var(--cy-card-radius);
  background-color: var(--cy-card-surface);
  min-width: 0; // 允许 ECharts 在窄卡内收缩，不撑破 grid
}

.panel-title {
  margin: 0;
  font-size: 15px;
  font-weight: 500;
  color: var(--el-text-color-primary);
}

.chart-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 4px;
}

.chart-head__tools {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0; // 允许 subtitle 在空间不足时先收缩，别把选择器挤换行
}

.chart-subtitle {
  font-size: 12px;
  color: var(--el-text-color-placeholder);
  white-space: nowrap;
  // 「示例数据 · 接口不可用 · 日期区间」比原来的「近 6 个月」长不少，
  // 超出就省略，卡片头高度不能被它撑变形。
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 200px;
}

// 时间范围选择器：沿用 el-select 的交互/键盘可访问性，只换胶囊皮肤。
// ⚠️ 必须用 :deep：el-select 内部结构由子组件渲染，scoped 的 data-v 打不到。
.chart-range {
  flex-shrink: 0;
  width: 122px;

  :deep(.el-select__wrapper) {
    min-height: 30px;
    padding: 0 10px;
    border-radius: 10px;
    // 用 Element 原生填充色而不是写死灰：亮/暗主题自动翻转，不另起色板
    background-color: var(--el-fill-color-light);
    box-shadow: none; // 去掉默认描边，做成纯色胶囊（同参考图）
    font-size: 12px;
    color: var(--el-text-color-regular);
  }

  :deep(.el-select__prefix) {
    color: var(--el-text-color-secondary);
    font-size: 14px;
  }

  :deep(.el-select__selected-item) {
    font-weight: 500;
  }
}

.chart-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  font-size: 13px;
  color: var(--el-text-color-placeholder);
}

// ---- 货件运输状态进度条 ----
.shipment-list {
  display: flex;
  flex-direction: column;
  gap: 20px;
  margin-top: 24px;
}

.shipment-meta {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin-bottom: 8px;
}

.shipment-label {
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.shipment-value {
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-primary);
  font-variant-numeric: tabular-nums;
}

.shipment-track {
  height: 8px;
  border-radius: 4px;
  background-color: var(--el-fill-color);
  overflow: hidden;
}

.shipment-fill {
  height: 100%;
  border-radius: 4px;
  transition: width 0.5s ease;
}

// 三档降饱和蓝：数据表达用蓝色阶，不引入品牌荧光绿，也不做彩虹条
.shipment-fill--strong {
  background-color: #409eff;
}
.shipment-fill--medium {
  background-color: rgba(64, 158, 255, 0.5);
}
.shipment-fill--light {
  background-color: rgba(64, 158, 255, 0.26);
}

// ---- 汇率折线图容器 ----
.chart-box {
  height: 232px;
  width: 100%;
  margin-top: 8px;
}

@keyframes dash-in {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

// ---- 响应式：窄屏堆叠 ----
// 5 卡比原来 4 卡更容易挤，分三档收敛：5 → 3 → 2，保证每张卡数字不折行
@media (max-width: 1280px) {
  .kpi-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  // 右卡变窄后「标题 + 日期区间 + 选择器」会挤，先收掉说明小字，
  // 保证时间范围选择器始终可点（它是这一版新增的核心交互）
  .chart-subtitle {
    display: none;
  }
}
@media (max-width: 900px) {
  .kpi-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .panel-grid {
    grid-template-columns: 1fr;
  }
}

@media (prefers-reduced-motion: reduce) {
  .dashboard {
    animation: none;
  }
  .shipment-fill,
  .kpi-card {
    transition: none;
  }
}
</style>

<!-- 下拉菜单被 Element Plus teleport 到 <body>，scoped 的 data-v 属性打不到它，
     这段必须放在非 scoped 的 style 块里。用 popper-class 精确限定作用域，
     不会影响产品表单、菜单管理等页面里其它 el-select 的下拉样式。 -->
<style lang="scss">
.cy-range-popper.el-popper {
  padding: 6px;
  border-radius: 12px;

  .el-select-dropdown__item {
    height: 34px;
    line-height: 34px;
    padding: 0 12px;
    border-radius: 8px;
    font-size: 13px;
  }

  .el-select-dropdown__item.is-selected {
    font-weight: 600;
    // 参考图里选中项有一层浅灰圆角底；用 Element 原生填充色，亮暗自动翻转
    background-color: var(--el-fill-color-light);
  }
}
</style>
