<template>
  <div class="profit-calculator" v-loading="prefillLoading">
    <!-- 页面标识（2026-11-22 用户要求「给利润测算页面添加一个合适的 logo」）。
         本页原先没有任何页面级标识，直接从「关联产品」卡片开始，和「录入产品
         信息」页的标题栏不在一个层级。这里补一个与侧栏品牌方块同语言的 mark：
         荧光绿底 + 纯黑线性图形，读 --neon / --neon-on（这两个 token 在
         accent-theme.scss 的 :root 唯一定义、html.dark 不覆盖 → 亮暗恒定），
         不新造色板、不碰全局主色。图形是「上升折线 + 箭头 + 基线」，表达利润
         测算的结果导向；用 CSS mask + SVG data-uri 而不是新增 iconfont 字符
         （项目 iconfont 只有 8 个原生图标），颜色才能跟随 --neon-on。
         mark 纯装饰 → aria-hidden；页面语义交给 h2 标题。 -->
    <header class="page-brand">
      <span class="page-brand__mark" aria-hidden="true"></span>
      <div class="page-brand__text">
        <h2 class="page-brand__title">利润测算「单个订单」</h2>
        <p class="page-brand__sub">
          按单品核算总成本、利润与利润率，结果可保存为方案
        </p>
      </div>
      <!--
        2026-11-23：两个全局操作从「关联产品」条上移到页面标题行右侧。
        标题行右侧原本是一整片空白，正好放下；与 h2 同一水平线靠
        align-items:center，靠右由 .page-brand__actions 的 margin-left:auto 承担。
        ⚠️ 只搬 DOM 位置：@click 绑定的 handleReset / handleClear、按钮文案、
           type="primary" 全部原样保留，功能零改动。
      -->
      <div class="page-brand__actions">
        <el-button @click="handleGoRecords">测算记录</el-button>
        <el-button type="primary" @click="handleReset"
          >重置为示例数据</el-button
        >
        <el-button @click="handleClear" type="info" plain>清空重算</el-button>
      </div>
    </header>

    <!-- 顶部：关联产品（可选）——选中后自动带出产品已有信息，不选则纯手动测算 -->
    <el-row :gutter="16">
      <el-col :span="24">
        <el-card shadow="never" class="block-card">
          <template #header>
            <div class="card-header">
              <span class="card-index">01</span>
              <h3 class="card-title">关联产品</h3>
            </div>
          </template>
          <div class="product-bar">
            <el-select
              v-model="selectedProductId"
              filterable
              remote
              clearable
              placeholder="输入产品编号 / 中文名搜索，选中后自动带出；不选则手动填写"
              :remote-method="searchProducts"
              :loading="optionsLoading"
              class="product-bar__select"
              @change="handleProductChange"
            >
              <el-option
                v-for="i in productOptions"
                :key="i.value"
                :label="i.label"
                :value="i.value"
              />
            </el-select>
            <el-select
              v-if="selectedProductId"
              v-model="selectedBatchId"
              placeholder="选择补货批次"
              :loading="batchOptionsLoading"
              style="width: 220px"
              @change="handleBatchChange"
            >
              <el-option
                v-for="b in batchOptions"
                :key="b.id"
                :label="b.label"
                :value="b.id"
              />
            </el-select>
            <span class="product-bar__mode">
              {{
                selectedProductId
                  ? "已关联产品批次：保存时同步更新该批次的 FBA 费用"
                  : "手动测算：保存只记方案，不关联任何产品"
              }}
            </span>
            <!--
              2026-11-22 新增「商品数量」：它是「本次测算的单个订单里该商品有几件」，
              与「头程费用 (单件产品)」相乘得到「头程总费用 (单个订单)」，
              这一项才进入产品总成本（2026-11-23 用户确认的口径修正）。
              ⚠️ 它不属于产品固有属性，切换关联产品时 prefill 不会覆盖，
                 用户刚填的件数要保留。
              2026-11-23：按钮组已上移到标题行，本项靠自己的 margin-left:auto
                 独占本行最右 —— 即「商品数量靠右对齐」，全条只留这一个 auto。
            -->
            <div class="product-bar__qty">
              <span class="product-bar__qty-label">商品数量</span>
              <el-input
                v-model.number="form.orderQuantity"
                type="number"
                min="1"
                class="product-bar__qty-input"
              >
                <template #append>件</template>
              </el-input>
            </div>
            <!--
              2026-11-23：两个全局按钮已上移到 .page-brand 标题行右侧，本条不再放。
              商品数量因此成为这一行最后一个元素，靠它自己的 margin-left:auto
              独占右侧 —— 即「商品数量靠右对齐」，无需再加第二个 auto。
            -->
          </div>
        </el-card>
      </el-col>
    </el-row>

    <!-- 顶部：产品尺寸（全局唯一尺寸入口） -->
    <el-row :gutter="16">
      <el-col :span="24">
        <el-card shadow="never" class="block-card">
          <template #header>
            <div class="card-header">
              <span class="card-index">02</span>
              <h3 class="card-title">产品尺寸</h3>
              <span class="card-sub"
                >全局唯一尺寸入口，下方 cm / inch 由此处自动换算</span
              >
            </div>
          </template>
          <el-form label-position="top">
            <el-row :gutter="16">
              <el-col :xs="24" :sm="12" :md="6">
                <el-form-item label="单位">
                  <el-radio-group v-model="form.sizeUnit">
                    <el-radio-button value="cm">厘米/cm</el-radio-button>
                    <el-radio-button value="inch">英寸/inch</el-radio-button>
                  </el-radio-group>
                </el-form-item>
              </el-col>
              <el-col :xs="8" :sm="4" :md="6">
                <el-form-item :label="`最长边 (${unitLabel})`">
                  <el-input-number
                    v-model="form.length"
                    :min="0"
                    :precision="2"
                    :step="0.5"
                    controls-position="right"
                    class="full"
                  />
                </el-form-item>
              </el-col>
              <el-col :xs="8" :sm="4" :md="6">
                <el-form-item :label="`次长边 (${unitLabel})`">
                  <el-input-number
                    v-model="form.width"
                    :min="0"
                    :precision="2"
                    :step="0.5"
                    controls-position="right"
                    class="full"
                  />
                </el-form-item>
              </el-col>
              <el-col :xs="8" :sm="4" :md="6">
                <el-form-item :label="`最短边 (${unitLabel})`">
                  <el-input-number
                    v-model="form.height"
                    :min="0"
                    :precision="2"
                    :step="0.5"
                    controls-position="right"
                    class="full"
                  />
                </el-form-item>
              </el-col>
            </el-row>
          </el-form>
        </el-card>
      </el-col>
    </el-row>

    <!-- 费用区（2026-11-22 晚用户第二次调整）：左列「头程运费计算 + 产品成本计算」
         上下叠放，右列「FBA费用计算」单独一张，两列底边对齐；
         「产品利润计算」通宽平铺在最下面。
         ⚠️ 刻意不用 el-row / el-col：项目已知 768~992px 之间 :xs/:md 都不命中会塌宽，
            改用纯 CSS Grid + 一条媒体查询降单列，断点只有一处、所有窄屏都覆盖。
         ⚠️ 6 张卡仍然是同一份 form / 同一条 computed(() => calculate(form.value))，
            搬的只是 DOM 位置，任何字段、v-model、计算口径都没动。 -->
    <div class="fee-grid">
      <div class="fee-grid__stack">
        <el-card shadow="never" class="block-card">
          <template #header>
            <div class="card-header">
              <span class="card-index">03</span>
              <h3 class="card-title">头程运费计算</h3>
              <span class="card-sub"
                >单件头程 × 商品数量 = 整单头程（进总成本）</span
              >
            </div>
          </template>
          <el-form label-position="top">
            <el-row :gutter="16">
              <el-col :span="8"
                ><div class="calc-cell small">
                  <span class="calc-label">最长边 / cm</span
                  ><span class="calc-value">{{ result.sizeCm.l }}</span>
                </div></el-col
              >
              <el-col :span="8"
                ><div class="calc-cell small">
                  <span class="calc-label">次长边 / cm</span
                  ><span class="calc-value">{{ result.sizeCm.w }}</span>
                </div></el-col
              >
              <el-col :span="8"
                ><div class="calc-cell small">
                  <span class="calc-label">最短边 / cm</span
                  ><span class="calc-value">{{ result.sizeCm.h }}</span>
                </div></el-col
              >
            </el-row>
            <el-row :gutter="12" class="weight-row">
              <!-- 手填项在前，计算结果紧随其后。
                   ⚠️ 这一行三列内容不等高：中间「抛货体积重」有两行数值最高，
                      左右是单行的输入框 / 下拉。weight-row 的样式让左右数据框沉底，
                      三者下边缘与中间格齐平（详见 <style> 中的说明）。 -->
              <el-col :xs="24" :sm="8" :md="8">
                <el-form-item label="产品重量 /kg">
                  <el-input
                    v-model.number="form.weightKg"
                    type="number"
                    min="0"
                  >
                    <template #append>kg</template>
                  </el-input>
                </el-form-item>
              </el-col>
              <el-col :xs="24" :sm="8" :md="8">
                <div class="calc-cell dual">
                  <span class="calc-label">抛货体积重</span>
                  <div class="dual-row">
                    <span class="dual-key">公制</span>
                    <span class="calc-value"
                      >{{ num(result.volWeightKg, 4) }} kg</span
                    >
                  </div>
                  <div class="dual-row">
                    <span class="dual-key">英制</span>
                    <span class="calc-value">{{
                      lbOzText(result.volWeightLb)
                    }}</span>
                  </div>
                </div>
              </el-col>
              <el-col :xs="24" :sm="8" :md="8">
                <el-form-item label="材积比 (抛货)">
                  <el-select v-model="form.volumeDivisor" class="full">
                    <el-option
                      v-for="d in volumeDivisorOptions"
                      :key="d"
                      :label="d"
                      :value="d"
                    />
                  </el-select>
                </el-form-item>
              </el-col>
            </el-row>
            <!-- 配送方式 + 头程方式：选项与录入产品同一份，杜绝两边漂移 -->
            <el-row :gutter="12">
              <el-col :xs="24" :sm="12" :md="12">
                <el-form-item label="配送方式">
                  <el-select v-model="form.shippingMethod" class="full">
                    <el-option
                      v-for="item in SHIPPING_METHOD_OPTIONS"
                      :key="item.code"
                      :label="item.name"
                      :value="item.code"
                    />
                  </el-select>
                  <div class="calc-hint" v-if="currentShippingMethod?.remark">
                    {{ currentShippingMethod.remark }}
                  </div>
                </el-form-item>
              </el-col>
              <el-col :xs="24" :sm="12" :md="12">
                <el-form-item label="头程方式">
                  <el-select
                    v-model="form.firstLegMethodCode"
                    clearable
                    placeholder="选择后带出材积比与默认单价"
                    class="full"
                    @change="handleFirstLegMethodChange"
                  >
                    <el-option
                      v-for="item in FIRST_LEG_METHOD_OPTIONS"
                      :key="item.code"
                      :label="item.name"
                      :value="item.code"
                    />
                  </el-select>
                  <div class="calc-hint" v-if="currentFirstLegMethod?.remark">
                    {{ currentFirstLegMethod.remark }}
                  </div>
                </el-form-item>
              </el-col>
            </el-row>
            <!-- 2026-11-22 头程口径重构：两种配送方式统一只保留「头程费用 (单件产品)」
                 这一个数据。原来 SEND 的「当前产品配送费($) + 商品总数量(当前产品)」
                 与自选承运人的「运费单价(元/kg)」全部去掉 —— 单件头程不再由
                 重量 / 单价 / 件数二次推算，直接取这里填的值。
                 数据两种来源：① 关联产品 → 后端 prefill 用产品档案的
                 「当前产品总运费 ÷ 商品总数量」算好带入（SEND 的美元已按汇率折
                 人民币，所以本框单位恒为 ￥/件；缺任一项则自动填 0）；
                 ② 未关联产品 → 用户手动填写。框始终可编辑，方便覆盖自动带出值。
                 ⚠️ 2026-11-23 口径修正：本框只是单件头程的「来源」，不是最终进
                 总成本的量；进总成本的是下方结果「头程总费用 (单个订单)」
                 = 商品数量 × 本框。名字跟着口径互换，避免「总费用」挂在单件上误导。 -->
            <el-row :gutter="12">
              <el-col :xs="24" :sm="12" :md="12">
                <el-form-item label="物流商">
                  <el-input
                    v-model="form.logisticsProvider"
                    placeholder="如：云途 / 燕文"
                  />
                </el-form-item>
              </el-col>
              <el-col :xs="24" :sm="12" :md="12">
                <el-form-item label="头程费用 (单件产品)">
                  <el-input
                    v-model.number="form.firstLegUnitCostCny"
                    type="number"
                    min="0"
                  >
                    <template #append>￥/件</template>
                  </el-input>
                  <div class="calc-hint">{{ firstLegUnitCostHint }}</div>
                </el-form-item>
              </el-col>
            </el-row>
            <el-row :gutter="12">
              <el-col :span="12">
                <div class="calc-cell is-result">
                  <span class="calc-label">头程总费用 (单个订单)</span>
                  <span class="calc-value strong">{{
                    money(result.firstLegOrderCostCny)
                  }}</span>
                  <span class="calc-hint"
                    >商品数量 {{ result.orderQuantity ?? 1 }} 件 × 头程费用
                    (单件产品)
                    {{
                      money(result.firstLegCostCny)
                    }}；此项进入产品总成本</span
                  >
                </div>
              </el-col>
            </el-row>
          </el-form>
        </el-card>

        <el-card shadow="never" class="block-card cost-card">
          <template #header>
            <div class="card-header">
              <span class="card-index">04</span>
              <h3 class="card-title">产品成本计算</h3>
              <span class="card-sub">人民币成本与按售价计提的费用</span>
            </div>
          </template>
          <el-form label-position="top">
            <!-- 第一层（2 列）：人民币单件固定成本，均乘以顶部商品数量进入总成本与垫资成本 -->
            <el-row :gutter="16">
              <el-col :xs="24" :sm="12" :md="12">
                <el-form-item label="采购/生产成本 (含运费)">
                  <el-input
                    v-model.number="form.purchaseCost"
                    type="number"
                    min="0"
                  >
                    <template #append>￥</template>
                  </el-input>
                </el-form-item>
              </el-col>
              <el-col :xs="24" :sm="12" :md="12">
                <el-form-item>
                  <template #label>
                    <div class="misc-cost-label">
                      <span>杂费 (成本)</span>
                      <el-button
                        v-if="isMiscCostOverridden"
                        link
                        type="primary"
                        size="small"
                        @click="handleRestoreMiscCost"
                      >
                        恢复产品值
                      </el-button>
                    </div>
                  </template>
                  <el-input
                    v-model.number="form.miscCostCny"
                    type="number"
                    min="0"
                  >
                    <template #append>￥</template>
                  </el-input>
                  <div class="calc-hint">{{ miscCostHint }}</div>
                </el-form-item>
              </el-col>
            </el-row>
            <!-- 第二层（3 列）：按售价计提的百分比费用，与上方人民币固定成本清晰分层 -->
            <el-row :gutter="16">
              <el-col :xs="24" :sm="8" :md="8">
                <el-form-item label="广告费用占比">
                  <el-input v-model.number="form.adRate" type="number" min="0">
                    <template #append>%</template>
                  </el-input>
                </el-form-item>
              </el-col>
              <el-col :xs="24" :sm="8" :md="8">
                <el-form-item label="VAT 费用 (仅限欧洲)">
                  <el-input v-model.number="form.vatRate" type="number" min="0">
                    <template #append>%</template>
                  </el-input>
                </el-form-item>
              </el-col>
              <el-col :xs="24" :sm="8" :md="8">
                <el-form-item label="其它杂费">
                  <el-input
                    v-model.number="form.miscRate"
                    type="number"
                    min="0"
                  >
                    <template #append>%</template>
                  </el-input>
                </el-form-item>
              </el-col>
            </el-row>
            <el-divider content-position="left">计算结果</el-divider>
            <el-row :gutter="16">
              <el-col :span="12">
                <div class="calc-cell is-result">
                  <span class="calc-label">产品总成本</span>
                  <span class="calc-value strong">{{
                    money(result.totalCostCny)
                  }}</span>
                  <span
                    v-if="(result.orderQuantity ?? 1) > 1"
                    class="calc-hint"
                  >
                    采购 / 杂费 / 头程已按 {{ result.orderQuantity }} 件核算
                  </span>
                </div>
              </el-col>
              <el-col :span="12">
                <div class="calc-cell is-result">
                  <span class="calc-label">实际垫资成本</span>
                  <span class="calc-value">{{
                    money(result.advanceCostCny)
                  }}</span>
                  <span
                    v-if="(result.orderQuantity ?? 1) > 1"
                    class="calc-hint"
                  >
                    含 {{ result.orderQuantity }} 件采购 + 杂费 + 头程 + 佣金
                  </span>
                </div>
              </el-col>
            </el-row>
          </el-form>
        </el-card>
      </div>
      <div class="fee-grid__side">
        <el-card shadow="never" class="block-card">
          <template #header>
            <div class="card-header">
              <span class="card-index">05</span>
              <h3 class="card-title">FBA费用计算</h3>
              <span class="card-sub"
                >费率随尺寸分段与售价区间浮动，已含燃油附加</span
              >
            </div>
          </template>
          <el-form label-position="top">
            <el-row :gutter="16">
              <el-col :span="8"
                ><div class="calc-cell small">
                  <span class="calc-label">最长边 / inch</span
                  ><span class="calc-value">{{ result.sizeInch.l }}</span>
                </div></el-col
              >
              <el-col :span="8"
                ><div class="calc-cell small">
                  <span class="calc-label">次长边 / inch</span
                  ><span class="calc-value">{{ result.sizeInch.w }}</span>
                </div></el-col
              >
              <el-col :span="8"
                ><div class="calc-cell small">
                  <span class="calc-label">最短边 / inch</span
                  ><span class="calc-value">{{ result.sizeInch.h }}</span>
                </div></el-col
              >
            </el-row>
            <el-row :gutter="16">
              <!-- 2026-11-22：左「产品重量 /磅」只有一行、右「计费重」有三行，
                   两格原本顶对齐、左边下方留一大块空白。给这两列加
                   fba-weight-cell，样式里让 calc-cell 撑满列高 → 底边齐平。 -->
              <el-col :span="12" class="fba-weight-cell">
                <div class="calc-cell">
                  <span class="calc-label">产品重量 /磅</span>
                  <span class="calc-value"
                    >{{ num(result.weightLb, 4) }} lb</span
                  >
                </div>
              </el-col>
              <el-col :span="12" class="fba-weight-cell">
                <div class="calc-cell is-bill-weight">
                  <span class="calc-label">计费重 (实重/体积重取大)</span>
                  <div class="bill-weight-main">
                    <span class="calc-value strong"
                      >{{ num(result.billWeightLb, 4) }} lb</span
                    >
                    <el-tag size="small" :type="billWeightTagType" effect="dark"
                      >按{{ billWeightBasisText }}计费</el-tag
                    >
                  </div>
                  <span class="bill-weight-hint">{{ billWeightHint }}</span>
                </div>
              </el-col>
              <el-col :span="12">
                <div class="calc-cell">
                  <span class="calc-label">尺寸分段</span>
                  <el-tag :type="sizeTierTagType" size="small">{{
                    result.sizeTierLabel
                  }}</el-tag>
                </div>
              </el-col>
              <el-col :span="12">
                <div class="calc-cell">
                  <span class="calc-label">售价区间</span>
                  <span class="calc-value">{{ result.priceBandLabel }}</span>
                </div>
              </el-col>
              <el-col :span="12">
                <div class="calc-cell is-result">
                  <span class="calc-label">尾程配送费</span>
                  <span class="calc-value strong">{{
                    usd(result.fbaFeeUsd)
                  }}</span>
                </div>
              </el-col>
              <el-col :span="12">
                <el-form-item label="合仓费">
                  <el-input
                    v-model.number="form.storageFeeUsd"
                    type="number"
                    min="0"
                  >
                    <template #append>$</template>
                  </el-input>
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="入库配置费">
                  <el-input
                    v-model.number="form.inboundConfigFeeUsd"
                    type="number"
                    min="0"
                  >
                    <template #append>$</template>
                  </el-input>
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="月度仓储费">
                  <el-input
                    v-model.number="form.monthlyStorageUsd"
                    type="number"
                    min="0"
                  >
                    <template #append>$</template>
                  </el-input>
                </el-form-item>
              </el-col>
            </el-row>

            <el-divider content-position="left">佣金与退货</el-divider>
            <el-row :gutter="16">
              <el-col :span="12">
                <el-form-item label="类目 (销售佣金)">
                  <el-select
                    v-model="form.commissionCategory"
                    filterable
                    placeholder="请选择类目"
                    class="full"
                  >
                    <el-option
                      v-for="i in commissionCategories"
                      :key="i.name"
                      :label="i.name"
                      :value="i.name"
                    >
                      <span>{{ i.name }}</span>
                      <span class="opt-hint">{{ categoryRateText(i) }}</span>
                    </el-option>
                  </el-select>
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <div class="calc-cell">
                  <span class="calc-label">佣金 (金额 / 费率)</span>
                  <span class="calc-value">
                    {{ usd(result.commissionAmountUsd) }}
                    <span class="unit-inline"
                      >/ {{ percent(result.commissionRate) }}</span
                    >
                  </span>
                </div>
              </el-col>
              <el-col :span="12">
                <el-form-item label="退货率">
                  <el-input
                    v-model.number="form.returnRate"
                    type="number"
                    min="0"
                  >
                    <template #append>%</template>
                  </el-input>
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="尾程退货费">
                  <!-- 自动带出只负责「填值」，框保持可编辑：不加 disabled、不加 readonly。
                       用户输入会打上 manual 标记，之后只要计费重/尺寸档不变就不会被带出值冲掉 -->
                  <el-input
                    v-model.number="form.returnFeeUsd"
                    type="number"
                    min="0"
                    @input="markReturnFeeManual"
                  >
                    <template #append>$</template>
                  </el-input>
                  <div class="calc-hint">{{ returnFeeHint }}</div>
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="类目 (退货阈值)">
                  <el-select
                    v-model="form.returnCategory"
                    filterable
                    placeholder="请选择类目"
                    class="full"
                  >
                    <el-option
                      v-for="i in returnThresholds"
                      :key="i.name"
                      :label="i.name"
                      :value="i.name"
                    >
                      <span>{{ i.name }}</span>
                      <span class="opt-hint">{{ percent(i.threshold) }}</span>
                    </el-option>
                  </el-select>
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <div class="calc-cell">
                  <span class="calc-label">类目退货阈值</span>
                  <span class="calc-value">{{
                    percent(result.returnThreshold)
                  }}</span>
                </div>
              </el-col>
              <el-col :span="12">
                <div class="calc-cell">
                  <span class="calc-label">退货阈值差</span>
                  <span class="calc-value">{{
                    percent(result.thresholdDiff)
                  }}</span>
                </div>
              </el-col>
              <el-col :span="12">
                <div class="calc-cell is-result">
                  <span class="calc-label">平均退货费用</span>
                  <span class="calc-value">{{
                    money(result.returnCostCny)
                  }}</span>
                </div>
              </el-col>
              <el-col :span="24">
                <div class="calc-cell is-result">
                  <span class="calc-label">FBA 费用 (总)</span>
                  <span class="calc-value strong">{{
                    money(result.fbaTotalCny)
                  }}</span>
                </div>
              </el-col>
            </el-row>
          </el-form>
        </el-card>
      </div>
    </div>

    <!-- 「产品利润计算」单独通宽平铺在费用区下边 -->
    <div class="fee-grid__full">
      <el-card shadow="never" class="block-card">
        <template #header>
          <div class="card-header">
            <span class="card-index">06</span>
            <h3 class="card-title">产品利润计算</h3>
            <span class="card-sub">最终产出</span>
          </div>
        </template>
        <el-form label-position="top">
          <!-- 2026-11-23：售价 / 汇率 / 目标利润率 / 最低销售佣金 四项同一行，
               最低销售佣金在最右。每列 :span=6（6×4=24 正好一行）；
               ⚠️ 仍用固定 :span 而非 :xs/:md，避开项目 768~992px 断点空档塌宽坑。
               gutter 16→24、输入框由 .profit-inputs 的 max-width 缩短，
               相邻框之间才留出足够空白（详见 <style>）。
               ⚠️ 只改栅格与宽度：v-model、文案、append「获取最新汇率」按钮一个没动。 -->
          <el-row :gutter="24" class="profit-inputs">
            <el-col :span="6">
              <el-form-item label="售价">
                <el-input
                  v-model.number="form.salePriceUsd"
                  type="number"
                  min="0"
                >
                  <template #append>$</template>
                </el-input>
              </el-form-item>
            </el-col>
            <el-col :span="6" class="profit-inputs__rate">
              <el-form-item label="汇率 (USD → CNY)">
                <!-- 进页面自动带出全局参数「最新汇率」，但框保持可编辑：
                       不加 disabled / readonly，用户手改后按手改值算（需求明确要求）。 -->
                <el-input
                  v-model.number="form.exchangeRate"
                  type="number"
                  min="0"
                  step="0.01"
                  @input="markExchangeRateManual"
                >
                  <template #append>
                    <el-button
                      :loading="exchangeRateSyncing"
                      @click="handleRefreshExchangeRate"
                    >
                      获取最新汇率
                    </el-button>
                  </template>
                </el-input>
                <div class="calc-hint">{{ exchangeRateHint }}</div>
              </el-form-item>
            </el-col>
            <el-col :span="6">
              <el-form-item label="目标利润率 (仅用于提示)">
                <el-input
                  v-model.number="form.targetMargin"
                  type="number"
                  min="0"
                >
                  <template #append>%</template>
                </el-input>
              </el-form-item>
            </el-col>
            <el-col :span="6">
              <el-form-item label="最低销售佣金 (原表未启用)">
                <el-switch
                  v-model="form.useMinCommission"
                  inline-prompt
                  active-text="启用"
                  inactive-text="停用"
                />
              </el-form-item>
            </el-col>
          </el-row>

          <el-divider content-position="left">计算结果</el-divider>
          <!-- 2026-11-23：利润与利润率从「上下两个独立绿框」改成
               「同一个框内左右两半」，左利润、右利润率。
               左列仍是售价总收入 / 产品总成本上下两格，两列 stretch 等高。
               ⚠️ 只改容器结构：数值、标签文案、状态色、达标 tag、
                  money()/percent() 取值全部沿用原来，计算口径零改动。 -->
          <div class="profit-result">
            <div class="profit-result__left">
              <div class="calc-cell is-result profit-result__tile">
                <span class="calc-label">售价总收入 (售价折人民币)</span>
                <span class="calc-value">{{ money(result.revenueCny) }}</span>
              </div>
              <div class="calc-cell is-result profit-result__tile">
                <span class="calc-label">产品总成本</span>
                <span class="calc-value">{{ money(result.totalCostCny) }}</span>
              </div>
            </div>
            <div class="result-main" :class="`is-${result.marginStatus}`">
              <div class="result-item">
                <span class="result-label">利润</span>
                <div class="result-item__main">
                  <span class="result-value">{{
                    money(result.profitCny)
                  }}</span>
                </div>
              </div>
              <div class="result-item">
                <span class="result-label">利润率</span>
                <div class="result-item__main">
                  <span class="result-value">{{
                    percent(result.marginRate)
                  }}</span>
                  <el-tag
                    class="result-tag"
                    :type="marginTagType"
                    size="small"
                    effect="dark"
                    >{{ marginStatusText }}</el-tag
                  >
                </div>
              </div>
            </div>
          </div>
        </el-form>
      </el-card>
    </div>

    <!-- 计算过程明细 -->
    <el-row :gutter="16">
      <el-col :span="24">
        <el-card shadow="never" class="block-card">
          <template #header>
            <div class="card-header">
              <h3 class="card-title">计算过程明细</h3>
              <span class="card-sub"
                >按计算顺序列出全部中间结果，便于逐项核对</span
              >
            </div>
          </template>
          <el-table :data="detailRows" size="small" border stripe>
            <el-table-column type="index" label="#" width="56" align="center" />
            <el-table-column prop="name" label="项目" min-width="180" />
            <el-table-column prop="value" label="数值" min-width="200" />
            <el-table-column prop="desc" label="说明" min-width="280" />
          </el-table>
        </el-card>
      </el-col>
    </el-row>

    <!-- 口径说明 -->
    <el-row :gutter="16">
      <el-col :span="24">
        <el-collapse>
          <el-collapse-item title="计算口径与已知说明（点击展开）" name="note">
            <ul class="note-list">
              <li>
                原表 <code>平均退货费用</code> 与
                <code>FBA 费用（总）</code> 两项的标签写的是
                <code>/$</code>，但公式已乘汇率，实际单位是
                <b>￥</b>，本页已纠正。
              </li>
              <li>
                佣金类目与退货阈值类目是两套独立字典（与亚马逊官方一致），需分别选择，命名不完全对应，请留意。
              </li>
              <li>
                分档类目已按官方原文区分两种口径：「……的<b>商品</b>」为全额跳档，「……的<b>部分</b>」为分段累进，系统会依据售价自动判定。
              </li>
              <li>
                尺寸分段判定沿用原表逻辑：只看实重，未与体积重取大；大件分支固定取「小号大件」费率。
              </li>
              <li>
                3~20 磅阶梯原表以字符串
                <code>"6.69 + 0.08"</code>
                存储，这里已拆成数值，避免文本解析风险。
              </li>
              <li>
                最低销售佣金已在字典中，原表未实现；可通过上方开关启用测试。
              </li>
            </ul>
          </el-collapse-item>
        </el-collapse>
      </el-col>
    </el-row>

    <!-- 底部只留「方案名称 + 保存测算」：重置 / 清空已移到顶部关联产品条最右侧 -->
    <el-row :gutter="16">
      <el-col :span="24" class="footer-bar">
        <span class="footer-bar__label">
          <span class="footer-bar__required">*</span>方案名称
        </span>
        <el-input
          ref="planNameInputRef"
          v-model="planName"
          maxlength="128"
          placeholder="请输入方案名称（必填），关联产品时自动生成 产品编号_日期_时间"
          class="footer-bar__name"
          clearable
          @input="handlePlanNameInput"
          @clear="handlePlanNameClear"
        />
        <el-button
          v-if="selectedProductId"
          plain
          @click="handleRegeneratePlanName"
        >
          生成默认名
        </el-button>
        <el-button type="success" :loading="saving" @click="handleSave"
          >保存测算</el-button
        >
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from "vue";
import { storeToRefs } from "pinia";
import { ElMessage } from "element-plus";
// 表单草稿放进 Pinia：切页 / 刷新都不丢，详见 stores/profitCalculator.js 顶部说明
import { useProfitCalculatorStore } from "@/stores/profitCalculator.js";
import { commissionCategories, returnThresholds, CALC_CONST } from "./dict.js";
import { calculate, createDefaultForm } from "./calc.js";
import { useCommon } from "@/hooks/useCommon.js";
// 配送方式 / 头程方式的选项直接复用录入产品那份，保证两处下拉永不漂移
import {
  SHIPPING_METHOD_OPTIONS,
  FIRST_LEG_METHOD_OPTIONS,
  firstLegMethodMap,
} from "@/views/product/options.js";
import {
  saveProfit,
  getProductOptions,
  getProductPrefill,
  getReturnFee,
  getProfitRecordDetail,
} from "@/api/profit.js";
// 关联产品时后端若仍是旧进程（返回的 DTO 缺单件头程字段），用它兜底取产品档案原始费用
import { getProductDetail, getProductBatchOptions } from "@/api/product.js";
// 汇率：当前生效值走全局参数「最新汇率」，趋势数据走 /api/dict/exchange-rate，两者别混用
import {
  getLatestExchangeRate,
  refreshExchangeRate,
} from "@/api/exchange-rate.js";
// 与「全局参数」页共用同一个时间格式化，保证两处「更新于」显示格式一致
import { formatRateTime } from "@/views/params/columns.js";

