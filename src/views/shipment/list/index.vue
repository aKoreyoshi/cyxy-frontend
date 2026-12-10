<template>
  <div class="sl-page">
    <!-- 页头 -->
    <div class="sl-header">
      <div class="cy-head-brand">
        <span class="cy-page-mark" aria-hidden="true">
          <i class="iconfont icon-shipment"></i>
        </span>
        <div>
          <h1 class="sl-header__title">货件动态</h1>
          <p class="sl-header__sub">
            追踪亚马逊 FBA 头程货代与尾程快递全链路物流动态，自动识别异常、滞留与延误风险
            <span v-if="summary.last_sync_time" class="sl-sync-meta tabular-nums">
              · 最近同步：{{ formatDateTime(summary.last_sync_time) }}
            </span>
          </p>
        </div>
      </div>
      <div v-if="canEdit" class="sl-header__actions">
        <el-button :loading="syncingAll" @click="handleSyncAll">
          全部刷新轨迹
        </el-button>
        <el-button type="primary" @click="openCreateDialog">
          新增货件
        </el-button>
      </div>
    </div>

    <el-alert
      v-if="summaryLoaded && !summary.track17_configured"
      type="info"
      :closable="false"
      show-icon
      class="sl-alert"
    >
      <template #title>
        尚未配置 17TRACK API Key，当前可正常手工录入和管理货件；如需自动拉取实时轨迹，请前往
        <el-button link type="primary" @click="$router.push('/shipment/config')">
          物流配置 →
        </el-button>
      </template>
    </el-alert>

    <!-- 顶部 6 张可点击联动 KPI 卡片（首位为全部货件总数） -->
    <div class="sl-kpi-grid">
      <div
        class="sl-kpi-card"
        :class="{ 'is-active': activeKpi === 'ALL' }"
        @click="toggleKpi('ALL')"
      >
        <span class="sl-kpi-label">全部货件</span>
        <span class="sl-kpi-value tabular-nums">{{ summary.total }}</span>
      </div>
      <div
        class="sl-kpi-card"
        :class="{ 'is-active': activeKpi === 'IN_TRANSIT' }"
        @click="toggleKpi('IN_TRANSIT')"
      >
        <span class="sl-kpi-label">在途货件</span>
        <span class="sl-kpi-value tabular-nums">{{ summary.in_transit }}</span>
      </div>
      <div
        class="sl-kpi-card"
        :class="{ 'is-active': activeKpi === 'RISK', 'is-warn': summary.risk > 0 }"
        @click="toggleKpi('RISK')"
      >
        <span class="sl-kpi-label">异常 / 滞留</span>
        <span class="sl-kpi-value tabular-nums">{{ summary.risk }}</span>
      </div>
      <div
        class="sl-kpi-card"
        :class="{ 'is-active': activeKpi === 'DELAYED', 'is-danger': summary.delayed > 0 }"
        @click="toggleKpi('DELAYED')"
      >
        <span class="sl-kpi-label">超期延误</span>
        <span class="sl-kpi-value tabular-nums">{{ summary.delayed }}</span>
      </div>
      <div
        class="sl-kpi-card"
        :class="{ 'is-active': activeKpi === 'DELIVERED' }"
        @click="toggleKpi('DELIVERED')"
      >
        <span class="sl-kpi-label">已签收</span>
        <span class="sl-kpi-value tabular-nums neon-text">{{ summary.delivered }}</span>
      </div>
      <div
        class="sl-kpi-card"
        :class="{ 'is-active': activeKpi === 'CLOSED' }"
        @click="toggleKpi('CLOSED')"
      >
        <span class="sl-kpi-label">已入仓归档</span>
        <span class="sl-kpi-value tabular-nums">{{ summary.closed }}</span>
      </div>
    </div>

    <!-- 筛选栏 -->
    <div class="sl-toolbar">
      <el-input
        v-model="query.keyword"
        placeholder="搜索 FBA 货件号 / 名称 / 目的仓 / 船名航次 / 追踪单号 / 产品编号"
        clearable
        style="width: 340px"
        @keyup.enter="handleSearch"
        @clear="handleSearch"
      />
      <el-select
        v-model="query.shipmentStatus"
        placeholder="货件状态"
        clearable
        style="width: 140px"
        @change="handleFilterChange"
      >
        <el-option label="在途（全部未签收）" value="ACTIVE_TRANSIT" />
        <el-option label="待发货" value="PENDING" />
        <el-option label="运输中" value="IN_TRANSIT" />
        <el-option label="清关中" value="CUSTOMS" />
        <el-option label="已签收" value="DELIVERED" />
        <el-option label="已入仓归档" value="CLOSED" />
        <el-option label="异常" value="EXCEPTION" />
      </el-select>
      <el-select
        v-model="query.alertType"
        placeholder="风险预警"
        clearable
        style="width: 130px"
        @change="handleFilterChange"
      >
        <el-option label="异常 / 滞留" value="RISK" />
        <el-option label="轨迹异常" value="EXCEPTION" />
        <el-option label="超期延误" value="DELAYED" />
        <el-option label="长期滞留" value="STALE" />
      </el-select>
      <el-select
        v-model="query.shippingMethod"
        placeholder="配送方式"
        clearable
        style="width: 140px"
        @change="handleFilterChange"
      >
        <el-option label="自选承运人" value="SELF_CARRIER" />
        <el-option label="亚马逊 SEND" value="AMAZON_SEND" />
      </el-select>
      <div class="sl-toolbar__actions">
        <el-button type="primary" plain @click="handleSearch">查询</el-button>
        <el-button @click="handleReset">重置</el-button>
      </div>
    </div>

    <!-- 主表格 -->
    <div class="sl-table-wrap">
      <el-table
        v-loading="loading"
        :data="rows"
        border
        style="width: 100%"
        @row-click="handleRowClick"
      >
        <el-table-column label="FBA 货件号 / 目的仓" min-width="200">
          <template #default="{ row }">
            <div class="sl-code-cell">
              <span class="sl-code tabular-nums">{{ row.shipment_code }}</span>
              <el-tag v-if="row.destination_fc" size="small" effect="plain">
                {{ row.destination_fc }}
              </el-tag>
            </div>
            <div v-if="row.shipment_name" class="sl-sub-text">{{ row.shipment_name }}</div>
          </template>
        </el-table-column>

        <el-table-column label="物流商 / 渠道 / 船期" min-width="190">
          <template #default="{ row }">
            <div class="sl-main-text">
              {{ row.logistics_provider || (row.shipping_method === "AMAZON_SEND" ? "亚马逊 SEND" : "—") }}
              <span v-if="row.delivery_channel" class="sl-muted">· {{ row.delivery_channel }}</span>
            </div>
            <div v-if="row.vessel_voyage || row.origin_port" class="sl-sub-text tabular-nums">
              <span v-if="row.origin_port || row.destination_port">
                {{ row.origin_port || "?" }}→{{ row.destination_port || "?" }}
              </span>
              <span v-if="row.vessel_voyage"> {{ row.vessel_voyage }}</span>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="关联产品" min-width="150">
          <template #default="{ row }">
            <template v-if="row.item_count > 0">
              <div class="sl-main-text sl-ellipsis">{{ row.first_product_name }}</div>
              <div class="sl-sub-text tabular-nums">
                共 {{ row.item_count }} 款 · {{ row.total_units ?? 0 }} 件
              </div>
            </template>
            <span v-else class="sl-muted tabular-nums">
              {{ row.total_units != null ? `${row.total_units} 件` : "未绑产品" }}
            </span>
          </template>
        </el-table-column>

        <el-table-column label="追踪单号" width="120" align="center">
          <template #default="{ row }">
            <div v-if="row.tracking_count > 0" class="sl-track-counts tabular-nums">
              <el-tag v-if="row.forwarder_tracking_count > 0" size="small" effect="plain">
                头程 {{ row.forwarder_tracking_count }}
              </el-tag>
              <el-tag v-if="row.last_mile_tracking_count > 0" size="small" type="success" effect="plain">
                尾程 {{ row.last_mile_tracking_count }}
              </el-tag>
            </div>
            <span v-else class="sl-muted">未录入</span>
          </template>
        </el-table-column>

        <el-table-column label="最新物流动态" min-width="250">
          <template #default="{ row }">
            <template v-if="row.latest_event_desc">
              <div class="sl-main-text sl-ellipsis" :title="row.latest_event_desc">
                {{ row.latest_event_desc }}
              </div>
              <div class="sl-sub-text tabular-nums">
                {{ formatDateTime(row.latest_event_time) }}
                <span v-if="row.latest_event_location"> · {{ row.latest_event_location }}</span>
              </div>
            </template>
            <span v-else class="sl-muted">暂无轨迹动态</span>
          </template>
        </el-table-column>

        <el-table-column label="预计送达" width="186">
          <template #default="{ row }">
            <div class="tabular-nums">{{ formatDeliveryRange(row) }}</div>
            <div v-if="row.is_delayed" class="sl-delay-text tabular-nums">
              延误 +{{ row.overdue_days }} 天
            </div>
          </template>
        </el-table-column>

        <el-table-column label="状态 / 预警" width="128">
          <template #default="{ row }">
            <div class="sl-status-col">
              <el-tag size="small" :type="statusTagType(row.shipment_status)">
                {{ statusLabel(row.shipment_status) }}
              </el-tag>
              <el-tag v-if="row.is_stale" size="small" type="warning" effect="plain">
                滞留 {{ row.idle_days }}天
              </el-tag>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="操作" width="184" fixed="right">
          <template #default="{ row }">
            <div class="sl-ops" @click.stop>
              <el-button link type="primary" size="small" @click="openDetail(row.id)">
                轨迹
              </el-button>
              <el-button
                v-if="canEdit"
                link
                type="primary"
                size="small"
                :loading="syncingId === row.id"
                @click="handleSyncOne(row.id)"
              >
                刷新
              </el-button>
              <el-button v-if="canEdit" link type="primary" size="small" @click="openEditDialog(row.id)">
                编辑
              </el-button>
              <el-popconfirm
                v-if="canEdit"
                title="确认删除该货件及其追踪单号吗？"
                @confirm="handleDelete(row.id)"
              >
                <template #reference>
                  <el-button link type="danger" size="small">删除</el-button>
                </template>
              </el-popconfirm>
            </div>
          </template>
        </el-table-column>
      </el-table>

      <div class="sl-pagination">
        <el-pagination
          v-model:current-page="query.pageNumber"
          v-model:page-size="query.pageSize"
          :total="total"
          :page-sizes="[10, 20, 50]"
          layout="total, sizes, prev, pager, next"
          @current-change="loadList"
          @size-change="handleSearch"
        />
      </div>
    </div>

    <!-- 新增 / 编辑弹窗 -->
    <ShipmentFormDialog
      v-model:visible="formVisible"
      :initial-data="editingData"
      @saved="handleSaved"
    />

    <!-- 右侧详情与轨迹大抽屉 -->
    <ShipmentDetailDrawer
      v-model:visible="drawerVisible"
      :shipment-id="activeShipmentId"
      :can-edit="canEdit"
      @edit="handleDrawerEdit"
      @changed="refreshAll"
    />
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { ElMessage } from "element-plus";
import { useCommon } from "@/hooks/useCommon.js";
import { useUserStore } from "@/stores/user.js";
import { useShipmentNoticeStore } from "@/stores/shipmentNotice.js";
import {
  getShipmentSummary,
  getShipmentList,
  getShipmentDetail,
  deleteShipment,
  syncShipmentTrackings,
} from "@/api/shipment.js";
import ShipmentFormDialog from "./ShipmentFormDialog.vue";
import ShipmentDetailDrawer from "./ShipmentDetailDrawer.vue";

