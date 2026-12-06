<template>
  <el-dialog
    :model-value="modelValue"
    :title="dialogTitle"
    width="560px"
    destroy-on-close
    @close="handleClose"
  >
    <div class="bind-dialog">
      <div class="bind-summary">
        <div class="bind-summary__title">
          待关联测算记录（共 {{ records.length }} 条）
        </div>
        <div class="bind-summary__list">
          <div
            v-for="item in records"
            :key="item.result_id"
            class="bind-summary__row"
          >
            <span class="bind-summary__name">{{ item.plan_name || item.plan_no }}</span>
            <span class="bind-summary__meta num">
              ${{ fmtNum(item.sale_price_usd) }} · {{ fmtTime(item.calc_at) }}
            </span>
          </div>
        </div>
      </div>

      <el-form label-position="top" class="bind-form">
        <el-form-item label="目标产品" required>
          <el-select
            v-model="targetProductId"
            filterable
            remote
            clearable
            placeholder="输入产品编号或中文名搜索目标产品"
            :remote-method="searchProducts"
            :loading="optionsLoading"
            class="full"
            @change="handleTargetChange"
          >
            <el-option
              v-for="opt in productOptions"
              :key="opt.value"
              :label="opt.label"
              :value="opt.value"
            />
          </el-select>
        </el-form-item>

        <div v-if="targetProductId" class="fba-sync-box" v-loading="checkingTarget">
          <el-checkbox v-model="syncFbaFee">
            同步更新该产品的 FBA 费用速览（<code>product_fba_fee</code>）
          </el-checkbox>
          <div v-if="isOlderThanTargetFba" class="fba-sync-box__warn">
            待合并记录最新时间（{{ fmtTime(latestRecordCalcAt) }}）早于该产品当前 FBA
            费用更新时间（{{ fmtTime(targetFbaCalcAt) }}），已默认取消勾选，避免旧数据覆盖新测算。
          </div>
          <div v-else class="fba-sync-box__tip">
            {{
              targetFbaCalcAt
                ? `该产品当前 FBA 费用更新于 ${fmtTime(targetFbaCalcAt)}，勾选后将以本次最新记录覆盖。`
                : "该产品尚未回写过 FBA 费用，建议勾选以同步更新产品档案的 FBA 费用速览。"
            }}
          </div>
        </div>
      </el-form>
    </div>

    <template #footer>
      <el-button @click="handleClose">取消</el-button>
      <el-button
        type="primary"
        :loading="submitting"
        :disabled="!targetProductId"
        @click="handleSubmit"
      >
        确认关联
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import {
  getProductOptions,
  getProductProfitCount,
  bindProfitRecordsProduct,
} from "@/api/profit.js";

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  /** 待关联的记录数组，每项至少包含 result_id / plan_name / plan_no / sale_price_usd / calc_at */
  records: { type: Array, default: () => [] },
  /** 模式：bind（未关联归并） / change（更换关联产品） */
  mode: { type: String, default: "bind" },
});

const emit = defineEmits(["update:modelValue", "success"]);

const targetProductId = ref(null);
const productOptions = ref([]);
const optionsLoading = ref(false);
const checkingTarget = ref(false);
const targetFbaCalcAt = ref(null);
const syncFbaFee = ref(true);
const submitting = ref(false);

const dialogTitle = computed(() =>
  props.mode === "change"
    ? "更换关联产品"
    : props.records.length > 1
    ? "批量合并测算记录到产品"
    : "关联测算记录到产品"
);

const latestRecordCalcAt = computed(() => {
  let latest = null;
  for (const r of props.records || []) {
    if (!r.calc_at) continue;
    if (!latest || String(r.calc_at) > String(latest)) {
      latest = r.calc_at;
    }
  }
  return latest;
});

const isOlderThanTargetFba = computed(() => {
  if (!targetFbaCalcAt.value || !latestRecordCalcAt.value) return false;
  return new Date(latestRecordCalcAt.value).getTime() < new Date(targetFbaCalcAt.value).getTime();
});

const searchProducts = async (keyword = "") => {
  optionsLoading.value = true;
  try {
    const list = await getProductOptions(keyword);
    productOptions.value = (list || []).map((o) => ({
      value: Number(o.code),
      label: o.name,
    }));
  } catch (e) {
    /* ignore */
  } finally {
    optionsLoading.value = false;
  }
};

const handleTargetChange = async (pid) => {
  targetFbaCalcAt.value = null;
  if (!pid) {
    syncFbaFee.value = true;
    return;
  }
  checkingTarget.value = true;
  try {
    const info = await getProductProfitCount(pid);
    targetFbaCalcAt.value = info?.fba_fee_calc_at || null;
    // 若待合并记录比产品已有 FBA 费用更旧，默认不勾选；否则默认勾选
    syncFbaFee.value = !isOlderThanTargetFba.value;
  } catch (e) {
    syncFbaFee.value = true;
  } finally {
    checkingTarget.value = false;
  }
};

watch(
  () => props.modelValue,
  (visible) => {
    if (visible) {
      targetProductId.value = null;
      targetFbaCalcAt.value = null;
      syncFbaFee.value = true;
      searchProducts("");
    }
  }
);

const handleClose = () => {
  emit("update:modelValue", false);
};

const handleSubmit = async () => {
  if (!targetProductId.value) {
    ElMessage.warning("请先选择目标产品");
    return;
  }
  const ids = (props.records || []).map((r) => r.result_id).filter(Boolean);
  if (!ids.length) return;

  submitting.value = true;
  try {
    const res = await bindProfitRecordsProduct({
      result_ids: ids,
      target_product_id: targetProductId.value,
      sync_fba_fee: syncFbaFee.value,
    });
    ElMessage.success(
      `已成功关联 ${res?.updated_count || ids.length} 条测算记录${
        res?.synced_fba_fee ? "，并已更新产品 FBA 费用速览" : ""
      }`
    );
    emit("success");
    handleClose();
  } catch (e) {
    /* ignore */
  } finally {
    submitting.value = false;
  }
};

const fmtNum = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n.toFixed(2) : "--";
};

const fmtTime = (v) => {
  if (!v) return "--";
  return String(v).replace("T", " ").slice(0, 16);
};
</script>

<style lang="scss" scoped>
.bind-dialog {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.bind-summary {
  background: var(--el-fill-color-light);
  border-radius: 10px;
  padding: 12px 14px;
}

.bind-summary__title {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  margin-bottom: 8px;
}

.bind-summary__list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 150px;
  overflow-y: auto;
}

.bind-summary__row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  font-size: 12px;
}

.bind-summary__name {
  color: var(--el-text-color-primary);
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.bind-summary__meta {
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}

.bind-form {
  .full {
    width: 100%;
  }
}

.fba-sync-box {
  background: var(--el-fill-color-light);
  border-radius: 10px;
  padding: 12px 14px;
}

.fba-sync-box__tip {
  margin-top: 6px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  line-height: 1.5;
}

.fba-sync-box__warn {
  margin-top: 6px;
  font-size: 12px;
  color: var(--el-color-warning);
  line-height: 1.5;
}

.num {
  font-variant-numeric: tabular-nums;
}
</style>
