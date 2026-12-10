<template>
  <div class="product-list" :class="densityClass">
    <RhSearch :searchInfo="searchInfo" @search="handleSearch" />

    <!-- 工具栏 -->
    <div class="pl-toolbar">
      <div class="pl-toolbar__left">
        <span class="cy-page-mark" aria-hidden="true">
          <i class="iconfont icon-product-list"></i>
        </span>
        <span class="pl-title">产品列表</span>
        <span class="pl-count num">
          <template v-if="viewMode === 'tree'">
            共 {{ totalProducts }} 款
          </template>
          <template v-else>
            共 {{ tableData.pages.total }} 条
          </template>
        </span>
      </div>

      <div class="pl-toolbar__right">
        <!-- 视图切换：分组（按款号前缀折叠同款多变体）/ 平铺 -->
        <el-radio-group
          v-model="viewMode"
          size="small"
          class="pl-view-mode"
          @change="handleViewModeChange"
        >
          <el-radio-button value="tree">分组视图</el-radio-button>
          <el-radio-button value="flat">平铺视图</el-radio-button>
        </el-radio-group>

        <!-- 密度切换 -->
        <el-radio-group v-model="density" size="small" class="pl-density">
          <el-radio-button
            v-for="item in DENSITY_OPTIONS"
            :key="item.value"
            :value="item.value"
          >
            {{ item.label }}
          </el-radio-button>
        </el-radio-group>

        <!-- 列设置（分组视图与平铺视图共用同一套列显隐配置） -->
        <el-dropdown ref="colDropdownRef" trigger="click">
          <el-button icon="Setting">列设置</el-button>
          <template #dropdown>
            <div class="pl-colpanel">
              <div class="pl-colpanel__tip">拖动表头右侧可调整列宽</div>
              <el-checkbox-group v-model="visibleKeys">
                <el-checkbox
                  v-for="col in toggleableColumns"
                  :key="col.key"
                  :value="col.key"
                >
                  {{ col.label }}
                </el-checkbox>
              </el-checkbox-group>
              <div class="pl-colpanel__footer">
                <el-button
                  link
                  type="primary"
                  size="small"
                  @click="handleResetWidth"
                >
                  恢复默认列宽
                </el-button>
              </div>
            </div>
          </template>
        </el-dropdown>

        <!-- 批量导入：一次录多个产品走这里，单个产品走右边「录入产品」手工填。
             优化期间只弹提示、不打开导入弹窗。按钮故意不加 disabled：
             一旦禁用，点击事件根本不会触发，用户也就看不到「暂未开放」的说明。
             优化完成后把 @click 改回 showImport = true 即可恢复原功能。 -->
        <el-button
          icon="Upload"
          @click="handleImportClick"
        >
          批量导入
        </el-button>

        <el-button
          type="primary"
          icon="Plus"
          @click="handleCreate"
        >
          录入产品
        </el-button>
      </div>
    </div>

    <!-- ============ 分组视图：混合树形表格（同款号 ≥2 款自动折叠，单款平铺） ============ -->
    <div v-if="viewMode === 'tree'" class="pl-tree-wrap" v-loading="loading">
      <el-table
        ref="treeTableRef"
        :data="treeRows"
        row-key="row_key"
        :tree-props="{ children: 'children' }"
        :expand-row-keys="expandedRowKeys"
        :row-class-name="treeRowClassName"
        class="pl-table pl-tree-table"
        @row-click="handleTreeRowClick"
        @expand-change="handleTreeExpandChange"
      >
        <el-table-column label="产品 SKU / 款号" min-width="220">
          <template #default="{ row }">
            <!-- 聚合父节点（同 spu_code ≥ 2 款）：单行紧凑展示，行高与子行保持一致 -->
            <div v-if="row.node_type === 'GROUP'" class="pl-group-node">
              <span class="pl-group-node__code num">{{ row.spu_code }}</span>
              <span class="pl-group-pill num">共 {{ row.sku_count }} 款</span>
            </div>
            <!-- 单品行 / 子 SKU 行 -->
            <div v-else class="pl-sku pl-sku--inline">
              <span class="pl-sku__code num">{{ row.product_sku || "--" }}</span>
              <el-tag
                v-if="row.batch_count > 1"
                size="small"
                type="primary"
                effect="light"
                class="pl-sku__badge num"
              >
                共 {{ row.batch_count }} 批
              </el-tag>
            </div>
          </template>
        </el-table-column>

        <el-table-column
          v-if="isColVisible('name_cn')"
          label="产品名称"
          min-width="210"
          show-overflow-tooltip
        >
          <template #default="{ row }">
            <span class="pl-product">
              <span class="pl-product__main">{{ row.name_cn || "--" }}</span>
              <span class="pl-product__sub">{{ row.name_en || "--" }}</span>
            </span>
          </template>
        </el-table-column>

        <el-table-column
          v-if="isColVisible('main_image')"
          label="产品图片"
          width="85"
          align="center"
        >
          <template #default="{ row }">
            <ProductThumb :src="row.main_image" />
          </template>
        </el-table-column>

        <el-table-column
          v-if="isColVisible('category_code')"
          label="产品类目"
          width="140"
          show-overflow-tooltip
        >
          <template #default="{ row }">
            {{ getCategoryName(row.category_code) || "--" }}
          </template>
        </el-table-column>

        <el-table-column
          v-if="isColVisible('supplier')"
          label="供应商"
          min-width="150"
          show-overflow-tooltip
        >
          <template #default="{ row }">
            <span v-if="row.node_type === 'GROUP'" class="muted">--</span>
            <span v-else>{{ row.supplier || "--" }}</span>
          </template>
        </el-table-column>

        <el-table-column
          v-if="isColVisible('purchase_price')"
          label="采购单价"
          width="135"
          align="right"
        >
          <template #default="{ row }">
            <span v-if="row.node_type === 'GROUP'" class="num">
              {{ formatGroupPriceRange(row) }}
            </span>
            <span v-else class="num">
              {{ row.purchase_price == null ? "--" : `￥${row.purchase_price}` }}
            </span>
          </template>
        </el-table-column>

        <el-table-column
          v-if="isColVisible('packaged_weight_g')"
          label="含包装实重"
          width="110"
          align="right"
        >
          <template #default="{ row }">
            <span v-if="row.node_type === 'GROUP'" class="muted">--</span>
            <span v-else class="num">
              {{ row.packaged_weight_g == null ? "--" : `${row.packaged_weight_g} g` }}
            </span>
          </template>
        </el-table-column>

        <el-table-column
          v-if="isColVisible('size')"
          label="尺寸(cm)"
          width="150"
        >
          <template #default="{ row }">
            <span v-if="row.node_type === 'GROUP'" class="muted">--</span>
            <span v-else class="num">
              {{
                row.length_cm
                  ? `${row.length_cm} × ${row.width_cm} × ${row.height_cm}`
                  : "--"
              }}
            </span>
          </template>
        </el-table-column>

        <el-table-column
          v-if="isColVisible('size_tier_code')"
          label="尺寸分段"
          width="115"
        >
          <template #default="{ row }">
            <span v-if="row.node_type === 'GROUP'" class="muted">--</span>
            <span v-else>{{ getSizeTierName(row.size_tier_code) }}</span>
          </template>
        </el-table-column>

        <el-table-column
          v-if="isColVisible('list_price_usd')"
          label="定价售价"
          width="105"
          align="right"
        >
          <template #default="{ row }">
            <span v-if="row.node_type === 'GROUP'" class="muted">--</span>
            <span v-else class="num">
              {{ row.list_price_usd == null ? "--" : `$${row.list_price_usd}` }}
            </span>
          </template>
        </el-table-column>

        <el-table-column
          v-if="isColVisible('status')"
          label="状态"
          width="95"
        >
          <template #default="{ row }">
            <span v-if="row.node_type === 'GROUP'" class="muted">--</span>
            <span v-else class="pl-status">
              <i
                class="pl-status__dot"
                :style="{
                  backgroundColor:
                    productStatusMap[row.status]?.color || '#94a3b8',
                }"
              ></i>
              {{ productStatusMap[row.status]?.name || "--" }}
            </span>
          </template>
        </el-table-column>

        <el-table-column
          v-if="isColVisible('delivery_status')"
          label="配送状态"
          width="150"
        >
          <template #default="{ row }">
            <span v-if="row.node_type === 'GROUP'" class="muted">--</span>
            <span v-else class="pl-delivery">
              <DeliveryStatusTooltip :row="row" />
              <span v-if="getDeliveryDaysText(row)" class="pl-delivery__days num">
                {{ getDeliveryDaysText(row) }}
              </span>
            </span>
          </template>
        </el-table-column>

        <el-table-column
          v-if="isColVisible('tariff_fee')"
          label="关税费"
          width="100"
          align="right"
        >
          <template #default="{ row }">
            <span v-if="row.node_type === 'GROUP'" class="muted">--</span>
            <span v-else class="num">
              {{ row.tariff_fee == null ? "--" : `￥${row.tariff_fee}` }}
            </span>
          </template>
        </el-table-column>

        <el-table-column
          v-if="isColVisible('created_time')"
          label="创建时间"
          width="165"
        >
          <template #default="{ row }">
            <span v-if="row.node_type === 'GROUP'" class="muted">--</span>
            <span v-else class="num">{{ row.created_time || "--" }}</span>
          </template>
        </el-table-column>

        <el-table-column label="操作" width="160" fixed="right" align="center">
          <template #default="{ row }">
            <template v-if="row.node_type === 'GROUP'">
              <el-button
                link
                type="primary"
                size="small"
                @click.stop="toggleGroupExpand(row)"
              >
                展开 / 收起
              </el-button>
            </template>
            <div v-else class="pl-actions" @click.stop>
              <el-button link type="primary" size="small" @click="handleDetail(row)">
                详情
              </el-button>
              <el-button link type="primary" size="small" @click="handleProfit(row)">
                测算
              </el-button>
              <el-button link type="danger" size="small" @click="handleDelete(row)">
                删除
              </el-button>
            </div>
          </template>
        </el-table-column>

        <template #empty>
          <div class="pl-empty">
            <div class="pl-empty__title">
              {{ hasFilter ? "没有找到符合条件的产品" : "还没有录入产品" }}
            </div>
            <div class="pl-empty__sub">
              {{
                hasFilter
                  ? "试试调整或清空筛选条件"
                  : "录入第一个产品，开始测算利润"
              }}
            </div>
            <el-button v-if="hasFilter" size="small" @click="handleClearFilter">
              清空筛选
            </el-button>
            <el-button
              type="primary"
              size="small"
              icon="Plus"
              @click="handleCreate"
              plain
            >
              录入产品
            </el-button>
          </div>
        </template>
      </el-table>

      <div class="pl-tree-pagination" v-if="tableData.pages.total > 0">
        <el-pagination
          background
          layout="sizes, prev, pager, next, jumper"
          :total="tableData.pages.total"
          :current-page="tableData.pages.pageNumber"
          :page-size="tableData.pages.pageSize"
          :page-sizes="[10, 20, 50]"
          @current-change="fn_getList"
          @size-change="pageSizeChange"
        />
      </div>
    </div>

    <!-- ============ 平铺视图（保留全量列设置与拖拽） ============ -->
    <RhTable
      v-else
      :table-data="tableData"
      :loading="loading"
      class="pl-table"
      border
      @page-change="fn_getList"
      @page-size-change="pageSizeChange"
      @sort-change="handleSortChange"
      @header-dragend="handleHeaderDragend"
    >
      <!-- 产品 SKU + 批次数徽标（与分组视图同款单行横向排布） -->
      <template #product_sku="{ scope }">
        <div class="pl-sku pl-sku--inline">
          <span class="pl-sku__code num">{{ scope.row.product_sku || "--" }}</span>
          <el-tag
            v-if="scope.row.batch_count > 1"
            size="small"
            type="primary"
            effect="light"
            class="pl-sku__badge num"
          >
            共 {{ scope.row.batch_count }} 批
          </el-tag>
        </div>
      </template>

      <!-- 产品图片 -->
      <template #main_image="{ scope }">
        <ProductThumb :src="scope.row.main_image" />
      </template>

      <!-- 产品名称：中文名 + 英文名两行 -->
      <template #name_cn="{ scope }">
        <span class="pl-product">
          <span class="pl-product__main">{{ scope.row.name_cn || "--" }}</span>
          <span class="pl-product__sub">{{ scope.row.name_en || "--" }}</span>
        </span>
      </template>

      <!-- 类目：code → name -->
      <template #category_code="{ scope }">
        {{ getCategoryName(scope.row.category_code) || "--" }}
      </template>

      <!-- 尺寸 -->
      <template #size="{ scope }">
        <template v-if="scope.row.length_cm">
          {{ scope.row.length_cm }} × {{ scope.row.width_cm }} ×
          {{ scope.row.height_cm }} cm
        </template>
        <template v-else>--</template>
      </template>

      <!-- 状态：彩色圆点 + 文字（比整块 tag 更轻） -->
      <template #status="{ scope }">
        <span class="pl-status">
          <i
            class="pl-status__dot"
            :style="{
              backgroundColor:
                productStatusMap[scope.row.status]?.color || '#94a3b8',
            }"
          ></i>
          {{ productStatusMap[scope.row.status]?.name || "--" }}
        </span>
      </template>

      <!-- 配送状态：状态标签（悬停展示预计送达时间段）+ 天数差（提前 2 天 / 准时 / 晚 3 天）
           未确认且已填预计送达时间时，这里直接给「确认送达」，不用再点进详情页 -->
      <template #delivery_status="{ scope }">
        <span class="pl-delivery">
          <DeliveryStatusTooltip :row="scope.row" />
          <span v-if="getDeliveryDaysText(scope.row)" class="pl-delivery__days">
            {{ getDeliveryDaysText(scope.row) }}
          </span>
          <el-button
            v-if="canConfirm(scope.row) && !(scope.row.linked_shipments && scope.row.linked_shipments.length > 0)"
            link
            type="primary"
            class="pl-delivery__confirm"
            :loading="deliveryLoadingId === scope.row.id"
            @click="handleConfirmDelivery(scope.row)"
          >
            确认送达
          </el-button>
        </span>
      </template>

      <!-- 操作：详情 / 测算 / 删除，文字全部常驻可见（产品档案与批次已拆分，编辑统一收口至详情页） -->
      <template #operate="{ scope }">
        <span class="pl-actions">
          <el-button link type="primary" @click="handleDetail(scope.row)"
            >详情</el-button
          >
          <el-button link type="primary" @click="handleProfit(scope.row)"
            >测算</el-button
          >
          <el-button link type="danger" @click="handleDelete(scope.row)"
            >删除</el-button
          >
        </span>
      </template>

      <!-- 空状态：区分「本来就没数据」和「筛选没命中」 -->
      <template #empty>
        <div class="pl-empty">
          <div class="pl-empty__icon">📦</div>
          <div class="pl-empty__title">
            {{ hasFilter ? "没有匹配的产品" : "还没有产品" }}
          </div>
          <div class="pl-empty__desc">
            {{
              hasFilter
                ? "试试调整或清空筛选条件"
                : "录入第一个产品，开始测算利润"
            }}
          </div>
          <el-button v-if="hasFilter" size="small" @click="handleClearFilter">
            清空筛选
          </el-button>
          <el-button
            type="primary"
            size="small"
            icon="Plus"
            @click="handleCreate"
            plain
          >
            录入产品
          </el-button>
        </div>
      </template>
    </RhTable>

    <!-- 批量导入弹窗： import 成功后会触发 refresh，列表自动重查 -->
    <ProductImportDialog v-model="showImport" @success="handleImportSuccess" />
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { useCommon } from "@/hooks/useCommon.js";
import {
  getProductList,
  getProductTree,
  deleteProduct,
  confirmDelivery,
} from "@/api/product.js";
import ProductThumb from "../components/product-thumb.vue";
import ProductImportDialog from "../components/product-import-dialog.vue";
import DeliveryStatusTooltip from "../components/delivery-status-tooltip.vue";
import {
  STATUS_ENUM,
  SIZE_TIER_ENUM,
  productStatusMap,
  CODE_NAME_PROPS,
  categoryState,
  loadCategoryOptions,
  getCategoryName,
  getDeliveryStatus,
  getDeliveryDaysText,
  formatDeliveryRange,
  isDelivered,
  previewDeliveryResult,
} from "../options.js";

