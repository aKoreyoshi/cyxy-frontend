<template>
  <div class="mail-page">
    <!-- 顶部标题与操作栏（严格按约定：不放「邮箱配置」按钮，后台配置统一在系统管理） -->
    <div class="mail-header">
      <div class="cy-head-brand">
        <span class="cy-page-mark" aria-hidden="true">
          <i class="iconfont icon-mail"></i>
        </span>
        <div class="mail-header__left">
          <h1 class="mail-header__title">邮件列表</h1>
          <span class="mail-header__meta">
            <template v-if="mailStore.accountName">{{ mailStore.accountName }} · </template>
            <template v-if="mailStore.lastSyncTime">
              上次同步 {{ formatDateTime(mailStore.lastSyncTime) }}
            </template>
            <template v-else>尚未同步</template>
          </span>
        </div>
      </div>

      <div class="mail-header__actions">
        <el-button
          :disabled="mailStore.unreadCount === 0"
          :loading="markingAll"
          @click="handleMarkAllRead"
        >
          全部标为已读
        </el-button>
        <el-dropdown
          split-button
          type="primary"
          trigger="click"
          :disabled="syncing"
          @click="handleSync"
          @command="handleLookbackSync"
        >
          <el-icon class="mr-1" :class="{ 'is-loading': syncing }"><Refresh /></el-icon>
          {{ syncing ? "同步中…" : "立即同步" }}
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item :command="3">补拉近 3 天漏收邮件</el-dropdown-item>
              <el-dropdown-item :command="7">补拉近 7 天漏收邮件</el-dropdown-item>
              <el-dropdown-item :command="14">补拉近 14 天漏收邮件</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </div>
    </div>

    <!-- 筛选区：无边框 12px 浅底分区卡 -->
    <section class="mail-filter-card">
      <div class="mail-filter-card__left">
        <el-input
          v-model="query.keyword"
          placeholder="搜索邮件主题、发件人、摘要..."
          clearable
          class="mail-search-input"
          @keyup.enter="handleSearch"
          @clear="handleSearch"
        >
          <template #prefix>
            <el-icon><Search /></el-icon>
          </template>
        </el-input>

        <div class="mail-seg">
          <button
            type="button"
            class="mail-seg__btn"
            :class="{ 'is-active': query.readStatus === 'ALL' }"
            @click="switchStatus('ALL')"
          >
            全部
          </button>
          <button
            type="button"
            class="mail-seg__btn"
            :class="{ 'is-active': query.readStatus === 'UNREAD' }"
            @click="switchStatus('UNREAD')"
          >
            未读
            <span class="mail-seg__num">({{ mailStore.unreadCount }})</span>
          </button>
          <button
            type="button"
            class="mail-seg__btn"
            :class="{ 'is-active': query.readStatus === 'READ' }"
            @click="switchStatus('READ')"
          >
            已读
          </button>
        </div>

        <el-checkbox v-model="query.hasAttachment" @change="handleSearch">
          仅看有附件
        </el-checkbox>
      </div>

      <div class="mail-filter-card__right">
        <template v-if="selectedIds.length > 0">
          <span class="mail-selected-tip">已选 {{ selectedIds.length }} 封</span>
          <el-button size="small" @click="handleBatchRead(true)">标为已读</el-button>
          <el-button size="small" @click="handleBatchRead(false)">标为未读</el-button>
        </template>
        <span v-else class="mail-total-tip">共 {{ total }} 封邮件</span>
      </div>
    </section>

    <!-- 全宽邮件列表（模式 A） -->
    <section class="mail-table-wrap" v-loading="loading">
      <el-table
        ref="tableRef"
        :data="rows"
        row-key="id"
        class="mail-table"
        :row-class-name="tableRowClassName"
        @selection-change="handleSelectionChange"
        @row-click="handleRowClick"
      >
        <el-table-column type="selection" width="44" />

        <el-table-column width="28" align="center">
          <template #default="{ row }">
            <span v-if="!row.is_read" class="mail-unread-dot" title="未读" />
          </template>
        </el-table-column>

        <el-table-column label="发件人" width="210" show-overflow-tooltip>
          <template #default="{ row }">
            <div class="mail-sender-cell">
              <div class="mail-sender-cell__name" :class="{ 'is-unread': !row.is_read }">
                {{ row.from_name || row.from_address }}
              </div>
              <div class="mail-sender-cell__addr">{{ row.from_address }}</div>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="主题与摘要" min-width="320">
          <template #default="{ row }">
            <div class="mail-subject-cell">
              <div class="mail-subject-cell__title" :class="{ 'is-unread': !row.is_read }">
                {{ row.subject || "(无主题)" }}
              </div>
              <div v-if="cleanSnippet(row.snippet)" class="mail-subject-cell__snippet">
                {{ cleanSnippet(row.snippet) }}
              </div>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="附件" width="84" align="center">
          <template #default="{ row }">
            <span v-if="row.has_attachment" class="mail-attach-pill">
              <el-icon><Paperclip /></el-icon>
              <span>{{ row.attachment_count || 1 }}</span>
            </span>
            <span v-else class="mail-muted-dash">—</span>
          </template>
        </el-table-column>

        <el-table-column label="收件时间" width="155" align="right">
          <template #default="{ row }">
            <span class="mail-time-text">{{ formatDateTime(row.received_time) }}</span>
          </template>
        </el-table-column>

        <el-table-column label="操作" width="96" align="right">
          <template #default="{ row }">
            <el-button
              link
              type="primary"
              size="small"
              @click.stop="toggleSingleRead(row)"
            >
              {{ row.is_read ? "标未读" : "标已读" }}
            </el-button>
          </template>
        </el-table-column>

        <template #empty>
          <RhNoData />
        </template>
      </el-table>

      <div class="mail-pagination" v-if="total > 0">
        <el-pagination
          v-model:current-page="query.pageNumber"
          v-model:page-size="query.pageSize"
          :page-sizes="[10, 20, 50]"
          :total="total"
          layout="total, sizes, prev, pager, next"
          background
          @size-change="handleSearch"
          @current-change="loadList"
        />
      </div>
    </section>

    <!-- 右侧滑出邮件详情抽屉（模式 A） -->
    <el-drawer
      v-model="drawerVisible"
      size="720px"
      :with-header="false"
      append-to-body
      class="mail-detail-drawer"
    >
      <div class="mail-detail" v-loading="detailLoading">
        <template v-if="currentDetail">
          <!-- 抽屉头部 -->
          <div class="mail-detail__head">
            <div class="mail-detail__head-main">
              <div class="mail-detail__badges">
                <span
                  class="mail-detail__tag"
                  :class="currentDetail.is_read ? 'is-read' : 'is-unread'"
                >
                  {{ currentDetail.is_read ? "已读" : "未读" }}
                </span>
                <span v-if="currentDetail.remote_seen_synced" class="mail-detail__sync-tag">
                  已同步 163 已读
                </span>
                <span class="mail-detail__time">
                  {{ formatDateTime(currentDetail.received_time) }}
                </span>
              </div>
              <h2 class="mail-detail__subject">{{ currentDetail.subject || "(无主题)" }}</h2>
              <div class="mail-detail__meta">
                <div>
                  <span class="mail-detail__meta-label">发件人：</span>
                  <span class="mail-detail__meta-strong">{{ currentDetail.from_name }}</span>
                  <span v-if="currentDetail.from_address"> &lt;{{ currentDetail.from_address }}&gt;</span>
                </div>
                <div v-if="currentDetail.to_addresses">
                  <span class="mail-detail__meta-label">收件人：</span>
                  <span>{{ currentDetail.to_addresses }}</span>
                </div>
              </div>
            </div>

            <div class="mail-detail__head-actions">
              <el-button size="small" @click="toggleDetailRead">
                {{ currentDetail.is_read ? "标为未读" : "标为已读" }}
              </el-button>
              <el-button size="small" circle @click="drawerVisible = false">
                <el-icon><Close /></el-icon>
              </el-button>
            </div>
          </div>

          <!-- 抽屉主体：附件区 + 沙箱正文 -->
          <div class="mail-detail__body">
            <div
              v-if="currentDetail.attachments && currentDetail.attachments.length > 0"
              class="mail-detail__attachments"
            >
              <div class="mail-detail__section-title">
                附件（{{ currentDetail.attachments.length }} 个 · 按需从 163 实时下载）
              </div>
              <div class="mail-attach-grid">
                <div
                  v-for="att in currentDetail.attachments"
                  :key="att.id"
                  class="mail-attach-card"
                >
                  <div class="mail-attach-card__info">
                    <div class="mail-attach-card__name" :title="att.file_name">
                      {{ att.file_name }}
                    </div>
                    <div class="mail-attach-card__size">{{ formatFileSize(att.file_size) }}</div>
                  </div>
                  <el-button
                    type="primary"
                    plain
                    size="small"
                    :loading="downloadingId === att.id"
                    @click="handleDownloadAttachment(att)"
                  >
                    下载
                  </el-button>
                </div>
              </div>
            </div>

            <!-- 正文区：HTML 用沙箱 iframe 彻底隔离样式与脚本，无 HTML 时用纯文本兜底 -->
            <div class="mail-detail__content-box">
              <iframe
                v-if="currentDetail.content_html"
                ref="iframeRef"
                class="mail-detail__iframe"
                sandbox="allow-popups allow-popups-to-escape-sandbox"
                :srcdoc="sandboxHtmlDoc"
                title="邮件正文"
              />
              <pre v-else class="mail-detail__pre">{{ currentDetail.content_text || "（邮件正文为空）" }}</pre>
            </div>
          </div>
        </template>
      </div>
    </el-drawer>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { ElMessage } from "element-plus";
