<template>
  <el-popover
    v-if="mailStore.hasMailPermission"
    v-model:visible="visible"
    placement="bottom-end"
    :width="350"
    trigger="click"
    popper-class="cy-mail-popover"
    @show="handleOpen"
  >
    <template #reference>
      <div class="cy-mail-trigger" title="未读信息">
        <el-icon :size="19"><Bell /></el-icon>
        <span v-if="mailStore.unreadCount > 0" class="cy-mail-badge">
          {{ mailStore.unreadCount > 99 ? "99+" : mailStore.unreadCount }}
        </span>
      </div>
    </template>

    <div class="cy-mail-pop">
      <div class="cy-mail-pop__head">
        <div class="cy-mail-pop__title">
          <span>未读信息</span>
          <span class="cy-mail-pop__sub">未读邮件</span>
          <span
            v-if="mailStore.unreadCount > 0"
            class="cy-mail-pop__count neon-block"
          >
            {{ mailStore.unreadCount }}
          </span>
        </div>
        <el-button
          v-if="mailStore.unreadCount > 0"
          link
          type="primary"
          size="small"
          :loading="markingAll"
          @click="handleMarkAllRead"
        >
          全部已读
        </el-button>
      </div>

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
        <el-button link type="primary" size="small" @click="goToList">
          进入邮件列表 →
        </el-button>
      </div>
    </div>
  </el-popover>
</template>

<script setup>
import { onMounted, onUnmounted, ref } from "vue";
import { useRouter } from "vue-router";
import { ElMessage } from "element-plus";
import { Bell, Paperclip } from "@element-plus/icons-vue";
import { useMailStore } from "@/stores/mail.js";
import { cleanMailSnippet } from "@/views/dashboardData.js";

const router = useRouter();
const mailStore = useMailStore();
const visible = ref(false);
const markingAll = ref(false);

onMounted(() => {
  mailStore.startPolling();
});

onUnmounted(() => {
  mailStore.stopPolling();
});

function handleOpen() {
  mailStore.fetchUnreadSummary({ silent: false, notifyOnIncrease: false });
}

function openMail(id) {
  visible.value = false;
  router.push({ path: "/mail/list", query: { id: String(id) } });
}

function goToList() {
  visible.value = false;
  router.push("/mail/list");
}

async function handleMarkAllRead() {
  markingAll.value = true;
  try {
    await mailStore.markAllRead();
    ElMessage.success("已全部标为已读");
  } finally {
    markingAll.value = false;
  }
}

function formatShortTime(val) {
  if (!val) return "";
  const str = String(val).replace("T", " ");
  // 截取 MM-DD HH:mm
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

.cy-mail-pop__sub {
  font-size: 11px;
  font-weight: 500;
  padding: 1px 6px;
  border-radius: 6px;
  background-color: var(--el-fill-color-light);
  color: var(--el-text-color-secondary);
}

.cy-mail-pop__count {
  padding: 1px 7px;
  border-radius: 99px;
  font-size: 11px;
  line-height: 18px;
  font-variant-numeric: tabular-nums;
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
</style>