const { toPage } = useCommon();

/* 密度：紧凑 / 标准 / 宽松，存 localStorage，刷新保留 */
const DENSITY_OPTIONS = [
  { label: "紧凑", value: "compact" },
  { label: "标准", value: "default" },
  { label: "宽松", value: "loose" },
];
const DENSITY_KEY = "cyxy:product-list:density";
const VIEW_MODE_KEY = "cyxy:product-list:view-mode";
// 分组视图父节点展开态与分页位置存 sessionStorage：同标签页内进详情/测算返回时保持原位，新开会话恢复默认
const EXPANDED_KEYS_STORAGE_KEY = "cyxy:product-list:expanded-keys";
const PAGE_STATE_STORAGE_KEY = "cyxy:product-list:page-state";
const viewMode = ref(localStorage.getItem(VIEW_MODE_KEY) || "tree");
const treeTableRef = ref();
const treeRows = ref([]);
const totalProducts = ref(0);

function loadExpandedKeys() {
  try {
    const raw = JSON.parse(sessionStorage.getItem(EXPANDED_KEYS_STORAGE_KEY));
    if (Array.isArray(raw)) {
      return raw.map((k) => String(k)).filter(Boolean);
    }
  } catch (e) {
    /* 缓存损坏时回退默认全收起 */
  }
  return [];
}

