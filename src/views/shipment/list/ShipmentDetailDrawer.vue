<template>
  <el-drawer
    :model-value="visible"
    size="740px"
    destroy-on-close
    :with-header="false"
    @update:model-value="$emit('update:visible', $event)"
  >
    <div v-loading="loading" class="sd-wrap">
      <template v-if="detail">
        <!-- 顶部摘要头 -->
        <div class="sd-head">
          <div class="sd-head__left">
            <div class="sd-head__code-row">
              <span class="sd-head__code tabular-nums">{{ detail.shipment_code }}</span>
              <el-tag v-if="detail.destination_fc" size="small" effect="plain">
                {{ detail.destination_fc }}
              </el-tag>
              <el-tag size="small" :type="statusTagType(detail.shipment_status)">
                {{ statusLabel(detail.shipment_status) }}
              </el-tag>
              <el-tag v-if="detail.is_delayed" size="small" type="danger">
                延误 +{{ detail.overdue_days }}天
              </el-tag>
              <el-tag v-if="detail.is_stale" size="small" type="warning">
                滞留 {{ detail.idle_days }}天
              </el-tag>
            </div>
            <div class="sd-head__sub">
              {{ detail.shipment_name || "未命名货件" }}
              <span v-if="detail.logistics_provider"> · {{ detail.logistics_provider }}</span>
              <span v-if="detail.delivery_channel"> · {{ detail.delivery_channel }}</span>
            </div>
          </div>

          <div class="sd-head__actions">
            <el-button v-if="canEdit" size="small" :loading="syncing" @click="handleSync">
              刷新轨迹
            </el-button>
            <el-button v-if="canEdit" size="small" @click="$emit('edit', detail)">
              编辑
            </el-button>
            <el-button
              v-if="canEdit && detail.shipment_status !== 'CLOSED'"
              size="small"
              type="success"
              plain
              @click="handleToggleArchive('CLOSED')"
            >
              标记已入仓
            </el-button>
            <el-button
              v-else-if="canEdit"
              size="small"
              plain
              @click="handleToggleArchive('IN_TRANSIT')"
            >
              重新激活
            </el-button>
            <el-button link @click="$emit('update:visible', false)">关闭</el-button>
          </div>
        </div>

        <!-- 5 阶段物流进度条 -->
        <div v-if="detail.stage_progress" class="sd-stage-card">
          <div class="sd-stages">
            <div
              v-for="(step, idx) in detail.stage_progress.steps"
              :key="step.key"
              class="sd-stage"
              :class="{
                'is-done': idx < detail.stage_progress.current_step,
                'is-active': idx === detail.stage_progress.current_step,
                'is-error': detail.stage_progress.is_exception && idx === detail.stage_progress.current_step,
              }"
            >
              <div class="sd-stage__track">
                <span class="sd-stage__dot" />
                <span v-if="idx < detail.stage_progress.steps.length - 1" class="sd-stage__line" />
              </div>
              <div class="sd-stage__label">{{ step.label }}</div>
              <div class="sd-stage__date tabular-nums">{{ step.date || "—" }}</div>
            </div>
          </div>
        </div>

        <!-- 01 基础与头程船期信息 -->
        <section class="sd-section">
          <div class="sd-section__head">
            <span class="sd-section__num">01</span>
            <h3 class="sd-section__title">基础与头程船期信息</h3>
          </div>
          <div class="sd-info-grid">
            <div class="sd-info-item">
              <span class="sd-info-label">配送方式</span>
              <span class="sd-info-val">
                {{ detail.shipping_method === "AMAZON_SEND" ? "亚马逊 SEND" : "自选承运人" }}
              </span>
            </div>
            <div class="sd-info-item">
              <span class="sd-info-label">发货 / 入仓日</span>
              <span class="sd-info-val tabular-nums">{{ detail.shipped_date || "—" }}</span>
            </div>
            <div class="sd-info-item">
              <span class="sd-info-label">预计送达时间</span>
              <span class="sd-info-val tabular-nums">{{ formatDeliveryRange(detail) }}</span>
            </div>
            <div class="sd-info-item">
              <span class="sd-info-label">总箱数 / 总件数</span>
              <span class="sd-info-val tabular-nums">
                {{ detail.box_count ?? "—" }} 箱 / {{ detail.total_units ?? "—" }} 件
              </span>
            </div>
            <div class="sd-info-item">
              <span class="sd-info-label">起运港 → 目的港</span>
              <span class="sd-info-val tabular-nums">
                {{ detail.origin_port || "—" }} → {{ detail.destination_port || "—" }}
              </span>
            </div>
            <div class="sd-info-item">
              <span class="sd-info-label">船名航次 / 航班</span>
              <span class="sd-info-val">{{ detail.vessel_voyage || "—" }}</span>
            </div>
            <div class="sd-info-item">
              <span class="sd-info-label">开船日 (ETD)</span>
              <span class="sd-info-val tabular-nums">{{ detail.etd_date || "—" }}</span>
            </div>
            <div class="sd-info-item">
              <span class="sd-info-label">到港日 (ETA)</span>
              <span class="sd-info-val tabular-nums">{{ detail.eta_date || "—" }}</span>
            </div>
          </div>
          <div v-if="detail.remark" class="sd-remark">备注：{{ detail.remark }}</div>
        </section>

        <!-- 02 关联系统产品 -->
        <section v-if="detail.items && detail.items.length > 0" class="sd-section">
          <div class="sd-section__head">
            <span class="sd-section__num">02</span>
            <h3 class="sd-section__title">关联系统产品（{{ detail.items.length }} 款）</h3>
          </div>
          <el-table :data="detail.items" size="small" border style="width: 100%">
            <el-table-column prop="product_sku" label="产品 SKU" width="140">
              <template #default="{ row }">
                <el-button link type="primary" size="small" @click="goProduct(row.product_id)">
                  {{ row.product_sku || row.product_no }}
                </el-button>
              </template>
            </el-table-column>
            <el-table-column prop="product_name_cn" label="产品中文名" min-width="180" show-overflow-tooltip />
            <el-table-column prop="quantity_shipped" label="发货件数" width="100" align="right">
              <template #default="{ row }">
                <span class="tabular-nums">{{ row.quantity_shipped }}</span>
              </template>
            </el-table-column>
          </el-table>
        </section>

        <!-- 03 物流轨迹与追踪单号（全程合并 + 单号切换） -->
        <section class="sd-section">
          <div class="sd-section__head">
            <span class="sd-section__num">{{ detail.items?.length ? "03" : "02" }}</span>
            <h3 class="sd-section__title">物流轨迹与追踪单号</h3>
            <el-button
              v-if="canEdit"
              link
              type="primary"
              size="small"
              style="margin-left: auto"
              @click="openAddTracking"
            >
              + 添加追踪单号
            </el-button>
          </div>

          <!-- 视图切换 Pill 栏 -->
          <div class="sd-pills">
            <button
              type="button"
              class="sd-pill"
              :class="{ 'is-active': selectedView === 'MERGED' }"
              @click="selectedView = 'MERGED'"
            >
              全程合并时间轴 ({{ detail.merged_events?.length || 0 }})
            </button>

            <button
              v-for="tr in detail.trackings || []"
              :key="tr.id"
              type="button"
              class="sd-pill"
              :class="{ 'is-active': selectedView === tr.id }"
              @click="selectedView = tr.id"
            >
              <span class="sd-role-tag" :class="tr.track_role === 'FORWARDER' ? 'is-fwd' : 'is-lm'">
                {{ tr.track_role === "FORWARDER" ? "头程" : "尾程" }}
              </span>
              <span class="tabular-nums">{{ tr.tracking_number }}</span>
              <span v-if="tr.carrier_name" class="sd-pill__carrier">{{ tr.carrier_name }}</span>
            </button>
          </div>

          <!-- 当前选中的单号元信息条 -->
          <div v-if="activeTracking" class="sd-tracking-bar">
            <div class="sd-tracking-bar__info">
              <span class="tabular-nums sd-tracking-bar__num">{{ activeTracking.tracking_number }}</span>
              <el-tag size="small" :type="trackStatusTag(activeTracking.track_status)">
                {{ trackStatusLabel(activeTracking.track_status) }}
              </el-tag>
              <span v-if="activeTracking.days_in_transit != null" class="sd-tracking-bar__meta tabular-nums">
                运输 {{ activeTracking.days_in_transit }} 天
              </span>
              <span v-if="activeTracking.stop_tracking === 1" class="sd-tracking-bar__meta">
                · 已停止轮询
              </span>
            </div>
            <div class="sd-tracking-bar__ops">
              <el-button link type="primary" size="small" @click="copyText(activeTracking.tracking_number)">
                复制单号
              </el-button>
              <el-popconfirm
                v-if="canEdit"
                title="确认移除该追踪单号吗？"
                @confirm="handleDeleteTracking(activeTracking.id)"
              >
                <template #reference>
                  <el-button link type="danger" size="small">删除</el-button>
                </template>
              </el-popconfirm>
            </div>
          </div>

          <el-alert
            v-if="activeTracking?.last_sync_error"
            type="warning"
            :closable="false"
            show-icon
            style="margin-bottom: 12px"
            :title="`同步提示：${activeTracking.last_sync_error}`"
          />

          <!-- 时间轴主体 -->
          <div v-if="displayedEvents.length > 0" class="sd-timeline">
            <div
              v-for="(ev, idx) in displayedEvents"
              :key="ev.id || idx"
              class="sd-ev"
              :class="{ 'is-latest': idx === 0 }"
            >
              <div class="sd-ev__axis">
                <span class="sd-ev__dot" />
                <span v-if="idx < displayedEvents.length - 1" class="sd-ev__line" />
              </div>
              <div class="sd-ev__body">
                <div class="sd-ev__top">
                  <span
                    v-if="selectedView === 'MERGED'"
                    class="sd-role-badge"
                    :class="ev.track_role === 'FORWARDER' ? 'is-fwd' : 'is-lm'"
                  >
                    {{ ev.track_role === "FORWARDER" ? "头程" : "尾程"
                    }}{{ ev.carrier_name ? " · " + ev.carrier_name : "" }}
                  </span>
                  <span class="sd-ev__time tabular-nums">{{ formatDateTime(ev.event_time) }}</span>
                  <span v-if="ev.location" class="sd-ev__loc">{{ ev.location }}</span>
                </div>
                <div class="sd-ev__desc">{{ ev.description }}</div>
              </div>
            </div>
          </div>
          <el-empty v-else description="暂无物流轨迹节点（录入追踪单号并配置 17TRACK Key 后点击刷新轨迹）" :image-size="64" />
        </section>
      </template>
    </div>

    <!-- 抽屉内快速添加追踪单号弹窗 -->
    <el-dialog v-model="addTrackVisible" title="添加追踪单号" width="460px" append-to-body>
      <el-form :model="addTrackForm" label-position="top">
        <el-form-item label="追踪段角色" required>
          <el-radio-group v-model="addTrackForm.track_role" @change="addTrackForm.carrier_id = null">
            <el-radio value="FORWARDER">头程货代 / 全链路</el-radio>
            <el-radio value="LAST_MILE">尾程快递 (UPS / FedEx)</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item :label="addTrackForm.track_role === 'FORWARDER' ? '选择货代物流商（必填）' : '承运商（可选，留空自动识别）'">
          <el-select v-model="addTrackForm.carrier_id" filterable clearable style="width: 100%">
            <el-option
              v-for="c in addTrackForm.track_role === 'FORWARDER' ? carrierOptions.forwarders : carrierOptions.last_miles"
              :key="c.id"
              :label="`${c.carrier_name} (${c.track17_code})`"
              :value="c.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="追踪单号" required>
          <el-input v-model="addTrackForm.tracking_number" placeholder="请输入单号" maxlength="64" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="addTrackVisible = false">取消</el-button>
        <el-button type="primary" :loading="savingTrack" @click="handleSaveTracking">保存并注册</el-button>
      </template>
    </el-dialog>
  </el-drawer>
