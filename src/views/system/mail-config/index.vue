<template>
  <div class="mail-config-page" v-loading="loading">
    <!-- 页面标题 -->
    <div class="mc-header">
      <div class="cy-head-brand">
        <span class="cy-page-mark" aria-hidden="true">
          <i class="iconfont icon-mail-config"></i>
        </span>
        <div>
          <h1 class="mc-header__title">邮箱配置</h1>
          <p class="mc-header__sub">
            配置网易 163 邮箱 IMAP 接入参数、定时增量同步策略与接收白名单过滤规则（仅超级管理员可见）
          </p>
        </div>
      </div>
      <div class="mc-header__actions">
        <el-button :loading="testing" @click="handleTestConnection">
          测试连接
        </el-button>
        <el-button type="primary" :loading="saving" @click="handleSave">
          保存配置
        </el-button>
      </div>
    </div>

    <el-form
      ref="formRef"
      :model="form"
      :rules="rules"
      label-position="top"
      class="mc-form"
    >
      <!-- 01 网易 163 账号与连接设置 -->
      <section class="mc-section">
        <div class="mc-section__head">
          <span class="mc-section__num">01</span>
          <h2 class="mc-section__title">网易 163 账号与连接设置</h2>
        </div>

        <div class="mc-grid mc-grid--2">
          <el-form-item label="配置名称" prop="account_name">
            <el-input
              v-model="form.account_name"
              placeholder="例如：163 运营主邮箱"
              maxlength="64"
            />
          </el-form-item>

          <el-form-item label="163 邮箱地址" prop="email_address">
            <el-input
              v-model="form.email_address"
              placeholder="例如：ops-team@163.com"
              maxlength="128"
            />
          </el-form-item>

          <el-form-item label="客户端授权码" prop="auth_code">
            <el-input
              v-model="form.auth_code"
              type="password"
              :show-password="!isMaskedAuthCode"
              autocomplete="new-password"
              :placeholder="
                meta.has_auth_code
                  ? '已加密保存（点击输入框可输入新授权码覆盖）'
                  : '请输入网易 163 开启 IMAP 后生成的 16 位授权码'
              "
              @focus="handleAuthCodeFocus"
              @blur="handleAuthCodeBlur"
            />
            <div class="mc-hint">
              请使用网易 163 网页版「设置 → POP3/SMTP/IMAP」开启服务后生成的客户端授权码，非邮箱登录密码。已保存的授权码以密文形式保留，直接点击测试或保存将沿用原授权码；如需更换，点击输入框重新输入即可。
            </div>
          </el-form-item>

          <el-form-item label="拉取文件夹" prop="folder_name">
            <el-input v-model="form.folder_name" placeholder="默认 INBOX" />
          </el-form-item>

          <el-form-item label="IMAP 服务器地址" prop="imap_host">
            <el-input v-model="form.imap_host" placeholder="imap.163.com" />
          </el-form-item>

          <el-form-item label="IMAP SSL 端口" prop="imap_port">
            <el-input-number
              v-model="form.imap_port"
              :min="1"
              :max="65535"
              controls-position="right"
              class="w-full"
            />
          </el-form-item>
        </div>

        <el-alert
          v-if="testResult"
          :type="testResult.ok ? 'success' : 'error'"
          :title="testResult.ok ? `连接测试成功（文件夹当前共 ${testResult.inbox_count ?? 0} 封邮件）` : testResult.message"
          show-icon
          :closable="false"
          class="mt-2"
        />
      </section>

      <!-- 02 定时同步策略 -->
      <section class="mc-section">
        <div class="mc-section__head">
          <span class="mc-section__num">02</span>
          <h2 class="mc-section__title">定时同步策略</h2>
        </div>

        <div class="mc-grid mc-grid--4">
          <el-form-item label="启用定时自动同步">
            <el-switch
              v-model="form.enabled"
              :active-value="1"
              :inactive-value="0"
              active-text="开启"
              inactive-text="停用"
            />
          </el-form-item>

          <el-form-item label="同步间隔（分钟）">
            <el-input-number
              v-model="form.sync_interval_min"
              :min="1"
              :max="1440"
              controls-position="right"
              class="w-full"
            />
          </el-form-item>

          <el-form-item label="首次拉取回溯天数">
            <el-input-number
              v-model="form.initial_sync_days"
              :min="1"
              :max="365"
              controls-position="right"
              class="w-full"
            />
          </el-form-item>

          <el-form-item label="首次拉取上限（封）">
            <el-input-number
              v-model="form.initial_sync_limit"
              :min="10"
              :max="1000"
              :step="50"
              controls-position="right"
              class="w-full"
            />
          </el-form-item>
        </div>

        <div class="mc-sync-status">
          <div class="mc-sync-status__info">
            <span>
              最近同步时间：
              <strong class="tabular">{{ formatDateTime(meta.last_sync_time) || "尚未同步" }}</strong>
            </span>
            <span v-if="meta.last_sync_status">
              状态：
              <el-tag
                size="small"
                :type="meta.last_sync_status === 'SUCCESS' ? 'success' : 'danger'"
              >
                {{ meta.last_sync_status === "SUCCESS" ? "成功" : "失败" }}
              </el-tag>
            </span>
            <span v-if="meta.last_sync_error" class="mc-sync-status__err">
              {{ meta.last_sync_error }}
            </span>
          </div>

          <el-button
            size="small"
            :loading="resyncing"
            :disabled="!meta.has_auth_code"
            @click="handleResetAndResync"
          >
            重置游标并重拉近期邮件
          </el-button>
        </div>
      </section>

      <!-- 03 邮件接收过滤规则 -->
      <section class="mc-section">
        <div class="mc-section__head">
          <span class="mc-section__num">03</span>
          <h2 class="mc-section__title">邮件接收过滤规则</h2>
        </div>

        <el-form-item label="启用白名单过滤（开启后仅接收命中发件人或主题关键词任一条件的邮件，其余直接跳过不入库）">
          <el-switch
            v-model="form.filter_enabled"
            :active-value="1"
            :inactive-value="0"
            active-text="仅接收白名单邮件"
            inactive-text="接收全部邮件"
          />
        </el-form-item>

        <div class="mc-grid mc-grid--2" v-show="form.filter_enabled === 1">
          <el-form-item label="发件人白名单（支持完整邮箱或 @域名，每行或逗号分隔）">
            <el-input
              v-model="form.filter_senders"
              type="textarea"
              :rows="5"
              placeholder="@amazon.com&#10;@marketplace.amazon.com&#10;service@sf-international.com"
            />
          </el-form-item>

          <el-form-item label="主题关键词白名单（不区分大小写，包含任一词即接收）">
            <el-input
              v-model="form.filter_keywords"
              type="textarea"
              :rows="5"
              placeholder="FBA&#10;Shipment&#10;绩效&#10;结算&#10;清关"
            />
          </el-form-item>
        </div>
      </section>
    </el-form>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import {
  getMailConfig,
  saveMailConfig,
  syncMailbox,
  testMailConfig,
} from "@/api/mail.js";
import { useMailStore } from "@/stores/mail.js";