function saveExpandedKeys(keys) {
  try {
    sessionStorage.setItem(EXPANDED_KEYS_STORAGE_KEY, JSON.stringify(keys));
  } catch (e) {
    /* 忽略无痕模式或配额异常 */
  }
}

function loadPageState() {
  try {
    const raw = JSON.parse(sessionStorage.getItem(PAGE_STATE_STORAGE_KEY));
    if (raw && typeof raw === "object") {
      return {
        tree: Math.max(1, Number(raw.tree) || 1),
        flat: Math.max(1, Number(raw.flat) || 1),
        pageSize: [10, 20, 50].includes(Number(raw.pageSize)) ? Number(raw.pageSize) : 10,
      };
    }
  } catch (e) {
    /* 缓存损坏时回退第 1 页 */
  }
  return { tree: 1, flat: 1, pageSize: 10 };
}

function savePageState(mode, pageNumber, pageSize) {
  try {
    const current = loadPageState();
    current[mode === "flat" ? "flat" : "tree"] = Math.max(1, Number(pageNumber) || 1);
    if ([10, 20, 50].includes(Number(pageSize))) {
      current.pageSize = Number(pageSize);
    }
    sessionStorage.setItem(PAGE_STATE_STORAGE_KEY, JSON.stringify(current));
  } catch (e) {
    /* 忽略异常 */
  }
}