</template>

<script setup>
import { computed, reactive, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { ElMessage } from "element-plus";
import {
  getShipmentDetail,
  syncShipmentTrackings,
  updateShipmentStatus,
  saveShipmentTracking,
  deleteShipmentTracking,
  getCarrierOptions,
} from "@/api/shipment.js";

const props = defineProps({
  visible: { type: Boolean, default: false },
  shipmentId: { type: [Number, String], default: null },
  canEdit: { type: Boolean, default: false },
});

const emit = defineEmits(["update:visible", "edit", "changed"]);

const router = useRouter();
const loading = ref(false);
const syncing = ref(false);
const detail = ref(null);
const selectedView = ref("MERGED");

const addTrackVisible = ref(false);
const savingTrack = ref(false);
const carrierOptions = reactive({ forwarders: [], last_miles: [] });
const addTrackForm = reactive({
  track_role: "LAST_MILE",
  carrier_id: null,
  tracking_number: "",
});

const activeTracking = computed(() => {
  if (selectedView.value === "MERGED" || !detail.value) return null;
  return (detail.value.trackings || []).find(t => t.id === selectedView.value) || null;
});

const displayedEvents = computed(() => {
  if (!detail.value) return [];
  if (selectedView.value === "MERGED") {
    return detail.value.merged_events || [];
  }
  return activeTracking.value?.events || [];
});

watch(
  () => [props.visible, props.shipmentId],
  ([vis, id]) => {
    if (vis && id) {
      selectedView.value = "MERGED";
      loadDetail(id);
    }
  }
);

async function loadDetail(id) {
  loading.value = true;
  try {
    detail.value = await getShipmentDetail(id);
  } finally {
    loading.value = false;
  }
}

async function handleSync() {
  if (!detail.value) return;
  syncing.value = true;
  try {
    const res = await syncShipmentTrackings(detail.value.id);
    if ((res?.new_events ?? 0) === 0 && (res?.pending_async_count ?? 0) > 0) {
      ElMessage.info("已提交 17TRACK 后台异步抓取，货代单号通常需 10~30 秒返回轨迹，请稍候再点刷新");
    } else {
      ElMessage.success(`刷新完成：同步 ${res?.synced_trackings ?? 0} 个单号，新增 ${res?.new_events ?? 0} 条轨迹`);
    }
    await loadDetail(detail.value.id);
    emit("changed");
  } finally {
    syncing.value = false;
  }
}

async function handleToggleArchive(targetStatus) {
  if (!detail.value) return;
  detail.value = await updateShipmentStatus(detail.value.id, targetStatus);
  ElMessage.success(targetStatus === "CLOSED" ? "已标记为已入仓归档并停止定时轮询" : "已重新激活货件追踪");
  emit("changed");
}

async function openAddTracking() {
  addTrackForm.track_role = "LAST_MILE";
  addTrackForm.carrier_id = null;
  addTrackForm.tracking_number = "";
  const cRes = await getCarrierOptions();
  carrierOptions.forwarders = cRes?.forwarders || [];
  carrierOptions.last_miles = cRes?.last_miles || [];
  addTrackVisible.value = true;
}

async function handleSaveTracking() {
  if (!addTrackForm.tracking_number.trim()) {
    ElMessage.warning("请填写追踪单号");
    return;
  }
  if (addTrackForm.track_role === "FORWARDER" && !addTrackForm.carrier_id) {
    ElMessage.warning("头程货代单号必须选择对应的物流商");
    return;
  }
  savingTrack.value = true;
  try {
    await saveShipmentTracking({
      shipment_id: detail.value.id,
      track_role: addTrackForm.track_role,
      carrier_id: addTrackForm.carrier_id,
      tracking_number: addTrackForm.tracking_number.trim(),
    });
    ElMessage.success("追踪单号已添加");
    addTrackVisible.value = false;
    await loadDetail(detail.value.id);
    emit("changed");
  } finally {
    savingTrack.value = false;
  }
}

async function handleDeleteTracking(trackingId) {
  await deleteShipmentTracking(trackingId);
  ElMessage.success("已删除追踪单号");
  selectedView.value = "MERGED";
  await loadDetail(detail.value.id);
  emit("changed");
}

function goProduct(productId) {
  emit("update:visible", false);
  router.push({ path: "/product/detail", query: { id: String(productId) } });
}

function copyText(text) {
  navigator.clipboard?.writeText(text).then(() => ElMessage.success("单号已复制"));
}

function formatDeliveryRange(row) {
  const start = row?.expected_delivery_date;
  const end = row?.expected_delivery_end_date || start;
  if (!start && !end) return "—";
  if (start && end && start !== end) return `${start} ~ ${end}`;
  return start || end;
}

function formatDateTime(val) {
  if (!val) return "—";
  return String(val).replace("T", " ").slice(0, 16);
}

function statusLabel(st) {
  const map = {
    PENDING: "待发货",
    IN_TRANSIT: "运输中",
    CUSTOMS: "清关中",
    DELIVERED: "已签收",
    CLOSED: "已入仓归档",
    EXCEPTION: "异常",
  };
  return map[st] || st || "—";
}

function statusTagType(st) {
  const map = {
    PENDING: "info",
    IN_TRANSIT: "primary",
    CUSTOMS: "warning",
    DELIVERED: "success",
    CLOSED: "info",
    EXCEPTION: "danger",
  };
  return map[st] || "info";
}

function trackStatusLabel(st) {
  const map = {
    NOT_FOUND: "暂无轨迹",
    INFO_RECEIVED: "已揽收/录单",
    IN_TRANSIT: "运输中",
    OUT_FOR_DELIVERY: "派送中",
    DELIVERED: "已签收",
    EXCEPTION: "异常",
    EXPIRED: "已过期",
  };
  return map[st] || st || "—";
}

function trackStatusTag(st) {
  const map = {
    DELIVERED: "success",
    EXCEPTION: "danger",
    IN_TRANSIT: "primary",
    OUT_FOR_DELIVERY: "primary",
  };
  return map[st] || "info";
}
</script>

<style scoped>
.sd-wrap {
  padding: 20px 22px 28px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.sd-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.sd-head__code-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.sd-head__code {
  font-size: 18px;
  font-weight: 700;
  color: var(--el-text-color-primary);
}

.sd-head__sub {
  margin-top: 6px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.sd-head__actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.sd-stage-card {
  background: var(--el-fill-color-light);
  border-radius: 12px;
  padding: 16px 18px;
}

.sd-stages {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
}

.sd-stage {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
}

.sd-stage__track {
  position: relative;
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 20px;
}

.sd-stage__dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: var(--el-border-color);
  z-index: 1;
}

.sd-stage__line {
  position: absolute;
  left: 50%;
  width: 100%;
  height: 2px;
  background: var(--el-border-color-lighter);
}

.sd-stage.is-done .sd-stage__dot {
  background: var(--el-color-success);
}

.sd-stage.is-done .sd-stage__line {
  background: var(--el-color-success-light-5);
}

.sd-stage.is-active .sd-stage__dot {
  background: var(--el-color-primary);
  box-shadow: 0 0 0 4px var(--el-color-primary-light-8);
}

.sd-stage.is-error .sd-stage__dot {
  background: var(--el-color-danger);
  box-shadow: 0 0 0 4px var(--el-color-danger-light-8);
}

.sd-stage__label {
  margin-top: 8px;
  font-size: 12px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.sd-stage__date {
  margin-top: 3px;
  font-size: 11px;
  color: var(--el-text-color-secondary);
}

.sd-section {
  background: var(--el-fill-color-light);
  border-radius: 12px;
  padding: 16px 18px;
}

.sd-section__head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.sd-section__num {
  font-size: 11px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  padding: 2px 7px;
  border-radius: 6px;
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
}

.sd-section__title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.sd-info-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.sd-info-item {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.sd-info-label {
  font-size: 11px;
  color: var(--el-text-color-secondary);
}

.sd-info-val {
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-primary);
}

.sd-remark {
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px dashed var(--el-border-color);
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.sd-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 14px;
}

.sd-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid var(--el-border-color);
  background: var(--el-bg-color);
  color: var(--el-text-color-regular);
  font-size: 12px;
  cursor: pointer;
  transition: all 0.15s ease;
}

.sd-pill.is-active {
  border-color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-weight: 600;
}

.sd-pill__carrier {
  font-size: 11px;
  opacity: 0.8;
}

.sd-role-tag,
.sd-role-badge {
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 4px;
  font-weight: 600;
}

.sd-role-tag.is-fwd,
.sd-role-badge.is-fwd {
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
}

.sd-role-tag.is-lm,
.sd-role-badge.is-lm {
  background: var(--el-color-success-light-9);
  color: var(--el-color-success);
}

.sd-tracking-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  margin-bottom: 14px;
  border-radius: 8px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
}

.sd-tracking-bar__info {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.sd-tracking-bar__num {
  font-weight: 600;
  font-size: 13px;
}

.sd-tracking-bar__meta {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.sd-timeline {
  display: flex;
  flex-direction: column;
}

.sd-ev {
  display: flex;
  gap: 12px;
}

.sd-ev__axis {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 14px;
  flex-shrink: 0;
}

.sd-ev__dot {
  width: 8px;
  height: 8px;
  margin-top: 6px;
  border-radius: 50%;
  background: var(--el-border-color-darker);
}

.sd-ev.is-latest .sd-ev__dot {
  width: 10px;
  height: 10px;
  background: var(--el-color-primary);
}

.sd-ev__line {
  flex: 1;
  width: 1.5px;
  min-height: 20px;
  background: var(--el-border-color-lighter);
  margin: 4px 0;
}

.sd-ev__body {
  flex: 1;
  padding-bottom: 14px;
}

.sd-ev__top {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 4px;
}

.sd-ev__time {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.sd-ev__loc {
  font-size: 12px;
  color: var(--el-text-color-regular);
  font-weight: 500;
}

.sd-ev__desc {
  font-size: 13px;
  line-height: 1.5;
  color: var(--el-text-color-primary);
}

.sd-ev.is-latest .sd-ev__desc {
  font-weight: 600;
}

.tabular-nums {
  font-variant-numeric: tabular-nums;
}
</style>