const route = useRoute();
const router = useRouter();
const { getRouteParams, removeRouteParams } = useCommon();
const userStore = useUserStore();
const shipmentNoticeStore = useShipmentNoticeStore();

const loading = ref(false);
const syncingAll = ref(false);
const syncingId = ref(null);
const summaryLoaded = ref(false);
const rows = ref([]);
const total = ref(0);
// 默认选中「在途货件」，避免历史已签收货件随时间累积淹没当前关注项
const activeKpi = ref("IN_TRANSIT");

const formVisible = ref(false);
const editingData = ref(null);
const drawerVisible = ref(false);
const activeShipmentId = ref(null);

const summary = reactive({
  total: 0,
  in_transit: 0,
  delivered: 0,
  closed: 0,
  exception: 0,
  delayed: 0,
  stale: 0,
  risk: 0,
  last_sync_time: null,
  track17_configured: true,
});

const query = reactive({
  keyword: "",
  shipmentStatus: "ACTIVE_TRANSIT",
  alertType: "",
  shippingMethod: "",
  pageNumber: 1,
  pageSize: 10,
});

const canEdit = computed(() => {
  const u = userStore.userInfo;
  if (u?.superAdmin) return true;
  const m = (userStore.menuArr || []).find(i => i.url === "/shipment/list");
  if (!m) return false;
  return m.permType === 1 || m.perm_type === 1 || (m.permType === undefined && m.perm_type === undefined);
});