const mailStore = useMailStore();

// 已保存授权码时的密文占位哨兵：在 type="password" 输入框中显示为圆点密文，
// 提交保存/测试连接时若仍为此值则传空字符串，后端自动沿用数据库中已加密的真实授权码。
const AUTH_CODE_MASK_SENTINEL = "__CYXY_SAVED_AUTH_CODE__";

const loading = ref(false);
const saving = ref(false);
const testing = ref(false);
const resyncing = ref(false);
const formRef = ref(null);
const testResult = ref(null);

const meta = reactive({
  has_auth_code: false,
  last_sync_time: null,
  last_sync_status: null,
  last_sync_error: null,
});

// 记录上一次保存的过滤规则快照，保存时判断白名单/过滤开关是否有调整，决定是否引导一键补拉
const savedFilterSnapshot = ref(null);

const form = reactive({
  account_name: "163 运营主邮箱",
  email_address: "",
  auth_code: "",
  imap_host: "imap.163.com",
  imap_port: 993,
  folder_name: "INBOX",
  enabled: 1,
  sync_interval_min: 5,
  initial_sync_days: 30,
  initial_sync_limit: 200,
  filter_enabled: 0,
  filter_senders: "",
  filter_keywords: "",
});

const rules = {
  account_name: [{ required: true, message: "请输入配置名称", trigger: "blur" }],
  email_address: [
    { required: true, message: "请输入 163 邮箱地址", trigger: "blur" },
    { type: "email", message: "请输入有效的邮箱地址", trigger: "blur" },
  ],
  imap_host: [{ required: true, message: "请输入 IMAP 服务器地址", trigger: "blur" }],
  folder_name: [{ required: true, message: "请输入文件夹名称", trigger: "blur" }],
};

