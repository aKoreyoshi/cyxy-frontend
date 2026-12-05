<template>
  <el-popover
    v-if="hasAnyNoticePermission"
    v-model:visible="visible"
    placement="bottom-end"
    :width="370"
    trigger="click"
    popper-class="cy-mail-popover"
    @show="handleOpen"
  >
    <template #reference>
      <div class="cy-mail-trigger" title="未读信息">
        <el-icon :size="19"><Bell /></el-icon>
        <span v-if="totalUnreadCount > 0" class="cy-mail-badge">
          {{ totalUnreadCount > 99 ? "99+" : totalUnreadCount }}
        </span>
      </div>
    </template>

    <div class="cy-mail-pop">
      <div class="cy-mail-pop__head">
        <div class="cy-mail-pop__title">
          <span>未读信息</span>
          <span
            v-if="totalUnreadCount > 0"
            class="cy-mail-pop__count neon-block"
          >
            {{ totalUnreadCount }}
          </span>
        </div>
        <el-button
          v-if="activeTab === 'mail' && mailStore.unreadCount > 0"
          link
          type="primary"
          size="small"
          :loading="markingAll"
          @click="handleMarkAllMailRead"
        >
          全部已读
        </el-button>
        <el-button
          v-else-if="activeTab === 'shipment' && shipmentNoticeStore.unreadCount > 0"
          link
          type="primary"
          size="small"
          :loading="markingAll"
          @click="handleMarkAllShipmentRead"
        >
          全部已读
        </el-button>
      </div>

      <!-- 双 Tab 切换条（两项都有权限时展示） -->
      <div v-if="mailStore.hasMailPermission && shipmentNoticeStore.hasShipmentPermission" class="cy-notice-tabs">
        <button
          type="button"
          class="cy-notice-tab"
          :class="{ 'is-active': activeTab === 'mail' }"
          @click="activeTab = 'mail'"
        >
          <span>未读邮件</span>
          <span v-if="mailStore.unreadCount > 0" class="cy-notice-tab__num">
            {{ mailStore.unreadCount > 99 ? "99+" : mailStore.unreadCount }}
          </span>
        </button>
        <button
          type="button"
          class="cy-notice-tab"
          :class="{ 'is-active': activeTab === 'shipment' }"
          @click="activeTab = 'shipment'"
        >
          <span>货件动态</span>
          <span v-if="shipmentNoticeStore.unreadCount > 0" class="cy-notice-tab__num is-warn">
            {{ shipmentNoticeStore.unreadCount > 99 ? "99+" : shipmentNoticeStore.unreadCount }}
          </span>
        </button>
      </div>

      <!-- Tab 1: 未读邮件 -->
      <template v-if="activeTab === 'mail' && mailStore.hasMailPermission">
        <div class="cy-mail-pop__body" v-loading="mailStore.loading">
          <template v-if="mailStore.unreadItems.length > 0">
            <div
              v-for="item in mailStore.unreadItems"
              :key="item.id"
              class="cy-mail-pop__item"
              @click="openMail(item.id)"
            >
              <div class="cy-mail-pop__row-top">
                <span class="cy-mail-pop__dot" />
                <span class="cy-mail-pop__sender">{{ item.from_name || item.from_address }}</span>
                <span class="cy-mail-pop__time">{{ formatShortTime(item.received_time) }}</span>
              </div>
              <div class="cy-mail-pop__subject">
                <span class="cy-mail-pop__subject-text">{{ item.subject || "(无主题)" }}</span>
                <el-icon v-if="item.has_attachment" class="cy-mail-pop__attach"><Paperclip /></el-icon>
              </div>
              <div v-if="cleanMailSnippet(item.snippet)" class="cy-mail-pop__snippet">
                {{ cleanMailSnippet(item.snippet) }}
              </div>
            </div>
          </template>
          <div v-else class="cy-mail-pop__empty">所有邮件均已处理</div>
        </div>

        <div class="cy-mail-pop__foot">
          <el-button link type="primary" size="small" @click="goToMailList">
            进入邮件列表 →
          </el-button>
        </div>
      </template>

      <!-- Tab 2: 货件动态关键提醒 -->
      <template v-else-if="shipmentNoticeStore.hasShipmentPermission">
        <div class="cy-mail-pop__body" v-loading="shipmentNoticeStore.loading">
          <template v-if="shipmentNoticeStore.unreadItems.length > 0">
            <div
              v-for="item in shipmentNoticeStore.unreadItems"
              :key="item.id"
              class="cy-mail-pop__item"
              @click="openShipmentNotice(item)"
            >
              <div class="cy-mail-pop__row-top">
                <span class="cy-notice-tag" :class="noticeTagClass(item.notice_type)">
                  {{ noticeTypeLabel(item.notice_type) }}
                </span>
                <span class="cy-mail-pop__sender tabular-nums">{{ item.shipment_code }}</span>
                <span class="cy-mail-pop__time">{{ formatShortTime(item.event_time) }}</span>
              </div>
              <div class="cy-mail-pop__subject">
                <span class="cy-mail-pop__subject-text">{{ item.title }}</span>
              </div>
              <div v-if="item.content" class="cy-mail-pop__snippet">
                {{ item.content }}
              </div>
            </div>
          </template>
          <div v-else class="cy-mail-pop__empty">暂无未读货件预警或签收提醒</div>
        </div>

        <div class="cy-mail-pop__foot">
          <el-button link type="primary" size="small" @click="goToShipmentList">
            进入货件动态 →
          </el-button>
        </div>
      </template>
    </div>
  </el-popover>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from "vue";
