<template>
  <div class="lc-page" v-loading="loading">
    <!-- 页面标题 -->
    <div class="lc-header">
      <div class="cy-head-brand">
        <span class="cy-page-mark" aria-hidden="true">
          <i class="iconfont icon-logistics-config"></i>
        </span>
        <div>
          <h1 class="lc-header__title">物流配置</h1>
          <p class="lc-header__sub">
            管理 17TRACK 轨迹查询 API、常用头程货代与尾程承运商编码，以及二期 Amazon SP-API 预留集成
          </p>
        </div>
      </div>
      <div v-if="activeTab === 'track17' && canEdit" class="lc-header__actions">
        <el-button :loading="testing" @click="handleTestConnection">
          测试连接并查配额
        </el-button>
        <el-button type="primary" :loading="saving" @click="handleSaveConfig">
          保存配置
        </el-button>
      </div>
      <div v-else-if="activeTab === 'carriers' && canEdit" class="lc-header__actions">
        <el-button type="primary" @click="openCarrierDialog(null)">
          新增货代 / 承运商
        </el-button>
      </div>
    </div>

    <el-tabs v-model="activeTab" class="lc-tabs">
      <!-- ==================== Tab 1: 17TRACK 物流 API ==================== -->
      <el-tab-pane label="17TRACK 物流 API" name="track17">
        <el-alert
          v-if="meta.encrypt_key_ready === false"
          type="warning"
          :closable="false"
          show-icon
          class="lc-alert"
          title="服务端尚未配置 cyxy.mail.encrypt-key，保存 API Key 前请先在 application-local.yml 中补充加密密钥"
        />

        <!-- 配额测试结果提示条 -->
        <div v-if="quotaInfo" class="lc-quota-banner">
          <div class="lc-quota-item">
            <span class="lc-quota-label">连通状态</span>
            <span class="lc-quota-val neon-text">已连通</span>
          </div>
          <div class="lc-quota-item">
            <span class="lc-quota-label">剩余可用配额</span>
            <span class="lc-quota-val tabular-nums">{{ quotaInfo.quota_remain }}</span>
          </div>
          <div class="lc-quota-item">
            <span class="lc-quota-label">已用 / 总配额</span>
            <span class="lc-quota-val tabular-nums">
              {{ quotaInfo.quota_used }} / {{ quotaInfo.quota_total }}
            </span>
          </div>
        </div>

        <el-form :model="form" label-position="top" class="lc-form" :disabled="!canEdit">
          <!-- 01 凭证与连接 -->
          <section class="lc-section">
            <div class="lc-section__head">
              <span class="lc-section__num">01</span>
              <h2 class="lc-section__title">17TRACK API 凭证与连接</h2>
              <span v-if="meta.last_sync_time" class="lc-section__meta tabular-nums">
                最近同步：{{ formatDateTime(meta.last_sync_time) }}
                <el-tag
                  v-if="meta.last_sync_status"
                  size="small"
                  :type="meta.last_sync_status === 'SUCCESS' ? 'success' : 'danger'"
                  style="margin-left: 6px"
                >
                  {{ meta.last_sync_status === "SUCCESS" ? "成功" : "失败" }}
                </el-tag>
              </span>
            </div>

            <div class="lc-grid lc-grid--2">
              <el-form-item label="服务商显示名称">
                <el-input v-model="form.provider_name" placeholder="17TRACK 国际物流" maxlength="64" />
              </el-form-item>

              <el-form-item label="API 基础地址">
                <el-input
                  v-model="form.api_base_url"
                  placeholder="https://api.17track.net/track/v2.2"
                  maxlength="255"
                />
              </el-form-item>

              <el-form-item label="17TRACK API Key（17token）" class="lc-span-2">
                <el-input
                  v-model="form.api_key"
                  type="password"
                  show-password
                  autocomplete="new-password"
                  :placeholder="
                    meta.has_api_key
                      ? `已加密保存（${meta.api_key_masked}），留空则保持原密钥不变`
                      : '请输入 17TRACK 开发者后台生成的 API Key'
                  "
                />
                <div class="lc-hint">
                  密钥通过 AES-256-GCM 加密存储于数据库，前端永远不返回明文。
                </div>
              </el-form-item>
            </div>

            <el-alert
              v-if="meta.last_sync_status === 'FAIL' && meta.last_sync_error"
              type="error"
              :closable="false"
              show-icon
              style="margin-top: 8px"
              :title="`最近同步异常：${meta.last_sync_error}`"
            />
          </section>

          <!-- 02 轮询与预警策略 -->
          <section class="lc-section">
            <div class="lc-section__head">
              <span class="lc-section__num">02</span>
              <h2 class="lc-section__title">定时轮询与异常预警策略</h2>
            </div>

            <div class="lc-grid lc-grid--3">
              <el-form-item label="启用后台定时轮询">
                <el-switch
                  v-model="form.enabled"
                  :active-value="1"
                  :inactive-value="0"
                  active-text="启用"
                  inactive-text="停用"
                />
                <div class="lc-hint">仅轮询未签收且未归档的活跃单号，签收后自动停止以省额度。</div>
              </el-form-item>

              <el-form-item label="定时轮询间隔（分钟）">
                <el-input-number
                  v-model="form.sync_interval_min"
                  :min="15"
                  :max="1440"
                  :step="30"
                  controls-position="right"
                  style="width: 100%"
                />
                <div class="lc-hint">推荐 120 分钟（2 小时），修改后无需重启后端即时生效。</div>
              </el-form-item>

              <el-form-item label="长期滞留预警阈值（天）">
                <el-input-number
                  v-model="form.stale_alert_days"
                  :min="1"
                  :max="60"
                  controls-position="right"
                  style="width: 100%"
                />
                <div class="lc-hint">在途货件超过该天数无新轨迹，自动标记滞留并触发顶栏提醒。</div>
              </el-form-item>
            </div>
          </section>

          <!-- 03 Webhook 实时推送（高级可选） -->
          <section class="lc-section">
            <div class="lc-section__head">
              <span class="lc-section__num">03</span>
              <h2 class="lc-section__title">Webhook 实时推送（可选）</h2>
            </div>

            <div class="lc-grid lc-grid--2">
              <el-form-item label="启用 Webhook 接收推送">
                <el-switch
                  v-model="form.webhook_enabled"
                  :active-value="1"
                  :inactive-value="0"
                  active-text="已启用"
                  inactive-text="未启用"
                />
                <div class="lc-hint">当线上部署具备公网 HTTPS 地址时，可在 17TRACK 后台配置回调推送。</div>
              </el-form-item>

              <el-form-item label="本系统 Webhook 回调路径">
                <el-input :model-value="webhookFullUrl" readonly>
                  <template #append>
                    <el-button @click="copyText(webhookFullUrl)">复制</el-button>
                  </template>
                </el-input>
              </el-form-item>

              <el-form-item label="Webhook 验签密钥（选填）" class="lc-span-2">
                <el-input
                  v-model="form.webhook_secret"
                  type="password"
                  show-password
                  autocomplete="new-password"
                  :placeholder="
                    meta.has_webhook_secret
                      ? `已加密保存（${meta.webhook_secret_masked}），留空保持不变`
                      : '留空时默认使用 17TRACK API Key 进行 SHA-256 验签'
                  "
                />
              </el-form-item>
            </div>
          </section>
        </el-form>
      </el-tab-pane>

      <!-- ==================== Tab 2: 常用货代 / 承运商 ==================== -->
      <el-tab-pane label="常用货代 / 承运商" name="carriers">
        <section class="lc-section">
          <div class="lc-section__head">
            <span class="lc-section__num">01</span>
            <h2 class="lc-section__title">17TRACK 承运商编码表</h2>
            <span class="lc-section__meta">
              头程货代单号（如纽酷 191145）须显式选择承运商；后续切换任意新货代只需在此新增编码即可。
            </span>
          </div>

          <el-table :data="carriers" border style="width: 100%">
            <el-table-column prop="carrier_name" label="货代 / 承运商名称" min-width="180" />
            <el-table-column label="角色分类" width="140">
              <template #default="{ row }">
                <el-tag
                  size="small"
                  :type="row.carrier_role === 'FORWARDER' ? 'primary' : 'success'"
                >
                  {{ row.carrier_role === "FORWARDER" ? "头程货代 / 全链路" : "尾程快递" }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="track17_code" label="17TRACK 编码" width="140">
              <template #default="{ row }">
                <span class="tabular-nums lc-code-text">{{ row.track17_code }}</span>
              </template>
            </el-table-column>
            <el-table-column prop="sort_no" label="排序" width="80" align="center">
              <template #default="{ row }">
                <span class="tabular-nums">{{ row.sort_no }}</span>
              </template>
            </el-table-column>
            <el-table-column label="状态" width="90" align="center">
              <template #default="{ row }">
                <el-tag size="small" :type="row.enabled === 1 ? 'success' : 'info'">
                  {{ row.enabled === 1 ? "启用" : "停用" }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="remark" label="备注说明" min-width="220" show-overflow-tooltip />
            <el-table-column v-if="canEdit" label="操作" width="140" fixed="right">
              <template #default="{ row }">
                <el-button link type="primary" size="small" @click="openCarrierDialog(row)">
                  编辑
                </el-button>
                <el-popconfirm title="确认删除该承运商配置吗？" @confirm="handleDeleteCarrier(row.id)">
                  <template #reference>
                    <el-button link type="danger" size="small">删除</el-button>
                  </template>
                </el-popconfirm>
              </template>
            </el-table-column>
          </el-table>
        </section>
      </el-tab-pane>

      <!-- ==================== Tab 3: Amazon SP-API（二期预留） ==================== -->
      <el-tab-pane label="Amazon SP-API（二期预留）" name="spapi">
        <section class="lc-section">
          <div class="lc-section__head">
            <span class="lc-section__num">01</span>
            <h2 class="lc-section__title">亚马逊官方 SP-API 店铺接入（架构已预留）</h2>
            <el-tag type="info" size="small">二期规划</el-tag>
          </div>

          <el-alert
            type="info"
            :closable="false"
            show-icon
            class="lc-alert"
            title="一期货件由运营手工录入并对接 17TRACK 实时轨迹；数据库（amazon_sp_account 及货件扩展字段）与后端 ShipmentSourceProvider 接口均已预留，二期接入 SP-API 后可自动拉取卖家后台 FBA 货件列表、入库接收件数（Checked-in / Receiving）与官方追踪号。"
          />

          <el-form label-position="top" disabled class="lc-form" style="margin-top: 16px">
            <div class="lc-grid lc-grid--2">
              <el-form-item label="店铺名称">
                <el-input placeholder="例如：美国主店（二期开放）" />
              </el-form-item>
              <el-form-item label="站点 / 区域">
                <el-select model-value="US" style="width: 100%">
                  <el-option label="美国站 US (ATVPDKIKX0DER / NA)" value="US" />
                </el-select>
              </el-form-item>
              <el-form-item label="Seller ID">
                <el-input placeholder="二期开放配置" />
              </el-form-item>
              <el-form-item label="LWA Client ID">
                <el-input placeholder="二期开放配置" />
              </el-form-item>
              <el-form-item label="LWA Client Secret">
                <el-input type="password" placeholder="AES-GCM 加密存库（二期开放）" />
              </el-form-item>
              <el-form-item label="LWA Refresh Token">
                <el-input type="password" placeholder="AES-GCM 加密存库（二期开放）" />
              </el-form-item>
            </div>
          </el-form>
        </section>
      </el-tab-pane>
    </el-tabs>

    <!-- 新增/编辑承运商弹窗 -->
    <el-dialog
      v-model="carrierDialogVisible"
      :title="carrierForm.id ? '编辑货代 / 承运商' : '新增货代 / 承运商'"
      width="480px"
      destroy-on-close
    >
      <el-form :model="carrierForm" label-position="top">
        <el-form-item label="名称" required>
          <el-input v-model="carrierForm.carrier_name" placeholder="例如：纽酷国际物流 (NIUKU)" maxlength="64" />
        </el-form-item>
        <div class="lc-grid lc-grid--2">
          <el-form-item label="角色分类" required>
            <el-select v-model="carrierForm.carrier_role" style="width: 100%">
              <el-option label="头程货代 / 全链路 (FORWARDER)" value="FORWARDER" />
              <el-option label="尾程快递 (LAST_MILE)" value="LAST_MILE" />
            </el-select>
          </el-form-item>
          <el-form-item label="17TRACK 承运商数字编码" required>
            <el-input v-model="carrierForm.track17_code" placeholder="如 191145" maxlength="32" />
          </el-form-item>
        </div>
        <div class="lc-grid lc-grid--2">
          <el-form-item label="排序号（越小越靠前）">
            <el-input-number v-model="carrierForm.sort_no" :min="1" :max="9999" style="width: 100%" />
          </el-form-item>
          <el-form-item label="启用状态">
            <el-switch v-model="carrierForm.enabled" :active-value="1" :inactive-value="0" />
          </el-form-item>
        </div>
        <el-form-item label="备注">
          <el-input v-model="carrierForm.remark" type="textarea" :rows="2" maxlength="255" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="carrierDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="savingCarrier" @click="handleSaveCarrier">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from "vue";
import { ElMessage } from "element-plus";
import { useUserStore } from "@/stores/user.js";
import {
  getLogisticsConfig,
  saveLogisticsConfig,
  testLogisticsConfig,
  listLogisticsCarriers,
  saveLogisticsCarrier,
  deleteLogisticsCarrier,
} from "@/api/shipment.js";

const userStore = useUserStore();
const activeTab = ref("track17");
const loading = ref(false);
const saving = ref(false);
const testing = ref(false);
const quotaInfo = ref(null);
const carriers = ref([]);

const canEdit = computed(() => {
  const u = userStore.userInfo;
  if (u?.superAdmin) return true;
  const m = (userStore.menuArr || []).find(i => i.url === "/shipment/config");
  if (!m) return false;
  return m.permType === 1 || m.perm_type === 1 || (m.permType === undefined && m.perm_type === undefined);
});

const meta = reactive({
  has_api_key: false,
  api_key_masked: "",
  has_webhook_secret: false,
  webhook_secret_masked: "",
  webhook_path: "/api/logistics/webhook/17track",
  last_sync_time: null,
  last_sync_status: null,
  last_sync_error: null,
  encrypt_key_ready: true,
});

const form = reactive({
  provider_name: "17TRACK 国际物流",
  api_base_url: "https://api.17track.net/track/v2.2",
  api_key: "",
  enabled: 0,
  sync_interval_min: 120,
  stale_alert_days: 5,
  webhook_enabled: 0,
  webhook_secret: "",
});

const webhookFullUrl = computed(() => `${window.location.origin}${meta.webhook_path || "/api/logistics/webhook/17track"}`);

const carrierDialogVisible = ref(false);
const savingCarrier = ref(false);
const carrierForm = reactive({
  id: null,
  carrier_name: "",
  carrier_role: "FORWARDER",
  track17_code: "",
  sort_no: 100,
  enabled: 1,
  remark: "",
});

onMounted(() => {
  loadAll();
});

async function loadAll() {
  loading.value = true;
  try {
    const [cfg, list] = await Promise.all([getLogisticsConfig(), listLogisticsCarriers()]);
    applyConfig(cfg);
    carriers.value = Array.isArray(list) ? list : [];
  } finally {
    loading.value = false;
  }
}

function applyConfig(cfg) {
  if (!cfg) return;
  form.provider_name = cfg.provider_name || "17TRACK 国际物流";
  form.api_base_url = cfg.api_base_url || "https://api.17track.net/track/v2.2";
  form.api_key = "";
  form.enabled = cfg.enabled ?? 0;
  form.sync_interval_min = cfg.sync_interval_min ?? 120;
  form.stale_alert_days = cfg.stale_alert_days ?? 5;
  form.webhook_enabled = cfg.webhook_enabled ?? 0;
  form.webhook_secret = "";

  meta.has_api_key = !!cfg.has_api_key;
  meta.api_key_masked = cfg.api_key_masked || "";
  meta.has_webhook_secret = !!cfg.has_webhook_secret;
  meta.webhook_secret_masked = cfg.webhook_secret_masked || "";
  meta.webhook_path = cfg.webhook_path || "/api/logistics/webhook/17track";
  meta.last_sync_time = cfg.last_sync_time || null;
  meta.last_sync_status = cfg.last_sync_status || null;
  meta.last_sync_error = cfg.last_sync_error || null;
  meta.encrypt_key_ready = cfg.encrypt_key_ready !== false;
}

async function handleSaveConfig() {
  saving.value = true;
  try {
    const updated = await saveLogisticsConfig({ ...form });
    applyConfig(updated);
    ElMessage.success("物流配置已保存");
  } finally {
    saving.value = false;
  }
}

async function handleTestConnection() {
  testing.value = true;
  try {
    const res = await testLogisticsConfig({
      api_base_url: form.api_base_url,
      api_key: form.api_key || undefined,
    });
    quotaInfo.value = res;
    ElMessage.success(`17TRACK 连接成功，剩余配额 ${res?.quota_remain ?? 0}`);
  } finally {
    testing.value = false;
  }
}

function openCarrierDialog(row) {
  if (row) {
    carrierForm.id = row.id;
    carrierForm.carrier_name = row.carrier_name;
    carrierForm.carrier_role = row.carrier_role || "FORWARDER";
    carrierForm.track17_code = row.track17_code;
    carrierForm.sort_no = row.sort_no ?? 100;
    carrierForm.enabled = row.enabled ?? 1;
    carrierForm.remark = row.remark || "";
  } else {
    carrierForm.id = null;
    carrierForm.carrier_name = "";
    carrierForm.carrier_role = "FORWARDER";
    carrierForm.track17_code = "";
    carrierForm.sort_no = 100;
    carrierForm.enabled = 1;
    carrierForm.remark = "";
  }
  carrierDialogVisible.value = true;
}

async function handleSaveCarrier() {
  if (!carrierForm.carrier_name.trim() || !carrierForm.track17_code.trim()) {
    ElMessage.warning("请填写承运商名称和 17TRACK 数字编码");
    return;
  }
  savingCarrier.value = true;
  try {
    await saveLogisticsCarrier({ ...carrierForm });
    ElMessage.success("保存成功");
    carrierDialogVisible.value = false;
    carriers.value = (await listLogisticsCarriers()) || [];
  } finally {
    savingCarrier.value = false;
  }
}

async function handleDeleteCarrier(id) {
  await deleteLogisticsCarrier(id);
  ElMessage.success("已删除");
  carriers.value = (await listLogisticsCarriers()) || [];
}

function copyText(text) {
  if (!text) return;
  navigator.clipboard?.writeText(text).then(() => {
    ElMessage.success("已复制到剪贴板");
  });
}

function formatDateTime(val) {
  if (!val) return "-";
  return String(val).replace("T", " ").slice(0, 19);
}
</script>

<style scoped>
.lc-page {
  padding: var(--cy-page-pad, 0);
}

.lc-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--cy-page-gap, 16px);
  margin-bottom: var(--cy-header-mb, 16px);
}