const { route, toPage, getRouteParams, removeRouteParams } = useCommon();

/* ================================================================
   草稿恢复：把表单 / 方案名 / 关联产品从 Pinia 取回来，不再用局部 ref
   ----------------------------------------------------------------
   原来 form 是 const form = ref(createDefaultForm())，组件被路由销毁后
   变量就没了，重新挂载又造一份示例数据 —— 这就是「切页回来数据没了」的根因。
   store 的生命周期跟着整个应用走，而且配了 persist（localStorage），
   所以切页、甚至刷新浏览器都能接着上一次的输入继续算。
   ================================================================ */
const draft = useProfitCalculatorStore();

// pinia-plugin-persistedstate 在 useStore() 这一刻就已同步把 localStorage 里的
// 草稿灌回 state，所以这里 form 非空 = 上一轮有没清掉的草稿。后面判断
// 「要不要跳过首次自动带出」要用它，必须在 initForm 改 state 之前先记下来。
const restoredFromDraft = !!draft.form;

// 用「默认表单打底 + 草稿值覆盖」，而不是拿草稿整个替换：
// 以后 createDefaultForm() 加了新字段，旧草稿缺的字段也能补上默认值，
// 避免 calculate() 读到 undefined 算出 NaN。store 里不 import calc.js，
// 默认示例值仍然只有这一处定义。
draft.initForm({ ...createDefaultForm(), ...(draft.form || {}) });

