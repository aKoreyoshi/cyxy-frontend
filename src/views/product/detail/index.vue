<template>
  <div class="product-detail" v-loading="loading">
    <!-- 顶部吸顶操作栏：无论页面如何向下滚动，标题与核心按钮始终固定可见 -->
    <div class="detail-sticky-header">
      <div class="detail-sticky-header__left">
        <span class="cy-page-mark" aria-hidden="true">
          <i class="iconfont icon-chanpin"></i>
        </span>
        <span class="card-title">产品详细信息</span>
        <span class="card-sub num" v-if="detail.product_sku">
          SKU {{ detail.product_sku }}
        </span>
        <el-tag
          v-if="detail.batch_count > 0"
          size="small"
          effect="light"
          type="primary"
          class="num"
        >
          共 {{ detail.batch_count }} 批
        </el-tag>
      </div>

      <div class="detail-sticky-header__actions">
        <el-button
          v-if="detail.id"
          type="primary"
          icon="Plus"
          @click="openCreateBatch"
        >
          新增补货
        </el-button>
        <el-button v-if="detail.id" icon="Document" @click="handleProfitRecords">
          测算记录{{
            profitCountInfo.calc_count > 0
              ? ` (${profitCountInfo.calc_count})`
              : ""
          }}
        </el-button>
        <el-button icon="Back" @click="handleBack">返回列表</el-button>
      </div>
    </div>

    <div class="detail-body">
      <template v-if="!loading && !detail.id">
        <el-empty description="未找到该产品，可能已被删除" />
      </template>

      <template v-else>
        <!-- ============ 01 产品基础档案 ============ -->
        <section class="detail-section">
          <header class="section-head section-head--between">
            <div class="section-head__left">
              <span class="section-head__index">01</span>
              <h3 class="section-head__title">产品基础信息与本身规格</h3>
            </div>
            <div class="section-head__right" v-if="detail.id">
              <el-button size="small" icon="Edit" @click="handleEditBase">
                编辑基础信息
              </el-button>
            </div>
          </header>

          <!-- 只读展示：编辑统一走独立弹窗，与补货批次交互模式保持一致 -->
          <el-descriptions :column="2" border>
            <el-descriptions-item label="产品 SKU">
              <span class="strong num">{{ text(detail.product_sku) }}</span>
              <el-tag
                v-if="detail.spu_code"
                size="small"
                type="info"
                effect="plain"
                class="num"
                style="margin-left: 8px"
              >
                款号 {{ detail.spu_code }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="产品类目">
              {{ text(getCategoryName(detail.category_code)) }}
            </el-descriptions-item>
            <el-descriptions-item label="产品名称（中文）">
              {{ text(detail.name_cn) }}
            </el-descriptions-item>
            <el-descriptions-item label="产品名称（英文）">
              {{ text(detail.name_en) }}
            </el-descriptions-item>
            <el-descriptions-item label="产品状态">
              <span class="pl-status">
                <i
                  class="pl-status__dot"
                  :style="{
                    backgroundColor:
                      productStatusMap[detail.status]?.color || '#94a3b8',
                  }"
                ></i>
                {{ productStatusMap[detail.status]?.name || "--" }}
              </span>
            </el-descriptions-item>
            <el-descriptions-item label="竞品 ASIN">
              <span class="num">{{ text(detail.competitor_asin) }}</span>
            </el-descriptions-item>
            <el-descriptions-item label="产品净重">
              <span class="num">{{ unit(detail.net_weight_g, "g") }}</span>
            </el-descriptions-item>
            <el-descriptions-item label="产品本身尺寸（长×宽×高）">
              <span class="num">{{ formatProductDim(detail) }}</span>
            </el-descriptions-item>
            <el-descriptions-item label="产品主图" :span="2">
              <ProductThumb :src="detail.main_image" />
            </el-descriptions-item>
            <el-descriptions-item label="产品备注" :span="2">
              {{ text(detail.remark) }}
            </el-descriptions-item>
            <el-descriptions-item label="创建时间">
              <span class="num">{{ formatDateTime(detail.created_time) }}</span>
            </el-descriptions-item>
            <el-descriptions-item label="更新时间">
              <span class="num">{{ formatDateTime(detail.updated_time) }}</span>
            </el-descriptions-item>
          </el-descriptions>
        </section>

        <!-- ============ 02 补货 / 发货批次记录（从首批起正序，第 2 批起默认收起） ============ -->
        <section class="detail-section">
          <header class="section-head section-head--between">
            <div class="section-head__left">
              <span class="section-head__index">02</span>
              <h3 class="section-head__title">补货 / 发货批次记录</h3>
              <span class="section-head__sub">
                按首批起正序排列（第 1 批默认展开，第 2 批起可点击展开/收起）
              </span>
            </div>
            <div class="section-head__right">
              <el-button
                v-if="batches.length > 1"
                link
                size="small"
                @click="toggleExpandAll"
              >
                {{ isAllExpanded ? "收起其他批次" : "展开全部批次" }}
              </el-button>
              <el-button
                type="primary"
                size="small"
                icon="Plus"
                @click="openCreateBatch"
              >
                新增补货
              </el-button>
            </div>
          </header>

          <el-empty v-if="batches.length === 0" description="暂无批次记录" />

          <div v-else class="batch-list">
            <div
              v-for="batch in batches"
              :key="batch.id"
              class="batch-card"
              :class="{ 'is-expanded': isExpanded(batch.id) }"
            >
              <!-- 批次折叠头部：点击展开/收起 -->
              <div class="batch-card__header" @click="toggleBatch(batch.id)">
                <div class="batch-card__title-group">
                  <el-icon
                    class="batch-card__arrow"
                    :class="{ 'is-open': isExpanded(batch.id) }"
                  >
                    <ArrowRight />
                  </el-icon>
                  <el-tag
                    size="small"
                    :type="batch.batch_type === 'INITIAL' ? 'primary' : 'success'"
                    effect="light"
                  >
                    第 {{ batch.batch_seq }} 批 ·
                    {{ batch.batch_type === "INITIAL" ? "首批" : "补货" }}
                  </el-tag>
                  <span class="batch-card__no num">{{ batch.batch_no }}</span>
                  <span class="batch-card__meta num">
                    采购 ￥{{ text(batch.purchase_price) }}
                  </span>
                  <span class="batch-card__meta num" v-if="batch.total_units != null">
                    发货 {{ batch.total_units }} 件
                  </span>
                  <span
                    class="batch-card__meta num"
                    v-if="batch.expected_delivery_date"
                  >
                    预计送达 {{ formatDeliveryRange(batch) }}
                  </span>
                  <el-tag
                    size="small"
                    :type="getDeliveryStatus(batch).tag"
                    effect="light"
                  >
                    {{ getDeliveryStatus(batch).name }}
                    <template v-if="getDeliveryDaysText(batch)">
                      · {{ getDeliveryDaysText(batch) }}
                    </template>
                  </el-tag>
                  <el-tag
                    v-if="batch.linked_shipment_count > 0"
                    size="small"
                    type="info"
                    effect="plain"
                    class="num"
                  >
                    关联货件 {{ batch.linked_shipment_count }}
                  </el-tag>
                </div>

                <!-- 批次独立操作按钮（阻止冒泡，避免误触折叠） -->
                <div class="batch-card__actions" @click.stop>
                  <el-button
                    size="small"
                    type="primary"
                    plain
                    icon="TrendCharts"
                    @click="handleBatchProfit(batch)"
                  >
                    测算利润{{
                      batch.profit_calc_count > 0
                        ? ` (${batch.profit_calc_count})`
                        : ""
                    }}
                  </el-button>
                  <el-button
                    size="small"
                    icon="Edit"
                    @click="openEditBatch(batch)"
                  >
                    编辑
                  </el-button>
                  <el-button
                    size="small"
                    type="danger"
                    plain
                    icon="Delete"
                    @click="handleDeleteBatch(batch)"
                  >
                    删除
                  </el-button>
                </div>
              </div>

              <!-- 批次展开正文 -->
              <div v-show="isExpanded(batch.id)" class="batch-card__body">
                <!-- 1. 采购与供应 -->
                <div class="sub-title">采购与供应</div>
                <el-descriptions :column="2" border size="small">
                  <el-descriptions-item label="供应商名称">
                    {{ text(batch.supplier) }}
                  </el-descriptions-item>
                  <el-descriptions-item label="起订量 MOQ">
                    <span class="num">{{
                      batch.moq == null ? "--" : `${batch.moq} 件`
                    }}</span>
                  </el-descriptions-item>
                  <el-descriptions-item label="采购单价">
                    <span class="num">￥{{ text(batch.purchase_price) }}</span>
                  </el-descriptions-item>
                  <el-descriptions-item label="包材 / 贴标">
                    <span class="num">￥{{ text(batch.package_cost) }}</span>
                  </el-descriptions-item>
                  <el-descriptions-item label="平均国内运费">
                    <span class="num"
                      >￥{{ text(batch.avg_domestic_shipping) }}</span
                    >
                  </el-descriptions-item>
                  <el-descriptions-item label="采购合计（裸价+包材+运费）">
                    <span class="strong num">{{
                      money(calcPurchaseTotal(batch))
                    }}</span>
                  </el-descriptions-item>
                  <el-descriptions-item label="杂费 (成本) 合计">
                    <span class="strong num">{{
                      money(batch.misc_cost_total)
                    }}</span>
                  </el-descriptions-item>
                  <el-descriptions-item label="杂费 (成本) 明细">
                    <div
                      v-if="getMiscItems(batch).length > 0"
                      class="misc-tag-list"
                    >
                      <el-tag
                        v-for="(item, idx) in getMiscItems(batch)"
                        :key="idx"
                        size="small"
                        effect="plain"
                        type="info"
                        class="misc-tag-item"
                      >
                        {{ item.name }}：￥{{ Number(item.amount || 0).toFixed(2) }}
                      </el-tag>
                    </div>
                    <span v-else>--</span>
                  </el-descriptions-item>
                  <el-descriptions-item label="关税费">
                    <span class="num">
                      {{
                        batch.tariff_fee == null
                          ? "--"
                          : `￥${batch.tariff_fee}/件`
                      }}
                    </span>
                  </el-descriptions-item>
                  <el-descriptions-item label="1688 采购链接">
                    <a
                      v-if="batch.source_url"
                      :href="batch.source_url"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="link"
                    >
                      {{ batch.source_url }}
                    </a>
                    <span v-else>--</span>
                  </el-descriptions-item>
                </el-descriptions>

                <!-- 2. 包装重量与尺寸 -->
                <div class="sub-title mt-4">包装重量与尺寸（利润测算口径）</div>
                <el-descriptions :column="3" border size="small">
                  <el-descriptions-item label="含包装实重">
                    <span class="num">{{ unit(batch.packaged_weight_g, "g") }}</span>
                  </el-descriptions-item>
                  <el-descriptions-item label="包装尺寸（长×宽×高）">
                    <span class="num">{{ formatPackageDim(batch) }}</span>
                  </el-descriptions-item>
                  <el-descriptions-item label="FBA 尺寸分段">
                    <el-tag
                      v-if="sizeTierMap[batch.size_tier_code]"
                      :type="sizeTierMap[batch.size_tier_code].tag"
                      size="small"
                      effect="light"
                    >
                      {{ sizeTierMap[batch.size_tier_code].name }}
                    </el-tag>
                    <span v-else>--</span>
                  </el-descriptions-item>
                </el-descriptions>

                <!-- 3. 头程物流与送达 -->
                <div class="sub-title mt-4">头程物流与配送状态</div>
                <el-descriptions :column="2" border size="small">
                  <el-descriptions-item label="头程方式">
                    {{
                      firstLegMethodMap[batch.first_leg_method_code]?.name ||
                      "--"
                    }}
                  </el-descriptions-item>
                  <el-descriptions-item label="配送方式">
                    {{
                      shippingMethodMap[batch.shipping_method]?.name ||
                      "自己选择承运人"
                    }}
                  </el-descriptions-item>
                  <el-descriptions-item label="物流商">
                    {{ text(batch.logistics_provider) }}
                  </el-descriptions-item>
                  <el-descriptions-item label="本批发货总数量">
                    <span class="num">{{
                      batch.total_units == null ? "--" : `${batch.total_units} 件`
                    }}</span>
                  </el-descriptions-item>
                  <el-descriptions-item
                    v-if="isAmazonSend(batch.shipping_method)"
                    label="配送总费用（$）"
                  >
                    <span class="num">
                      {{
                        batch.shipping_total_fee_usd == null
                          ? "--"
                          : `$${batch.shipping_total_fee_usd}`
                      }}
                    </span>
                  </el-descriptions-item>
                  <template v-else>
                    <el-descriptions-item label="头程运费单价">
                      <span class="num">
                        {{
                          batch.first_leg_unit_price == null
                            ? "--"
                            : `￥${batch.first_leg_unit_price}/kg`
                        }}
                      </span>
                    </el-descriptions-item>
                    <el-descriptions-item label="配送总费用（￥）">
                      <span class="num">
                        {{
                          batch.shipping_total_fee_cny == null
                            ? "--"
                            : `￥${batch.shipping_total_fee_cny}`
                        }}
                      </span>
                    </el-descriptions-item>
                  </template>
                  <el-descriptions-item label="预计送达时间段">
                    <span class="num">{{ formatDeliveryRange(batch) }}</span>
                  </el-descriptions-item>
                  <el-descriptions-item label="配送状态与操作" :span="2">
                    <div class="delivery-row">
                      <el-tag
                        :type="getDeliveryStatus(batch).tag"
                        size="small"
                        effect="light"
                      >
                        {{ getDeliveryStatus(batch).name }}
                      </el-tag>
                      <span
                        v-if="getDeliveryDaysText(batch)"
                        class="delivery-row__days num"
                      >
                        {{ getDeliveryDaysText(batch) }}
                      </span>
                      <span
                        v-if="batch.actual_delivery_time"
                        class="delivery-row__time num"
                      >
                        实际送达 {{ formatDateTime(batch.actual_delivery_time) }}
                      </span>

                      <template v-if="batch.linked_shipment_count > 0">
                        <el-tag size="small" type="info" effect="plain">
                          已关联货件，状态随货件自动同步
                        </el-tag>
                      </template>
                      <template v-else>
                        <el-button
                          v-if="
                            !isDelivered(batch) && batch.expected_delivery_date
                          "
                          size="small"
                          type="success"
                          plain
                          :loading="deliveryBusyId === batch.id"
                          @click="handleConfirmBatchDelivery(batch)"
                        >
                          确认送达
                        </el-button>
                        <el-button
                          v-if="isDelivered(batch)"
                          size="small"
                          type="warning"
                          plain
                          :loading="deliveryBusyId === batch.id"
                          @click="handleCancelBatchDelivery(batch)"
                        >
                          撤销确认
                        </el-button>
                      </template>
                    </div>
                  </el-descriptions-item>
                </el-descriptions>

                <!-- 4. 销售信息 -->
                <div class="sub-title mt-4">销售信息</div>
                <el-descriptions :column="2" border size="small">
                  <el-descriptions-item label="定价销售价">
                    <span class="strong num">
                      {{
                        batch.list_price_usd == null
                          ? "--"
                          : `$${batch.list_price_usd}`
                      }}
                    </span>
                  </el-descriptions-item>
                  <el-descriptions-item label="竞品售价">
                    <span class="num">
                      {{
                        batch.competitor_price_usd == null
                          ? "--"
                          : `$${batch.competitor_price_usd}`
                      }}
                    </span>
                  </el-descriptions-item>
                  <el-descriptions-item label="预估月销量">
                    <span class="num">{{
                      batch.monthly_sales_est == null
                        ? "--"
                        : `${batch.monthly_sales_est} 件`
                    }}</span>
                  </el-descriptions-item>
                  <el-descriptions-item label="本批备货量">
                    <span class="num">{{
                      batch.first_batch_qty == null
                        ? "--"
                        : `${batch.first_batch_qty} 件`
                    }}</span>
                  </el-descriptions-item>
                </el-descriptions>

                <!-- 5. 该批次 FBA 费用速览 -->
                <div class="sub-title mt-4">
                  该批次 FBA 费用速览
                  <span v-if="batch.fba_fee?.calc_at" class="sub-title__note num">
                    最近测算 {{ formatDateTime(batch.fba_fee.calc_at) }}
                  </span>
                </div>
                <el-descriptions
                  v-if="batch.fba_fee"
                  :column="3"
                  border
                  size="small"
                >
                  <el-descriptions-item label="入库配置费">
                    <span class="num">{{
                      usd(batch.fba_fee.inbound_config_fee_usd)
                    }}</span>
                  </el-descriptions-item>
                  <el-descriptions-item label="月度仓储费">
                    <span class="num">{{
                      usd(batch.fba_fee.monthly_storage_usd)
                    }}</span>
                  </el-descriptions-item>
                  <el-descriptions-item label="尾程配送费">
                    <span class="num">{{ usd(batch.fba_fee.fba_fee_usd) }}</span>
                  </el-descriptions-item>
                  <el-descriptions-item label="合仓费">
                    <span class="num">{{
                      usd(batch.fba_fee.storage_fee_usd)
                    }}</span>
                  </el-descriptions-item>
                  <el-descriptions-item label="佣金">
                    <span class="num">{{
                      usd(batch.fba_fee.commission_usd)
                    }}</span>
                  </el-descriptions-item>
                  <el-descriptions-item label="FBA 总费用">
                    <span class="strong num">{{
                      batch.fba_fee.fba_total_cny == null
                        ? "--"
                        : money(batch.fba_fee.fba_total_cny)
                    }}</span>
                  </el-descriptions-item>
                </el-descriptions>
                <div v-else class="empty-inline-tip">
                  尚未计算该批次的 FBA 费用，可点击上方「测算利润」生成。
                </div>

                <!-- 6. 关联货件动态 -->
                <div class="sub-title mt-4">关联货件动态</div>
                <div
                  v-if="batch.shipments && batch.shipments.length > 0"
                  class="shipment-card-list"
                >
                  <div
                    v-for="s in batch.shipments"
                    :key="s.shipment_id"
                    class="shipment-mini-card"
                    @click="goToShipment(s)"
                  >
                    <div class="shipment-mini-card__top">
                      <span class="shipment-mini-card__code num">
                        {{ s.shipment_code }}
                      </span>
                      <span v-if="s.shipment_name" class="shipment-mini-card__name">
                        {{ s.shipment_name }}
                      </span>
                      <el-tag size="small" effect="light">
                        {{ shipmentStatusLabel(s.shipment_status) }}
                      </el-tag>
                      <span v-if="s.destination_fc" class="shipment-mini-card__fc num">
                        仓：{{ s.destination_fc }}
                      </span>
                      <span class="shipment-mini-card__qty num">
                        发货 {{ s.quantity_shipped ?? 0 }} / 接收
                        {{ s.quantity_received ?? 0 }}
                      </span>
                    </div>
                    <div class="shipment-mini-card__event" v-if="s.latest_event_desc">
                      <span class="num">{{ s.latest_event_time || "" }}</span>
                      <span>{{ s.latest_event_desc }}</span>
                    </div>
                  </div>
                </div>
                <div v-else class="empty-inline-tip">
                  暂未关联亚马逊货件，可在「物流管理 → 货件动态」中关联本批次。
                </div>

                <!-- 7. 批次备注与记录时间 -->
                <div class="sub-title mt-4">批次备注与记录时间</div>
                <el-descriptions :column="2" border size="small">
                  <el-descriptions-item label="批次备注" :span="2">
                    <span class="remark-text">{{ text(batch.remark) }}</span>
                  </el-descriptions-item>
                  <el-descriptions-item label="创建时间">
                    <span class="num">{{ formatDateTime(batch.created_time) }}</span>
                  </el-descriptions-item>
                  <el-descriptions-item label="更新时间">
                    <span class="num">{{ formatDateTime(batch.updated_time) }}</span>
                  </el-descriptions-item>
                </el-descriptions>
              </div>
            </div>
          </div>
        </section>
      </template>
    </div>

    <!-- 编辑产品基础信息弹窗（与批次编辑弹窗统一交互模式） -->
    <ProductBaseDialog
      v-model="baseDialogVisible"
      :product-data="detail"
      @saved="handleBaseSaved"
    />

    <!-- 新增补货 / 编辑批次弹窗 -->
    <ProductBatchDialog
      v-model="batchDialogVisible"
      :mode="batchDialogMode"
      :product-id="detail.id"
      :product-sku="detail.product_sku"
      :initial-data="batchDialogInitialData"
      :lock-delivery="batchDialogLockDelivery"
      @saved="handleBatchSaved"
    />
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from "vue";
import { useRoute } from "vue-router";
import { ElMessage, ElMessageBox } from "element-plus";
import { ArrowRight } from "@element-plus/icons-vue";
import { useCommon } from "@/hooks/useCommon.js";
import {
  getProductDetail,
  deleteProductBatch,
  confirmBatchDelivery,
  cancelBatchDelivery,
} from "@/api/product.js";
import { getProductProfitCount } from "@/api/profit.js";
import ProductThumb from "../components/product-thumb.vue";
import ProductBaseDialog from "../components/product-base-dialog.vue";
import ProductBatchDialog from "../components/product-batch-dialog.vue";
import {
  productStatusMap,
  firstLegMethodMap,
  shippingMethodMap,
  sizeTierMap,
  isAmazonSend,
  getCategoryName,
  loadCategoryOptions,
  isDelivered,
  getDeliveryStatus,
  getDeliveryDaysText,
} from "../options.js";