.lc-header__title {
  margin: 0;
  font-size: var(--cy-text-h1, 20px);
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.lc-header__sub {
  margin: 6px 0 0;
  font-size: var(--cy-text-sub, 13px);
  color: var(--el-text-color-secondary);
}

.lc-header__actions {
  display: flex;
  gap: 10px;
  flex-shrink: 0;
}

.lc-alert {
  margin-bottom: 16px;
}

.lc-quota-banner {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
  padding: 14px 20px;
  border-radius: 12px;
  background: var(--el-fill-color-light);
  margin-bottom: 16px;
}

.lc-quota-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.lc-quota-label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.lc-quota-val {
  font-size: 18px;
  font-weight: 700;
  color: var(--el-text-color-primary);
}

.lc-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.lc-section {
  background: var(--el-fill-color-light);
  border-radius: 12px;
  padding: 20px;
  border: 0;
  box-shadow: none;
}

.lc-section__head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 16px;
  flex-wrap: wrap;
}

.lc-section__num {
  font-size: 12px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  padding: 2px 8px;
  border-radius: 6px;
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
}

.lc-section__title {
  margin: 0;
  font-size: var(--cy-text-h2, 15px);
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.lc-section__meta {
  margin-left: auto;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.lc-grid {
  display: grid;
  gap: 12px 20px;
}

.lc-grid--2 {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.lc-grid--3 {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.lc-span-2 {
  grid-column: span 2;
}

.lc-hint {
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
}

.lc-code-text {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-weight: 600;
}

.tabular-nums {
  font-variant-numeric: tabular-nums;
}

@media (max-width: 900px) {
  .lc-grid--2,
  .lc-grid--3 {
    grid-template-columns: 1fr;
  }
  .lc-span-2 {
    grid-column: span 1;
  }
}
</style>