// storeToRefs 拿到的和原来的局部 ref 用法完全一样（都是 .value 可读写），
// 所以下面几十处 form.value.xxx / v-model 一行都不用改；写入会自动同步回
// store 并触发 persist 落盘。
const {
  form,
  planName,
  selectedProductId,
  productOptions,
  exchangeRateManual,
  returnFeeManual,
  planNameManual,
} = storeToRefs(draft);

const planNameInputRef = ref(null);

/** 按北京时间格式化默认方案名：产品编号_YYYYMMDD_HHmm */
const buildDefaultPlanName = (productNo) => {
  if (!productNo) return "";
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const y = now.getFullYear();
  const m = pad(now.getMonth() + 1);
  const d = pad(now.getDate());
  const hh = pad(now.getHours());
  const mm = pad(now.getMinutes());
  return `${productNo}_${y}${m}${d}_${hh}${mm}`;
};

/** 从下拉选项 label（「产品编号 中文名」）解析产品编号 */
const resolveSelectedProductNo = (productId) => {
  const opt = (productOptions.value || []).find(
    (o) => String(o.value) === String(productId)
  );
  if (!opt?.label) return "";
  return String(opt.label).trim().split(/\s+/)[0] || "";
};

const applyDefaultPlanNameIfNeeded = (productId, force = false) => {
  if (!productId) return;
  if (!force && planNameManual.value && planName.value?.trim()) return;
  const productNo = resolveSelectedProductNo(productId);
  if (productNo) {
    planName.value = buildDefaultPlanName(productNo);
    planNameManual.value = false;
  }
};

const handlePlanNameInput = (val) => {
  planNameManual.value = Boolean(val && val.trim());
};

const handlePlanNameClear = () => {
  planNameManual.value = false;
};

const handleRegeneratePlanName = () => {
  if (!selectedProductId.value) return;
  applyDefaultPlanNameIfNeeded(selectedProductId.value, true);
};