const isMaskedAuthCode = computed(
  () => meta.has_auth_code && form.auth_code === AUTH_CODE_MASK_SENTINEL
);

function handleAuthCodeFocus() {
  if (form.auth_code === AUTH_CODE_MASK_SENTINEL) {
    form.auth_code = "";
  }
}

function handleAuthCodeBlur() {
  if (meta.has_auth_code && !form.auth_code.trim()) {
    form.auth_code = AUTH_CODE_MASK_SENTINEL;
  }
}

function buildSubmitPayload() {
  return {
    ...form,
    auth_code: form.auth_code === AUTH_CODE_MASK_SENTINEL ? "" : form.auth_code.trim(),
  };
}

function applyData(data) {
  if (!data) return;
  const hasCode = Boolean(data.has_auth_code);
  form.account_name = data.account_name || "163 运营主邮箱";
  form.email_address = data.email_address || "";
  form.auth_code = hasCode ? AUTH_CODE_MASK_SENTINEL : "";
  form.imap_host = data.imap_host || "imap.163.com";
  form.imap_port = data.imap_port || 993;
  form.folder_name = data.folder_name || "INBOX";
  form.enabled = data.enabled ?? 1;
  form.sync_interval_min = data.sync_interval_min || 5;
  form.initial_sync_days = data.initial_sync_days || 30;
  form.initial_sync_limit = data.initial_sync_limit || 200;
  form.filter_enabled = data.filter_enabled ?? 0;
  form.filter_senders = data.filter_senders || "";
  form.filter_keywords = data.filter_keywords || "";

  meta.has_auth_code = hasCode;
  meta.last_sync_time = data.last_sync_time || null;
  meta.last_sync_status = data.last_sync_status || null;
  meta.last_sync_error = data.last_sync_error || null;

  savedFilterSnapshot.value = {
    filter_enabled: form.filter_enabled,
    filter_senders: form.filter_senders.trim(),
    filter_keywords: form.filter_keywords.trim(),
  };
}

async function loadConfig() {
  loading.value = true;
  try {
    const data = await getMailConfig();
    applyData(data);
  } finally {
    loading.value = false;
  }
}

async function handleSave() {
  await formRef.value?.validate();
  const payload = buildSubmitPayload();
  if (!meta.has_auth_code && !payload.auth_code) {
    ElMessage.warning("首次配置请填写 163 客户端授权码");
    return;
  }
  const prev = savedFilterSnapshot.value;
  const hadAuthBefore = meta.has_auth_code;
  const filterRuleChanged =
    hadAuthBefore &&
    prev &&
    (prev.filter_enabled !== payload.filter_enabled ||
      prev.filter_senders !== (payload.filter_senders || "").trim() ||
      prev.filter_keywords !== (payload.filter_keywords || "").trim());
  // 规则放宽或调整（例如新增白名单发件人/域名、关键词，或关闭过滤开关）时引导补拉近 7 天
  const shouldOfferLookback =
    filterRuleChanged &&
    payload.enabled === 1 &&
    (payload.filter_enabled === 0 || prev.filter_enabled === 1);

  saving.value = true;
  try {
    const data = await saveMailConfig(payload);
    applyData(data);
    ElMessage.success("邮箱配置已保存");
  } finally {
    saving.value = false;
  }

  if (shouldOfferLookback) {
    try {
      await ElMessageBox.confirm(
        "检测到白名单/过滤规则已更新。由于常规增量同步不会回头扫描之前已跳过的旧邮件，是否立即按新规则补拉近 7 天遗漏邮件？（不重置游标，已入库邮件不会重复创建）",
        "是否立即补拉近期遗漏邮件？",
        {
          type: "info",
          confirmButtonText: "立即补拉近 7 天",
          cancelButtonText: "暂不补拉",
        }
      );
    } catch {
      return;
    }
    resyncing.value = true;
    try {
      const res = await syncMailbox({ lookbackDays: 7 });
      const fetched = Number(res?.fetched_count || 0);
      const skipped = Number(res?.skipped_count || 0);
      if (fetched > 0) {
        ElMessage.success(
          `近 7 天补拉完成：新补入 ${fetched} 封${skipped > 0 ? `，仍过滤跳过 ${skipped} 封` : ""}`
        );
      } else {
        ElMessage.info("近 7 天补拉完成：未发现新的遗漏邮件");
      }
      await loadConfig();
      mailStore.fetchUnreadSummary({ silent: true, notifyOnIncrease: false });
    } finally {
      resyncing.value = false;
    }
  }
}

