<template>
  <div class="product-form">
    <el-card shadow="never" class="block-card">
      <template #header>
        <div class="card-header">
          <span class="cy-page-mark" aria-hidden="true">
            <i class="iconfont icon-product-add"></i>
          </span>
          <span class="card-title">录入产品信息</span>
          <span class="card-sub"
            >字段与数据库 product 表一一对应，带 * 为必填</span
          >
        </div>
      </template>

      <el-form ref="formRef" :model="form" :rules="rules" label-width="140px">
        <ProductFormFields v-model="form" ref="fieldsRef" />
      </el-form>
    </el-card>

    <div class="footer-bar">
      <el-button type="primary" :loading="submitting" @click="handleSubmit"
        >提交</el-button
      >
      <el-button @click="handleReset">重置</el-button>
      <el-button @click="handleBack">返回列表</el-button>
    </div>
  </div>
</template>

<script setup>
import { ref } from "vue";
import { storeToRefs } from "pinia";
import { ElMessage } from "element-plus";
import { useCommon } from "@/hooks/useCommon.js";
import { createProduct } from "@/api/product.js";
// 录入草稿：切菜单 / 刷新都保留，详见 stores/productDraft.js 顶部说明
import { useProductDraftStore } from "@/stores/productDraft.js";
import ProductFormFields from "../components/product-form-fields.vue";
import { PRODUCT_FORM_RULES } from "../rules.js";

const { toPage } = useCommon();

const formRef = ref();
const fieldsRef = ref();
const submitting = ref(false);

// 默认表单：与 product 表字段同名，新增时直接整体提交
const createDefaultForm = () => ({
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
  source_url: "",
  supplier: "",
  purchase_price: null,
  moq: null,
  package_cost: null,
  avg_domestic_shipping: null,
  misc_cost_items: [],
  packaged_weight_g: null,
  length_cm: null,
  width_cm: null,
  height_cm: null,
  size_tier_code: null, // 由长/宽/高 + 含包装实重自动匹配，不手工填
  first_leg_method_code: "",
  // 配送方式：默认自选承运人（历史上只有这一种模式）。
  // ⚠️ 系统里有两个「配送总费用」，按配送方式二选一，别互相换算：
  //    亚马逊SEND → shipping_total_fee_usd（$）；自己选择承运人 → shipping_total_fee_cny（￥）。
  //    两者币种与来源都不同，表单按配送方式条件显示，同一时刻只会看到其中一个。
  shipping_method: "SELF_CARRIER",
  logistics_provider: "",
  first_leg_unit_price: null,
  shipping_total_fee_usd: null, // 仅亚马逊SEND：当前产品的配送费（$），不是整票费用
  total_units: null, // 当前产品的总数量（件），不记单票货件总数
  shipping_total_fee_cny: null, // 仅自己选择承运人：当前产品的配送费（￥），与头程单价同组
  // 预计送达时间段：填了就是「配送中」；实际送达时间与状态由「确认送达」写入，前端不传
  expected_delivery_date: null,
  expected_delivery_end_date: null,
  tariff_fee: null,
  list_price_usd: null,
  competitor_price_usd: null,
  monthly_sales_est: null,
  first_batch_qty: null,
  status: "DRAFT",
  remark: "",
});

/* ------------------------------------------------------------------ */
/* 表单改为「草稿箱」：切菜单 / 刷新都不丢                              */
/* ------------------------------------------------------------------
   原来这里是一行 `const form = ref(createDefaultForm())`。但 main.vue 的
   <router-view> 没有 keep-alive，切到别的菜单会直接销毁本组件；按 F5 则会
   重建整个 Vue 应用 —— 两种情况这个局部 ref 都会没，回来又是空白表单。

   现在把 form 放进 Pinia（生命周期跟着整个应用），并给 store 配 persist
   落 localStorage。于是：
     · 切到别的菜单再回来 → store 还在，数据原样恢复；
     · 刷新浏览器 → persist 在 useStore() 那一刻就同步灌回了草稿；
     · 只有「手动点重置 / 提交成功 / 下次登录」才会清空（见下方与
       utils/common.js、views/login.vue 的清理）。

   ⚠️ 用「默认表单打底 + 草稿值覆盖」而不是拿草稿整个替换：以后
      createDefaultForm() 加了新字段，旧草稿里缺的也能补上默认值，
      模板不会读到 undefined、提交也不会少字段。默认表单仍只在本文件
      定义一处，store 里不重复写。
   ⚠️ 只影响「新增录入」这一页：详情页编辑态的 form 来自后端
      getProductDetail()，不 import 这个 store，不会被草稿污染。        */