const handleGoRecords = () => {
  toPage("ProfitRecords");
};

const result = computed(() => calculate(form.value));

/* ================================================================
   汇率：当前生效值来自 sys_config「最新汇率」，进页面读一次 + 可手动同步
   —— 输入框不加 disabled / readonly，用户随时可手改（与尾程退货费同一套交互）
   ================================================================ */
const exchangeRateHint = ref("");
const exchangeRateSyncing = ref(false);
// exchangeRateManual 现在来自草稿 store（不再是局部 ref）：用户手改过就不再被
// 「进页面读最新汇率 / 选产品 prefill」这类自动动作覆盖，换页面回来也认得。
// 点「取最新」是明确要最新值的动作，允许覆盖，所以 handleRefresh 里会清标记。

// 草稿里留着手填汇率时先补一行说明：组件重新挂载后 hint 初始是空的，
// 而「手改过」分支不会走 applyLatestExchangeRate，不补的话汇率框下面会一片空白。
if (restoredFromDraft && exchangeRateManual.value) {
  exchangeRateHint.value = "已保留上次手填的汇率，将按此值参与计算";
}

/** 用户手改汇率时切换提示；程序化赋值不触发原生 input 事件，不会误标成手改 */
const markExchangeRateManual = () => {
  exchangeRateManual.value = true;
  exchangeRateHint.value = "已手动修改，将按此值参与计算";
};

/** 把后端返回的当前汇率写进表单，并给出数据日期、来源与修改时间，方便对账 */
const applyLatestExchangeRate = (vo) => {
  if (!vo || vo.rate == null) return;
  form.value.exchangeRate = Number(vo.rate);
  const parts = ["当前值来自全局参数「最新汇率」"];
  if (vo.rate_date) parts.push(`数据日期 ${vo.rate_date}`);
  if (vo.provider) parts.push(`来源 ${vo.provider}`);
  // 与全局参数页那一行显示的是同一个 sys_config.updated_time；
  // 进页面读一次、点「取最新」后立刻刷新，用户能确认本次动作确实生效了
  const updated = formatRateTime(vo.updated_time);
  if (updated) parts.push(`更新于 ${updated}`);
  if (vo.stale) parts.push("数据可能已过期，可点「取最新」");
  exchangeRateHint.value = parts.join(" · ");
};

/** 进页面读一次自家接口。⚠️ 不轮询、不直连境外 API —— 境外取数由后端统一做 */
const loadLatestExchangeRate = async () => {
  try {
    const vo = await getLatestExchangeRate();
    if (!exchangeRateManual.value) applyLatestExchangeRate(vo);
  } catch (e) {
    // request 拦截器已统一弹错，这里只降级成一行提示，不打断测算
    exchangeRateHint.value = "读取最新汇率失败，已沿用本地值，可手动填写";
  }
};

/** 点「取最新」：让后端重新拉一次再回填；失败保留现值，绝不阻断测算 */
const handleRefreshExchangeRate = async () => {
  exchangeRateSyncing.value = true;
  try {
    const vo = await refreshExchangeRate();
    applyLatestExchangeRate(vo);
    // 用户主动要最新值，解除手改标记，让后续 prefill 也能继续带出
    exchangeRateManual.value = false;
    ElMessage.success("已同步最新汇率");
  } catch (e) {
    exchangeRateHint.value = "同步失败，已保留当前汇率，可手动填写";
  } finally {
    exchangeRateSyncing.value = false;
  }
};

/* ================================================================
   尾程退货费自动带出：只按「实际计费重」查 dict_return_processing_fee
   —— 只填值、不锁定输入框，用户随时可手改（需求明确要求不禁用这个框）
   尺寸分段只是可选的收窄条件，不是取值的必要前提。
   ================================================================ */
const returnFeeHint = ref("");
// 请求序号：连续调整尺寸/重量时，防止先发后到的旧响应覆盖最新一次带出结果
let returnFeeSeq = 0;

// 下面这个 watch 带 { immediate: true }，组件一挂载就会查表并写回输入框。
// 恢复草稿时若直接放行，用户上一次手填的退货费会被查表值盖掉 —— 等于
// 「数据留住了、又被系统改回去」。所以只在「本次是恢复草稿 + 草稿标记了手改」
// 时跳过首次带出；这个开关是 setup 内的局部标记，用完即消费、不落盘。
// 之后用户改尺寸 / 重量让计费重变化 → key 变了 → 照常重新带出，原设计不变。
let skipFirstReturnFeeFill = restoredFromDraft && returnFeeManual.value;

/** 用户手改输入框时切换提示并打标记；程序化赋值不触发原生 input，不会误标 */
const markReturnFeeManual = () => {
  // 标记要跟着草稿一起存：下次切回来才知道「这个值是人填的，别自动覆盖」。
  // 原来的版本只改了一行提示文字，并没有真正拦住自动带出。
  returnFeeManual.value = true;
  returnFeeHint.value = "已手动修改，将按此值参与计算";
};

/* 只在「计费重 / 尺寸档」变化时重新带出，三条关键约束：
   ① watch 的 getter 必须返回字符串而不是数组 —— 数组每次都是新引用，
      会让表单里任何一次输入都误触发查表，把手改的值冲掉；
   ② key 里保留 sizeTierKey：同一个计费重在小号/大号档取不同费用，
      尺寸变了要重新查；但它是「收窄」不是「前提」，见下方 tier || undefined；
   ③ 自动带出会改 form.returnFeeUsd，但计费重与尺寸档不变，
      key 不变 → 既不递归触发，也不会覆盖用户之后的手改值。
   计费重本身由 calc.js 算出（实重与体积重取大），是唯一需要给的量。 */
watch(
  () => `${result.value.sizeTierKey}|${result.value.billWeightLb}`,
  async () => {
    // 恢复草稿且手改过：保留草稿里的退货费，跳过挂载时的第一次自动带出。
    // 放在最前面连请求都不发，避免提示刚显示又被查表结果冲掉。
    if (skipFirstReturnFeeFill) {
      skipFirstReturnFeeFill = false;
      returnFeeHint.value =
        "已保留上次手填的尾程退货费；改动尺寸或重量后会重新按计费重带出";
      return;
    }
    const seq = ++returnFeeSeq;
    const tier = result.value.sizeTierKey;
    const lb = Number(result.value.billWeightLb);
    // 只按计费重取值：tier 允许为空，后端会全表按重量匹配，不能因为缺尺寸档就拦住带出
    if (!Number.isFinite(lb) || lb < 0) {
      returnFeeHint.value = "请先填写尺寸与重量，才能按重量档自动带出";
      return;
    }
    try {
      // undefined 会被 axios 从 query 里跳过，后端 anyTier 分支纯按计费重查
      const vo = await getReturnFee(tier || undefined, lb);
      if (seq !== returnFeeSeq) return; // 已有更新的请求，丢弃这次结果
      if (vo?.matched && vo.fee_usd != null) {
        form.value.returnFeeUsd = Number(vo.fee_usd);
        // 当前值来自字典带出，不再是手填：下次恢复草稿时不必再跳过自动带出。
        returnFeeManual.value = false;
        const basis = vo.fee_type === "FORMULA" ? "按续重公式算出" : "固定档";
        // 提示里直接写命中的分组名，用户一眼能看出取的是哪一档；
        // 计费重是唯一需要用户给的量，尺寸分段由 calc.js 自动判定、不需手选
        returnFeeHint.value = `已按计费重 ${lb.toFixed(4)} lb 自动带出「${
          vo.group_name
        }」（${vo.weight_label}，${basis}），可手动修改`;
      } else {
        returnFeeHint.value = "未匹配到重量档，请手动填写";
      }
    } catch (e) {
      // request 拦截器已统一弹错，这里只降级成一行提示，不打断测算
      if (seq === returnFeeSeq)
        returnFeeHint.value = "自动带出失败，可手动填写";
    }
  },
  { immediate: true }
);

const unitLabel = computed(() =>
  form.value.sizeUnit === "cm" ? "cm" : "inch"
);

/* ================================================================
   关联产品（可选）：远程搜索 → 选中带出 → 保存时联动 product_fba_fee
   ================================================================ */
// selectedProductId / productOptions / planName 已由上方 storeToRefs 从草稿取回，
// 这里只留纯瞬时的加载与保存状态 —— 它们不该被持久化，刷新后必须重新置位。
const optionsLoading = ref(false);
const batchOptionsLoading = ref(false);
const batchOptions = ref([]);
const selectedBatchId = ref(null);
const prefillLoading = ref(false);
const saving = ref(false);

const loadBatchOptions = async (productId) => {
  if (!productId) {
    batchOptions.value = [];
    selectedBatchId.value = null;
    return [];
  }
  batchOptionsLoading.value = true;
  try {
    const list = await getProductBatchOptions(productId);
    batchOptions.value = Array.isArray(list) ? list : [];
    return batchOptions.value;
  } catch (e) {
    batchOptions.value = [];
    return [];
  } finally {
    batchOptionsLoading.value = false;
  }
};

const handleBatchChange = async (batchId) => {
  if (!selectedProductId.value || !batchId) return;
  prefillLoading.value = true;
  try {
    const data = await getProductPrefill(selectedProductId.value, batchId);
    await applyPrefill(data, selectedProductId.value);
    const hit = batchOptions.value.find((b) => String(b.id) === String(batchId));
    ElMessage.success(
      `已切换至 ${hit?.label || "所选批次"}，相关成本与包装尺寸已更新`
    );
  } catch (e) {
    /* ignore */
  } finally {
    prefillLoading.value = false;
  }
};

// 关联产品带出的杂费(成本)明细与原始合计（瞬时状态，用于输入框下展示摘要与「恢复产品值」）
const productMiscCostItems = ref([]);
const productMiscCostTotal = ref(null);

const isMiscCostOverridden = computed(() => {
  if (!selectedProductId.value || productMiscCostTotal.value === null) {
    return false;
  }
  const cur = Number(form.value.miscCostCny) || 0;
  return Math.abs(cur - Number(productMiscCostTotal.value)) > 0.001;
});

const miscCostHint = computed(() => {
  if (!selectedProductId.value) {
    return "未关联产品，请手动填写单件杂费成本（无则填 0）";
  }
  const items = productMiscCostItems.value || [];
  if (items.length === 0) {
    return isMiscCostOverridden.value
      ? "关联产品暂无杂费记录（当前为手动覆盖值）"
      : "关联产品暂无杂费记录，已自动填充 0，可手动修改";
  }
  const detailText = items
    .map((it) => `${it.name} ￥${Number(it.amount || 0).toFixed(2)}`)
    .join(" + ");
  return isMiscCostOverridden.value
    ? `已手动覆盖（产品原明细：${detailText} = ￥${Number(
        productMiscCostTotal.value || 0
      ).toFixed(2)}）`
    : `已带出：${detailText}`;
});

const handleRestoreMiscCost = () => {
  if (productMiscCostTotal.value !== null) {
    form.value.miscCostCny = Number(productMiscCostTotal.value);
  }
};

const searchProducts = async (keyword) => {
  optionsLoading.value = true;
  try {
    // 失败不额外提示：request 拦截器已统一弹错
    // 后端返回 DictOptionVO（code/name），这里映射成 el-select 需要的 value/label
    const list = await getProductOptions(keyword);
    const fetched = (list || []).map((o) => ({
      value: o.code,
      label: o.name,
    }));
    // 恢复草稿后 onMounted 会重新拉一次选项，可能把草稿里存的那条「已关联产品」
    // 冲掉；搜索关键词时它也不一定在结果里。把当前选中项补回去，el-select
    // 才不会显示成一串裸 id。只补这一条，不把旧结果混进新搜索里。
    const selected = (productOptions.value || []).find(
      (o) => String(o.value) === String(selectedProductId.value)
    );
    if (
      selected &&
      !fetched.some((o) => String(o.value) === String(selected.value))
    ) {
      fetched.unshift(selected);
    }
    productOptions.value = fetched;
  } catch (e) {
    /* ignore */
  } finally {
    optionsLoading.value = false;
  }
};