const route = useRoute();
const { toPage, getRouteParams } = useCommon();

const loading = ref(false);
const detail = ref({});
// 编辑产品基础信息弹窗
const baseDialogVisible = ref(false);

const expandedIds = ref(new Set());
const deliveryBusyId = ref(null);
const profitCountInfo = ref({ calc_count: 0 });

// 补货 / 编辑批次弹窗
const batchDialogVisible = ref(false);
const batchDialogMode = ref("create");
const batchDialogInitialData = ref(null);
const batchDialogLockDelivery = ref(false);

const batches = computed(() =>
  Array.isArray(detail.value?.batches) ? detail.value.batches : []
);

const isAllExpanded = computed(
  () =>
    batches.value.length > 0 &&
    batches.value.every(b => expandedIds.value.has(b.id))
);

const isExpanded = id => expandedIds.value.has(id);

const toggleBatch = id => {
  const next = new Set(expandedIds.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  expandedIds.value = next;
};

const toggleExpandAll = () => {
  if (isAllExpanded.value) {
    // 仅保留第 1 批展开
    const first = batches.value[0];
    expandedIds.value = first ? new Set([first.id]) : new Set();
  } else {
    expandedIds.value = new Set(batches.value.map(b => b.id));
  }
};

const resolveProductId = () => {
  const params = getRouteParams() || {};
  return params.id ?? route.query.id;
};

const loadDetail = async (preserveExpand = false) => {
  const id = resolveProductId();
  if (!id) return;
  loading.value = true;
  try {
    const res = await getProductDetail(id);
    detail.value = res || {};
    const list = Array.isArray(detail.value.batches) ? detail.value.batches : [];
    if (!preserveExpand) {
      // 规则：默认仅展开首批（第 1 批），第 2 批起默认收起
      expandedIds.value = list.length > 0 ? new Set([list[0].id]) : new Set();
    }
    loadProfitCount(id);
    // 若列表页点「修改」带了 edit: true，首次加载直接进基础信息编辑态
    const params = getRouteParams() || {};
    if (!preserveExpand && params.edit) {
      handleEditBase();
    }
  } catch (err) {
    ElMessage.error(err?.message || "加载产品详情失败");
  } finally {
    loading.value = false;
  }
};

const loadProfitCount = async id => {
  try {
    const res = await getProductProfitCount(id);
    profitCountInfo.value = res || { calc_count: 0 };
  } catch {
    profitCountInfo.value = { calc_count: 0 };
  }
};

onMounted(() => {
  loadCategoryOptions();
  loadDetail(false);
});

/* ---------------- 产品基础信息编辑（独立弹窗） ---------------- */

const handleEditBase = () => {
  if (!detail.value?.id) return;
  baseDialogVisible.value = true;
};

const handleBaseSaved = async () => {
  await loadDetail(true);
};

/* ---------------- 批次新增 / 编辑 / 删除 ---------------- */

const openCreateBatch = () => {
  batchDialogMode.value = "create";
  // 自动带入最新一批作为预填参考
  const latest =
    batches.value.length > 0 ? batches.value[batches.value.length - 1] : null;
  batchDialogInitialData.value = latest;
  batchDialogLockDelivery.value = false;
  batchDialogVisible.value = true;
};

const openEditBatch = batch => {
  batchDialogMode.value = "edit";
  batchDialogInitialData.value = batch;
  batchDialogLockDelivery.value = (batch.linked_shipment_count || 0) > 0;
  batchDialogVisible.value = true;
};

const handleBatchSaved = async () => {
  await loadDetail(true);
  // 若是新增补货，自动把新生成的最后一批也展开方便确认
  if (batchDialogMode.value === "create" && batches.value.length > 0) {
    const newest = batches.value[batches.value.length - 1];
    const next = new Set(expandedIds.value);
    next.add(newest.id);
    expandedIds.value = next;
  }
};

const handleDeleteBatch = async batch => {
  if (batches.value.length <= 1) {
    ElMessage.warning("产品至少需保留 1 个批次，如需清理请直接删除该产品");
    return;
  }
  const linkedTip =
    batch.linked_shipment_count > 0
      ? `该批次已关联 ${batch.linked_shipment_count} 票货件，删除后将解除关联。`
      : "";
  try {
    await ElMessageBox.confirm(
      `确定删除第 ${batch.batch_seq} 批（${batch.batch_no}）吗？${linkedTip}删除后该批次对应的 FBA 费用记录将一并清理，操作不可撤销。`,
      "确认删除批次",
      {
        type: "warning",
        confirmButtonText: "确认删除",
        cancelButtonText: "取消",
      }
    );
  } catch {
    return;
  }

  try {
    await deleteProductBatch(batch.id);
    ElMessage.success(`已删除批次 ${batch.batch_no}`);
    const next = new Set(expandedIds.value);
    next.delete(batch.id);
    expandedIds.value = next;
    await loadDetail(true);
  } catch (err) {
    ElMessage.error(err?.message || "删除批次失败");
  }
};

/* ---------------- 批次确认送达 / 撤销确认 ---------------- */

const handleConfirmBatchDelivery = async batch => {
  try {
    await ElMessageBox.confirm(
      `确认第 ${batch.batch_seq} 批（${batch.batch_no}）已实际送达？系统将按当前北京时间记录实际送达时间并计算准时/提前/晚送达状态。`,
      "确认送达",
      { type: "info", confirmButtonText: "确认送达", cancelButtonText: "取消" }
    );
  } catch {
    return;
  }
  deliveryBusyId.value = batch.id;
  try {
    await confirmBatchDelivery(batch.id);
    ElMessage.success("已确认送达");
    await loadDetail(true);
  } catch (err) {
    ElMessage.error(err?.message || "确认送达失败");
  } finally {
    deliveryBusyId.value = null;
  }
};

const handleCancelBatchDelivery = async batch => {
  try {
    await ElMessageBox.confirm(
      `确定撤销第 ${batch.batch_seq} 批（${batch.batch_no}）的送达确认吗？撤销后状态退回配送中，预计送达时间恢复可编辑。`,
      "撤销确认送达",
      { type: "warning", confirmButtonText: "确认撤销", cancelButtonText: "取消" }
    );
  } catch {
    return;
  }
  deliveryBusyId.value = batch.id;
  try {
    await cancelBatchDelivery(batch.id);
    ElMessage.success("已撤销送达确认");
    await loadDetail(true);
  } catch (err) {
    ElMessage.error(err?.message || "撤销失败");
  } finally {
    deliveryBusyId.value = null;
  }
};

/* ---------------- 页面跳转 ---------------- */

const handleBatchProfit = batch => {
  toPage("ToolsProfitCalculator", {
    productId: detail.value.id,
    batchId: batch.id,
    productName: `${detail.value.product_sku} ${detail.value.name_cn || ""}`.trim(),
  });
};

const handleProfitRecords = () => {
  toPage("ProfitRecords", {
    productId: detail.value.id,
    productSku: detail.value.product_sku,
  });
};

const goToShipment = s => {
  toPage("ShipmentList", { keyword: s.shipment_code });
};

const handleBack = () => {
  toPage("ProductList");
};

/* ---------------- 格式化工具 ---------------- */

const text = v => (v === null || v === undefined || v === "" ? "--" : String(v));
const formatDateTime = v => {
  if (v === null || v === undefined || v === "") return "--";
  // 去掉后端 LocalDateTime ISO 字符串中的 T 与小数毫秒，统一展示 YYYY-MM-DD HH:mm:ss
  return String(v).replace("T", " ").replace(/\.\d+$/, "");
};
const unit = (v, u) => (v === null || v === undefined || v === "" ? "--" : `${v} ${u}`);
const money = v => {
  const n = Number(v);
  return Number.isFinite(n) ? `￥${n.toFixed(2)}` : "--";
};
const usd = v => {
  const n = Number(v);
  return Number.isFinite(n) ? `$${n.toFixed(2)}` : "--";
};
const calcPurchaseTotal = b =>
  Number(b.purchase_price || 0) +
  Number(b.package_cost || 0) +
  Number(b.avg_domestic_shipping || 0);
const getMiscItems = b => (Array.isArray(b.misc_cost_items) ? b.misc_cost_items : []);
const formatProductDim = d => {
  if (d.product_length_cm == null && d.product_width_cm == null && d.product_height_cm == null) {
    return "--";
  }
  return `${d.product_length_cm ?? "--"} × ${d.product_width_cm ?? "--"} × ${d.product_height_cm ?? "--"} cm`;
};
const formatPackageDim = b => {
  if (b.length_cm == null && b.width_cm == null && b.height_cm == null) return "--";
  return `${b.length_cm ?? "--"} × ${b.width_cm ?? "--"} × ${b.height_cm ?? "--"} cm`;
};
const formatDeliveryRange = b => {
  if (!b.expected_delivery_date) return "--";
  if (!b.expected_delivery_end_date || b.expected_delivery_end_date === b.expected_delivery_date) {
    return b.expected_delivery_date;
  }
  return `${b.expected_delivery_date} ~ ${b.expected_delivery_end_date}`;
};
const SHIPMENT_STATUS_TEXT = {
  PENDING: "待发货",
  IN_TRANSIT: "运输中",
  CUSTOMS: "清关中",
  DELIVERED: "已签收",
  CLOSED: "已入仓归档",
  EXCEPTION: "异常",
};
const shipmentStatusLabel = s => SHIPMENT_STATUS_TEXT[s] || s || "--";
</script>

<style scoped lang="scss">
.product-detail {
  min-height: 100%;
  background-color: var(--cy-card-surface, var(--el-bg-color));

  /* 顶部吸顶操作栏：滚动时始终固定在卡片内容区顶部 */
  .detail-sticky-header {
    position: sticky;
    top: -16px;
    z-index: 20;
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 12px;
    margin: -16px -16px 20px;
    padding: 14px 20px;
    background-color: var(--cy-card-surface, var(--el-bg-color));
    border-bottom: 1px solid var(--el-border-color-lighter);

    &__left {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }

    &__actions {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
  }

  .card-title {
    font-size: var(--cy-text-h1, 20px);
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  .card-sub {
    font-size: var(--cy-text-sub, 13px);
    color: var(--el-text-color-secondary);
  }

  .detail-body {
    display: flex;
    flex-direction: column;
    gap: 20px;
  }

  .detail-section {
    border-radius: 12px;
    background-color: var(--el-fill-color-light);
    padding: 20px;
  }

  .section-head {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 16px;

    &--between {
      justify-content: space-between;
      flex-wrap: wrap;
    }

    &__left {
      display: flex;
      align-items: baseline;
      gap: 10px;
      flex-wrap: wrap;
    }

    &__right {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    &__index {
      font-size: 13px;
      font-weight: 700;
      color: var(--el-color-primary);
      font-variant-numeric: tabular-nums;
    }

    &__title {
      margin: 0;
      font-size: 15px;
      font-weight: 600;
      color: var(--el-text-color-primary);
    }

    &__sub {
      font-size: 12px;
      color: var(--el-text-color-secondary);
    }
  }

  .batch-list {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .batch-card {
    border-radius: 12px;
    border: 1px solid var(--el-border-color-lighter);
    background-color: var(--el-bg-color);
    overflow: hidden;

    &__header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 12px;
      padding: 14px 16px;
      cursor: pointer;
      user-select: none;
      transition: background-color 0.15s ease;

      &:hover {
        background-color: var(--el-fill-color-lighter);
      }
    }

    &__title-group {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
    }

    &__arrow {
      font-size: 14px;
      color: var(--el-text-color-secondary);
      transition: transform 0.2s ease;

      &.is-open {
        transform: rotate(90deg);
        color: var(--el-color-primary);
      }
    }

    &__no {
      font-weight: 600;
      font-size: 14px;
      color: var(--el-text-color-primary);
    }

    &__meta {
      font-size: 13px;
      color: var(--el-text-color-secondary);
    }

    &__actions {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }

    &__body {
      padding: 16px;
      border-top: 1px solid var(--el-border-color-lighter);
    }
  }

  .sub-title {
    font-size: 13px;
    font-weight: 600;
    color: var(--el-text-color-primary);
    margin-bottom: 10px;
    display: flex;
    align-items: center;
    gap: 10px;

    &__note {
      font-weight: 400;
      font-size: 12px;
      color: var(--el-text-color-secondary);
    }
  }

  .mt-4 {
    margin-top: 16px;
  }

  .num {
    font-variant-numeric: tabular-nums;
  }

  .strong {
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  .link {
    color: var(--el-color-primary);
    word-break: break-all;
    text-decoration: none;

    &:hover {
      text-decoration: underline;
    }
  }

  .pl-status {
    display: inline-flex;
    align-items: center;
    gap: 6px;

    &__dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
    }
  }

  .misc-tag-list {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .delivery-row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px;

    &__days {
      font-size: 13px;
      color: var(--el-text-color-regular);
    }

    &__time {
      font-size: 12px;
      color: var(--el-text-color-secondary);
    }
  }

  .shipment-card-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .shipment-mini-card {
    padding: 10px 14px;
    border-radius: 8px;
    border: 1px solid var(--el-border-color-lighter);
    background-color: var(--el-fill-color-lighter);
    cursor: pointer;
    transition: border-color 0.15s ease;

    &:hover {
      border-color: var(--el-color-primary);
    }

    &__top {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
      font-size: 13px;
    }

    &__code {
      font-weight: 600;
      color: var(--el-color-primary);
    }

    &__name {
      color: var(--el-text-color-primary);
    }

    &__fc,
    &__qty {
      font-size: 12px;
      color: var(--el-text-color-secondary);
    }

    &__event {
      margin-top: 6px;
      display: flex;
      gap: 8px;
      font-size: 12px;
      color: var(--el-text-color-secondary);
    }
  }

  .empty-inline-tip {
    font-size: 13px;
    color: var(--el-text-color-secondary);
    padding: 8px 12px;
    border-radius: 8px;
    background-color: var(--el-fill-color-lighter);
  }

  .remark-text {
    white-space: pre-wrap;
    line-height: 1.6;
  }
}

@media (prefers-reduced-motion: reduce) {
  .product-detail .batch-card__arrow,
  .product-detail .batch-card__header,
  .product-detail .shipment-mini-card {
    transition: none;
  }
}
</style>