import { Close, Paperclip, Refresh, Search } from "@element-plus/icons-vue";
import {
  downloadMailAttachment,
  getMailDetail,
  getMailList,
  markMailsRead,
  markMailsUnread,
  syncMailbox,
} from "@/api/mail.js";
import { useMailStore } from "@/stores/mail.js";

const route = useRoute();
const router = useRouter();
const mailStore = useMailStore();

const loading = ref(false);
const syncing = ref(false);
const markingAll = ref(false);
const rows = ref([]);
const total = ref(0);
const selectedIds = ref([]);
const tableRef = ref(null);

const drawerVisible = ref(false);
const detailLoading = ref(false);
const currentDetail = ref(null);
const downloadingId = ref(null);

const query = reactive({
  pageNumber: 1,
  pageSize: 10,
  keyword: "",
  readStatus: "ALL",
  hasAttachment: false,
});

/**
 * 组装沙箱 iframe 的完整 HTML 文档：
 * - 加入 base target="_blank" 使邮件内链接在新标签页打开，不跳走当前系统
 * - 注入基础可读排版与图片自适应，防止超宽表格/大图撑破抽屉
 */
const sandboxHtmlDoc = computed(() => {
  const raw = currentDetail.value?.content_html || "";
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <base target="_blank" />
  <style>
    html, body {
      margin: 0;
      padding: 16px 20px 40px;
      box-sizing: border-box;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, "PingFang SC", "Microsoft YaHei", sans-serif;
      font-size: 14px;
      line-height: 1.65;
      color: #1f2937;
      background: #ffffff;
      word-break: break-word;
      overflow-wrap: anywhere;
    }
    img { max-width: 100%; height: auto; }
    table { max-width: 100%; }
    a { color: #409eff; }
  </style>
</head>
<body>${raw}</body>
</html>`;
});

async function loadList() {
  loading.value = true;
  try {
    const data = await getMailList({
      pageNumber: query.pageNumber,
      pageSize: query.pageSize,
      keyword: query.keyword || undefined,
      readStatus: query.readStatus,
      hasAttachment: query.hasAttachment ? true : undefined,
    });
    rows.value = data?.rows || [];
    total.value = Number(data?.total || 0);
  } finally {
    loading.value = false;
  }
}

function handleSearch() {
  query.pageNumber = 1;
  loadList();
}

function switchStatus(status) {
  if (query.readStatus === status) return;
  query.readStatus = status;
  query.pageNumber = 1;
  loadList();
}

function handleSelectionChange(list) {
  selectedIds.value = list.map(item => item.id);
}

function tableRowClassName({ row }) {
  return row.is_read ? "mail-row-read" : "mail-row-unread";
}

async function handleRowClick(row) {
  await openDetailById(row.id);
}

async function openDetailById(id) {
  drawerVisible.value = true;
  detailLoading.value = true;
  try {
    const detail = await getMailDetail(id, true);
    currentDetail.value = detail;
    // 同步更新当前列表行的已读状态
    const target = rows.value.find(r => r.id === detail.id);
    if (target) {
      target.is_read = true;
    }
    // 联动刷新顶栏角标与首页未读卡片
    mailStore.fetchUnreadSummary({ silent: true, notifyOnIncrease: false });
  } catch {
    drawerVisible.value = false;
  } finally {
    detailLoading.value = false;
  }
}

async function toggleSingleRead(row) {
  if (row.is_read) {
    await markMailsUnread([row.id]);
    row.is_read = false;
    ElMessage.success("已标为未读");
  } else {
    await markMailsRead([row.id]);
    row.is_read = true;
    ElMessage.success("已标为已读");
  }
  mailStore.fetchUnreadSummary({ silent: true, notifyOnIncrease: false });
}

async function toggleDetailRead() {
  if (!currentDetail.value) return;
  const id = currentDetail.value.id;
  if (currentDetail.value.is_read) {
    await markMailsUnread([id]);
    currentDetail.value.is_read = false;
    const row = rows.value.find(r => r.id === id);
    if (row) row.is_read = false;
    ElMessage.success("已标为未读（仅影响当前账号）");
  } else {
    await markMailsRead([id]);
    currentDetail.value.is_read = true;
    const row = rows.value.find(r => r.id === id);
    if (row) row.is_read = true;
    ElMessage.success("已标为已读");
  }
  mailStore.fetchUnreadSummary({ silent: true, notifyOnIncrease: false });
}

async function handleBatchRead(toRead) {
  if (selectedIds.value.length === 0) return;
  if (toRead) {
    await markMailsRead(selectedIds.value);
    ElMessage.success(`已将 ${selectedIds.value.length} 封邮件标为已读`);
  } else {
    await markMailsUnread(selectedIds.value);
    ElMessage.success(`已将 ${selectedIds.value.length} 封邮件标为未读`);
  }
  tableRef.value?.clearSelection();
  await loadList();
  mailStore.fetchUnreadSummary({ silent: true, notifyOnIncrease: false });
}

async function handleMarkAllRead() {
  markingAll.value = true;
  try {
    await mailStore.markAllRead();
    rows.value.forEach(r => {
      r.is_read = true;
    });
    ElMessage.success("已全部标为已读");
  } finally {
    markingAll.value = false;
  }
}

async function handleSync() {
  if (syncing.value) return;
  syncing.value = true;
  try {
    const res = await syncMailbox(false);
    const fetched = Number(res?.fetched_count || 0);
    const skipped = Number(res?.skipped_count || 0);
    ElMessage.success(`同步完成：新增 ${fetched} 封${skipped > 0 ? `，过滤跳过 ${skipped} 封` : ""}`);
    await loadList();
    mailStore.fetchUnreadSummary({ silent: true, notifyOnIncrease: false });
  } finally {
    syncing.value = false;
  }
}

/** 增量回溯补拉：不重置游标，按当前白名单补扫近 N 天漏收邮件（已入库邮件自动幂等跳过） */
async function handleLookbackSync(days) {
  if (syncing.value) return;
  syncing.value = true;
  try {
    const res = await syncMailbox({ lookbackDays: Number(days) });
    const fetched = Number(res?.fetched_count || 0);
    const skipped = Number(res?.skipped_count || 0);
    if (fetched > 0) {
      ElMessage.success(
        `近 ${days} 天补拉完成：新补入 ${fetched} 封${skipped > 0 ? `，仍过滤跳过 ${skipped} 封` : ""}`
      );
    } else {
      ElMessage.info(
        `近 ${days} 天补拉完成：未发现新的遗漏邮件${skipped > 0 ? `（仍过滤跳过 ${skipped} 封）` : ""}`
      );
    }
    await loadList();
    mailStore.fetchUnreadSummary({ silent: true, notifyOnIncrease: false });
  } finally {
    syncing.value = false;
  }
}

async function handleDownloadAttachment(att) {
  downloadingId.value = att.id;
  try {
    await downloadMailAttachment(att.id, att.file_name);
  } catch (err) {
    ElMessage.error(err?.message || "附件下载失败");
  } finally {
    downloadingId.value = null;
  }
}

function formatDateTime(val) {
  if (!val) return "";
  return String(val).replace("T", " ").slice(0, 19);
}

function cleanSnippet(raw) {
  if (!raw) return "";
  return String(raw)
    .replace(/##[^#\s]{1,64}##/g, " ")
    .replace(/(?:\s*\|\s*){2,}/g, " ")
    .replace(/^\s*[|\-–—]+\s*/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function formatFileSize(bytes) {
  const size = Number(bytes || 0);
  if (size <= 0) return "未知大小";
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(2)} MB`;
}

// 支持从顶栏悬浮卡、首页未读卡片或通知弹窗携带 ?id=xxx 直达详情抽屉
watch(
  () => route.query.id,
  newId => {
    if (newId) {
      openDetailById(Number(newId));
      // 打开后清掉 URL 上的 id，避免刷新页面反复弹开
      router.replace({ path: "/mail/list" });
    }
  }
);

onMounted(async () => {
  await loadList();
  mailStore.fetchUnreadSummary({ silent: true, notifyOnIncrease: false });
  if (route.query.id) {
    await openDetailById(Number(route.query.id));
    router.replace({ path: "/mail/list" });
  }
});
</script>

<style lang="scss" scoped>
.mail-page {
  padding: var(--cy-page-pad, 0);
  display: flex;
  flex-direction: column;
  gap: var(--cy-page-gap, 16px);
}

.mail-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
}

.mail-header__left {
  display: flex;
  align-items: baseline;
  gap: 12px;
  flex-wrap: wrap;
}

.mail-header__title {
  margin: 0;
  font-size: var(--cy-text-h1, 20px);
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.mail-header__meta {
  font-size: var(--cy-text-meta, 12px);
  color: var(--el-text-color-secondary);
  font-variant-numeric: tabular-nums;
}

.mail-header__actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

/* 筛选区：遵循最新重构规范 —— 无边框、无阴影、12px 圆角、浅底填充 */
.mail-filter-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  padding: 14px 18px;
  border: 0;
  box-shadow: none;
  border-radius: 12px;
  background-color: var(--el-fill-color-light);
}

.mail-filter-card__left {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
}

.mail-filter-card__right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.mail-search-input {
  width: 280px;
}

.mail-seg {
  display: inline-flex;
  padding: 2px;
  border-radius: 8px;
  background-color: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
}

.mail-seg__btn {
  padding: 5px 12px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--el-text-color-regular);
  font-size: 13px;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease;

  &.is-active {
    background-color: var(--el-color-primary);
    color: #ffffff;
    font-weight: 500;
  }
}