const expandedRowKeys = ref(loadExpandedKeys());
const initialPageState = loadPageState();

const handleViewModeChange = (val) => {
  localStorage.setItem(VIEW_MODE_KEY, val);
  fn_getList(1);
};

const treeRowClassName = ({ row }) => {
  return row?.node_type === "GROUP" ? "pl-row--group" : "";
};

const toggleGroupExpand = (row) => {
  treeTableRef.value?.toggleRowExpansion?.(row);
};

const handleTreeExpandChange = (row, expanded) => {
  if (!row || row.node_type !== "GROUP" || row.row_key == null) return;
  const key = String(row.row_key);
  // Element Plus 树形表格下第二个参数为 boolean；兼容数组形态避免版本差异
  const isExpanded = Array.isArray(expanded)
    ? expanded.some((item) => String(item?.row_key) === key)
    : !!expanded;
  const next = new Set(expandedRowKeys.value);
  if (isExpanded) next.add(key);
  else next.delete(key);
  expandedRowKeys.value = Array.from(next);
  saveExpandedKeys(expandedRowKeys.value);
};

const handleTreeRowClick = (row) => {
  if (row?.node_type === "GROUP") {
    toggleGroupExpand(row);
  }
};

const formatGroupPriceRange = (row) => {
  const min = row.min_purchase_price;
  const max = row.max_purchase_price;
  if (min == null && max == null) return "--";
  if (min == null) return `￥${max}`;
  if (max == null || Number(min) === Number(max)) return `￥${min}`;
  return `￥${min} ~ ￥${max}`;
};

const isColVisible = (key) => (visibleKeys.value || []).includes(key);

const getSizeTierName = (code) => {
  const hit = SIZE_TIER_ENUM.find((i) => i.value === code);
  return hit ? hit.label : code || "--";
};
// 列配置带版本号：新增列后改版本号，可让老缓存失效，否则用户永远看不到新列
// v3：新增「尺寸分段」「关税费」两列
// v4：新增「配送状态」列（含提前 / 准时 / 晚送达），旧缓存里没有，必须升版本
const COLUMNS_KEY = "cyxy:product-list:columns:v4";
// 列宽单独存一份：翻页 / 查询会重建 columns 数组，不持久化的话拖好的宽度会被打回默认
const WIDTH_KEY = "cyxy:product-list:widths:v1";

const density = ref(localStorage.getItem(DENSITY_KEY) || "default");
const densityClass = computed(() => `is-${density.value}`);
watch(density, (val) => localStorage.setItem(DENSITY_KEY, val));

const loading = ref(false);
const searchData = ref({});
/* 批量导入弹窗：优化期间组件和状态都先留着，只是不再有任何入口把 showImport 置为 true，
   所以下载模板 / 上传入库这两条实际链路都走不通。等优化完成，恢复时只需改回按钮的 @click，
   不用把弹窗引用、import、success 回调重新接一遍。 */
const showImport = ref(false);
const handleImportSuccess = () => fn_getList(tableData.pages.pageNumber);