/** 选中产品：调后端加载批次并 prefill 回填（佣金类目故意不带出，每轮手选） */
const handleProductChange = async (id, preferredBatchId = null) => {
  if (!id) {
    batchOptions.value = [];
    selectedBatchId.value = null;
    productMiscCostItems.value = [];
    productMiscCostTotal.value = null;
    if (!planNameManual.value) {
      planName.value = "";
    }
    return;
  }
  applyDefaultPlanNameIfNeeded(id, false);
  prefillLoading.value = true;
  try {
    const bList = await loadBatchOptions(id);
    const targetBatchId =
      preferredBatchId ||
      (bList.length > 0 ? bList[bList.length - 1].id : null);
    selectedBatchId.value = targetBatchId ? Number(targetBatchId) : null;
    const data = await getProductPrefill(id, selectedBatchId.value);
    if (data?.batch_id) {
      selectedBatchId.value = Number(data.batch_id);
    }
    await applyPrefill(data, id);
    if (!planName.value?.trim()) {
      applyDefaultPlanNameIfNeeded(id, false);
    }
    ElMessage.success("已带出该批次产品信息，请补选佣金类目等手填项后测算");
  } catch (e) {
    /* ignore */
  } finally {
    prefillLoading.value = false;
  }
};

/** 后端 prefill（snake_case）→ 本地表单（camelCase）；null 字段不覆盖现值 */
const applyPrefill = async (data, productId) => {
  if (!data) return;
  const f = form.value;
  if (data.size_unit) f.sizeUnit = data.size_unit;
  if (data.logistics_provider != null)
    f.logisticsProvider = data.logistics_provider;
  if (data.return_category) f.returnCategory = data.return_category;
  if (data.shipping_method) f.shippingMethod = data.shipping_method;
  if (data.first_leg_method_code != null)
    f.firstLegMethodCode = data.first_leg_method_code;

  // 数值类：null / 缺省不覆盖（如「自填」头程方式不给单价，保留用户已填值）
  const numMap = [
    ["length", "length"],
    ["width", "width"],
    ["height", "height"],
    ["weight_kg", "weightKg"],
    ["purchase_cost", "purchaseCost"],
    ["misc_cost_cny", "miscCostCny"],
    ["sale_price_usd", "salePriceUsd"],
    ["first_leg_price", "firstLegPrice"],
    // exchange_rate 故意不放在 numMap 里：汇率统一由「最新汇率」管理，
    // 用户手改过就不能被选产品带出的值冲掉（见下方单独处理）
    ["volume_divisor", "volumeDivisor"],
    ["storage_fee_usd", "storageFeeUsd"],
    ["inbound_config_fee_usd", "inboundConfigFeeUsd"],
    ["monthly_storage_usd", "monthlyStorageUsd"],
    ["shipping_total_fee_usd", "shippingTotalFeeUsd"],
    ["shipping_total_fee_cny", "shippingTotalFeeCny"],
    ["total_units", "totalUnits"],
    // 2026-11-22 新口径：头程费用 (单件产品) 由后端按「产品总运费 ÷ 件数」算好带回。
    // 后端在两项缺其一时明确返回 0（不是 null），走 numMap 的通用规则就能把
    // 上一次手填的值清成 0，符合「未填则填充为 0」；不要给这个字段开特例跳过。
    ["first_leg_unit_cost_cny", "firstLegUnitCostCny"],
  ];
  numMap.forEach(([k, fk]) => {
    const v = data[k];
    if (v !== null && v !== undefined && v !== "") f[fk] = Number(v);
  });

  /* ⚠️ 兼容旧后端进程：prefill 的「头程费用(单件产品)」是 2026-11-22 晚才加的，
     JVM 不重启就不会加载新 class，返回的 DTO 里根本没有这一项。以前这里拿到
     undefined 直接跳过，输入框保持默认值 0 —— 正是「关联产品后总是 0」的原因。
     现在缺字段时用产品档案的原始费用本地复算，口径与后端 prefill 完全一致：
       AMAZON_SEND   → 配送总费用($) × 汇率 ÷ 商品总数量（美元要折成 ￥）
       SELF_CARRIER  → 配送总费用(￥) ÷ 商品总数量（本来就是人民币，不折汇率）
     两项缺任一、件数 ≤ 0 一律 0；后端明确返回 0 属于「产品确实缺数据」的
     合法结果，不会触发这里，避免把正常的 0 又算成别的值。 */
  if (
    data.first_leg_unit_cost_cny === null ||
    data.first_leg_unit_cost_cny === undefined ||
    data.first_leg_unit_cost_cny === ""
  ) {
    let src = data;
    // 旧进程的 prefill 可能既不带 ￥ 总费用、也不带配送方式，这种情况补一次
    // 产品详情拿全：SEND 产品若被误判成自选承运人，会拿空的 ￥ 列去除，结果仍是 0。
    // 新后端已带出单件字段，整个分支走不到，正常路径零额外请求。
    const needDetail =
      !!productId &&
      (data.shipping_method == null ||
        (data.shipping_method !== "AMAZON_SEND" &&
          data.shipping_total_fee_cny == null));
    if (needDetail) {
      try {
        const detail = await getProductDetail(productId);
        if (detail) src = { ...data, ...detail };
      } catch (e) {
        /* 详情失败也不阻断带出，按已有数据能算多少算多少 */
      }
    }
    const isSend = (src.shipping_method || f.shippingMethod) === "AMAZON_SEND";
    const totalFee = Number(
      isSend ? src.shipping_total_fee_usd : src.shipping_total_fee_cny
    );
    const units = Number(src.total_units);
    const rate = Number(src.exchange_rate ?? f.exchangeRate);
    const perUnit =
      totalFee > 0 && units > 0
        ? (isSend ? totalFee * rate : totalFee) / units
        : 0;
    f.firstLegUnitCostCny = Number(perUnit.toFixed(4));
  }

  // 关联产品杂费明细摘要（无杂费时归 0，避免残留上一个产品的杂费）
  productMiscCostItems.value = Array.isArray(data.misc_cost_items)
    ? data.misc_cost_items
    : [];
  const syncedMisc =
    data.misc_cost_cny !== null &&
    data.misc_cost_cny !== undefined &&
    data.misc_cost_cny !== ""
      ? Number(data.misc_cost_cny)
      : 0;
  productMiscCostTotal.value = syncedMisc;
  f.miscCostCny = syncedMisc;

  // 汇率单独处理：后端 prefill 带出的同样是全局参数「最新汇率」，
  // 但只有用户没手改过时才覆盖，避免突然抹掉用户刚填的结算汇率
  if (!exchangeRateManual.value && data.exchange_rate != null) {
    f.exchangeRate = Number(data.exchange_rate);
  }
};

/** 保存测算：事务写方案 + 结果快照；选中产品时后端同步 upsert 该产品的 FBA 费用 */
const handleSave = async () => {
  const f = form.value;
  const trimmedName = planName.value?.trim() || "";
  if (!trimmedName) {
    ElMessage.warning("请先填写方案名称再保存");
    planNameInputRef.value?.focus?.();
    return;
  }
  if (!f.salePriceUsd) {
    ElMessage.warning("请先填写售价再保存");
    return;
  }
  if (!f.commissionCategory) {
    ElMessage.warning("请先选择佣金类目再保存");
    return;
  }
  saving.value = true;
  try {
    // ⚠️ 百分制口径：ad_rate / return_rate / target_margin 直接传百分数（15 = 15%），
    //    与后端 DTO、profit_plan 存储口径一致；返回值里的比率才是小数
    const r = await saveProfit({
      product_id: selectedProductId.value || null,
      batch_id: selectedBatchId.value || null,
      plan_name: trimmedName,
      size_unit: f.sizeUnit,
      length: f.length,
      width: f.width,
      height: f.height,
      weight_kg: f.weightKg,
      purchase_cost: f.purchaseCost,
      misc_cost_cny: f.miscCostCny,
      ad_rate: f.adRate,
      vat_rate: f.vatRate,
      misc_rate: f.miscRate,
      volume_divisor: f.volumeDivisor,
      logistics_provider: f.logisticsProvider,
      first_leg_price: f.firstLegPrice,
      shipping_method: f.shippingMethod,
      first_leg_method_code: f.firstLegMethodCode || null,
      shipping_total_fee_usd: f.shippingTotalFeeUsd,
      shipping_total_fee_cny: f.shippingTotalFeeCny,
      total_units: f.totalUnits,
      // 2026-11-22 新增：头程费用 (单件产品) 与商品数量。
      // 后端 DTO 有同名字段，calculate() 优先取单件值；两者相乘得到的
      // 「头程总费用 (单个订单)」才是进总成本 / 垫资成本的量。
      first_leg_unit_cost_cny: f.firstLegUnitCostCny,
      order_quantity: f.orderQuantity,
      commission_category: f.commissionCategory,
      return_category: f.returnCategory,
      return_rate: f.returnRate,
      return_fee_usd: f.returnFeeUsd,
      storage_fee_usd: f.storageFeeUsd,
      inbound_config_fee_usd: f.inboundConfigFeeUsd,
      monthly_storage_usd: f.monthlyStorageUsd,
      sale_price_usd: f.salePriceUsd,
      exchange_rate: f.exchangeRate,
      target_margin: f.targetMargin,
      use_min_commission: f.useMinCommission,
    });
    const profit = Number(r.profit_cny).toFixed(2);
    const margin = (Number(r.margin_rate) * 100).toFixed(2);
    ElMessage.success(
      `保存成功（后端口径）：利润 ￥${profit}，利润率 ${margin}%`
    );
  } catch (e) {
    /* ignore */
  } finally {
    saving.value = false;
  }
};

