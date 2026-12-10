<template>
  <el-drawer
    :model-value="modelValue"
    title="测算方案明细"
    size="620px"
    destroy-on-close
    @close="emit('update:modelValue', false)"
  >
    <div v-loading="loading" class="detail-drawer">
      <template v-if="detail && detail.result">
        <!-- 顶部方案与核心结果概览 -->
        <section class="detail-hero">
          <div class="detail-hero__top">
            <div>
              <h3 class="detail-hero__name">
                {{ detail.plan?.plan_name || detail.plan?.plan_no || "未命名方案" }}
              </h3>
              <div class="detail-hero__sub num">
                <span>编号：{{ detail.plan?.plan_no || "--" }}</span>
                <span>测算时间：{{ fmtTime(detail.result.calc_at) }}</span>
                <span v-if="detail.plan?.created_by_name">
                  测算人：{{ detail.plan.created_by_name }}
                </span>
              </div>
            </div>
            <el-tag
              :type="marginTagType(detail.result.margin_status)"
              effect="light"
              round
            >
              {{ marginStatusLabel(detail.result.margin_status) }}
            </el-tag>
          </div>

          <div class="detail-hero__product">
            <template v-if="detail.product">
              <span class="detail-hero__product-label">归属产品</span>
              <span class="detail-hero__product-val">
                {{ detail.product.product_sku || detail.product.product_no }} {{ detail.product.name_cn }}
              </span>
              <el-tag v-if="detail.product.deleted" type="info" size="small">
                产品已删除
              </el-tag>
            </template>
            <template v-else>
              <el-tag type="warning" effect="plain" size="small">未关联产品</el-tag>
              <span class="detail-hero__product-hint">
                可随时点击下方按钮将本条记录归并到对应产品
              </span>
            </template>
          </div>

          <div class="detail-kpi-grid">
            <div class="detail-kpi">
              <span class="detail-kpi__label">售价 ($)</span>
              <span class="detail-kpi__val num">${{ fmt(detail.result.sale_price_usd) }}</span>
            </div>
            <div class="detail-kpi">
              <span class="detail-kpi__label">总成本 (￥)</span>
              <span class="detail-kpi__val num">￥{{ fmt(detail.result.total_cost_cny) }}</span>
            </div>
            <div class="detail-kpi">
              <span class="detail-kpi__label">利润 (￥)</span>
              <span
                class="detail-kpi__val num"
                :class="profitColorClass(detail.result.profit_cny)"
              >
                ￥{{ fmt(detail.result.profit_cny) }}
              </span>
            </div>
            <div class="detail-kpi">
              <span class="detail-kpi__label">利润率</span>
              <span
                class="detail-kpi__val num"
                :class="marginColorClass(detail.result.margin_status)"
              >
                {{ fmtPct(detail.result.margin_rate) }}
              </span>
            </div>
          </div>

          <div v-if="detail.plan?.remark" class="detail-hero__remark">
            备注：{{ detail.plan.remark }}
          </div>
        </section>

        <!-- 01 输入参数快照 -->
        <section class="detail-section">
          <header class="detail-section__head">
            <span class="detail-section__idx">01</span>
            <h4 class="detail-section__title">输入参数快照</h4>
          </header>
          <div class="kv-grid">
            <div class="kv-item">
              <span class="kv-item__k">包装尺寸</span>
              <span class="kv-item__v num">
                {{ fmt(detail.plan?.length) }} × {{ fmt(detail.plan?.width) }} ×
                {{ fmt(detail.plan?.height) }} {{ detail.plan?.size_unit || "cm" }}
              </span>
            </div>
            <div class="kv-item">
              <span class="kv-item__k">含包装实重</span>
              <span class="kv-item__v num">{{ fmt(detail.plan?.weight_kg, 3) }} kg</span>
            </div>
            <div class="kv-item">
              <span class="kv-item__k">商品数量（单订单）</span>
              <span class="kv-item__v num">{{ detail.result.order_quantity || 1 }} 件</span>
            </div>
            <div class="kv-item">
              <span class="kv-item__k">采购成本</span>
              <span class="kv-item__v num">￥{{ fmt(detail.result.purchase_cost) }}</span>
            </div>
            <div class="kv-item">
              <span class="kv-item__k">杂费 (成本)</span>
              <span class="kv-item__v num">￥{{ fmt(detail.result.misc_cost_cny) }}</span>
            </div>
            <div class="kv-item">
              <span class="kv-item__k">单件头程费用</span>
              <span class="kv-item__v num">￥{{ fmt(detail.result.first_leg_cost_cny) }}</span>
            </div>
            <div class="kv-item">
              <span class="kv-item__k">汇率快照 (USD/CNY)</span>
              <span class="kv-item__v num">{{ fmt(detail.result.exchange_rate, 4) }}</span>
            </div>
            <div class="kv-item">
              <span class="kv-item__k">广告 / VAT / 杂费占比</span>
              <span class="kv-item__v num">
                {{ fmtPct(detail.result.ad_rate) }} / {{ fmtPct(detail.result.vat_rate) }} /
                {{ fmtPct(detail.result.misc_rate) }}
              </span>
            </div>
            <div class="kv-item">
              <span class="kv-item__k">退货率 / 目标利润率</span>
              <span class="kv-item__v num">
                {{ fmtPct(detail.result.return_rate) }} / {{ fmtPct(detail.result.target_margin) }}
              </span>
            </div>
            <div class="kv-item">
              <span class="kv-item__k">佣金类目</span>
              <span class="kv-item__v">
                {{ detail.plan?.commission_category || detail.result.commission_category_code || "--" }}
              </span>
            </div>
            <div class="kv-item">
              <span class="kv-item__k">退货阈值类目</span>
              <span class="kv-item__v">{{ detail.plan?.return_category || "--" }}</span>
            </div>
            <div class="kv-item">
              <span class="kv-item__k">合仓 / 入库配置 / 月仓储</span>
              <span class="kv-item__v num">
                ${{ fmt(detail.result.storage_fee_usd) }} / ${{ fmt(detail.result.inbound_config_fee_usd) }} /
                ${{ fmt(detail.result.monthly_storage_usd) }}
              </span>
            </div>
            <div class="kv-item">
              <span class="kv-item__k">尾程退货费</span>
              <span class="kv-item__v num">${{ fmt(detail.result.return_fee_usd) }}</span>
            </div>
          </div>
        </section>

        <!-- 02 计算结果明细 -->
        <section class="detail-section">
          <header class="detail-section__head">
            <span class="detail-section__idx">02</span>
            <h4 class="detail-section__title">计算结果明细</h4>
          </header>
          <div class="kv-grid">
            <div class="kv-item">
              <span class="kv-item__k">尺寸分段 / 价格带</span>
              <span class="kv-item__v">
                {{ detail.result.size_tier_label || "--" }} · {{ detail.result.price_band_label || "--" }}
              </span>
            </div>
            <div class="kv-item">
              <span class="kv-item__k">计费重</span>
              <span class="kv-item__v num">
                {{ fmt(detail.result.bill_weight_lb, 3) }} lb
                （{{ detail.result.bill_weight_basis === "dimensional" ? "按体积重" : "按实重" }}）
              </span>
            </div>
            <div class="kv-item">
              <span class="kv-item__k">整单头程总费用</span>
              <span class="kv-item__v num">￥{{ fmt(detail.result.first_leg_order_cost_cny) }}</span>
            </div>
            <div class="kv-item">
              <span class="kv-item__k">尾程配送费（含燃油）</span>
              <span class="kv-item__v num">
                ${{ fmt(detail.result.fba_fee_usd) }}（未含燃油 ${{ fmt(detail.result.fba_fee_before_fuel_usd) }}）
              </span>
            </div>
            <div class="kv-item">
              <span class="kv-item__k">类目佣金</span>
              <span class="kv-item__v num">
                ${{ fmt(detail.result.commission_amount_usd) }}（{{ fmtPct(detail.result.commission_rate) }}）
              </span>
            </div>
            <div class="kv-item">
              <span class="kv-item__k">平均退货费用</span>
              <span class="kv-item__v num">￥{{ fmt(detail.result.return_cost_cny) }}</span>
            </div>
            <div class="kv-item">
              <span class="kv-item__k">FBA 费用合计</span>
              <span class="kv-item__v num">￥{{ fmt(detail.result.fba_total_cny) }}</span>
            </div>
            <div class="kv-item">
              <span class="kv-item__k">前期垫资成本</span>
              <span class="kv-item__v num">￥{{ fmt(detail.result.advance_cost_cny) }}</span>
            </div>
            <div class="kv-item">
              <span class="kv-item__k">到手收入</span>
              <span class="kv-item__v num">￥{{ fmt(detail.result.revenue_cny) }}</span>
            </div>
            <div class="kv-item">
              <span class="kv-item__k">产品总成本</span>
              <span class="kv-item__v num">￥{{ fmt(detail.result.total_cost_cny) }}</span>
            </div>
          </div>
        </section>
      </template>
    </div>

    <template #footer>
      <div class="drawer-footer">
        <el-button type="primary" @click="emit('reload-calc', resultId)">
          载入计算器再算
        </el-button>
        <el-button @click="emit('rename', detail)">编辑名称/备注</el-button>
        <el-button @click="emit('bind', detail)">
          {{ detail?.product ? "更换关联产品" : "关联到产品" }}
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<script setup>
import { ref, watch } from "vue";
import { getProfitRecordDetail } from "@/api/profit.js";

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  resultId: { type: [Number, String], default: null },
});