import { useRouter } from "vue-router";
import { ElMessage } from "element-plus";
import { Bell, Paperclip } from "@element-plus/icons-vue";
import { useMailStore } from "@/stores/mail.js";
import { useShipmentNoticeStore } from "@/stores/shipmentNotice.js";
import { cleanMailSnippet } from "@/views/dashboardData.js";

const router = useRouter();
const mailStore = useMailStore();
const shipmentNoticeStore = useShipmentNoticeStore();

const visible = ref(false);
const markingAll = ref(false);
const activeTab = ref("mail");

const hasAnyNoticePermission = computed(
  () => mailStore.hasMailPermission || shipmentNoticeStore.hasShipmentPermission
);

const totalUnreadCount = computed(
  () =>
    (mailStore.hasMailPermission ? Number(mailStore.unreadCount || 0) : 0) +
    (shipmentNoticeStore.hasShipmentPermission ? Number(shipmentNoticeStore.unreadCount || 0) : 0)
);

onMounted(() => {
  if (!mailStore.hasMailPermission && shipmentNoticeStore.hasShipmentPermission) {
    activeTab.value = "shipment";
  }
  mailStore.startPolling();
  shipmentNoticeStore.startPolling();
});

onUnmounted(() => {
  mailStore.stopPolling();
  shipmentNoticeStore.stopPolling();
});

function handleOpen() {
  if (mailStore.hasMailPermission) {
    mailStore.fetchUnreadSummary({ silent: false, notifyOnIncrease: false });
  }
  if (shipmentNoticeStore.hasShipmentPermission) {
    shipmentNoticeStore.fetchUnreadSummary({ silent: false, notifyOnIncrease: false });
  }
  // 如果当前 Tab 没有未读但另一侧有未读，智能切过去方便查看
  if (activeTab.value === "mail" && mailStore.unreadCount === 0 && shipmentNoticeStore.unreadCount > 0) {
    activeTab.value = "shipment";
  }
}

function openMail(id) {
  visible.value = false;
  router.push({ path: "/mail/list", query: { id: String(id) } });
}

function goToMailList() {
  visible.value = false;
  router.push("/mail/list");
}

function openShipmentNotice(item) {
  visible.value = false;
  shipmentNoticeStore.markOneRead(item.id);
  router.push({ path: "/shipment/list", query: { openId: String(item.shipment_id) } });
}

function goToShipmentList() {
  visible.value = false;
  router.push("/shipment/list");
}

async function handleMarkAllMailRead() {
  markingAll.value = true;
  try {
    await mailStore.markAllRead();
    ElMessage.success("邮件已全部标为已读");
  } finally {
    markingAll.value = false;
  }
}

async function handleMarkAllShipmentRead() {
  markingAll.value = true;
  try {
    await shipmentNoticeStore.markAllRead();
    ElMessage.success("货件提醒已全部标为已读");
  } finally {
    markingAll.value = false;
  }
}