.mail-seg__num {
  font-variant-numeric: tabular-nums;
}

.mail-selected-tip,
.mail-total-tip {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  font-variant-numeric: tabular-nums;
}

.mail-table-wrap {
  border-radius: 12px;
  border: 1px solid var(--el-border-color-lighter);
  overflow: hidden;
  background-color: var(--el-bg-color);
}

.mail-table {
  width: 100%;

  :deep(.el-table__row) {
    cursor: pointer;
  }
}

.mail-unread-dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background-color: var(--el-color-primary);
}

.mail-sender-cell__name {
  font-size: 13px;
  color: var(--el-text-color-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;

  &.is-unread {
    font-weight: 600;
  }
}

.mail-sender-cell__addr {
  font-size: 11px;
  color: var(--el-text-color-placeholder);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mail-subject-cell__title {
  font-size: 13px;
  color: var(--el-text-color-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;

  &.is-unread {
    font-weight: 600;
  }
}

.mail-subject-cell__snippet {
  margin-top: 2px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mail-attach-pill {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 7px;
  border-radius: 6px;
  background-color: var(--el-fill-color-light);
  color: var(--el-text-color-regular);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.mail-muted-dash {
  color: var(--el-text-color-placeholder);
}

.mail-time-text {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  font-variant-numeric: tabular-nums;
}

.mail-pagination {
  display: flex;
  justify-content: flex-end;
  padding: 12px 16px;
  border-top: 1px solid var(--el-border-color-lighter);
}

/* 详情抽屉内部 */
.mail-detail {
  height: 100%;
  display: flex;
  flex-direction: column;
  background-color: var(--el-bg-color);
}

.mail-detail__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 20px 22px 16px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.mail-detail__head-main {
  flex: 1;
  min-width: 0;
}

.mail-detail__badges {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.mail-detail__tag {
  padding: 2px 8px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 600;

  &.is-read {
    background-color: var(--el-fill-color-light);
    color: var(--el-text-color-secondary);
  }

  &.is-unread {
    background-color: var(--el-color-primary-light-9);
    color: var(--el-color-primary);
  }
}

.mail-detail__sync-tag {
  padding: 2px 8px;
  border-radius: 6px;
  font-size: 11px;
  background-color: var(--el-color-success-light-9);
  color: var(--el-color-success);
}

.mail-detail__time {
  font-size: 12px;
  color: var(--el-text-color-placeholder);
  font-variant-numeric: tabular-nums;
}

.mail-detail__subject {
  margin: 0 0 10px;
  font-size: 17px;
  font-weight: 600;
  line-height: 1.4;
  color: var(--el-text-color-primary);
}

.mail-detail__meta {
  font-size: 12px;
  line-height: 1.7;
  color: var(--el-text-color-secondary);
}

.mail-detail__meta-strong {
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.mail-detail__head-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.mail-detail__body {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  padding: 16px 22px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.mail-detail__attachments {
  flex-shrink: 0;
  max-height: 180px;
  overflow-y: auto;
  padding: 14px 16px;
  border-radius: 12px;
  background-color: var(--el-fill-color-light);
}

.mail-detail__section-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--el-text-color-secondary);
  margin-bottom: 10px;
}

.mail-attach-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 10px;
}

.mail-attach-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 10px;
  background-color: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
}

.mail-attach-card__info {
  min-width: 0;
}

.mail-attach-card__name {
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mail-attach-card__size {
  margin-top: 2px;
  font-size: 11px;
  color: var(--el-text-color-placeholder);
  font-variant-numeric: tabular-nums;
}

/* 单一滚动容器：占满抽屉剩余高度，min-height: 0 避免与外层 overflow: hidden 打架导致底部裁切 */
.mail-detail__content-box {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  border-radius: 12px;
  border: 1px solid var(--el-border-color-lighter);
  overflow: hidden;
  background-color: #ffffff;
}

.mail-detail__iframe {
  display: block;
  width: 100%;
  flex: 1;
  height: 100%;
  min-height: 0;
  border: 0;
}

.mail-detail__pre {
  flex: 1;
  min-height: 0;
  height: 100%;
  overflow-y: auto;
  margin: 0;
  padding: 18px 20px 36px;
  font-family: inherit;
  font-size: 13px;
  line-height: 1.7;
  color: var(--el-text-color-primary);
  background-color: var(--el-bg-color);
  white-space: pre-wrap;
  word-break: break-word;
}
</style>

<style lang="scss">
.mail-detail-drawer .el-drawer__body {
  padding: 0;
}
</style>
