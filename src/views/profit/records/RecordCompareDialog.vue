<template>
  <el-dialog
    :model-value="modelValue"
    title="同产品多方案横向对比"
    width="1040px"
    top="5vh"
    destroy-on-close
    @close="emit('update:modelValue', false)"
  >
    <div v-loading="loading" class="compare-wrap">
      <div class="compare-toolbar">
        <div class="compare-product" v-if="compareData?.product">
          <span class="compare-product__no">{{ compareData.product.product_sku || compareData.product.product_no }}</span>
          <span class="compare-product__name">{{ compareData.product.name_cn }}</span>
          <el-tag size="small" effect="plain" round>
            共对比 {{ activeItems.length }} 个方案
          </el-tag>
        </div>
        <div class="compare-controls">
          <el-switch
            v-model="onlyDiff"
            active-text="仅看差异项"
            inactive-text="全部指标"
          />
        </div>
      </div>

      <div v-if="activeItems.length >= 2" class="compare-table-scroll">
        <table class="compare-table">
          <thead>
            <tr>
              <th class="compare-table__metric-col">对比指标</th>
              <th
                v-for="(item, idx) in activeItems"
                :key="item.result.id"
                class="compare-table__plan-col"
              >
                <div class="plan-head">
                  <div class="plan-head__top">
                    <span class="plan-head__name" :title="item.plan?.plan_name || item.plan?.plan_no">
                      {{ item.plan?.plan_name || item.plan?.plan_no || `方案 ${idx + 1}` }}
                    </span>
                    <el-button
                      v-if="activeItems.length > 2"
                      link
                      type="info"
                      size="small"
                      @click="handleRemoveColumn(item.result.id)"
                    >
                      移除
                    </el-button>
                  </div>
                  <div class="plan-head__sub num">
                    {{ fmtTime(item.result.calc_at) }}
                  </div>
                </div>
              </th>
            </tr>
          </thead>

          <tbody>
            <template v-for="group in visibleGroups" :key="group.title">
              <tr class="compare-table__group-row">
                <td :colspan="activeItems.length + 1">{{ group.title }}</td>
              </tr>
              <tr
                v-for="row in group.rows"
                :key="row.key"
                :class="{ 'is-diff-row': row.hasDiff }"
              >
                <td class="compare-table__label">
                  <span>{{ row.label }}</span>
                  <span v-if="row.hasDiff" class="diff-dot" title="各方案存在差异"></span>
                </td>
                <td
                  v-for="(cell, ci) in row.cells"
                  :key="ci"
                  class="compare-table__cell num"
                  :class="{
                    'is-best': cell.badge === 'best',
                    'is-lowest': cell.badge === 'lowest',
                    'is-danger-val': cell.danger,
                  }"
                >
                  <span>{{ cell.text }}</span>
                  <span v-if="cell.badge === 'best'" class="cell-badge cell-badge--best">最优</span>
                  <span v-if="cell.badge === 'lowest'" class="cell-badge cell-badge--low">最低</span>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>

      <el-empty v-else-if="!loading" description="请至少选择 2 条同产品测算记录进行对比" />
    </div>

    <template #footer>
      <el-button @click="emit('update:modelValue', false)">关闭</el-button>
    </template>
  </el-dialog>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import { compareProfitRecords } from "@/api/profit.js";

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  resultIds: { type: Array, default: () => [] },
});

const emit = defineEmits(["update:modelValue"]);

const loading = ref(false);
const compareData = ref(null);
const activeItems = ref([]);
const onlyDiff = ref(false);

const fetchCompare = async () => {
  if (!props.resultIds || props.resultIds.length < 2) return;
  loading.value = true;
  try {
    const res = await compareProfitRecords(props.resultIds);
    compareData.value = res;
    activeItems.value = res?.items || [];
  } catch (e) {
    compareData.value = null;
    activeItems.value = [];
  } finally {
    loading.value = false;
  }
};

watch(
  () => [props.modelValue, props.resultIds],
  ([visible]) => {
    if (visible) {
      onlyDiff.value = false;
      fetchCompare();
    }
  },
  { deep: true }
);

const handleRemoveColumn = (resultId) => {
  if (activeItems.value.length <= 2) return;
  activeItems.value = activeItems.value.filter((x) => x.result?.id !== resultId);
};

const fmtNum = (v, digits = 2) => {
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
  return String(v).replace("T", " ").slice(0, 16);
};

const statusLabel = (s) =>
  s === "good" ? "利润达标" : s === "warn" ? "低于目标" : "亏损预警";