const emit = defineEmits(["update:modelValue", "reload-calc", "rename", "bind"]);

const loading = ref(false);
const detail = ref(null);

const fetchDetail = async () => {
  if (!props.resultId) return;
  loading.value = true;
  try {
    detail.value = await getProfitRecordDetail(props.resultId);
  } catch (e) {
    detail.value = null;
  } finally {
    loading.value = false;
  }
};

watch(
  () => [props.modelValue, props.resultId],
  ([visible, id]) => {
    if (visible && id) {
      fetchDetail();
    }
  },
  { immediate: true }
);

const fmt = (v, digits = 2) => {
  if (v === null || v === undefined || v === "") return "--";
  const n = Number(v);
  return Number.isFinite(n) ? n.toFixed(digits) : "--";
};

const fmtPct = (v) => {
  if (v === null || v === undefined || v === "") return "--";
  const n = Number(v);
  return Number.isFinite(n) ? `${(n * 100).toFixed(2)}%` : "--";
};

const fmtTime = (v) => {
  if (!v) return "--";
  return String(v).replace("T", " ").slice(0, 19);
};

const marginTagType = (status) => {
  if (status === "good") return "success";
  if (status === "warn") return "warning";
  return "danger";
};

const marginStatusLabel = (status) => {
  if (status === "good") return "利润达标";
  if (status === "warn") return "低于目标";
  return "亏损预警";
};