/* ---------- 入口跳转：从「测算记录」一键载入历史方案复算 ---------- */
const tryEntryLoadRecord = async () => {
  const params = getRouteParams("ToolsProfitCalculator") || {};
  const loadResultId = params.loadResultId || route.query.loadResultId;
  if (!loadResultId) return false;
  if (params.loadResultId) removeRouteParams("ToolsProfitCalculator");

  prefillLoading.value = true;
  try {
    const detail = await getProfitRecordDetail(loadResultId);
    const plan = detail?.plan;
    const res = detail?.result;
    const prod = detail?.product;
    if (!plan && !res) return false;

    // 1. 回填关联产品（已删除产品不再绑定，按手动试算载入）
    if (prod && !prod.deleted) {
      selectedProductId.value = String(prod.id);
      const sku = prod.product_sku || prod.product_no || "";
      const opt = {
        value: String(prod.id),
        label: `${sku} ${prod.name_cn || ""}`.trim(),
      };
      if (
        !(productOptions.value || []).some(
          (o) => String(o.value) === String(opt.value)
        )
      ) {
        productOptions.value = [opt, ...(productOptions.value || [])];
      }
      await loadBatchOptions(prod.id);
      selectedBatchId.value = plan?.batch_id || res?.batch_id || null;
      planName.value = buildDefaultPlanName(sku);
      planNameManual.value = false;
    } else {
      selectedProductId.value = null;
      selectedBatchId.value = null;
      batchOptions.value = [];
      planName.value = "";
      planNameManual.value = false;
    }

    // 2. 回填表单参数（兼容旧记录缺 first_leg_unit_cost_cny / order_quantity）
    const numOr = (v, fallback = 0) =>
      v !== null && v !== undefined && v !== "" ? Number(v) : fallback;
    const base = createDefaultForm();
    form.value = {
      ...base,
      sizeUnit: plan?.size_unit || "cm",
      length: numOr(plan?.length, numOr(res?.size_cm_l, 0)),
      width: numOr(plan?.width, numOr(res?.size_cm_w, 0)),
      height: numOr(plan?.height, numOr(res?.size_cm_h, 0)),
      weightKg: numOr(plan?.weight_kg, 0),
      purchaseCost: numOr(plan?.purchase_cost, numOr(res?.purchase_cost, 0)),
      miscCostCny: numOr(plan?.misc_cost_cny, numOr(res?.misc_cost_cny, 0)),
      adRate: numOr(
        plan?.ad_rate,
        res?.ad_rate != null ? Number(res.ad_rate) * 100 : 0
      ),
      vatRate: numOr(
        plan?.vat_rate,
        res?.vat_rate != null ? Number(res.vat_rate) * 100 : 0
      ),
      miscRate: numOr(
        plan?.misc_rate,
        res?.misc_rate != null ? Number(res.misc_rate) * 100 : 0
      ),
      volumeDivisor: numOr(plan?.volume_divisor, CALC_CONST.volumeDivisor),
      logisticsProvider: plan?.logistics_provider || "",
      firstLegPrice: numOr(plan?.first_leg_price, 0),
      shippingMethod: plan?.shipping_method || "SELF_CARRIER",
      firstLegMethodCode: plan?.first_leg_method_code || "",
      shippingTotalFeeUsd: numOr(plan?.shipping_total_fee_usd, 0),
      totalUnits: numOr(plan?.total_units, 0),
      firstLegUnitCostCny: numOr(
        plan?.first_leg_unit_cost_cny,
        numOr(res?.first_leg_cost_cny, 0)
      ),
      orderQuantity: numOr(plan?.order_quantity, numOr(res?.order_quantity, 1)),
      commissionCategory: plan?.commission_category || "",
      returnCategory: plan?.return_category || "",
      returnRate: numOr(
        plan?.return_rate,
        res?.return_rate != null ? Number(res.return_rate) * 100 : 0
      ),
      returnFeeUsd: numOr(plan?.return_fee_usd, numOr(res?.return_fee_usd, 0)),
      storageFeeUsd: numOr(plan?.storage_fee_usd, numOr(res?.storage_fee_usd, 0)),
      inboundConfigFeeUsd: numOr(
        plan?.inbound_config_fee_usd,
        numOr(res?.inbound_config_fee_usd, 0)
      ),
      monthlyStorageUsd: numOr(
        plan?.monthly_storage_usd,
        numOr(res?.monthly_storage_usd, 0)
      ),
      salePriceUsd: numOr(plan?.sale_price_usd, numOr(res?.sale_price_usd, 0)),
      exchangeRate: numOr(
        plan?.exchange_rate,
        numOr(res?.exchange_rate, base.exchangeRate)
      ),
      targetMargin: numOr(
        plan?.target_margin,
        res?.target_margin != null ? Number(res.target_margin) * 100 : 20
      ),
      useMinCommission: Number(plan?.use_min_commission) === 1,
    };
    // 载入历史快照时锁定汇率与退货费，避免被自动刷新覆盖
    exchangeRateManual.value = true;
    returnFeeManual.value = true;
    ElMessage.success(
      `已载入历史方案「${plan?.plan_name || plan?.plan_no || loadResultId}」，修改参数后可另存为新方案`
    );
    return true;
  } catch (e) {
    return false;
  } finally {
    prefillLoading.value = false;
  }
};

/* ---------- 入口跳转：列表 / 详情页「测算利润」按钮带产品过来 ---------- */
const tryEntryProduct = async () => {
  const params = getRouteParams("ToolsProfitCalculator") || {};
  if (params.productId) removeRouteParams("ToolsProfitCalculator");
  const productId = params.productId || route.query.product_id;
  const batchId = params.batchId || route.query.batch_id || null;
  if (!productId) {
    if (selectedProductId.value && batchOptions.value.length === 0) {
      const bList = await loadBatchOptions(selectedProductId.value);
      if (!selectedBatchId.value && bList.length > 0) {
        selectedBatchId.value = bList[bList.length - 1].id;
      }
    }
    return;
  }
  if (
    Number(productId) === Number(selectedProductId.value) &&
    (!batchId || Number(batchId) === Number(selectedBatchId.value))
  ) {
    applyDefaultPlanNameIfNeeded(selectedProductId.value, false);
    if (batchOptions.value.length === 0) {
      await loadBatchOptions(selectedProductId.value);
    }
    return;
  }

  selectedProductId.value = String(productId);
  const productName =
    params.productName || decodeURIComponent(route.query.product_name || "");
  if (productName) {
    productOptions.value = [
      { value: selectedProductId.value, label: productName },
    ];
  }
  await handleProductChange(selectedProductId.value, batchId);
};

onMounted(async () => {
  searchProducts("");
  const loadedFromRecord = await tryEntryLoadRecord();
  if (!loadedFromRecord) {
    // 先读当前汇率，再走「从列表页带产品进来」的 prefill；
    // prefill 后端返回的汇率也来自同一个全局参数，两者不会打架
    await loadLatestExchangeRate();
    await tryEntryProduct();
  }
});

// 同一个 .vue 被复用不会重新 mount（本项目已知坑），入口再次跳进来靠这里补触发
watch(
  () => route.fullPath,
  () => {
    if (route.name === "ToolsProfitCalculator") tryEntryProduct();
  }
);

/* ---------- 格式化 ---------- */
const num = (n, d = 2) =>
  n === null || n === undefined || Number.isNaN(n) ? "-" : Number(n).toFixed(d);
const money = (n) => `￥ ${num(n, 2)}`;
const usd = (n) => `$ ${num(n, 2)}`;
const percent = (n) => `${num((n || 0) * 100, 2)}%`;

/* ---------- 重量自适应：小于 1 磅用盎司，达到 1 磅及以上用磅 ---------- */
const lbOzText = (lb) => {
  if (lb === null || lb === undefined || Number.isNaN(Number(lb))) return "-";
  const v = Number(lb);
  return v < 1 ? `${num(v * CALC_CONST.ozPerLb, 2)} oz` : `${num(v, 2)} lb`;
};

/* ---------- 材积比下拉项 ---------- */
const volumeDivisorOptions = [5000, 6000];

/* ---------- 头程方式 / 配送方式下拉说明 ----------
   2026-11-22 口径重构后，配送方式不再决定头程算法：两种模式统一读
   「头程费用 (单件产品)」。这里只保留下拉的说明文案，
   原来的 amazonSend / sendFeeLocked 两个分叉变量随之删掉。 */
const currentShippingMethod = computed(
  () =>
    SHIPPING_METHOD_OPTIONS.find(
      (item) => item.code === form.value.shippingMethod
    ) || null
);
const currentFirstLegMethod = computed(
  () => firstLegMethodMap[form.value.firstLegMethodCode] || null
);

/**
 * 「头程费用 (单件产品)」的来源提示。
 * 关联产品 = 后端 prefill 按产品档案自动算好（两项缺一则 0）；
 * 没关联 = 用户自己填。输入框始终可编辑，方便覆盖自动带出的值，
 * 所以这里只解释来源，不做 disabled（旧版 SEND 关联产品是只读的）。
 */
const firstLegUnitCostHint = computed(() =>
  selectedProductId.value
    ? "已按产品档案「当前产品总运费 ÷ 商品总数量」自动带入（SEND 美元已折人民币）；两项缺一则为 0，可手动修改"
    : "未关联产品，请手动填写单件产品的头程费用"
);

// 头程方式切换：带出材积比与默认单价（与录入表单 handleMethodChange 同逻辑）。
// ⚠️ 单价现在页面上已经没有输入框，只留在 form 里兼容旧草稿 / 后端兜底算法；
//    真正进总成本的是 firstLegOrderCostCny（数量 × 单件），别把三个量混成一个。
const handleFirstLegMethodChange = (code) => {
  const method = firstLegMethodMap[code];
  if (!method) return;
  if (method.volumeDivisor) form.value.volumeDivisor = method.volumeDivisor;
  if (method.defaultUnitPrice)
    form.value.firstLegPrice = method.defaultUnitPrice;
};

/* ---------- 计费重来源标注 ---------- */
const billWeightBasisText = computed(() =>
  result.value.billWeightBasis === "dimensional" ? "体积重" : "实重"
);
const billWeightTagType = computed(() =>
  result.value.billWeightBasis === "dimensional" ? "warning" : "success"
);
const billWeightHint = computed(() => {
  const r = result.value;
  return `实重 ${num(r.weightLb, 4)} lb / 体积重 ${num(
    r.dimWeightLb,
    4
  )} lb，取大者`;
});

/* ---------- 下拉项费率提示 ---------- */
const categoryRateText = (cat) => {
  if (!cat) return "";
  if (cat.mode === "flat") return `${num(cat.rate * 100, 0)}%`;
  const mode = cat.mode === "full" ? "跳档" : "累进";
  return `${mode} ${cat.tiers
    .map((t) => `${num(t.rate * 100, 0)}%`)
    .join("·")}`;
};

/* ---------- 尺寸分段状态 ---------- */
const sizeTierTagType = computed(() => {
  if (result.value.sizeTierKey === "small") return "success";
  if (result.value.sizeTierKey === "large") return "primary";
  return "warning";
});

/* ---------- 利润率状态（盈利红 / 亏损绿） ---------- */
const marginTagType = computed(() => {
  const map = { danger: "danger", good: "success", warn: "warning" };
  return map[result.value.marginStatus];
});
const marginStatusText = computed(() => {
  const map = { danger: "亏损", good: "达标", warn: "低于目标" };
  return map[result.value.marginStatus];
});

/* ---------- 明细表格 ---------- */
const detailRows = computed(() => {
  const r = result.value;
  return [
    {
      name: "尺寸 (cm)",
      value: `${r.sizeCm.l} × ${r.sizeCm.w} × ${r.sizeCm.h} cm`,
      desc: "按所选单位换算后保留 2 位小数",
    },
    {
      name: "尺寸 (inch)",
      value: `${r.sizeInch.l} × ${r.sizeInch.w} × ${r.sizeInch.h} in`,
      desc: "用于尺寸分段与体积重判定",
    },
    {
      name: "抛货体积重",
      value: `${num(r.volWeightKg, 4)} kg / ${lbOzText(r.volWeightLb)}`,
      desc: `长×宽×高(cm) ÷ ${form.value.volumeDivisor}`,
    },
    {
      name: "产品重量",
      value: `${num(r.weightLb, 4)} lb`,
      desc: "kg × 2.2046226",
    },
    {
      name: "体积重",
      value: `${num(r.dimWeightLb, 4)} lb`,
      desc: `长×宽×高(in) ÷ ${CALC_CONST.dimDivisorInch}`,
    },
    {
      name: "计费重",
      value: `${num(r.billWeightLb, 4)} lb`,
      desc: `实重与体积重取大者，本次按${billWeightBasisText.value}计费`,
    },
    {
      name: "尺寸分段",
      value: r.sizeTierLabel,
      desc: "三档：小号标准 / 大号标准 / 大件超大件",
    },
    {
      name: "尾程配送费",
      value: `${usd(r.fbaFeeUsd)}（未含燃油 ${usd(r.fbaFeeBeforeFuelUsd)}）`,
      desc: `按 ${r.priceBandLabel} 区间查表 × 1.035`,
    },
    {
      name: "类目佣金",
      value: `${usd(r.commissionAmountUsd)}（${percent(r.commissionRate)}）`,
      desc: r.category?.remark || "未选择类目",
    },
    {
      name: "类目退货阈值",
      value: percent(r.returnThreshold),
      desc: "来自退货阈值字典",
    },
    {
      name: "退货阈值差",
      value: percent(r.thresholdDiff),
      desc: "MAX(0, 退货率 − 阈值)",
    },
    {
      name: "平均退货费用",
      value: money(r.returnCostCny),
      desc: "(佣金×20% + 配送费) × 退货率 + 阈值差 × 退货费，再折人民币",
    },
    {
      name: "头程费用 (单件产品)",
      value: money(r.firstLegCostCny),
      desc: "取「头程费用 (单件产品)」输入值；关联产品时由产品档案总运费 ÷ 件数自动带入。只是来源，不直接进总成本",
    },
    {
      name: "头程总费用 (单个订单)",
      value: money(r.firstLegOrderCostCny),
      desc: `商品数量 ${r.orderQuantity ?? 1} 件 × 头程费用 (单件产品) ${money(
        r.firstLegCostCny
      )}；这一项进入产品总成本与前期垫资成本`,
    },
    {
      name: "入库配置费 / 月度仓储费",
      value: `${usd(r.inboundConfigFeeUsd)} / ${usd(r.monthlyStorageUsd)}`,
      desc: "两笔按件计的 FBA 费用，与佣金同口径折人民币进总成本",
    },
    {
      name: "产品总成本",
      value: money(r.totalCostCny),
      desc: "各项成本汇总",
    },
    {
      name: "利润",
      value: money(r.profitCny),
      desc: "售价总收入 − 总成本",
    },
    {
      name: "利润率",
      value: percent(r.marginRate),
      desc: "利润 ÷ 售价总收入",
    },
  ];
});