/* 批量导入优化中，点击只给说明、不打开弹窗。
   用 ElMessageBox.alert 而不是 ElMessage 轻提示：需求要的是「弹框」，
   轻提示一闪而过容易被忽略，alert 带确认按钮能把「暂未开放」明确交付给用户。
   末尾 .catch 兜住按 ESC / 点遮罩关闭时产生的 rejection，
   写法与本页删除确认保持一致，避免控制台冒未处理的 Promise 错误。 */
const handleImportClick = () => {
  ElMessageBox.alert("该功能目前在优化当中，暂未开放", "提示", {
    type: "info",
    confirmButtonText: "我知道了",
  }).catch(() => {});
};

/* 搜索配置：key 直接对应后端查询参数名，接后端时无需改名
 * 用 computed 而非 ref —— 类目选项是接口异步回来的，
 * 写成 computed 才能在字典到货后自动重建配置，否则下拉永远是空的 */
const searchInfo = computed(() => [
  {
    type: "input",
    label: "产品名称",
    placeholder: "支持中文 / 英文名称",
    key: "nameCn",
    defaultValue: "",
    colSpan: 6,
  },
  {
    type: "input",
    label: "产品 SKU",
    placeholder: "请输入产品 SKU",
    key: "productSku",
    defaultValue: "",
    colSpan: 6,
  },
  {
    type: "select",
    label: "产品类目",
    placeholder: categoryState.loading ? "类目加载中…" : "请选择产品类目",
    key: "categoryCode",
    defaultValue: "",
    colSpan: 6,
    options: categoryState.options,
    props: CODE_NAME_PROPS,
    filterable: true,
  },
  {
    type: "select",
    label: "产品状态",
    placeholder: "请选择产品状态",
    key: "status",
    defaultValue: "",
    colSpan: 6,
    options: STATUS_ENUM,
    props: { label: "label", value: "value" },
  },
]);

/* 可显隐的列（序号与操作列固定常驻）
 * 列顺序 = 这里数组的顺序
 * width  = 固定宽；minWidth = 弹性宽（吸收容器剩余空间，不留白）
 * 两种都能拖：minWidth 的列拖过一次后，实际宽度会被记进 widthMap，之后按你的意图固定 */
const toggleableColumns = [
  { key: "product_sku", label: "产品 SKU", prop: "product_sku", width: 155 },
  { key: "name_cn", label: "产品名称", prop: "name_cn", minWidth: 220 },
  {
    key: "main_image",
    label: "产品图片",
    prop: "main_image",
    width: 85,
    align: "center",
  },
  {
    key: "category_code",
    label: "产品类目",
    prop: "category_code",
    width: 150,
  },
  { key: "supplier", label: "供应商", prop: "supplier", minWidth: 160 },
  {
    key: "purchase_price",
    label: "采购单价",
    prop: "purchase_price",
    width: 110,
    align: "right",
    sortable: "custom",
    prefix: "￥",
  },
  {
    key: "packaged_weight_g",
    label: "含包装实重",
    prop: "packaged_weight_g",
    width: 120,
    align: "right",
    sortable: "custom",
    suffix: " g",
  },
  { key: "size", label: "包装尺寸", prop: "size", minWidth: 170 },
  {
    key: "list_price_usd",
    label: "定价",
    prop: "list_price_usd",
    width: 100,
    align: "right",
    sortable: "custom",
    prefix: "$",
  },
  {
    key: "monthly_sales_est",
    label: "预估月销",
    prop: "monthly_sales_est",
    width: 110,
    align: "right",
    sortable: "custom",
    suffix: " 件",
  },
  { key: "status", label: "状态", prop: "status", width: 100, align: "center" },
  {
    key: "delivery_status",
    label: "配送状态",
    prop: "delivery_status",
    /* 170 是给「标签 + 确认送达」并排留的位置，太窄按钮会被裁掉 */
    width: 170,
    align: "center",
  },
  {
    key: "size_tier_code",
    label: "尺寸分段",
    prop: "size_tier_code",
    width: 130,
    align: "center",
    enum: SIZE_TIER_ENUM,
    tag: true,
  },
  {
    key: "tariff_fee",
    label: "关税费",
    prop: "tariff_fee",
    width: 100,
    align: "right",
    prefix: "￥",
  },
  { key: "created_time", label: "创建时间", prop: "created_time", width: 165 },
];

// 默认显示的列（其余收进「列设置」，避免横向滚动灾难）
const DEFAULT_KEYS = [
  "product_sku",
  "name_cn",
  "main_image",
  "category_code",
  // "supplier",
  "purchase_price",
  "packaged_weight_g",
  // "list_price_usd",
  "size_tier_code",
  "status",
  "delivery_status",
];

function loadVisibleKeys() {
  try {
    const raw = JSON.parse(localStorage.getItem(COLUMNS_KEY));
    if (Array.isArray(raw) && raw.length) {
      // 兼容老缓存：product_no 自动迁移为 product_sku
      return raw.map((k) => (k === "product_no" ? "product_sku" : k));
    }
  } catch (e) {
    /* 解析失败就用默认值 */
  }
  return [...DEFAULT_KEYS];
}

const visibleKeys = ref(loadVisibleKeys());

/* 列宽覆盖值：{ [column.key]: number }，由表头拖拽写入并持久化 */
function loadWidths() {
  try {
    const raw = JSON.parse(localStorage.getItem(WIDTH_KEY));
    if (raw && typeof raw === "object" && !Array.isArray(raw)) return raw;
  } catch (e) {
    /* 解析失败就用默认宽度 */
  }
  return {};
}
const widthMap = ref(loadWidths());
// 序号 / 操作列也允许拖宽，给它们各自一个兜底值
const colWidth = (key, fallback) => widthMap.value[key] ?? fallback;