const profitColorClass = (v) => (Number(v) <= 0 ? "is-danger" : "is-good");
const marginColorClass = (s) =>
  s === "good" ? "is-good" : s === "warn" ? "is-warn" : "is-danger";
</script>

<style lang="scss" scoped>
.detail-drawer {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-height: 240px;
}

.detail-hero {
  background: var(--el-fill-color-light);
  border-radius: 12px;
  padding: 16px 18px;
}

.detail-hero__top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}

.detail-hero__name {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.detail-hero__sub {
  margin-top: 6px;
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.detail-hero__product {
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px solid var(--el-border-color-lighter);
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
}

.detail-hero__product-label {
  color: var(--el-text-color-secondary);
}

.detail-hero__product-val {
  color: var(--el-text-color-primary);
  font-weight: 500;
}

.detail-hero__product-hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.detail-kpi-grid {
  margin-top: 14px;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 10px;
}

.detail-kpi {
  background: var(--el-bg-color);
  border-radius: 10px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.detail-kpi__label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.detail-kpi__val {
  font-size: 15px;
  font-weight: 700;
  color: var(--el-text-color-primary);
}

.detail-hero__remark {
  margin-top: 12px;
  font-size: 12px;
  color: var(--el-text-color-regular);
  background: var(--el-bg-color);
  padding: 8px 10px;
  border-radius: 8px;
}

.detail-section {
  background: var(--el-fill-color-light);
  border-radius: 12px;
  padding: 16px 18px;
}

.detail-section__head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.detail-section__idx {
  font-size: 12px;
  font-weight: 700;
  color: var(--el-color-primary);
  font-variant-numeric: tabular-nums;
}

.detail-section__title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.kv-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px 16px;
}

.kv-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.kv-item__k {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.kv-item__v {
  font-size: 13px;
  color: var(--el-text-color-primary);
  font-weight: 500;
}

.drawer-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

.num {
  font-variant-numeric: tabular-nums;
}

.is-good {
  color: var(--el-color-success);
}

.is-warn {
  color: var(--el-color-warning);
}

.is-danger {
  color: var(--el-color-danger);
}
</style>
