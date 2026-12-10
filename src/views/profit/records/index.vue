<template>
  <div class="profit-records">
    <!-- 页面标题区 -->
    <header class="page-brand">
      <span class="cy-page-mark" aria-hidden="true">
        <i class="iconfont icon-records"></i>
      </span>
      <div class="page-brand__text">
        <h2 class="page-brand__title">测算记录</h2>
        <p class="page-brand__sub">
          按产品聚合查看历次利润测算，支持未关联试算归并与同产品多方案横向对比
        </p>
      </div>
      <div class="page-brand__actions">
        <el-button type="primary" icon="Plus" @click="handleNewCalc">
          新建利润测算
        </el-button>
      </div>
    </header>

    <!-- 顶部全量概览统计 -->
    <section class="summary-grid">
      <div
        class="summary-card"
        :class="{ 'is-active': query.linkStatus === 'ALL' }"
        @click="handleQuickLinkStatus('ALL')"
      >
        <span class="summary-card__label">累计测算记录</span>
        <span class="summary-card__val num">{{ summary.total_records }}</span>
      </div>
      <div
        class="summary-card"
        :class="{ 'is-active': query.linkStatus === 'LINKED' }"
        @click="handleQuickLinkStatus('LINKED')"
      >
        <span class="summary-card__label">已关联产品数</span>
        <span class="summary-card__val num">{{ summary.linked_product_count }}</span>
      </div>
      <div
        class="summary-card"
        :class="{ 'is-active': query.linkStatus === 'UNLINKED' }"
        @click="handleQuickLinkStatus('UNLINKED')"
      >
        <span class="summary-card__label">待归并（未关联）</span>
        <span
          class="summary-card__val num"
          :class="{ 'is-warn': summary.unlinked_record_count > 0 }"
        >
          {{ summary.unlinked_record_count }}
        </span>
      </div>
    </section>

    <!-- 筛选与批量操作栏 -->
    <section class="panel-card">
      <div class="toolbar">
        <div class="toolbar__left">
          <el-radio-group
            v-model="query.linkStatus"
            size="default"
            @change="handleSearch"
          >
            <el-radio-button value="ALL">全部</el-radio-button>
            <el-radio-button value="LINKED">已关联产品</el-radio-button>
            <el-radio-button value="UNLINKED">未关联产品</el-radio-button>
          </el-radio-group>

          <el-input
            v-model="query.keyword"
            placeholder="搜索产品编号 / 名称 / 方案名"
            clearable
            class="toolbar__search"
            @keyup.enter="handleSearch"
            @clear="handleSearch"
          />

          <el-select
            v-model="query.marginStatus"
            placeholder="利润状态"
            clearable
            class="toolbar__status"
            @change="handleSearch"
          >
            <el-option label="利润达标" value="good" />
            <el-option label="低于目标" value="warn" />
            <el-option label="亏损预警" value="danger" />
          </el-select>

          <el-date-picker
            v-model="dateRange"
            type="daterange"
            value-format="YYYY-MM-DD"
            range-separator="至"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            class="toolbar__date"
            @change="handleSearch"
          />

          <el-button type="primary" @click="handleSearch">查询</el-button>
          <el-button @click="handleResetFilter">重置</el-button>
        </div>

        <div class="toolbar__right">
          <el-tag
            v-if="query.productId"
            closable
            type="primary"
            effect="light"
            @close="handleClearProductFilter"
          >
            已定位产品：{{ focusedProductLabel || `#${query.productId}` }}
          </el-tag>

          <el-button
            v-if="selectedUnlinkedRecords.length > 0"
            type="warning"
            plain
            @click="handleBatchBind"
          >
            批量关联到产品 ({{ selectedUnlinkedRecords.length }})
          </el-button>

          <el-button
            v-if="compareIds.length >= 2"
            type="primary"
            @click="handleOpenCompare"
          >
            横向对比已选 ({{ compareIds.length }})
          </el-button>
        </div>
      </div>

      <!-- 混合树形表格 -->
      <el-table
        v-loading="loading"
        :data="rows"
        row-key="row_key"
        :tree-props="{ children: 'children' }"
        :expand-row-keys="expandedRowKeys"
        :row-class-name="tableRowClassName"
        class="records-table"
        @expand-change="handleExpandChange"
      >
        <!-- 独立勾选列：未关联行用于批量合并，产品子节点用于同产品横向对比 -->
        <el-table-column width="44" align="center">
          <template #default="{ row }">
            <el-checkbox
              v-if="row.node_type === 'UNLINKED_RESULT'"
              :model-value="selectedUnlinkedSet.has(row.result_id)"
              @change="(checked) => toggleUnlinkedSelect(row, checked)"
            />
            <el-checkbox
              v-else-if="row.node_type === 'RESULT'"
              :model-value="compareIds.includes(row.result_id)"
              :title="'勾选同产品多条记录进行横向对比（2~5条）'"
              @change="(checked) => toggleCompareSelect(row, checked)"
            />
          </template>
        </el-table-column>

        <!-- 主信息列：一级款号分组 / 二级产品聚合行 / 三级历史方案子节点 / 未关联独立行 -->
        <el-table-column label="产品 / 测算方案" min-width="260">
          <template #default="{ row }">
            <!-- 一级：款号分组父节点（同 spu_code 下 ≥ 2 款产品） -->
            <div v-if="row.node_type === 'SPU_GROUP'" class="node-product">
              <div class="node-product__title">
                <span class="node-product__no num">{{ row.spu_code }}</span>
                <span class="count-pill num">
                  共 {{ row.sku_count }} 款 · {{ row.calc_count }} 次
                </span>
              </div>
            </div>

            <!-- 二级（或单款顶级）：产品聚合节点，单行紧凑展示 -->
            <div v-else-if="row.node_type === 'PRODUCT'" class="node-product">
              <div class="node-product__title">
                <span class="node-product__no num">{{ row.product_sku }}</span>
                <span class="node-product__name" :title="row.product_name_cn">{{
                  row.product_name_cn
                }}</span>
                <span class="count-pill num">共 {{ row.calc_count }} 次</span>
                <el-tag v-if="row.product_deleted" type="info" size="small">
                  已删除
                </el-tag>
              </div>
            </div>

            <!-- 产品下的历史子节点 -->
            <div v-else-if="row.node_type === 'RESULT'" class="node-child">
              <div class="node-child__title">
                <el-tag
                  v-if="row.is_latest"
                  type="success"
                  size="small"
                  effect="light"
                >
                  最新
                </el-tag>
                <el-tag
                  v-if="row.batch_seq"
                  type="primary"
                  size="small"
                  effect="plain"
                  class="num"
                >
                  第 {{ row.batch_seq }} 批
                </el-tag>
                <el-tag
                  v-if="row.source === 'MANUAL' && row.merged_time"
                  type="info"
                  size="small"
                  effect="plain"
                >
                  原未关联
                </el-tag>
                <span class="node-child__name">{{ row.plan_name || row.plan_no }}</span>
              </div>
              <div class="node-child__sub num">
                {{ row.plan_no }}
                <span v-if="row.remark"> · {{ row.remark }}</span>
              </div>
            </div>

            <!-- 未关联产品同级独立节点 -->
            <div v-else class="node-unlinked">
              <div class="node-unlinked__title">
                <el-tag type="warning" size="small" effect="light">未关联</el-tag>
                <span class="node-unlinked__name">{{ row.plan_name || row.plan_no }}</span>
              </div>
              <div class="node-unlinked__sub num">
                {{ row.plan_no }}
                <span v-if="row.remark"> · {{ row.remark }}</span>
              </div>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="件数" width="68" align="right">
          <template #default="{ row }">
            <span
              v-if="row.node_type === 'PRODUCT' || row.node_type === 'SPU_GROUP'"
              class="muted"
              >--</span
            >
            <span v-else class="num">{{ row.order_quantity || 1 }}</span>
          </template>
        </el-table-column>

        <el-table-column label="售价 ($)" width="96" align="right">
          <template #default="{ row }">
            <span class="num">
              ${{ fmt(row.node_type === "RESULT" ? row.sale_price_usd : row.latest_sale_price_usd) }}
            </span>
          </template>
        </el-table-column>

        <el-table-column label="总成本 (￥)" width="108" align="right">
          <template #default="{ row }">
            <span class="num">
              ￥{{ fmt(row.node_type === "RESULT" ? row.total_cost_cny : row.latest_total_cost_cny) }}
            </span>
          </template>
        </el-table-column>

        <el-table-column label="利润 (￥)" width="108" align="right">
          <template #default="{ row }">
            <span
              class="num profit-val"
              :class="
                Number(row.node_type === 'RESULT' ? row.profit_cny : row.latest_profit_cny) <= 0
                  ? 'is-danger'
                  : 'is-good'
              "
            >
              ￥{{ fmt(row.node_type === "RESULT" ? row.profit_cny : row.latest_profit_cny) }}
            </span>
          </template>
        </el-table-column>

        <el-table-column label="利润率" width="108" align="right">
          <template #default="{ row }">
            <span
              class="margin-pill num"
              :class="`margin-pill--${
                row.node_type === 'RESULT' ? row.margin_status : row.latest_margin_status
              }`"
            >
              {{
                fmtPct(row.node_type === "RESULT" ? row.margin_rate : row.latest_margin_rate)
              }}
            </span>
          </template>
        </el-table-column>

        <el-table-column label="测算人" width="90" show-overflow-tooltip>
          <template #default="{ row }">
            <span
              v-if="row.node_type === 'PRODUCT' || row.node_type === 'SPU_GROUP'"
              class="muted"
              >--</span
            >
            <span v-else>{{ row.created_by_name || "--" }}</span>
          </template>
        </el-table-column>

        <el-table-column label="测算时间" width="152">
          <template #default="{ row }">
            <span class="num muted">
              {{ fmtTime(row.node_type === "RESULT" ? row.calc_at : row.latest_calc_at) }}
            </span>
          </template>
        </el-table-column>

        <el-table-column label="操作" width="190" fixed="right">
          <template #default="{ row }">
            <!-- 一级款号分组操作：展开 / 收起 -->
            <div v-if="row.node_type === 'SPU_GROUP'" class="row-actions">
              <el-button
                link
                type="primary"
                @click="toggleRowExpand(row)"
              >
                {{ expandedRowKeys.includes(row.row_key) ? "收起" : "展开" }}
              </el-button>
            </div>

            <!-- 产品聚合节点操作 -->
            <div v-else-if="row.node_type === 'PRODUCT'" class="row-actions">
              <el-button
                v-if="!row.product_deleted"
                link
                type="primary"
                @click="handleCalcForProduct(row)"
              >
                去测算
              </el-button>
              <el-button
                v-if="compareProductId === row.product_id && compareIds.length >= 2"
                link
                type="success"
                @click="handleOpenCompare"
              >
                对比已选 ({{ compareIds.length }})
              </el-button>
              <el-button
                v-else-if="row.calc_count >= 2"
                link
                type="info"
                @click="handleQuickCompareLatest(row)"
              >
                快捷对比
              </el-button>
            </div>

            <!-- 未关联独立测算节点操作 -->
            <div v-else-if="row.node_type === 'UNLINKED_RESULT'" class="row-actions">
              <el-button link type="warning" @click="handleSingleBind(row, 'bind')">
                关联产品
              </el-button>
              <el-button link type="primary" @click="handleOpenDetail(row.result_id)">
                明细
              </el-button>
              <el-button link type="primary" @click="handleReloadCalc(row.result_id)">
                重算
              </el-button>
              <el-dropdown
                trigger="click"
                @command="(cmd) => handleRowCommand(cmd, row)"
              >
                <el-button link type="info">更多</el-button>
                <template #dropdown>
                  <el-dropdown-menu>
                    <el-dropdown-item command="rename">编辑名称/备注</el-dropdown-item>
                    <el-dropdown-item command="delete" divided>
                      <span class="danger-text">删除记录</span>
                    </el-dropdown-item>
                  </el-dropdown-menu>
                </template>
              </el-dropdown>
            </div>

            <!-- 产品历史子节点操作 -->
            <div v-else class="row-actions">
              <el-button link type="primary" @click="handleOpenDetail(row.result_id)">
                明细
              </el-button>
              <el-button link type="primary" @click="handleReloadCalc(row.result_id)">
                重算
              </el-button>
              <el-dropdown
                trigger="click"
                @command="(cmd) => handleRowCommand(cmd, row)"
              >
                <el-button link type="info">更多</el-button>
                <template #dropdown>
                  <el-dropdown-menu>
                    <el-dropdown-item command="rename">编辑名称/备注</el-dropdown-item>
                    <el-dropdown-item command="changeProduct">更换关联产品</el-dropdown-item>
                    <el-dropdown-item command="unbind">解除产品关联</el-dropdown-item>
                    <el-dropdown-item command="delete" divided>
                      <span class="danger-text">删除记录</span>
                    </el-dropdown-item>
                  </el-dropdown-menu>
                </template>
              </el-dropdown>
            </div>
          </template>
        </el-table-column>
      </el-table>

      <div class="pager-bar">
        <el-pagination
          v-model:current-page="query.pageNumber"
          v-model:page-size="query.pageSize"
          :total="total"
          :page-sizes="[10, 20, 50]"
          layout="total, sizes, prev, pager, next"
          background
          @current-change="loadTree"
          @size-change="handleSizeChange"
        />
      </div>
    </section>

    <!-- 关联/合并/更换产品弹窗 -->
    <BindProductDialog
      v-model="bindDialog.visible"
      :records="bindDialog.records"
      :mode="bindDialog.mode"
      @success="handleBindSuccess"
    />

    <!-- 测算明细抽屉 -->
    <RecordDetailDrawer
      v-model="detailDrawer.visible"
      :result-id="detailDrawer.resultId"
      @reload-calc="handleReloadCalc"
      @rename="handleRenameFromDetail"
      @bind="handleBindFromDetail"
    />

    <!-- 同产品多方案横向对比弹窗 -->
    <RecordCompareDialog
      v-model="compareDialog.visible"
      :result-ids="compareDialog.resultIds"
    />

    <!-- 编辑方案名称/备注弹窗 -->
    <el-dialog
      v-model="renameDialog.visible"
      title="编辑方案名称与备注"
      width="460px"
      destroy-on-close
    >
      <el-form label-position="top">
        <el-form-item label="方案名称" required>
          <el-input
            v-model="renameDialog.planName"
            maxlength="128"
            show-word-limit
            placeholder="请输入方案名称"
          />
        </el-form-item>
        <el-form-item label="备注">
          <el-input
            v-model="renameDialog.remark"
            type="textarea"
            :rows="3"
            maxlength="512"
            show-word-limit
            placeholder="可选，记录本轮调价/头程/广告背景"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="renameDialog.visible = false">取消</el-button>
        <el-button
          type="primary"
          :loading="renameDialog.saving"
          @click="handleSubmitRename"
        >
          保存
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { useCommon } from "@/hooks/useCommon.js";
import BindProductDialog from "./BindProductDialog.vue";
import RecordDetailDrawer from "./RecordDetailDrawer.vue";
import RecordCompareDialog from "./RecordCompareDialog.vue";
import {
  getProfitRecordTree,
  unbindProfitRecordsProduct,
  renameProfitRecord,
  deleteProfitRecords,
} from "@/api/profit.js";

const { route, toPage, getRouteParams, removeRouteParams } = useCommon();

const loading = ref(false);
const rows = ref([]);
const total = ref(0);
const expandedRowKeys = ref([]);
const dateRange = ref([]);
const focusedProductLabel = ref("");

const summary = reactive({
  total_records: 0,
  linked_product_count: 0,
  unlinked_record_count: 0,
});

const query = reactive({
  pageNumber: 1,
  pageSize: 10,
  linkStatus: "ALL",
  keyword: "",
  marginStatus: "",
  productId: null,
});

/* ---- 选区管理：未关联批量归并 vs 同产品横向对比 ---- */
const selectedUnlinkedMap = ref(new Map());
const selectedUnlinkedSet = computed(() => new Set(selectedUnlinkedMap.value.keys()));
const selectedUnlinkedRecords = computed(() => Array.from(selectedUnlinkedMap.value.values()));

const compareProductId = ref(null);
const compareIds = ref([]);

const toggleUnlinkedSelect = (row, checked) => {
  const next = new Map(selectedUnlinkedMap.value);
  if (checked) {
    next.set(row.result_id, {
      result_id: row.result_id,
      plan_name: row.plan_name,
      plan_no: row.plan_no,
      sale_price_usd: row.latest_sale_price_usd,
      calc_at: row.latest_calc_at,
    });
  } else {
    next.delete(row.result_id);
  }
  selectedUnlinkedMap.value = next;
};

const toggleCompareSelect = (row, checked) => {
  if (!checked) {
    compareIds.value = compareIds.value.filter((id) => id !== row.result_id);
    if (compareIds.value.length === 0) {
      compareProductId.value = null;
    }
    return;
  }
  // 跨产品勾选时自动切换为新产品选区，避免跨产品混比
  if (compareProductId.value && compareProductId.value !== row.product_id) {
    ElMessage.info("仅支持同一产品下的测算记录对比，已切换为当前产品选区");
    compareProductId.value = row.product_id;
    compareIds.value = [row.result_id];
    return;
  }
  if (compareIds.value.length >= 5) {
    ElMessage.warning("一次最多对比 5 条测算记录");
    return;
  }
  compareProductId.value = row.product_id;
  if (!compareIds.value.includes(row.result_id)) {
    compareIds.value = [...compareIds.value, row.result_id];
  }
};

/* ---- 列表查询 ---- */
const loadTree = async () => {
  loading.value = true;
  try {
    const params = {
      pageNumber: query.pageNumber,
      pageSize: query.pageSize,
      linkStatus: query.linkStatus,
    };
    if (query.keyword?.trim()) params.keyword = query.keyword.trim();
    if (query.marginStatus) params.marginStatus = query.marginStatus;
    if (query.productId) params.productId = query.productId;
    if (dateRange.value && dateRange.value.length === 2) {
      params.dateFrom = dateRange.value[0];
      params.dateTo = dateRange.value[1];
    }
    const res = await getProfitRecordTree(params);
    rows.value = res?.rows || [];
    total.value = Number(res?.total || 0);
    if (res?.summary) {
      summary.total_records = res.summary.total_records || 0;
      summary.linked_product_count = res.summary.linked_product_count || 0;
      summary.unlinked_record_count = res.summary.unlinked_record_count || 0;
    }

    // 定向筛选产品、关键词或状态过滤时自动展开命中的款号分组与产品节点
    if (query.productId || query.keyword?.trim() || query.marginStatus) {
      const keys = [];
      for (const r of rows.value) {
        if (r.node_type === "SPU_GROUP") {
          keys.push(r.row_key);
          for (const child of r.children || []) {
            if (child.node_type === "PRODUCT") keys.push(child.row_key);
          }
        } else if (r.node_type === "PRODUCT") {
          keys.push(r.row_key);
        }
      }
      expandedRowKeys.value = keys;
    }
  } catch (e) {
    /* ignore */
  } finally {
    loading.value = false;
  }
};

const handleSearch = () => {
  query.pageNumber = 1;
  loadTree();
};

const handleQuickLinkStatus = (status) => {
  query.linkStatus = status;
  query.pageNumber = 1;
  loadTree();
};

const handleResetFilter = () => {
  query.linkStatus = "ALL";
  query.keyword = "";
  query.marginStatus = "";
  query.productId = null;
  focusedProductLabel.value = "";
  dateRange.value = [];
  query.pageNumber = 1;
  expandedRowKeys.value = [];
  loadTree();
};

const handleClearProductFilter = () => {
  query.productId = null;
  focusedProductLabel.value = "";
  handleSearch();
};

const handleSizeChange = () => {
  query.pageNumber = 1;
  loadTree();
};

const handleExpandChange = (row, expanded) => {
  const key = row.row_key;
  if (expanded) {
    if (!expandedRowKeys.value.includes(key)) {
      expandedRowKeys.value = [...expandedRowKeys.value, key];
    }
  } else {
    expandedRowKeys.value = expandedRowKeys.value.filter((k) => k !== key);
  }
};

const toggleRowExpand = (row) => {
  const key = row.row_key;
  if (expandedRowKeys.value.includes(key)) {
    expandedRowKeys.value = expandedRowKeys.value.filter((k) => k !== key);
  } else {
    expandedRowKeys.value = [...expandedRowKeys.value, key];
  }
};

const tableRowClassName = ({ row }) => {
  if (row.node_type === "SPU_GROUP") return "row-spu-group";
  if (row.node_type === "PRODUCT") return "row-product";
  if (row.node_type === "UNLINKED_RESULT") return "row-unlinked";
  return "row-child";
};

/* ---- 弹窗 / 抽屉联动 ---- */
const bindDialog = reactive({
  visible: false,
  records: [],
  mode: "bind",
});

const handleSingleBind = (row, mode = "bind") => {
  bindDialog.mode = mode;
  bindDialog.records = [
    {
      result_id: row.result_id,
      plan_name: row.plan_name,
      plan_no: row.plan_no,
      sale_price_usd: row.node_type === "RESULT" ? row.sale_price_usd : row.latest_sale_price_usd,
      calc_at: row.node_type === "RESULT" ? row.calc_at : row.latest_calc_at,
    },
  ];
  bindDialog.visible = true;
};

const handleBatchBind = () => {
  if (!selectedUnlinkedRecords.value.length) return;
  bindDialog.mode = "bind";
  bindDialog.records = selectedUnlinkedRecords.value;
  bindDialog.visible = true;
};

const handleBindSuccess = () => {
  selectedUnlinkedMap.value = new Map();
  compareIds.value = [];
  compareProductId.value = null;
  detailDrawer.visible = false;
  loadTree();
};

const detailDrawer = reactive({
  visible: false,
  resultId: null,
});

const handleOpenDetail = (resultId) => {
  detailDrawer.resultId = resultId;
  detailDrawer.visible = true;
};

const handleBindFromDetail = (detail) => {
  if (!detail?.result) return;
  bindDialog.mode = detail.product ? "change" : "bind";
  bindDialog.records = [
    {
      result_id: detail.result.id,
      plan_name: detail.plan?.plan_name,
      plan_no: detail.plan?.plan_no,
      sale_price_usd: detail.result.sale_price_usd,
      calc_at: detail.result.calc_at,
    },
  ];
  bindDialog.visible = true;
};

/* ---- 同产品横向对比 ---- */
const compareDialog = reactive({
  visible: false,
  resultIds: [],
});

const handleOpenCompare = () => {
  if (compareIds.value.length < 2) {
    ElMessage.warning("请至少勾选 2 条同产品测算记录");
    return;
  }
  compareDialog.resultIds = [...compareIds.value];
  compareDialog.visible = true;
};

/** 快捷对比：直接取该产品最近 2~3 条记录打开横向对比 */
const handleQuickCompareLatest = (productRow) => {
  const children = productRow.children || [];
  if (children.length < 2) return;
  compareDialog.resultIds = children.slice(0, Math.min(3, children.length)).map((c) => c.result_id);
  compareDialog.visible = true;
};

/* ---- 编辑方案名称 / 备注 ---- */
const renameDialog = reactive({
  visible: false,
  saving: false,
  resultId: null,
  planName: "",
  remark: "",
});

const openRenameDialog = (resultId, planName, remark) => {
  renameDialog.resultId = resultId;
  renameDialog.planName = planName || "";
  renameDialog.remark = remark || "";
  renameDialog.visible = true;
};

const handleRenameFromDetail = (detail) => {
  if (!detail?.result) return;
  openRenameDialog(detail.result.id, detail.plan?.plan_name, detail.plan?.remark);
};

const handleSubmitRename = async () => {
  const name = renameDialog.planName.trim();
  if (!name) {
    ElMessage.warning("方案名称不能为空");
    return;
  }
  renameDialog.saving = true;
  try {
    await renameProfitRecord({
      result_id: renameDialog.resultId,
      plan_name: name,
      remark: renameDialog.remark?.trim() || null,
    });
    ElMessage.success("方案信息已更新");
    renameDialog.visible = false;
    loadTree();
  } catch (e) {
    /* ignore */
  } finally {
    renameDialog.saving = false;
  }
};

/* ---- 行下拉更多操作 ---- */
const handleRowCommand = async (cmd, row) => {
  if (cmd === "rename") {
    openRenameDialog(row.result_id, row.plan_name, row.remark);
    return;
  }
  if (cmd === "changeProduct") {
    handleSingleBind(row, "change");
    return;
  }
  if (cmd === "unbind") {
    try {
      await ElMessageBox.confirm(
        `确定将「${row.plan_name || row.plan_no}」解除产品关联并移回未关联列表吗？（不会回滚产品当前的 FBA 费用速览）`,
        "解除产品关联",
        { type: "warning", confirmButtonText: "确认解除", cancelButtonText: "取消" }
      );
      await unbindProfitRecordsProduct([row.result_id]);
      ElMessage.success("已解除产品关联");
      compareIds.value = compareIds.value.filter((id) => id !== row.result_id);
      loadTree();
    } catch (e) {
      /* cancel or error */
    }
    return;
  }
  if (cmd === "delete") {
    try {
      await ElMessageBox.confirm(
        `确定删除测算记录「${row.plan_name || row.plan_no}」吗？删除后将不再在列表中展示。`,
        "删除测算记录",
        { type: "warning", confirmButtonText: "确认删除", cancelButtonText: "取消" }
      );
      await deleteProfitRecords([row.result_id]);
      ElMessage.success("测算记录已删除");
      selectedUnlinkedMap.value.delete(row.result_id);
      compareIds.value = compareIds.value.filter((id) => id !== row.result_id);
      loadTree();
    } catch (e) {
      /* cancel or error */
    }
  }
};

/* ---- 页面跳转 ---- */
const handleNewCalc = () => {
  toPage("ToolsProfitCalculator");
};

const handleCalcForProduct = (productRow) => {
  toPage("ToolsProfitCalculator", {
    productId: productRow.product_id,
    productName: `${productRow.product_sku} ${productRow.product_name_cn || ""}`.trim(),
  });
};

const handleReloadCalc = (resultId) => {
  detailDrawer.visible = false;
  toPage("ToolsProfitCalculator", { loadResultId: resultId });
};

/* ---- 格式化工具 ---- */
const fmt = (v, digits = 2) => {
  if (v === null || v === undefined || v === "") return "--";
  const n = Number(v);
  return Number.isFinite(n) ? n.toFixed(digits) : "--";
};

const fmtPct = (v) => {
  if (v === null || v === undefined || v === "") return "--";
  const n = Number(v);
  return Number.isFinite(n) ? `${(n * 100).toFixed(2)}%` : "--";
};

const fmtTime = (v) => {
  if (!v) return "--";
  return String(v).replace("T", " ").slice(0, 16);
};

/* ---- 入口参数（支持产品详情页带 productId 跳转定位） ---- */
onMounted(() => {
  const params = getRouteParams("ProfitRecords") || {};
  if (params.productId) removeRouteParams("ProfitRecords");
  const pid = params.productId || route.query.productId;
  if (pid) {
    query.productId = Number(pid);
    focusedProductLabel.value = params.productSku || params.productNo || "";
  }
  loadTree();
});
</script>

<style lang="scss" scoped>
.profit-records {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.page-brand {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 4px 2px;
}

.page-brand__mark {
  width: 38px;
  height: 38px;
  border-radius: 10px;
  background: var(--neon, #b4ff39);
  position: relative;
  flex-shrink: 0;

  &::after {
    content: "";
    position: absolute;
    inset: 9px;
    background: var(--neon-on, #000000);
    -webkit-mask: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'><path d='M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2'/><rect x='9' y='3' width='6' height='4' rx='1'/><path d='M9 12h6'/><path d='M9 16h4'/></svg>")
      center / contain no-repeat;
    mask: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'><path d='M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2'/><rect x='9' y='3' width='6' height='4' rx='1'/><path d='M9 12h6'/><path d='M9 16h4'/></svg>")
      center / contain no-repeat;
  }
}

.page-brand__title {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  color: var(--el-text-color-primary);
}

.page-brand__sub {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.page-brand__actions {
  margin-left: auto;
  display: flex;
  gap: 10px;
}

.summary-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.summary-card {
  background: var(--el-fill-color-light);
  border-radius: 12px;
  padding: 14px 18px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  cursor: pointer;
  border: 1px solid transparent;
  transition: border-color 0.18s ease, background-color 0.18s ease;

  &:hover {
    border-color: var(--el-border-color);
  }

  &.is-active {
    border-color: var(--el-color-primary);
    background: var(--el-color-primary-light-9);
  }
}

.summary-card__label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.summary-card__val {
  font-size: 22px;
  font-weight: 700;
  color: var(--el-text-color-primary);

  &.is-warn {
    color: var(--el-color-warning);
  }
}

.panel-card {
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 14px;
  padding: 16px 18px;
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  margin-bottom: 14px;
}

.toolbar__left,
.toolbar__right {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.toolbar__search {
  width: 230px;
}

.toolbar__status {
  width: 120px;
}

.toolbar__date {
  width: 230px;
}

.records-table {
  width: 100%;

  :deep(.el-table__header-wrapper th.el-table__cell) {
    padding: 11px 0;
  }

  :deep(.el-table__body td.el-table__cell) {
    padding: 13px 0;
  }

  :deep(.row-spu-group) {
    background-color: var(--el-fill-color-light);
    font-weight: 600;
  }

  :deep(.row-product) {
    background-color: var(--el-fill-color-lighter);
    font-weight: 500;
  }
}

.node-product {
  display: flex;
  align-items: center;
  min-width: 0;
}

.node-product__title {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: nowrap;
  min-width: 0;
}

.node-product__no {
  font-weight: 700;
  color: var(--el-text-color-primary);
  white-space: nowrap;
  flex-shrink: 0;
}

.node-product__name {
  color: var(--el-text-color-primary);
  font-weight: 600;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.count-pill {
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  line-height: 18px;
  white-space: nowrap;
  flex-shrink: 0;
  background: var(--neon, #b4ff39);
  color: var(--neon-on, #000000);
}

.node-child__title,
.node-unlinked__title {
  display: flex;
  align-items: center;
  gap: 6px;
}

.node-child__name,
.node-unlinked__name {
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.node-child__sub,
.node-unlinked__sub {
  margin-top: 2px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.profit-val {
  font-weight: 600;

  &.is-good {
    color: var(--el-color-success);
  }

  &.is-danger {
    color: var(--el-color-danger);
  }
}

.margin-pill {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;

  &--good {
    background: var(--el-color-success-light-9);
    color: var(--el-color-success);
  }

  &--warn {
    background: var(--el-color-warning-light-9);
    color: var(--el-color-warning);
  }

  &--danger {
    background: var(--el-color-danger-light-9);
    color: var(--el-color-danger);
  }
}

.row-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.danger-text {
  color: var(--el-color-danger);
}

.pager-bar {
  margin-top: 14px;
  display: flex;
  justify-content: flex-end;
}

.muted {
  color: var(--el-text-color-secondary);
}

.num {
  font-variant-numeric: tabular-nums;
}

@media (max-width: 900px) {
  .summary-grid {
    grid-template-columns: 1fr;
  }
}

@media (prefers-reduced-motion: reduce) {
  .summary-card {
    transition: none;
  }
}
</style>