const tableData = reactive({
  showOverflowTooltip: true,
  columns: [],
  data: [],
  // 总数在工具栏已展示，分页器里去掉 total 避免重复；保留 sizes 方便调每页条数
  pages: {
    total: 0,
    pageNumber: initialPageState[viewMode.value === "flat" ? "flat" : "tree"],
    pageSize: initialPageState.pageSize,
    hideOnSinglePage: false,
    layout: "sizes, prev, pager, next, jumper",
  },
});

// 排序状态：交给后端/接口处理，保证整库排序而不是只排当前页
const sortState = ref({ prop: "", order: "" });

// 可见列 = 序号 + 勾选列 + 操作列（操作列固定右侧）
function syncColumns() {
  const cols = [
    {
      label: "序号",
      type: "index",
      width: colWidth("index", 60),
      fixed: "left",
    },
  ];
  toggleableColumns.forEach((col) => {
    if (visibleKeys.value.includes(col.key)) {
      cols.push({ ...col, width: colWidth(col.key, col.width) });
    }
  });
  cols.push({
    label: "操作",
    prop: "operate",
    width: colWidth("operate", 160),
    fixed: "right",
    align: "center",
  });
  tableData.columns = cols;
}
// 列显隐变化时：同步表格列 + 记住用户选择
watch(
  visibleKeys,
  (val) => {
    localStorage.setItem(COLUMNS_KEY, JSON.stringify(val));
    syncColumns();
  },
  { immediate: true, deep: true }
);

// 是否处于筛选状态（决定空状态文案）
const hasFilter = computed(() => {
  const { nameCn, productSku, categoryCode, status } = searchData.value || {};
  return !!(nameCn || productSku || categoryCode || status);
});

onMounted(() => {
  // 类目字典先拉，列表数据回来后表格里的类目名才不会先显示 code 再跳成中文
  loadCategoryOptions();
  // 按 sessionStorage 记住的页码加载，避免从详情/测算页返回时总是跳回第 1 页
  fn_getList(tableData.pages.pageNumber);
});

// 搜索
const handleSearch = (params) => {
  searchData.value = params;
  fn_getList(1);
};

// 列表查询（根据视图模式调用 /api/product/tree 或 /api/product/list）
const fn_getList = (pageNumber = 1) => {
  loading.value = true;
  const currentMode = viewMode.value;
  const params = Object.assign({}, searchData.value, {
    pageNumber,
    pageSize: tableData.pages.pageSize,
    sortField: sortState.value.prop,
    sortOrder: sortState.value.order,
  });
  const req = currentMode === "tree" ? getProductTree(params) : getProductList(params);
  let retrying = false;
  req
    .then((res) => {
      const rows = res.rows || [];
      const total = res.total ?? 0;
      // 越界兜底：例如删除了当前页最后一条后，自动回退到有效尾页，防止渲染空页
      if (rows.length === 0 && total > 0 && params.pageNumber > 1) {
        const lastValidPage = Math.max(1, Math.ceil(total / params.pageSize));
        if (lastValidPage < params.pageNumber) {
          retrying = true;
          fn_getList(lastValidPage);
          return;
        }
      }
      if (currentMode === "tree") {
        treeRows.value = rows;
        totalProducts.value = res.total_products ?? total;
      } else {
        tableData.data = rows;
      }
      tableData.pages.total = total;
      tableData.pages.pageNumber = params.pageNumber;
      savePageState(currentMode, params.pageNumber, params.pageSize);
    })
    .finally(() => {
      if (!retrying) loading.value = false;
    });
};

// 更变每页条数
const pageSizeChange = (pageSize) => {
  tableData.pages.pageSize = pageSize;
  fn_getList(1);
};

// 排序
const handleSortChange = ({ prop, order }) => {
  sortState.value = { prop: order ? prop : "", order: order || "" };
  fn_getList(1);
};

/* 拖拽表头调整列宽：
 * el-table 只改它自己内部的 column 宽度，不会回写到我们的 columns 数组；
 * 而翻页 / 查询会让 columns 整体重建，不记下来就会被打回默认宽度 */
const handleHeaderDragend = (newWidth, oldWidth, column) => {
  // 数据列用 property（=prop），序号列没有 prop，退回用 type
  const key = column?.property || column?.type;
  if (!key) return;
  widthMap.value = { ...widthMap.value, [key]: newWidth };
  localStorage.setItem(WIDTH_KEY, JSON.stringify(widthMap.value));
};

// 恢复默认列宽（列显隐保持不动）
const colDropdownRef = ref();
const handleResetWidth = () => {
  widthMap.value = {};
  localStorage.removeItem(WIDTH_KEY);
  syncColumns();
  ElMessage.success("已恢复默认列宽");
  colDropdownRef.value?.handleClose?.();
};

// 录入产品
const handleCreate = () => {
  toPage("ProductForm");
};

// 查看详情（只读态；走 store 传参，刷新后参数仍在）
const handleDetail = (row) => {
  toPage("ProductDetail", { id: row.id });
};

// 测算利润：带产品跳计算器页，自动选中该产品并带出已有信息
const handleProfit = (row) => {
  toPage("ToolsProfitCalculator", {
    productId: row.id,
    batchId: row.latest_batch_id,
    productName: `${row.product_sku} ${row.name_cn}`,
  });
};