onMounted(async () => {
  // 从产品详情页点击关联货件跳入时，会通过 store/query 传入 keyword；
  // 此时自动切至「全部货件」，避免目标货件已签收而在默认「在途」视图下搜不到
  const routeParam = getRouteParams() || {};
  const incomingKeyword = routeParam.keyword || route.query.keyword;
  if (incomingKeyword) {
    query.keyword = String(incomingKeyword);
    activeKpi.value = "ALL";
    query.shipmentStatus = "";
    query.alertType = "";
    if (routeParam.keyword) removeRouteParams();
  }
  await refreshAll();
  checkOpenIdFromQuery();
});

watch(
  () => route.query.openId,
  () => {
    checkOpenIdFromQuery();
  }
);

function checkOpenIdFromQuery() {
  const openId = route.query.openId;
  if (openId) {
    openDetail(Number(openId));
    router.replace({ path: "/shipment/list", query: {} });
  }
}

async function refreshAll() {
  await Promise.all([loadSummary(), loadList()]);
}

async function loadSummary() {
  const data = await getShipmentSummary();
  if (data) {
    Object.assign(summary, data);
  }
  summaryLoaded.value = true;
}

async function loadList() {
  loading.value = true;
  try {
    const res = await getShipmentList({
      keyword: query.keyword || undefined,
      shipmentStatus: query.shipmentStatus || undefined,
      alertType: query.alertType || undefined,
      shippingMethod: query.shippingMethod || undefined,
      pageNumber: query.pageNumber,
      pageSize: query.pageSize,
    });
    rows.value = res?.rows || [];
    total.value = Number(res?.total ?? 0);
  } finally {
    loading.value = false;
  }
}