async function handleTestConnection() {
  testing.value = true;
  testResult.value = null;
  try {
    const res = await testMailConfig(buildSubmitPayload());
    testResult.value = res;
    if (res?.ok) {
      ElMessage.success("163 IMAP 连接测试成功");
    } else {
      ElMessage.error(res?.message || "连接测试失败");
    }
  } finally {
    testing.value = false;
  }
}

async function handleResetAndResync() {
  try {
    await ElMessageBox.confirm(
      `将按「首次拉取回溯天数（${form.initial_sync_days} 天）」重新扫描邮箱并按当前过滤规则补拉遗漏邮件，已入库的邮件不会重复创建。确定继续吗？`,
      "重置游标并重拉近期邮件",
      { type: "warning", confirmButtonText: "确定重拉", cancelButtonText: "取消" }
    );
  } catch {
    return;
  }
  resyncing.value = true;
  try {
    const res = await syncMailbox(true);
    ElMessage.success(
      `重拉完成：新增 ${res?.fetched_count ?? 0} 封，过滤跳过 ${res?.skipped_count ?? 0} 封`
    );
    await loadConfig();
  } finally {
    resyncing.value = false;
  }
}

function formatDateTime(val) {
  if (!val) return "";
  return String(val).replace("T", " ").slice(0, 19);
}

onMounted(() => {
  loadConfig();
});
</script>

<style lang="scss" scoped>
.mail-config-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.mc-header {
  position: sticky;
  top: -12px;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  margin: -12px 0 4px;
  padding: 14px 0 12px;
  background-color: var(--cy-card-surface, var(--el-bg-color));
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.mc-header__title {
  margin: 0;
  font-size: var(--cy-text-h1, 20px);
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.mc-header__sub {
  margin: 4px 0 0;
  font-size: var(--cy-text-sub, 13px);
  color: var(--el-text-color-secondary);
}

.mc-header__actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.mc-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* 遵循最新重构规范：无边框、无阴影、12px 圆角、--el-fill-color-light、20px 内边距、01/02/03 编号标题 */
.mc-section {
  border: 0;
  box-shadow: none;
  border-radius: 12px;
  background-color: var(--el-fill-color-light);
  padding: 20px;
}

.mc-section__head {
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin-bottom: 16px;
}

.mc-section__num {
  font-size: 12px;
  font-weight: 600;
  color: var(--el-text-color-placeholder);
  font-variant-numeric: tabular-nums;
}

.mc-section__title {
  margin: 0;
  font-size: var(--cy-text-h2, 15px);
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.mc-grid {
  display: grid;
  gap: 14px 20px;
}

.mc-grid--2 {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.mc-grid--4 {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.mc-hint {
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
}

.mc-sync-status {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 8px;
  padding-top: 14px;
  border-top: 1px solid var(--el-border-color-lighter);
}

.mc-sync-status__info {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 16px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.mc-sync-status__err {
  color: var(--el-color-danger);
  font-size: 12px;
}

.tabular {
  font-variant-numeric: tabular-nums;
}

@media (max-width: 1024px) {
  .mc-grid--4 {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 768px) {
  .mc-grid--2,
  .mc-grid--4 {
    grid-template-columns: 1fr;
  }
}
</style>