// 清空筛选
const handleClearFilter = () => {
  searchData.value = {};
  fn_getList(1);
};

// 删除
const handleDelete = (row) => {
  ElMessageBox.confirm(`确认删除产品「${row.name_cn}」吗？`, "删除确认", {
    type: "warning",
    confirmButtonText: "确认删除",
    cancelButtonText: "取消",
  })
    .then(() => deleteProduct(row.id))
    .then(() => {
      ElMessage.success("删除成功");
      fn_getList(tableData.pages.pageNumber);
    })
    .catch(() => {});
};

/* ------------------------------------------------------------------ */
/* 配送状态：列表内直接确认送达（不用进详情页）                          */
/* ------------------------------------------------------------------ */
// 行级 loading：只让被点的那一行转圈，不要整表按钮一起转
const deliveryLoadingId = ref(null);

// 可确认 = 还没确认送达 + 已经填了预计送达时间（没基准就判不出提前还是晚）
const canConfirm = (row) => !isDelivered(row) && !!row.expected_delivery_date;

/**
 * 确认送达：与详情页同一套口径 —— 先把「会判成什么」给用户看，再让他点。
 * 这是不可逆动作（要改只能回详情页撤销），所以列表里也必须过二次确认这一关
 */
const handleConfirmDelivery = (row) => {
  const preview = previewDeliveryResult(
    row.expected_delivery_date,
    row.expected_delivery_end_date
  );
  if (!preview) {
    ElMessage.warning("请先填写预计送达时间");
    return;
  }
  const rangeText = formatDeliveryRange(row);

  ElMessageBox.confirm(
    `预计送达 ${rangeText}，按今天（北京时间）判定为「${preview.statusName}」，${preview.text}。确认后预计送达时间段将锁定，如需修改请到详情页撤销确认。`,
    `确认送达 · ${row.name_cn || row.product_sku || ""}`,
    {
      type: "warning",
      confirmButtonText: "确认送达",
      cancelButtonText: "再等等",
    }
  )
    .then(() => {
      deliveryLoadingId.value = row.id;
      return confirmDelivery(row.id);
    })
    .then((res) => {
      // 接口返回整条产品，直接并回这一行：不重查列表，避免翻页位置和滚动条跳走
      if (res && res.id) Object.assign(row, res);
      else fn_getList(tableData.pages.pageNumber);
      ElMessage.success(
        `已确认送达：${getDeliveryStatus(row).name}${
          getDeliveryDaysText(row) ? `，${getDeliveryDaysText(row)}` : ""
        }`
      );
    })
    .catch(() => {})
    .finally(() => {
      deliveryLoadingId.value = null;
    });
};
</script>

