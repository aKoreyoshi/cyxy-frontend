<template>
  <el-dialog
    :model-value="visible"
    :title="form.id ? '编辑亚马逊货件' : '新增亚马逊货件'"
    width="780px"
    top="5vh"
    destroy-on-close
    @update:model-value="$emit('update:visible', $event)"
  >
    <el-form :model="form" label-position="top" class="sf-form">
      <!-- 01 货件基础信息 -->
      <section class="sf-section">
        <div class="sf-section__head">
          <span class="sf-section__num">01</span>
          <span class="sf-section__title">货件基础信息</span>
        </div>
        <div class="sf-grid sf-grid--3">
          <el-form-item label="FBA 货件编号" required>
            <el-input
              v-model="form.shipment_code"
              placeholder="如 FBA19VXK6YWL"
              maxlength="64"
            />
          </el-form-item>
          <el-form-item label="货件名称 / 批次备注">
            <el-input v-model="form.shipment_name" placeholder="如 11月美森补货第1批" maxlength="128" />
          </el-form-item>
          <el-form-item label="目的 FBA 仓库">
            <el-input v-model="form.destination_fc" placeholder="如 ONT8、LAX9" maxlength="32" />
          </el-form-item>

          <el-form-item label="配送方式">
            <el-select v-model="form.shipping_method" style="width: 100%">
              <el-option label="自选承运人 (SELF_CARRIER)" value="SELF_CARRIER" />
              <el-option label="亚马逊 SEND (AMAZON_SEND)" value="AMAZON_SEND" />
            </el-select>
          </el-form-item>
          <el-form-item label="货代 / 物流商名称">
            <el-input v-model="form.logistics_provider" placeholder="如 纽酷国际物流" maxlength="64" />
          </el-form-item>
          <el-form-item label="渠道名称">
            <el-input v-model="form.delivery_channel" placeholder="如 A-美森特快 / UPS海派" maxlength="64" />
          </el-form-item>

          <el-form-item label="实际发货 / 入仓日期">
            <el-date-picker
              v-model="form.shipped_date"
              type="date"
              value-format="YYYY-MM-DD"
              placeholder="选择日期"
              style="width: 100%"
            />
          </el-form-item>
          <el-form-item label="预计送达时间段" class="sf-span-2">
            <el-date-picker
              v-model="expectedDeliveryRange"
              type="daterange"
              range-separator="至"
              start-placeholder="开始日期"
              end-placeholder="结束日期"
              value-format="YYYY-MM-DD"
              clearable
              style="width: 100%"
            />
          </el-form-item>
        </div>

        <div class="sf-grid sf-grid--4 sf-grid--mt">
          <el-form-item label="当前业务状态">
            <el-select v-model="form.shipment_status" style="width: 100%">
              <el-option label="待发货" value="PENDING" />
              <el-option label="运输中" value="IN_TRANSIT" />
              <el-option label="清关中" value="CUSTOMS" />
              <el-option label="已签收" value="DELIVERED" />
              <el-option label="已入仓归档" value="CLOSED" />
              <el-option label="异常" value="EXCEPTION" />
            </el-select>
          </el-form-item>

          <el-form-item label="总箱数 (CTN)">
            <el-input-number v-model="form.box_count" :min="0" controls-position="right" style="width: 100%" />
          </el-form-item>
          <el-form-item label="发货总件数">
            <el-input-number
              v-model="form.total_units"
              :min="0"
              controls-position="right"
              placeholder="留空自动汇总"
              style="width: 100%"
            />
          </el-form-item>
          <el-form-item label="站点">
            <el-select v-model="form.marketplace_code" style="width: 100%">
              <el-option label="美国站 (US)" value="US" />
              <el-option label="加拿大站 (CA)" value="CA" />
              <el-option label="欧洲站 (EU)" value="EU" />
              <el-option label="日本站 (JP)" value="JP" />
            </el-select>
          </el-form-item>
        </div>
      </section>

      <!-- 02 头程海/空运船期信息（选填） -->
      <section class="sf-section">
        <div class="sf-section__head">
          <span class="sf-section__num">02</span>
          <span class="sf-section__title">头程船期 / 航次信息（选填）</span>
        </div>
        <div class="sf-grid sf-grid--3">
          <el-form-item label="起运港">
            <el-input v-model="form.origin_port" placeholder="如 SHA、SZX" maxlength="32" />
          </el-form-item>
          <el-form-item label="目的港">
            <el-input v-model="form.destination_port" placeholder="如 LGB、LAX" maxlength="32" />
          </el-form-item>
          <el-form-item label="船名航次 / 航班号">
            <el-input v-model="form.vessel_voyage" placeholder="如 Kaimana Hila 078E" maxlength="128" />
          </el-form-item>
          <el-form-item label="开船 / 起飞日期 (ETD)">
            <el-date-picker
              v-model="form.etd_date"
              type="date"
              value-format="YYYY-MM-DD"
              placeholder="选择开船日"
              style="width: 100%"
            />
          </el-form-item>
          <el-form-item label="预计到港日期 (ETA)">
            <el-date-picker
              v-model="form.eta_date"
              type="date"
              value-format="YYYY-MM-DD"
              placeholder="选择到港日"
              style="width: 100%"
            />
          </el-form-item>
          <el-form-item label="备注">
            <el-input v-model="form.remark" placeholder="可选备注" maxlength="500" />
          </el-form-item>
        </div>
      </section>

      <!-- 03 追踪单号（头程货代 + 尾程快递双角色） -->
      <section class="sf-section">
        <div class="sf-section__head">
          <span class="sf-section__num">03</span>
          <span class="sf-section__title">追踪单号（支持货代头程 + 尾程快递）</span>
          <el-button link type="primary" size="small" style="margin-left: auto" @click="addTrackingRow">
            + 添加单号
          </el-button>
        </div>

        <div v-if="form.trackings.length === 0" class="sf-empty">
          暂未添加追踪单号，可先保存货件，后续在详情抽屉随时补充。
        </div>

        <div v-for="(tr, idx) in form.trackings" :key="idx" class="sf-row-line">
          <el-select
            v-model="tr.track_role"
            style="width: 140px; flex-shrink: 0"
            @change="handleRoleChange(tr)"
          >
            <el-option label="头程货代" value="FORWARDER" />
            <el-option label="尾程快递" value="LAST_MILE" />
          </el-select>

          <el-select
            v-model="tr.carrier_id"
            filterable
            clearable
            :placeholder="tr.track_role === 'FORWARDER' ? '必选货代物流商' : '承运商（留空自动识别）'"
            style="width: 210px; flex-shrink: 0"
          >
            <el-option
              v-for="c in getCarrierListByRole(tr.track_role)"
              :key="c.id"
              :label="`${c.carrier_name} (${c.track17_code})`"
              :value="c.id"
            />
          </el-select>

          <el-input
            v-model="tr.tracking_number"
            :placeholder="tr.track_role === 'FORWARDER' ? '货代单号或客户单号' : 'UPS / FedEx 追踪号'"
            maxlength="64"
          />

          <el-button link type="danger" @click="form.trackings.splice(idx, 1)">移除</el-button>
        </div>
      </section>

      <!-- 04 关联系统产品（选填） -->
      <section class="sf-section">
        <div class="sf-section__head">
          <span class="sf-section__num">04</span>
          <span class="sf-section__title">关联系统产品（选填）</span>
          <el-button link type="primary" size="small" style="margin-left: auto" @click="addItemRow">
            + 关联产品
          </el-button>
        </div>

        <div v-if="form.items.length === 0" class="sf-empty">
          未关联具体产品（允许不绑产品直接管理货件）。
        </div>

        <div v-for="(it, idx) in form.items" :key="idx" class="sf-row-line">
          <el-select
            v-model="it.product_id"
            filterable
            placeholder="搜索产品 SKU 或中文名"
            style="flex: 1"
            @change="val => handleItemProductChange(it, val)"
          >
            <el-option
              v-for="p in productOptions"
              :key="p.id"
              :label="`${p.product_sku || p.product_no} · ${p.name_cn}`"
              :value="p.id"
            />
          </el-select>
          <el-select
            v-model="it.batch_id"
            clearable
            placeholder="选择补货批次"
            :disabled="!it.product_id"
            style="width: 210px; flex-shrink: 0"
          >
            <el-option
              v-for="b in batchOptionsMap[it.product_id] || []"
              :key="b.id"
              :label="b.label"
              :value="b.id"
            />
          </el-select>
          <el-input-number
            v-model="it.quantity_shipped"
            :min="0"
            controls-position="right"
            placeholder="发货件数"
            style="width: 120px; flex-shrink: 0"
          />
          <el-button link type="danger" @click="form.items.splice(idx, 1)">移除</el-button>
        </div>
      </section>
    </el-form>

    <template #footer>
      <el-button @click="$emit('update:visible', false)">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="handleSubmit">
        {{ form.id ? "保存修改" : "创建货件" }}
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup>
import { computed, reactive, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import { createShipment, updateShipment, getCarrierOptions } from "@/api/shipment.js";
import { getProductBatchOptions } from "@/api/product.js";
import request from "@/utils/request.js";

const props = defineProps({
  visible: { type: Boolean, default: false },
  initialData: { type: Object, default: null },
});

const emit = defineEmits(["update:visible", "saved"]);

const submitting = ref(false);
const carrierOptions = reactive({ forwarders: [], last_miles: [] });
const productOptions = ref([]);
const batchOptionsMap = reactive({});

async function ensureBatchOptions(productId) {
  if (!productId) return [];
  if (batchOptionsMap[productId]) return batchOptionsMap[productId];
  try {
    const list = await getProductBatchOptions(productId);
    batchOptionsMap[productId] = Array.isArray(list) ? list : [];
  } catch {
    batchOptionsMap[productId] = [];
  }
  return batchOptionsMap[productId];
}

async function handleItemProductChange(it, productId) {
  it.batch_id = null;
  if (!productId) return;
  const list = await ensureBatchOptions(productId);
  if (list.length > 0) {
    // 默认选最新一批
    it.batch_id = list[list.length - 1].id;
  }
}

const form = reactive(defaultForm());

/** 预计送达时间段双向映射：[expected_delivery_date, expected_delivery_end_date] */
const expectedDeliveryRange = computed({
  get() {
    const start = form.expected_delivery_date;
    const end = form.expected_delivery_end_date || start;
    if (!start && !end) return null;
    return [start || end, end || start];
  },
  set(val) {
    if (Array.isArray(val) && val.length === 2 && val[0] && val[1]) {
      form.expected_delivery_date = val[0];
      form.expected_delivery_end_date = val[1];
    } else {
      form.expected_delivery_date = null;
      form.expected_delivery_end_date = null;
    }
  },
});

function defaultForm() {
  return {
    id: null,
    shipment_code: "",
    shipment_name: "",
    marketplace_code: "US",
    destination_fc: "",
    shipping_method: "SELF_CARRIER",
    delivery_channel: "",
    logistics_provider: "",
    origin_port: "",
    destination_port: "",
    vessel_voyage: "",
    etd_date: null,
    eta_date: null,
    box_count: null,
    total_units: null,
    shipped_date: null,
    expected_delivery_date: null,
    expected_delivery_end_date: null,
    shipment_status: "IN_TRANSIT",
    remark: "",
    items: [],
    trackings: [],
  };
}

watch(
  () => props.visible,
  async val => {
    if (!val) return;
    resetFromInitial(props.initialData);
    await loadSelectOptions();
  }
);

function resetFromInitial(data) {
  const base = defaultForm();
  if (data) {
    Object.keys(base).forEach(k => {
      if (k === "items" || k === "trackings") return;
      base[k] = data[k] ?? base[k];
    });
    base.items = (data.items || []).map(i => ({
      product_id: i.product_id,
      batch_id: i.batch_id || null,
      quantity_shipped: i.quantity_shipped ?? 0,
      quantity_received: i.quantity_received ?? 0,
      seller_sku: i.seller_sku || "",
    }));
    base.trackings = (data.trackings || []).map(t => ({
      id: t.id,
      track_role: t.track_role || "LAST_MILE",
      tracking_number: t.tracking_number || "",
      carrier_id: t.carrier_id || null,
      carrier_code: t.carrier_code || "",
      carrier_name: t.carrier_name || "",
    }));
  }
  Object.assign(form, base);
}

async function loadSelectOptions() {
  try {
    const [cRes, pRes] = await Promise.all([
      getCarrierOptions(),
      request({ url: "/api/product/list", method: "get", params: { pageNumber: 1, pageSize: 200 } }),
    ]);
    carrierOptions.forwarders = cRes?.forwarders || [];
    carrierOptions.last_miles = cRes?.last_miles || [];
    productOptions.value = pRes?.rows || [];
    // 为已关联的明细预加载所属批次下拉
    const pids = [...new Set(form.items.map(i => i.product_id).filter(Boolean))];
    await Promise.all(pids.map(pid => ensureBatchOptions(pid)));
  } catch {
    // 忽略下拉容错
  }
}

function getCarrierListByRole(role) {
  return role === "FORWARDER" ? carrierOptions.forwarders : carrierOptions.last_miles;
}

function handleRoleChange(tr) {
  tr.carrier_id = null;
  tr.carrier_code = "";
  tr.carrier_name = "";
}

function addTrackingRow() {
  form.trackings.push({
    id: null,
    track_role: form.trackings.length === 0 ? "FORWARDER" : "LAST_MILE",
    tracking_number: "",
    carrier_id: null,
    carrier_code: "",
    carrier_name: "",
  });
}

function addItemRow() {
  form.items.push({
    product_id: null,
    batch_id: null,
    quantity_shipped: 0,
    quantity_received: 0,
  });
}

async function handleSubmit() {
  if (!form.shipment_code || !form.shipment_code.trim()) {
    ElMessage.warning("请填写 FBA 货件编号");
    return;
  }
  for (const tr of form.trackings) {
    if (!tr.tracking_number || !tr.tracking_number.trim()) continue;
    if (tr.track_role === "FORWARDER" && !tr.carrier_id && !tr.carrier_code) {
      ElMessage.warning(`头程货代单号 ${tr.tracking_number} 请先选择对应的物流商`);
      return;
    }
  }

  submitting.value = true;
  try {
    const payload = {
      ...form,
      items: form.items.filter(i => i.product_id),
      trackings: form.trackings.filter(t => t.tracking_number && t.tracking_number.trim()),
    };
    const saved = form.id ? await updateShipment(payload) : await createShipment(payload);
    ElMessage.success(form.id ? "货件已更新" : "货件创建成功");
    emit("update:visible", false);
    emit("saved", saved);
  } finally {
    submitting.value = false;
  }
}
</script>

<style scoped>
.sf-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
  max-height: 68vh;
  overflow-y: auto;
  padding-right: 4px;
}

.sf-span-2 {
  grid-column: span 2;
}

.sf-grid--4 {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.sf-grid--mt {
  margin-top: 2px;
}

.sf-section {
  background: var(--el-fill-color-light);
  border-radius: 12px;
  padding: 16px;
}

.sf-section__head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.sf-section__num {
  font-size: 11px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  padding: 2px 7px;
  border-radius: 6px;
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
}

.sf-section__title {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.sf-grid {
  display: grid;
  gap: 6px 14px;
}

.sf-grid--3 {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.sf-row-line {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}

.sf-row-line:last-child {
  margin-bottom: 0;
}

.sf-empty {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  padding: 6px 0;
}
</style>