const draft = useProductDraftStore();
draft.initForm({ ...createDefaultForm(), ...(draft.form || {}) });

// storeToRefs 拿到的 ref 与原来的局部 ref 用法完全一样（都是 .value 可读写），
// 所以模板里的 v-model="form"、下面的 form.value.xxx、{ ...form.value }
// 一行都不用改；任何写入都会自动同步回 store 并触发 persist 落盘。
const { form } = storeToRefs(draft);

// 校验规则与详情页编辑态共用同一份，加字段只改 rules.js 一处
const rules = PRODUCT_FORM_RULES;

// 提交
const handleSubmit = () => {
  // 子组件还在上传时拦一下：此刻 main_image 仍是旧值或空串，
  // 放行会让用户以为图传了、实际存进库的却没有。

  if (fieldsRef.value?.isImageUploading?.()) {
    ElMessage.warning("主图还在上传中，请稍候");
    return;
  }
  if (!formRef.value) return;
  formRef.value.validate((valid) => {
    if (!valid) return;
    submitting.value = true;
    createProduct({ ...form.value })
      .then(() => {
        ElMessage.success("产品录入成功");
        handleReset();
        toPage("ProductList");
      })
      .finally(() => {
        submitting.value = false;
      });
  });
};

// 重置：用户手动清除的唯一入口，提交成功后也复用它。
// form 现在是 storeToRefs 出来的 ref，赋值会同步写回 store 并触发 persist，
// 所以「清空后切页 / 刷新」仍是空白，不会又冒出上一段草稿。
// 注意不清 localStorage 的 key：留一份「默认空表单」是安全的，真正的
// 跨会话清空由登录成功 / 退出登录负责，避免刷新一次就丢掉未填完的内容。
const handleReset = () => {
  form.value = createDefaultForm();
  fieldsRef.value?.resetLocal();
  formRef.value?.clearValidate();
};

// 返回列表
const handleBack = () => {
  toPage("ProductList");
};
</script>

<style lang="scss" scoped>
.product-form {
  .block-card {
    /* 页面外壳（card-shell 的内容卡）已经是唯一可见的外框，这里再描一道
       深色边就成了「卡套卡」。把 el-card 降级成纯布局容器：透明、无边框、
       无阴影，标题与 6 张分节卡直接落在外壳上，视觉层次只留「外壳 + 分节」。
       ⚠️ el-card 的 header/body 自带 20px padding，不去会与外层卡的
       24px 内边距叠加，6 张分节卡被挤到中间一条窄带里。 */
    --el-card-border-color: transparent;
    border: 0;
    background-color: transparent;
    box-shadow: none;

    :deep(.el-card__header) {
      padding: 0 0 var(--cy-header-mb, 16px);
      border-bottom: 0;
    }

    :deep(.el-card__body) {
      padding: 0;
    }
  }

  .card-header {
    display: flex;
    align-items: baseline;
    gap: 12px;
    flex-wrap: wrap;
  }

  .card-title {
    font-size: var(--cy-text-h1, 20px);
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  .card-sub {
    font-size: var(--cy-text-sub, 13px);
    color: var(--el-text-color-secondary);
  }

  .footer-bar {
    position: sticky;
    bottom: -12px;
    z-index: 10;
    display: flex;
    align-items: center;
    gap: 12px;
    margin-top: var(--cy-card-gap, 16px);
    padding: 12px 0;
    background-color: var(--cy-card-surface, var(--el-bg-color));
    border-top: 1px solid var(--el-border-color-lighter);
  }
}
</style>