/* ---------- 操作 ---------- */
const handleReset = () => {
  form.value = createDefaultForm();
  productMiscCostItems.value = [];
  productMiscCostTotal.value = null;
  // 示例数据的汇率是前端常量 6.68（只在接口挂了时兜底），重置后要重新对齐最新汇率
  exchangeRateManual.value = false;
  // 表单既然回到示例值，尾程退货费也该重新按计费重带出，不能继续留着
  // 「用户手改过」的标记，否则下次切页回来会被误当成手填值保护起来。
  returnFeeManual.value = false;
  loadLatestExchangeRate();
  ElMessage.success("已重置为示例数据");
};

const handleClear = () => {
  form.value = {
    sizeUnit: "cm",
    length: 0,
    width: 0,
    height: 0,
    purchaseCost: 0,
    miscCostCny: 0,
    adRate: 0,
    vatRate: 0,
    miscRate: 0,
    weightKg: 0,
    volumeDivisor: CALC_CONST.volumeDivisor,
    shippingMethod: "SELF_CARRIER",
    firstLegMethodCode: "",
    shippingTotalFeeUsd: 0,
    shippingTotalFeeCny: 0,
    totalUnits: 0,
    logisticsProvider: "",
    firstLegPrice: 0,
    // 清空重算：头程费用 (单件产品) 归 0，商品数量回到「一个订单 1 件」的默认值。
    // 不清成 undefined，否则 calc.js 会误判成老草稿、回退到旧的分叉算法；
    // 数量按 1 是因为整单头程现在要进总成本，清成 0 会让人以为成本漏算。
    firstLegUnitCostCny: 0,
    orderQuantity: 1,
    commissionCategory: "",
    returnCategory: "",
    returnRate: 0,
    returnFeeUsd: 0,
    storageFeeUsd: 0,
    inboundConfigFeeUsd: 0,
    monthlyStorageUsd: 0,
    salePriceUsd: 0,
    exchangeRate: form.value.exchangeRate,
    targetMargin: form.value.targetMargin,
    useMinCommission: false,
  };
  // 清空重算也回到「当前生效汇率」；两个手改标记随之清掉，
  // 让尾程退货费重新按尺寸 / 重量带出，而不是被当成上次手填值保留。
  exchangeRateManual.value = false;
  returnFeeManual.value = false;
  planNameManual.value = false;
  productMiscCostItems.value = [];
  productMiscCostTotal.value = null;
  if (selectedProductId.value) {
    applyDefaultPlanNameIfNeeded(selectedProductId.value, true);
  } else {
    planName.value = "";
  }
  loadLatestExchangeRate();
};
</script>