function toggleKpi(key) {
  if (key === "ALL" || activeKpi.value === key) {
    activeKpi.value = "ALL";
    query.shipmentStatus = "";
    query.alertType = "";
  } else {
    activeKpi.value = key;
    query.shipmentStatus = "";
    query.alertType = "";
    if (key === "IN_TRANSIT") query.shipmentStatus = "ACTIVE_TRANSIT";
    else if (key === "DELIVERED") query.shipmentStatus = "DELIVERED";
    else if (key === "CLOSED") query.shipmentStatus = "CLOSED";
    else if (key === "RISK") query.alertType = "RISK";
    else if (key === "DELAYED") query.alertType = "DELAYED";
  }
  query.pageNumber = 1;
  loadList();
}

function syncActiveKpiFromQuery() {
  if (!query.shipmentStatus && !query.alertType) {
    activeKpi.value = "ALL";
  } else if (query.shipmentStatus === "ACTIVE_TRANSIT" && !query.alertType) {
    activeKpi.value = "IN_TRANSIT";
  } else if (query.shipmentStatus === "DELIVERED" && !query.alertType) {
    activeKpi.value = "DELIVERED";
  } else if (query.shipmentStatus === "CLOSED" && !query.alertType) {
    activeKpi.value = "CLOSED";
  } else if (!query.shipmentStatus && query.alertType === "RISK") {
    activeKpi.value = "RISK";
  } else if (!query.shipmentStatus && query.alertType === "DELAYED") {
    activeKpi.value = "DELAYED";
  } else {
    activeKpi.value = "";
  }
}

function handleFilterChange() {
  syncActiveKpiFromQuery();
  query.pageNumber = 1;
  loadList();
}

function handleSearch() {
  query.pageNumber = 1;
  loadList();
}

function handleReset() {
  // 重置回到页面默认视角「在途货件」
  activeKpi.value = "IN_TRANSIT";
  query.keyword = "";
  query.shipmentStatus = "ACTIVE_TRANSIT";
  query.alertType = "";
  query.shippingMethod = "";
  query.pageNumber = 1;
  loadList();
}

function openCreateDialog() {
  editingData.value = null;
  formVisible.value = true;
}

async function openEditDialog(id) {
  editingData.value = await getShipmentDetail(id);
  formVisible.value = true;
}

function handleDrawerEdit(detailData) {
  editingData.value = detailData;
  formVisible.value = true;
}

function handleSaved(saved) {
  refreshAll();
  if (drawerVisible.value && saved?.id) {
    activeShipmentId.value = null;
    setTimeout(() => {
      activeShipmentId.value = saved.id;
    }, 0);
  }
}

