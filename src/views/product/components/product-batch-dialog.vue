<template>
  <el-dialog
    :model-value="modelValue"
    :title="dialogTitle"
    width="860px"
    top="5vh"
    destroy-on-close
    :close-on-click-modal="false"
    class="cy-batch-dialog"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div v-if="mode === 'create'" class="batch-prefill-tip">
      已自动带入上一批次的采购、包装尺寸、头程与销售参数，预计送达时间与批次备注已清空，请按本次补货实际调整。
    </div>

    <div class="batch-dialog__scroll">
      <el-form
        ref="formRef"
        :model="form"
        :rules="PRODUCT_BATCH_RULES"
        label-width="130px"
      >
        <ProductFormFields
          v-model="form"
          mode="batch"
          :lock-delivery="mode === 'edit' && lockDelivery"
        />
      </el-form>
    </div>

    <template #footer>
      <div class="batch-dialog__footer">
        <el-button @click="emit('update:modelValue', false)">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSubmit">
          {{ mode === "create" ? "确认新增补货" : "保存修改" }}
        </el-button>
      </div>
    </template>
  </el-dialog>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import ProductFormFields from "./product-form-fields.vue";
import { PRODUCT_BATCH_RULES } from "../rules.js";
import { createProductBatch, updateProductBatch } from "@/api/product.js";

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  mode: { type: String, default: "create" }, // create | edit
  productId: { type: [Number, String], default: null },
  productSku: { type: String, default: "" },
  initialData: { type: Object, default: null },
  lockDelivery: { type: Boolean, default: false },
});

const emit = defineEmits(["update:modelValue", "saved"]);

const formRef = ref();
const saving = ref(false);

const createEmptyBatchForm = () => ({
  source_url: "",
  supplier: "",
  purchase_price: null,
  moq: null,
  package_cost: null,
  avg_domestic_shipping: null,
  misc_cost_items: [],
  tariff_fee: null,
  packaged_weight_g: null,
  length_cm: null,
  width_cm: null,
  height_cm: null,
  first_leg_method_code: "",
  shipping_method: "SELF_CARRIER",
  logistics_provider: "",
  first_leg_unit_price: null,
  shipping_total_fee_usd: null,
  total_units: null,
  shipping_total_fee_cny: null,
  expected_delivery_date: null,
  expected_delivery_end_date: null,
  actual_delivery_time: null,
  delivery_status: "NOT_SET",
  delay_days: null,
  list_price_usd: null,
  competitor_price_usd: null,
  monthly_sales_est: null,
  first_batch_qty: null,
  remark: "",
});

const form = ref(createEmptyBatchForm());

const dialogTitle = computed(() => {
  if (props.mode === "create") {
    return props.productSku
      ? `新增补货批次 · ${props.productSku}`
      : "新增补货批次";
  }
  const bNo = props.initialData?.batch_no || "";
  const seq = props.initialData?.batch_seq;
  return seq
    ? `编辑第 ${seq} 批 · ${bNo}`
    : `编辑批次${bNo ? " · " + bNo : ""}`;
});

const cloneMiscItems = list => {
  if (!Array.isArray(list)) return [];
  return list.map(i => ({ name: i?.name ?? "", amount: i?.amount ?? null }));
};

const initForm = () => {
  const base = createEmptyBatchForm();
  const src = props.initialData || {};
  if (props.mode === "edit") {
    form.value = {
      ...base,
      ...src,
      shipping_method: src.shipping_method || "SELF_CARRIER",
      misc_cost_items: cloneMiscItems(src.misc_cost_items),
    };
  } else {
    // 新增补货：自动带入上一批采购/包装/头程/销售参数，清空预计送达、实际送达与备注
    form.value = {
      ...base,
      source_url: src.source_url ?? "",
      supplier: src.supplier ?? "",
      purchase_price: src.purchase_price ?? null,
      moq: src.moq ?? null,
      package_cost: src.package_cost ?? null,
      avg_domestic_shipping: src.avg_domestic_shipping ?? null,
      misc_cost_items: cloneMiscItems(src.misc_cost_items),
      tariff_fee: src.tariff_fee ?? null,
      packaged_weight_g: src.packaged_weight_g ?? null,
      length_cm: src.length_cm ?? null,
      width_cm: src.width_cm ?? null,
      height_cm: src.height_cm ?? null,
      first_leg_method_code: src.first_leg_method_code ?? "",
      shipping_method: src.shipping_method || "SELF_CARRIER",
      logistics_provider: src.logistics_provider ?? "",
      first_leg_unit_price: src.first_leg_unit_price ?? null,
      shipping_total_fee_usd: src.shipping_total_fee_usd ?? null,
      total_units: src.total_units ?? null,
      shipping_total_fee_cny: src.shipping_total_fee_cny ?? null,
      list_price_usd: src.list_price_usd ?? null,
      competitor_price_usd: src.competitor_price_usd ?? null,
      monthly_sales_est: src.monthly_sales_est ?? null,
      first_batch_qty: src.first_batch_qty ?? null,
      expected_delivery_date: null,
      expected_delivery_end_date: null,
      actual_delivery_time: null,
      delivery_status: "NOT_SET",
      delay_days: null,
      remark: "",
    };
  }
};

watch(
  () => props.modelValue,
  val => {
    if (val) initForm();
  },
  { immediate: true }
);

const handleSubmit = async () => {
  try {
    await formRef.value?.validate();
  } catch {
    return;
  }

  saving.value = true;
  try {
    const payload = { ...form.value };
    delete payload.fba_fee;
    delete payload.shipments;
    delete payload.linked_shipment_count;
    delete payload.profit_calc_count;

    if (props.mode === "create") {
      payload.product_id = Number(props.productId);
      await createProductBatch(payload);
      ElMessage.success("新增补货批次成功");
    } else {
      await updateProductBatch(props.initialData.id, payload);
      ElMessage.success("批次信息已更新");
    }
    emit("update:modelValue", false);
    emit("saved");
  } catch (err) {
    ElMessage.error(err?.message || "保存失败");
  } finally {
    saving.value = false;
  }
};
</script>

<style scoped lang="scss">
.batch-prefill-tip {
  margin-bottom: 12px;
  padding: 10px 14px;
  border-radius: 10px;
  background-color: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-size: 13px;
  line-height: 1.5;
}

.batch-dialog__scroll {
  max-height: 65vh;
  overflow-y: auto;
  padding-right: 4px;
}

.batch-dialog__footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}
</style>