<style lang="scss" scoped>
.profit-calculator {
  /* ============================================================
     配色集中在这里。2026-11-23 用户最终定案：参与利润计算的数据格用淡紫底。
     ⚠️ 颜色边界：#ede7ff 只是【本页数据格】的中性底色，不是全站主色。
        全局 --el-color-primary 仍是 Element 原生蓝，荧光绿 --neon 仍只做
        点睛（顶部 logo / accent-theme.scss 的 .neon-* 类），两者一个字没动。
        用户当晚的取舍链：荧光绿实底 → 嫌「光污染」降浅绿 → 最后改淡紫。
     ⚠️ 用不透明实色而不是 rgba 叠加：叠在暗色卡面上会变成暗紫，黑字看不清；
        亮/暗主题都是同一块淡紫 + 纯黑字，恒久可读。
     ⚠️ 字写死纯黑 --neon-on（值就是 #000）：Element 的 --el-text-color-*
        在暗色主题会自动翻成浅色，浅字压在淡紫上对比度不足。
        变量名带 neon 只是历史来源，取的是「纯黑」这个事实，不挑底色。
     ============================================================ */
  --cyxy-data-bg: #ede7ff; // 淡紫：本页数据格统一底色，亮/暗恒定
  --cyxy-result-bg: var(--cyxy-data-bg); // 结果格
  --cyxy-dual-key: #8c9bab; // 双单位卡片里的单位标签字色

  /* 页面 logo 的图形（不是配色变量）：上升折线 + 箭头 + 基线。
     ⚠️ mask 只取 SVG 的 alpha 通道，所以里面写 %23fff（白）不影响最终颜色，
        真正颜色由 ::after 的 background-color: var(--neon-on) 决定。
        别去改 data-uri 里的颜色，改了也不会生效。 */
  --cy-profit-mark: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23fff' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M3 17.5l5.5-5.5 3.5 3.5L20 7'/%3E%3Cpath d='M15.2 7H20v4.8'/%3E%3Cpath d='M3 21h18'/%3E%3C/svg%3E");

  /* ---- 页面标识：与侧栏品牌方块同一套语言 --------------------------------
     荧光绿底 + 纯黑图形，亮/暗主题下颜色恒定（--neon / --neon-on 不被
     html.dark 覆盖），不引入新色板、不给按钮/文字染绿。圆角 10px 沿用侧栏
     菜单行的 --cy-sidebar-radius，与系统里其它小方块同频。
     下边距 16px = --cy-card-gap：页面内卡片之间的统一间距，连同本次
     「全站间距向首页看齐」一起保持一个数，别在这里另写 12px。 */
  .page-brand {
    position: sticky;
    top: -12px;
    z-index: 10;
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap; // 窄屏时按钮组整组换行到第二行，仍靠右
    margin: -12px 0 16px;
    padding: 12px 0;
    background-color: var(--cy-card-surface, var(--el-bg-color));
    border-bottom: 1px solid var(--el-border-color-lighter);

    /* 2026-11-23 标题行右侧的全局操作组：margin-left:auto 把整组推到最右，
       与左侧 h2 同一水平线（父级 align-items:center）。
       ⚠️ 全页只有这一处给标题行写 auto，商品数量的 auto 在另一条 flex 行里，
          两者互不影响，不会平分空白。 */
    &__actions {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-left: auto;
      flex-shrink: 0;
      /* 标题块比按钮高（h2 下面还有一行副标题），整块居中会让按钮比
         「利润测算」四个字低约 10px，看着像没在同一水平线上。
         改成顶部对齐后，按钮中心与标题文字中心只差约 3px；
         logo 仍走父级 align-items:center 居中，不受影响。 */
      align-self: flex-start;
    }

    &__mark {
      position: relative;
      flex: 0 0 38px;
      width: 38px;
      height: 38px;
      border-radius: 10px;
      background-color: var(--neon, #b4ff39);

      /* 伪元素必须显式写 content，否则不渲染；mask 让纯色块只显示图形部分 */
      &::after {
        content: "";
        position: absolute;
        inset: 9px;
        background-color: var(--neon-on, #000000);
        -webkit-mask: var(--cy-profit-mark) center / contain no-repeat;
        mask: var(--cy-profit-mark) center / contain no-repeat;
      }
    }

    &__text {
      min-width: 0;
    }

    &__title {
      margin: 0;
      font-size: var(--cy-text-h1, 20px);
      font-weight: 600;
      line-height: 1.35;
      /* 正文色走 Element 原生变量：亮底深字 / 暗底浅字自动翻转，零自定义 */
      color: var(--el-text-color-primary);
    }

    &__sub {
      margin: 2px 0 0;
      font-size: var(--cy-text-sub, 13px);
      line-height: 1.5;
      color: var(--el-text-color-secondary);
    }
  }

  /* 分节卡（2026-11-22 晚按用户要求复刻「录入产品信息」页的卡内分节语言）。
     ⚠️ 原来这里特意把 --el-card-border-color 加深，7 张 el-card 各带一道深边，
        套在全站内容大卡里就成了「卡套卡」。改成和录入页 .form-section 同一套：
        不描边、不投影，只比外层卡深/浅一档（--el-fill-color-light 是 Element
        自带中性填充，亮 #f5f7fa / 暗自动翻转，切主题零分支），圆角内 12 < 外 16。
     ⚠️ el-card 的 header/body 自带 20px padding，这里重新分配成「整卡 20px、
        卡头与内容间距 16px」，等价于录入页分节卡 padding:20px + head margin-bottom:16px。
        别直接给 .block-card 加 padding，会和 el-card 自带 padding 叠成 40px。 */
  .block-card {
    margin-bottom: 16px;
    --el-card-border-color: transparent;
    border: 0;
    border-radius: calc(var(--cy-card-radius, 16px) - 4px);
    background-color: var(--el-fill-color-light);
    box-shadow: none;
    transition: background-color var(--cy-shell-dur, 160ms)
      var(--cy-shell-ease, ease);

    :deep(.el-card__header) {
      padding: 20px 20px 16px;
      border-bottom: 0;
    }

    :deep(.el-card__body) {
      padding: 0 20px 20px;
    }
  }

  /* 费用区两列布局（2026-11-22 晚）。
     ⚠️ minmax(0, 1fr) 而不是 1fr：列内 el-input / el-select 的最小内容宽度很大，
        写死 1fr 会被内容撑出容器、出现横向滚动条。 */
  .fee-grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 16px;
    align-items: stretch;
    margin-bottom: 16px;

    @media (max-width: 991px) {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  /* 两列都是纵向 flex 栈：grid 的 stretch 先把两列拉到同一行高，
     列内最后一张卡 flex:1 吃掉高度差 → 左右卡片底边精确对齐。
     这样差额被收进「卡片内部」，而不是像原来那样漏在卡片外面形成一大片空白。 */
  .fee-grid__stack,
  .fee-grid__side {
    display: flex;
    flex-direction: column;
    gap: 16px;
    min-width: 0;

    > .block-card {
      margin-bottom: 0; // 间距交给 gap，否则会叠成 32px
    }

    > .block-card:last-child {
      flex: 1 1 auto;
    }
  }

  .fee-grid__full > .block-card {
    margin-bottom: 16px; // 与下方「计算过程明细」保持全站统一的卡片间距
  }

  /* 卡头 = 编号 + 组名 + 说明，复刻录入页 .form-section__head：
     编号用等宽数字安静地说明顺序，不放图标方块/彩色竖条（6 张各来一个
     强调色会变成装饰噪音）。副标题保留原有口径说明，只降级成次要文字。 */
  .card-header {
    display: flex;
    align-items: baseline;
    gap: 10px;
    flex-wrap: wrap;
  }

  .card-index {
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    letter-spacing: 0.04em;
    color: var(--el-text-color-placeholder);
  }

  .card-title {
    margin: 0;
    font-size: var(--cy-text-h2, 15px);
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  .card-sub {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .full {
    width: 100%;
  }

  /* 只读计算单元格：视觉上对齐原 Excel 的「标签 + 数值」 */
  .calc-cell {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 8px 12px;
    margin-bottom: 18px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 6px;
    background-color: var(--el-fill-color-lighter);
    min-height: 56px;
    justify-content: center;

    &.small {
      min-height: 48px;
      margin-bottom: 16px;
    }
  }

  /* ------------------------------------------------------------------
     三处「内容不等高」的底边对齐（2026-11-22 用户逐点指出）
     ------------------------------------------------------------------ */

  /* ① 头程卡「产品重量 / 抛货体积重 / 材积比」一行。
     中间 dual 格有两行数值、比左右的单行输入框 / 下拉高；el-row 会把三列
     拉到同一高度，但左右内容默认顶对齐，输入框下方就空出一块（截图红框）。
     做法：三列变纵向 flex，左右 el-form-item 撑满列高、把 content 用
     margin-top:auto 沉到底；中间 dual 格也撑满列高。三者下边缘就落在同一条线上。
     ⚠️ 只推 content、不动 label：label 仍贴顶，视觉上不会一行高一行低。 */
  .weight-row {
    align-items: stretch;

    > .el-col {
      display: flex;
      flex-direction: column;
    }

    :deep(.el-form-item) {
      display: flex;
      flex-direction: column;
      flex: 1 1 auto;
      margin-bottom: 18px; // 与 .calc-cell 的下边距保持一致
    }

    /* ⚠️ 真正让底边差 10px 的是 Element 自带的 .el-form-item__content：
       它是 flex 行容器、被 flex:1 撑到 52px，又自带 align-items:center，
       32px 的输入框在其中垂直居中 → 上下各空 10px。
       让 content 内的子项底对齐，输入框底边就落到与中间 dual 格相同的线上。
       label 仍在顶部，不动它。
       ⚠️ 选择器要写全 .el-form-item .el-form-item__content 提高特异性：
          只写一段时压不过 Element 自带规则；也别试图给 content 加
          margin-top:auto —— flex:1 已经吃满空间，auto 分配不到剩余量。 */
    :deep(.el-form-item .el-form-item__content) {
      align-items: flex-end;
    }

    > .el-col > .calc-cell.dual {
      flex: 1 1 auto;
      margin-bottom: 18px;
    }
  }

  /* ② 产品成本卡：grid 两列等高后这张卡被 flex:1 拉伸，内容只占上半截，
     「计算结果」下方空一大片，而右侧 FBA 卡的结果格在卡片底部。
     把 card / body / form 串成纵向 flex，只给「计算结果」分隔线加
     margin-top:auto —— 分隔线和紧随其后的两格结果会一起沉到卡底，
     与右侧 FBA 费用(总) 落在同一水平线。不需要额外包一层 wrapper。 */
  .cost-card {
    display: flex;
    flex-direction: column;

    :deep(.el-card__body) {
      flex: 1 1 auto;
      display: flex;
      flex-direction: column;
    }

    :deep(.el-form) {
      flex: 1 1 auto;
      display: flex;
      flex-direction: column;
    }

    :deep(.el-divider) {
      margin-top: auto;
    }
  }

  /* ③ FBA 卡「产品重量 /磅」与「计费重」同一行：左格一行、右格三行。
     el-row 已让两列等高，只要让 calc-cell 撑满列高，底边自然齐平。 */
  .fba-weight-cell {
    display: flex;
    flex-direction: column;

    > .calc-cell {
      flex: 1 1 auto;
    }
  }

  .calc-label {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  /* 表单项 / 结果格下方的说明小字 */
  .calc-hint {
    font-size: 12px;
    color: var(--el-text-color-secondary);
    line-height: 1.5;
    margin-top: 2px;
  }

  /* 计算结果卡片：与「只读中间量」区分开。2026-11-23 最终底色为淡紫，
     让所有进利润公式的数据一眼可见；用户追加要求「取消外框线」，
     所以直接 border:0 —— 淡紫色块本身就是边界，不再依赖 1px 描边。
     ⚠️ 全页只有 .result-main（利润 / 利润率）保留框线，别在这里加回来。
     ⚠️ 标签 / 数值 / 说明小字写死纯黑：全局样式读的是 Element 主题变量，
        暗态会翻成浅灰，压在淡紫上几乎看不见。
        小字用 opacity 降一档做层次，但仍是黑，不会随主题变色。 */
  .calc-cell.is-result {
    background-color: var(--cyxy-result-bg);
    border: 0;

    .calc-label,
    .calc-value,
    .calc-hint {
      color: var(--neon-on);
    }

    .calc-label {
      opacity: 0.78;
    }

    .calc-hint {
      opacity: 0.68;
    }
  }

  /* 计费重（FBA 卡）：2026-11-23 用户要求「去掉所有边框 + 浅色底」，
     最终底色随其它数据格一起定为淡紫。
     原来这里叠了两层：2px 实线边框 + 3px 粉红外环(box-shadow)，
     两层一起清掉；box-shadow:none 必须写，只改 border 外环还会残留。
     ⚠️ 淡紫底用不透明实色而不是 rgba 叠加：叠在暗色卡面上会变成暗紫，
        黑字反而看不清。这里亮/暗主题都是同一块淡紫 + 黑字，
        和结果格共用 --cyxy-data-bg（利润 / 利润率框按用户要求回中性底色）。
     ⚠️ 内部标签 / 数值 / 说明小字同样写死黑色，理由同 .is-result；
        el-tag 是 effect="dark" 自带深底白字，不用动。 */
  .calc-cell.is-bill-weight {
    border: 0;
    box-shadow: none;
    border-radius: 6px;
    background-color: var(--cyxy-data-bg);

    .calc-label,
    .calc-value,
    .bill-weight-hint {
      color: var(--neon-on);
    }

    .calc-label,
    .bill-weight-hint {
      opacity: 0.72;
    }
  }

  .bill-weight-main {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .bill-weight-hint {
    font-size: 12px;
    color: var(--el-text-color-secondary);
    font-variant-numeric: tabular-nums;
  }

  /* 一张卡片里放两行数据（如 kg 与 lb/oz） */
  .calc-cell.dual {
    gap: 2px;
  }

  .dual-row {
    display: flex;
    align-items: baseline;
    gap: 6px;
  }

  .dual-key {
    font-size: 11px;
    color: var(--cyxy-dual-key);
    flex: 0 0 28px;
  }

  .calc-value {
    font-size: 14px;
    color: var(--el-text-color-primary);
    font-variant-numeric: tabular-nums;

    &.strong {
      font-size: 19px;
      font-weight: 600;
    }
  }

  .unit-inline {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  /* 2026-11-23 产品利润计算：四项输入同行、缩短输入框、加大间距。
     ⚠️ 只缩 el-input 本身，不动 el-col 的栅格宽度：列内容区保持 1/4，
        框变短后右侧自然留白，相邻框间距 = gutter(24) + 留白，
        比原来「框撑满整列 + 16px gutter」宽松得多。
     ⚠️ 汇率列带「获取最新汇率」append 按钮，单独放宽到 230px，
        否则按钮会把数字区挤没；其余三项统一 190px。
     ⚠️ 窄屏（≤991px，与费用区同一断点）把 el-col 降到 50% → 2×2，
        避免四项在窄屏各挤 1/4 宽、append 按钮换行。
        width/flex/max-width 三个一起写：Element 各版本 el-col 的
        宽度实现不完全一致，写全才稳。 */
  .profit-inputs {
    :deep(.el-form-item__content .el-input) {
      max-width: 190px;
    }
    :deep(.profit-inputs__rate .el-form-item__content .el-input) {
      max-width: 230px;
    }

    @media (max-width: 991px) {
      :deep(.el-col) {
        flex: 0 0 50%;
        max-width: 50%;
        width: 50%;
      }
    }
  }

  /* 2026-11-23 计算结果：左列上下「售价总收入 / 产品总成本」，
     右列「利润 | 利润率」合成同一个框、左右排列。
     两列 align-items:stretch → 右框与左列整体等高，不用硬凑 margin。
     ⚠️ 不用 el-row/el-col，避开项目 768~992px 断点空档坑。 */
  .profit-result {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 16px;
    align-items: stretch;
    margin-bottom: 18px;

    @media (max-width: 991px) {
      gap: 12px;
    }
  }

  /* 左列两格各占一半高度；calc-cell 自带 margin-bottom:18px 要归零 */
  .profit-result__left {
    display: flex;
    flex-direction: column;
    gap: 16px;
    min-width: 0;

    .profit-result__tile {
      flex: 1 1 0;
      margin-bottom: 0;
    }

    @media (max-width: 991px) {
      gap: 12px;
    }
  }

  /* 利润 + 利润率共用一个容器、同一道状态色边框，内部左右两半；
     两半之间只加一条竖向分隔线，不再各自成框（用户明确要「同一个框」）。
     2026-11-23 最终定案：这个框是【唯一保留框线】的数据格 ——
     背景色调回原本的 Element 中性底色（亮态近白 / 暗态深色，自动翻转），
     文字色回到 --el-text-color-* 主题色；状态色外框和内部竖分隔线保持不动。
     其余淡紫数据格全部取消外框线，靠色块本身区分层级。
     ⚠️ 这里不要写死淡紫底或黑字：底色随主题翻转，字色必须跟着翻，
        否则暗色下会变成「深底 + 黑字」看不见。 */
  .result-main {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    align-items: center;
    padding: 16px 20px;
    border-radius: 8px;
    background-color: var(--el-fill-color-lighter);
    border: 2px solid var(--el-border-color-lighter);

    &.is-good {
      border-color: var(--el-color-success-light-5);
    }
    &.is-warn {
      border-color: var(--el-color-warning-light-5);
    }
    &.is-danger {
      border-color: var(--el-color-danger-light-5);
    }

    .result-item {
      display: flex;
      flex-direction: column;
      gap: 6px;
      min-width: 0;
      padding: 0 20px;

      /* 内部竖分隔线属于「框线保持」的一部分，沿用 Element 原生变量，
         亮暗主题各取合适的灰；底色已回中性，不再需要写死半透明黑 */
      & + .result-item {
        border-left: 1px solid var(--el-border-color-lighter);
      }
    }

    /* 数值与「达标」标签同一行，避免标签单独占一行显得散 */
    .result-item__main {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    @media (max-width: 991px) {
      padding: 12px 14px;
      .result-item {
        padding: 0 12px;
      }
    }
  }

  .result-label {
    font-size: 13px;
    color: var(--el-text-color-secondary);
  }

  .result-value {
    font-size: 20px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    color: var(--el-text-color-primary);
  }

  .result-tag {
    margin-left: 0;
  }

  :deep(.el-select-dropdown__item) {
    display: flex;
    justify-content: space-between;
    gap: 16px;
  }

  .opt-hint {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .note-list {
    padding-left: 18px;
    color: var(--el-text-color-regular);
    line-height: 1.9;
    font-size: 13px;

    code {
      padding: 1px 5px;
      border-radius: 4px;
      background-color: var(--el-fill-color-light);
      font-size: 12px;
    }
  }

  .footer-bar {
    display: flex;
    gap: 12px;
    align-items: center;
    flex-wrap: wrap;
  }

  .footer-bar__label {
    font-size: 13px;
    font-weight: 600;
    color: var(--el-text-color-primary);
    white-space: nowrap;
  }

  .footer-bar__required {
    color: var(--el-color-danger);
    margin-right: 4px;
  }

  .footer-bar__name {
    width: 380px;
    max-width: 100%;
  }

  /* ---------- 顶部关联产品条 ---------- */
  .product-bar {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
  }

  /* 「关联产品」四个字已移到卡头（.card-header），这里不再放重复 label */

  .product-bar__select {
    width: 420px;
    max-width: 100%;
  }

  .product-bar__mode {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  /* 2026-11-23：按钮组已上移到标题行，商品数量成为本条最后一个元素，
     margin-left:auto 让它独占右侧 → 即「商品数量靠右对齐」。
     ⚠️ 别再给本条其它元素加第二个 auto，否则空白被平分、数量框会被推回中间。 */
  .product-bar__qty {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-left: auto;
    flex-shrink: 0;
  }

  .product-bar__qty-label {
    font-size: 13px;
    color: var(--el-text-color-regular);
    white-space: nowrap;
  }

  .product-bar__qty-input {
    width: 130px;
  }

  .misc-cost-label {
    width: 100%;
    display: inline-flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  /* 两个全局按钮的容器已上移到 .page-brand__actions，此处不再留样式 */
}
</style>