function openDetail(id) {
  activeShipmentId.value = id;
  drawerVisible.value = true;
}

function handleRowClick(row) {
  openDetail(row.id);
}

async function handleSyncOne(id) {
  syncingId.value = id;
  try {
    const res = await syncShipmentTrackings(id);
    if ((res?.new_events ?? 0) === 0 && (res?.pending_async_count ?? 0) > 0) {
      ElMessage.info("已提交 17TRACK 后台异步抓取，货代单号通常需 10~30 秒返回轨迹，请稍候再点刷新");
    } else {
      ElMessage.success(`刷新完成：同步 ${res?.synced_trackings ?? 0} 个单号，新增 ${res?.new_events ?? 0} 条轨迹`);
    }
    await refreshAll();
    shipmentNoticeStore.fetchUnreadSummary({ silent: true, notifyOnIncrease: false });
  } finally {
    syncingId.value = null;
  }
}

async function handleSyncAll() {
  syncingAll.value = true;
  try {
    const res = await syncShipmentTrackings(null);
    ElMessage.success(`全量刷新完成：同步 ${res?.synced_trackings ?? 0} 个活跃单号，新增 ${res?.new_events ?? 0} 条轨迹`);
    await refreshAll();
    shipmentNoticeStore.fetchUnreadSummary({ silent: true, notifyOnIncrease: false });
  } finally {
    syncingAll.value = false;
  }
}

async function handleDelete(id) {
  await deleteShipment(id);
  ElMessage.success("货件已删除");
  if (activeShipmentId.value === id) {
    drawerVisible.value = false;
  }
  await refreshAll();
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
</script>

<style scoped>
.sl-page {
  padding: var(--cy-page-pad, 0);
}

.sl-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: var(--cy-page-gap, 16px);
  margin-bottom: var(--cy-header-mb, 16px);
}

.sl-header__title {
  margin: 0;
  font-size: var(--cy-text-h1, 20px);
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.sl-header__sub {
  margin: 6px 0 0;
  font-size: var(--cy-text-sub, 13px);
  color: var(--el-text-color-secondary);
}

.sl-sync-meta {
  color: var(--el-text-color-secondary);
}

.sl-header__actions {
  display: flex;
  gap: 10px;
  flex-shrink: 0;
}

.sl-alert {
  margin-bottom: var(--cy-page-gap, 16px);
}

.sl-kpi-grid {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: var(--cy-page-gap, 16px);
}

.sl-kpi-card {
  background: var(--el-fill-color-light);
  border-radius: 12px;
  padding: 14px 18px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  cursor: pointer;
  border: 1px solid transparent;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.sl-kpi-card:hover {
  border-color: var(--el-border-color-darker);
}

.sl-kpi-card.is-active {
  border-color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}

.sl-kpi-card.is-warn .sl-kpi-value {
  color: var(--el-color-warning);
}

.sl-kpi-card.is-danger .sl-kpi-value {
  color: var(--el-color-danger);
}

.sl-kpi-label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.sl-kpi-value {
  font-size: 24px;
  font-weight: 700;
  line-height: 1.1;
  color: var(--el-text-color-primary);
}

.sl-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  margin-bottom: 14px;
}

.sl-toolbar__actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 8px;
}

.sl-table-wrap {
  background: var(--el-bg-color);
  border-radius: 12px;
}

.sl-code-cell {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.sl-code {
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.sl-main-text {
  font-size: 13px;
  color: var(--el-text-color-primary);
}

.sl-sub-text {
  margin-top: 2px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.sl-muted {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.sl-ellipsis {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sl-track-counts {
  display: flex;
  flex-direction: column;
  gap: 4px;
  align-items: center;
}

.sl-delay-text {
  margin-top: 2px;
  font-size: 12px;
  font-weight: 600;
  color: var(--el-color-danger);
}

.sl-status-col {
  display: flex;
  flex-direction: column;
  gap: 4px;
  align-items: flex-start;
}

.sl-ops {
  display: flex;
  gap: 6px;
  align-items: center;
  white-space: nowrap;
}

.sl-ops :deep(.el-button + .el-button) {
  margin-left: 0;
}

.sl-ops :deep(.el-button) {
  padding-left: 2px;
  padding-right: 2px;
}

.sl-pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 14px;
}

.tabular-nums {
  font-variant-numeric: tabular-nums;
}

@media (max-width: 1100px) {
  .sl-kpi-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
</style>
