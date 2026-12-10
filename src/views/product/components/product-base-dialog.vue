<template>
  <el-dialog
    :model-value="modelValue"
    :title="dialogTitle"
    width="860px"
    top="5vh"
    destroy-on-close
    :close-on-click-modal="false"
    class="cy-base-dialog"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="base-dialog__scroll">
      <el-form
        ref="formRef"
        :model="form"
        :rules="PRODUCT_BASE_RULES"
        label-width="140px"
      >
        <ProductFormFields v-model="form" mode="base" />
      </el-form>
    </div>

    <template #footer>
      <div class="base-dialog__footer">
        <el-button @click="emit('update:modelValue', false)">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSubmit">
          保存修改
        </el-button>
      </div>
    </template>
  </el-dialog>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import ProductFormFields from "./product-form-fields.vue";
import { PRODUCT_BASE_RULES } from "../rules.js";
import { updateProduct } from "@/api/product.js";

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  productData: { type: Object, default: null },
});

const emit = defineEmits(["update:modelValue", "saved"]);

const formRef = ref();
const saving = ref(false);

const createEmptyBaseForm = () => ({
  id: null,
  product_sku: "",
  spu_code: "",
  name_cn: "",
  name_en: "",
  main_image: "",
  category_code: "",
  competitor_asin: "",
  net_weight_g: null,
  product_length_cm: null,
  product_width_cm: null,
  product_height_cm: null,
  status: "DRAFT",
  remark: "",
});

const form = ref(createEmptyBaseForm());

const dialogTitle = computed(() => {
  const sku = props.productData?.product_sku;
  return sku ? `编辑产品基础信息 · ${sku}` : "编辑产品基础信息";
});

const initForm = () => {
  const d = props.productData || {};
  form.value = {
    id: d.id ?? null,
    product_sku: d.product_sku || "",
    spu_code: d.spu_code || "",
    name_cn: d.name_cn || "",
    name_en: d.name_en || "",
    main_image: d.main_image || "",
    category_code: d.category_code || "",
    competitor_asin: d.competitor_asin || "",
    net_weight_g: d.net_weight_g ?? null,
    product_length_cm: d.product_length_cm ?? null,
    product_width_cm: d.product_width_cm ?? null,
    product_height_cm: d.product_height_cm ?? null,
    status: d.status || "DRAFT",
    remark: d.remark || "",
  };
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

  if (!props.productData?.id) return;
  saving.value = true;
  try {
    await updateProduct(props.productData.id, form.value);
    ElMessage.success("产品基础信息已保存");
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
.base-dialog__scroll {
  max-height: 68vh;
  overflow-y: auto;
  padding-right: 4px;
}

.base-dialog__footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}
</style>