const METRIC_GROUPS = [
  {
    title: "01 核心盈利结果",
    rows: [
      {
        key: "sale_price_usd",
        label: "售价 ($)",
        raw: (it) => Number(it.result?.sale_price_usd ?? NaN),
        format: (it) => `$${fmtNum(it.result?.sale_price_usd)}`,
      },
      {
        key: "revenue_cny",
        label: "到手收入 (￥)",
        raw: (it) => Number(it.result?.revenue_cny ?? NaN),
        format: (it) => `￥${fmtNum(it.result?.revenue_cny)}`,
      },
      {
        key: "total_cost_cny",
        label: "产品总成本 (￥)",
        highlight: "min",
        raw: (it) => Number(it.result?.total_cost_cny ?? NaN),
        format: (it) => `￥${fmtNum(it.result?.total_cost_cny)}`,
      },
      {
        key: "profit_cny",
        label: "利润 (￥)",
        highlight: "max",
        raw: (it) => Number(it.result?.profit_cny ?? NaN),
        format: (it) => `￥${fmtNum(it.result?.profit_cny)}`,
        isDanger: (it) => Number(it.result?.profit_cny) <= 0,
      },
      {
        key: "margin_rate",
        label: "利润率 (%)",
        highlight: "max",
        raw: (it) => Number(it.result?.margin_rate ?? NaN),
        format: (it) => fmtPct(it.result?.margin_rate),
        isDanger: (it) => it.result?.margin_status === "danger",
      },
      {
        key: "margin_status",
        label: "达标状态",
        raw: (it) => it.result?.margin_status || "",
        format: (it) => statusLabel(it.result?.margin_status),
        isDanger: (it) => it.result?.margin_status === "danger",
      },
    ],
  },
  {
    title: "02 成本构成明细",
    rows: [
      {
        key: "purchase_cost",
        label: "采购成本 (￥)",
        raw: (it) => Number(it.result?.purchase_cost ?? NaN),
        format: (it) => `￥${fmtNum(it.result?.purchase_cost)}`,
      },
      {
        key: "misc_cost_cny",
        label: "杂费 (成本) (￥)",
        highlight: "min",
        raw: (it) => Number(it.result?.misc_cost_cny ?? 0),
        format: (it) => `￥${fmtNum(it.result?.misc_cost_cny ?? 0)}`,
      },
      {
        key: "order_quantity",
        label: "商品数量（单订单）",
        raw: (it) => Number(it.result?.order_quantity ?? 1),
        format: (it) => `${it.result?.order_quantity || 1} 件`,
      },
      {
        key: "first_leg_cost_cny",
        label: "单件头程 (￥)",
        raw: (it) => Number(it.result?.first_leg_cost_cny ?? NaN),
        format: (it) => `￥${fmtNum(it.result?.first_leg_cost_cny)}`,
      },
      {
        key: "first_leg_order_cost_cny",
        label: "整单头程总费用 (￥)",
        raw: (it) => Number(it.result?.first_leg_order_cost_cny ?? NaN),
        format: (it) => `￥${fmtNum(it.result?.first_leg_order_cost_cny)}`,
      },
      {
        key: "fba_fee_usd",
        label: "尾程配送费 ($)",
        raw: (it) => Number(it.result?.fba_fee_usd ?? NaN),
        format: (it) => `$${fmtNum(it.result?.fba_fee_usd)}`,
      },
      {
        key: "commission_amount_usd",
        label: "类目佣金 ($)",
        raw: (it) => Number(it.result?.commission_amount_usd ?? NaN),
        format: (it) =>
          `$${fmtNum(it.result?.commission_amount_usd)} (${fmtPct(it.result?.commission_rate)})`,
      },
      {
        key: "return_cost_cny",
        label: "平均退货费用 (￥)",
        raw: (it) => Number(it.result?.return_cost_cny ?? NaN),
        format: (it) => `￥${fmtNum(it.result?.return_cost_cny)}`,
      },
      {
        key: "fba_total_cny",
        label: "FBA 费用合计 (￥)",
        raw: (it) => Number(it.result?.fba_total_cny ?? NaN),
        format: (it) => `￥${fmtNum(it.result?.fba_total_cny)}`,
      },
      {
        key: "advance_cost_cny",
        label: "前期垫资成本 (￥)",
        raw: (it) => Number(it.result?.advance_cost_cny ?? NaN),
        format: (it) => `￥${fmtNum(it.result?.advance_cost_cny)}`,
      },
    ],
  },
  {
    title: "03 关键假设与参数",
    rows: [
      {
        key: "ad_rate",
        label: "广告占比",
        raw: (it) => Number(it.result?.ad_rate ?? NaN),
        format: (it) => fmtPct(it.result?.ad_rate),
      },
      {
        key: "vat_rate",
        label: "VAT 占比",
        raw: (it) => Number(it.result?.vat_rate ?? NaN),
        format: (it) => fmtPct(it.result?.vat_rate),
      },
      {
        key: "misc_rate",
        label: "其他杂费占比",
        raw: (it) => Number(it.result?.misc_rate ?? NaN),
        format: (it) => fmtPct(it.result?.misc_rate),
      },
      {
        key: "return_rate",
        label: "退货率",
        raw: (it) => Number(it.result?.return_rate ?? NaN),
        format: (it) => fmtPct(it.result?.return_rate),
      },
      {
        key: "exchange_rate",
        label: "汇率快照",
        raw: (it) => Number(it.result?.exchange_rate ?? NaN),
        format: (it) => fmtNum(it.result?.exchange_rate, 4),
      },
      {
        key: "size_tier_label",
        label: "尺寸分段",
        raw: (it) => it.result?.size_tier_label || "",
        format: (it) => it.result?.size_tier_label || "--",
      },
      {
        key: "bill_weight_lb",
        label: "计费重 (lb)",
        raw: (it) => Number(it.result?.bill_weight_lb ?? NaN),
        format: (it) => `${fmtNum(it.result?.bill_weight_lb, 3)} lb`,
      },
    ],
  },
];