function noticeTypeLabel(type) {
  const map = {
    EXCEPTION: "异常",
    DELAYED: "延误",
    STALE: "滞留",
    DELIVERED: "签收",
  };
  return map[type] || "动态";
}

function noticeTagClass(type) {
  if (type === "EXCEPTION" || type === "DELAYED") return "is-danger";
  if (type === "STALE") return "is-warn";
  return "is-success";
}

function formatShortTime(val) {
  if (!val) return "";
  const str = String(val).replace("T", " ");
  return str.length >= 16 ? str.slice(5, 16) : str;
}
</script>

<style lang="scss" scoped>
.cy-mail-trigger {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  margin-right: 4px;
  border-radius: 8px;
  color: var(--el-text-color-regular);
  cursor: pointer;
  transition: background-color 160ms ease, color 160ms ease;

  &:hover {
    background-color: var(--el-fill-color-light);
    color: var(--el-color-primary);
  }
}

.cy-mail-badge {
  position: absolute;
  top: 0;
  right: -2px;
  min-width: 17px;
  height: 17px;
  padding: 0 4px;
  border-radius: 99px;
  background-color: var(--el-color-danger);
  color: #ffffff;
  font-size: 11px;
  font-weight: 700;
  line-height: 17px;
  text-align: center;
  font-variant-numeric: tabular-nums;
}

.cy-mail-pop {
  margin: -12px;
}

.cy-mail-pop__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.cy-mail-pop__title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.cy-mail-pop__count {
  padding: 1px 7px;
  border-radius: 99px;
  font-size: 11px;
  line-height: 18px;
  font-variant-numeric: tabular-nums;
}

.cy-notice-tabs {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 6px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  background: var(--el-fill-color-blank);
}

.cy-notice-tab {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 30px;
  border-radius: 8px;
  border: 0;
  background: transparent;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease;

  &:hover {
    background: var(--el-fill-color-light);
    color: var(--el-text-color-primary);
  }

  &.is-active {
    background: var(--el-color-primary-light-9);
    color: var(--el-color-primary);
    font-weight: 600;
  }
}

.cy-notice-tab__num {
  padding: 0 6px;
  border-radius: 99px;
  font-size: 11px;
  line-height: 16px;
  font-variant-numeric: tabular-nums;
  background: var(--el-color-primary);
  color: #ffffff;

  &.is-warn {
    background: var(--el-color-danger);
  }
}

.cy-mail-pop__body {
  max-height: 320px;
  overflow-y: auto;
}

.cy-mail-pop__item {
  padding: 10px 14px;
  cursor: pointer;
  border-bottom: 1px solid var(--el-border-color-extra-light);
  transition: background-color 140ms ease;

  &:last-child {
    border-bottom: 0;
  }

  &:hover {
    background-color: var(--el-fill-color-light);
  }
}

.cy-mail-pop__row-top {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
}

.cy-mail-pop__dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background-color: var(--el-color-primary);
  flex-shrink: 0;
}

.cy-notice-tag {
  font-size: 10px;
  font-weight: 600;
  padding: 1px 5px;
  border-radius: 4px;
  flex-shrink: 0;

  &.is-danger {
    background: var(--el-color-danger-light-9);
    color: var(--el-color-danger);
  }
  &.is-warn {
    background: var(--el-color-warning-light-9);
    color: var(--el-color-warning);
  }
  &.is-success {
    background: var(--el-color-success-light-9);
    color: var(--el-color-success);
  }
}

.cy-mail-pop__sender {
  flex: 1;
  min-width: 0;
  font-weight: 600;
  color: var(--el-text-color-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cy-mail-pop__time {
  flex-shrink: 0;
  font-size: 11px;
  color: var(--el-text-color-placeholder);
  font-variant-numeric: tabular-nums;
}

.cy-mail-pop__subject {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 3px;
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-regular);
}

.cy-mail-pop__subject-text {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cy-mail-pop__attach {
  flex-shrink: 0;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.cy-mail-pop__snippet {
  margin-top: 2px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cy-mail-pop__empty {
  padding: 36px 16px;
  text-align: center;
  font-size: 13px;
  color: var(--el-text-color-placeholder);
}

.cy-mail-pop__foot {
  padding: 8px 14px;
  text-align: center;
  border-top: 1px solid var(--el-border-color-lighter);
}

.tabular-nums {
  font-variant-numeric: tabular-nums;
}
</style>