<style lang="scss" scoped>
.product-list {
  /* 2026-12-05 全站视觉收口：全面接入 Element Plus 双主题变量与 #409eff 主蓝 */
  --pl-head-bg: var(--el-fill-color-light); // 表头底色
  --pl-head-color: var(--el-text-color-secondary); // 表头字色
  --pl-row-border: var(--el-border-color-lighter); // 行分隔线
  --pl-row-hover: var(--el-color-primary-light-9); // 行 hover 底色
  --pl-accent: var(--el-color-primary); // 主强调色（hover 左侧条）
  --pl-num-color: var(--el-text-color-primary); // 数字字色
  --pl-sub-color: var(--el-text-color-secondary); // 次要说明文字
  --pl-panel-bg: var(--el-bg-color); // 列设置面板底色

  /* ---------- 工具栏 ---------- */
  .pl-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    margin-bottom: var(--cy-header-mb, 16px);
  }

  .pl-toolbar__left,
  .pl-toolbar__right {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .pl-title {
    font-size: var(--cy-text-h1, 20px);
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  .pl-count {
    font-size: var(--cy-text-sub, 13px);
    color: var(--pl-sub-color);
    font-variant-numeric: tabular-nums;
  }

  .pl-colpanel {
    padding: 12px 16px;
    background-color: var(--pl-panel-bg);
  }

  .pl-colpanel__tip {
    font-size: 12px;
    color: var(--pl-sub-color);
    padding-bottom: 6px;
  }

  .pl-colpanel__footer {
    display: flex;
    justify-content: flex-end;
    margin-top: 8px;
    padding-top: 8px;
    border-top: 1px solid var(--pl-row-border);
  }

  .pl-colpanel :deep(.el-checkbox) {
    display: flex;
    width: 100%;
    margin-right: 0;
    height: 30px;
  }

  /* ---------- 表格本体 ---------- */
  /* border 属性是列宽拖拽的总开关（EP 源码强制要求），开启后 EP 自带的
     边框线全部在这里藏掉，外框换成下面这圈柔和阴影 */
  .pl-table {
    border-radius: 12px;
    border: 1px solid var(--pl-row-border);
    overflow: hidden;

    :deep(.el-table__inner-wrapper)::before,
    :deep(.el-table__inner-wrapper)::after {
      display: none;
    }

    :deep(.el-table__header-wrapper) th.el-table__cell {
      background-color: var(--pl-head-bg) !important;
      color: var(--pl-head-color);
      font-size: 13px;
      font-weight: 600;
      /* 去竖线：只留底部一条分隔 */
      border-right: none;
      border-left: none;
      border-bottom: 1px solid var(--pl-row-border);
      transition: background-color 0.2s ease;
      position: relative;

      /* 列宽可拖：hover 到表头时右侧浮出一条细线，提示这里能拉 */
      &::after {
        content: "";
        position: absolute;
        top: 28%;
        right: 0;
        width: 1px;
        height: 44%;
        background-color: transparent;
        transition: background-color 0.15s ease;
      }

      &:hover::after {
        background-color: #b9c6d8;
      }
    }

    /* 拖拽时跟随鼠标的指示线 */
    :deep(.el-table__column-resize-proxy) {
      border-left-color: var(--pl-accent);
    }

    :deep(.el-table__body) td.el-table__cell {
      border-right: none;
      border-left: none;
      border-bottom: 1px solid var(--pl-row-border);
    }

    /* 行 hover：底色 + 左侧强调条，带过渡 */
    :deep(.el-table__body) tr.el-table__row {
      transition: background-color 0.18s ease;

      &:hover > td.el-table__cell {
        background-color: var(--pl-row-hover);
      }

      &:hover > td.el-table__cell:first-child {
        box-shadow: inset 3px 0 0 var(--pl-accent);
      }
    }

    /* 行入场动画：前 10 行依次淡入上浮，翻页/筛选时重新播放 */
    :deep(.el-table__body) tr.el-table__row {
      animation: plRowIn 0.32s cubic-bezier(0.22, 0.61, 0.36, 1) both;
    }

    @for $i from 1 through 10 {
      :deep(.el-table__body) tr.el-table__row:nth-child(#{$i}) {
        animation-delay: #{$i * 0.024}s;
      }
    }

    /* 数字列：等宽字形，方便纵向比对量级 */
    :deep(.el-table__body) td.el-table__cell {
      font-variant-numeric: tabular-nums;
      color: var(--pl-num-color);
    }
  }

  /* ---------- 产品单元格：中文名 + 英文名两行 ---------- */
  .pl-product {
    display: inline-flex;
    flex-direction: column;
    min-width: 0;
    line-height: 1.4;
  }

  .pl-product__main {
    color: var(--el-text-color-primary);
  }

  .pl-product__sub {
    font-size: 12px;
    color: var(--pl-sub-color);
  }

  /* ---------- 状态圆点 ---------- */
  .pl-status {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    color: var(--el-text-color-regular);
  }

  .pl-status__dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    flex: none;
  }

  /* ---------- 配送状态：标签 + 天数差 ---------- */
  .pl-delivery {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    white-space: nowrap;
  }

  .pl-delivery__days {
    font-size: 12px;
    color: var(--pl-sub-color);
    font-variant-numeric: tabular-nums;
  }

  /* 行内「确认送达」：文字按钮，压掉 el-button 默认内边距和高度，
     免得把行撑高、也免得在紧凑模式下顶到上下边框 */
  .pl-delivery :deep(.pl-delivery__confirm) {
    padding: 0;
    height: auto;
    font-size: 12px;
    font-weight: 400;
    line-height: 1.4;
  }

  /* ---------- 操作列：三个按钮常驻可见 ---------- */
  .pl-actions {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    white-space: nowrap;
  }

  /* ---------- 空状态 ---------- */
  .pl-empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    padding: 36px 0 30px;
  }

  .pl-empty__icon {
    font-size: 34px;
    line-height: 1;
    margin-bottom: 4px;
  }

  .pl-empty__title {
    font-size: 15px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  .pl-empty__desc {
    font-size: 13px;
    color: var(--pl-sub-color);
    margin-bottom: 8px;
  }

  /* ---------- 分页器：轻量化 ---------- */
  :deep(.el-pagination) {
    font-weight: 400;
  }

  :deep(.el-pagination .el-pager li.is-active) {
    font-weight: 600;
  }

  .pl-sku {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;

    &__code {
      font-weight: 600;
      color: var(--el-text-color-primary);
    }

    &__badge {
      font-size: 11px;
    }
  }

  .pl-tree-wrap {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .pl-tree-pagination {
    display: flex;
    justify-content: flex-end;
  }

  .pl-sku--inline {
    flex-direction: row;
    align-items: center;
    gap: 6px;
    flex-wrap: nowrap;
    min-width: 0;
  }

  .pl-group-node {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    line-height: 1.3;

    &__code {
      font-size: 14px;
      font-weight: 700;
      color: var(--el-text-color-primary);
      white-space: nowrap;
    }
  }

  .pl-group-pill {
    display: inline-flex;
    align-items: center;
    padding: 1px 8px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 700;
    line-height: 18px;
    white-space: nowrap;
    background-color: var(--neon, #b4ff39);
    color: #000000;
  }

  .pl-tree-table,
  .pl-table {
    :deep(.el-table) {
      border-radius: 10px;
      overflow: hidden;
      border: 1px solid var(--el-border-color-lighter);
    }

    :deep(.el-table__cell) {
      padding: 8px 0;
    }

    /* 统一分组视图与平铺视图的极简横线外观（不显示竖向网格线） */
    :deep(.el-table--border .el-table__cell) {
      border-right: none;
    }

    :deep(.el-table--border::after),
    :deep(.el-table--border::before) {
      display: none;
    }
  }

  .pl-tree-table {
    /* 树形首列让展开箭头与内容单行水平居中，不换行撑高父行 */
    :deep(.el-table__body td:first-child .cell) {
      display: flex;
      align-items: center;
      gap: 4px;
      white-space: nowrap;
    }
  }

  .muted {
    color: var(--el-text-color-placeholder);
  }

  :deep(.pl-row--group) {
    cursor: pointer;
    background-color: var(--el-fill-color-lighter);
  }

  /* ---------- 行高密度三档 ---------- */
  &.is-compact :deep(.el-table__cell) {
    padding: 5px 0;
  }

  &.is-loose :deep(.el-table__cell) {
    padding: 14px 0;
  }
}

@keyframes plRowIn {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
</style>