const visibleGroups = computed(() => {
  const items = activeItems.value;
  if (items.length < 2) return [];

  return METRIC_GROUPS.map((g) => {
    const builtRows = g.rows
      .map((r) => {
        const texts = items.map((it) => r.format(it));
        const hasDiff = new Set(texts).size > 1;

        // 标注最优 / 最低（仅当存在差异时高亮，避免全一样时每列都打标）
        let bestVal = null;
        if (hasDiff && r.highlight) {
          const nums = items
            .map((it) => r.raw(it))
            .filter((n) => typeof n === "number" && Number.isFinite(n));
          if (nums.length) {
            bestVal = r.highlight === "max" ? Math.max(...nums) : Math.min(...nums);
          }
        }

        const cells = items.map((it, idx) => {
          const val = r.raw(it);
          let badge = null;
          if (bestVal !== null && typeof val === "number" && val === bestVal) {
            badge = r.highlight === "max" ? "best" : "lowest";
          }
          return {
            text: texts[idx],
            badge,
            danger: r.isDanger ? r.isDanger(it) : false,
          };
        });

        return {
          key: r.key,
          label: r.label,
          hasDiff,
          cells,
        };
      })
      .filter((row) => !onlyDiff.value || row.hasDiff);

    return { title: g.title, rows: builtRows };
  }).filter((g) => g.rows.length > 0);
});
</script>

<style lang="scss" scoped>
.compare-wrap {
  min-height: 220px;
}

.compare-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-bottom: 14px;
  padding: 10px 14px;
  border-radius: 10px;
  background: var(--el-fill-color-light);
}

.compare-product {
  display: flex;
  align-items: center;
  gap: 10px;
}

.compare-product__no {
  font-weight: 700;
  color: var(--el-text-color-primary);
  font-variant-numeric: tabular-nums;
}

.compare-product__name {
  color: var(--el-text-color-regular);
  font-size: 13px;
}

.compare-table-scroll {
  overflow-x: auto;
  max-height: 64vh;
  overflow-y: auto;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
}

.compare-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;

  th,
  td {
    padding: 10px 14px;
    border-bottom: 1px solid var(--el-border-color-lighter);
    text-align: left;
    vertical-align: middle;
  }

  thead th {
    position: sticky;
    top: 0;
    z-index: 2;
    background: var(--el-fill-color-light);
    font-weight: 600;
    color: var(--el-text-color-primary);
  }
}

.compare-table__metric-col {
  width: 180px;
  min-width: 160px;
}

.compare-table__plan-col {
  min-width: 165px;
}

.plan-head__top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
}

.plan-head__name {
  font-weight: 600;
  max-width: 150px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.plan-head__sub {
  margin-top: 3px;
  font-size: 11px;
  font-weight: 400;
  color: var(--el-text-color-secondary);
}

.compare-table__group-row td {
  background: var(--el-fill-color-lighter);
  font-size: 12px;
  font-weight: 700;
  color: var(--el-color-primary);
  padding: 7px 14px;
}

.is-diff-row td {
  background: var(--el-color-primary-light-9);
}

.compare-table__label {
  color: var(--el-text-color-regular);
  font-weight: 500;
  display: flex;
  align-items: center;
  gap: 6px;
}

.diff-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--el-color-primary);
  display: inline-block;
}

.compare-table__cell {
  color: var(--el-text-color-primary);
}

.is-best {
  font-weight: 700;
  color: var(--el-color-success);
}

.is-lowest {
  font-weight: 700;
  color: var(--el-color-primary);
}

.is-danger-val {
  color: var(--el-color-danger);
  font-weight: 600;
}

.cell-badge {
  margin-left: 6px;
  padding: 1px 6px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
}

.cell-badge--best {
  background: var(--neon, #b4ff39);
  color: var(--neon-on, #000000);
}

.cell-badge--low {
  background: var(--el-color-primary-light-8);
  color: var(--el-color-primary);
}

.num {
  font-variant-numeric: tabular-nums;
}
</style>
