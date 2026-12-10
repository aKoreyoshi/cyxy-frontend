<template>
  <el-tooltip placement="top" :show-after="120" effect="light" popper-class="cy-dlv-popper">
    <template #content>
      <div class="dlv-tip">
        <!-- 上段：预计送达与实际送达（稳定基线） -->
        <div class="dlv-tip__base">
          <template v-if="deliveryRange">
            <div class="dlv-tip__line">
              <span class="dlv-tip__k">预计送达：</span>
              <span class="dlv-tip__v num">{{ deliveryRange }}</span>
            </div>
            <div v-if="row.actual_delivery_time" class="dlv-tip__line">
              <span class="dlv-tip__k">实际送达：</span>
              <span class="dlv-tip__v num">{{ formatDateTime(row.actual_delivery_time) }}</span>
            </div>
          </template>
          <div v-else class="dlv-tip__empty">暂未填写预计送达时间</div>
        </div>

        <!-- 下段：关联货件分票最新物流轨迹（异常置顶，最多展示 3 票） -->
        <template v-if="shipments.length > 0">
          <div class="dlv-tip__divider"></div>
          <div v-if="shipments.length > 1" class="dlv-tip__summary">
            关联货件：共 {{ shipments.length }} 票（{{ summaryText }}）
          </div>
          <div class="dlv-tip__shipments">
            <div
              v-for="s in visibleShipments"
              :key="s.shipment_id"
              class="dlv-tip__ship-item"
              :class="{ 'is-exception': s.has_exception }"
            >
              <div class="dlv-tip__ship-head">
                <span class="dlv-tip__ship-code num">{{ s.shipment_code }}</span>
                <span
                  class="dlv-tip__ship-status"
                  :class="`is-${(s.shipment_status || '').toLowerCase()}`"
                >
                  {{ statusLabel(s.shipment_status) }}
                </span>
                <span class="dlv-tip__ship-qty num">{{ s.quantity_shipped ?? 0 }} 件</span>
              </div>
              <div class="dlv-tip__ship-event">
                <template v-if="s.latest_event_desc">
                  <span v-if="s.latest_event_time" class="dlv-tip__ship-time num">
                    {{ formatShortTime(s.latest_event_time) }}
                  </span>
                  <span class="dlv-tip__ship-desc">{{ s.latest_event_desc }}</span>
                </template>
                <span v-else class="dlv-tip__ship-empty">暂无最新物流轨迹</span>
              </div>
            </div>
          </div>
          <div v-if="shipments.length > 3" class="dlv-tip__more">
            还有 {{ shipments.length - 3 }} 票货件，点击「详情」查看全部
          </div>
        </template>
      </div>
    </template>

    <span class="dlv-trigger">
      <el-tag
        :type="statusInfo.tag"
        size="small"
        effect="light"
      >
        {{ statusInfo.name }}
      </el-tag>
    </span>
  </el-tooltip>
</template>

<script setup>
import { computed } from "vue";
import { getDeliveryStatus, formatDeliveryRange } from "../options.js";

const props = defineProps({
  row: { type: Object, required: true },
});

const statusInfo = computed(() => getDeliveryStatus(props.row));
const deliveryRange = computed(() => formatDeliveryRange(props.row));
const shipments = computed(() =>
  Array.isArray(props.row?.linked_shipments) ? props.row.linked_shipments : []
);
const visibleShipments = computed(() => shipments.value.slice(0, 3));

const STATUS_MAP = {
  PENDING: "待发货",
  IN_TRANSIT: "运输中",
  CUSTOMS: "清关中",
  DELIVERED: "已签收",
  CLOSED: "已入仓",
  EXCEPTION: "异常",
};
const statusLabel = (code) => STATUS_MAP[code] || code || "--";

const summaryText = computed(() => {
  let ex = 0;
  let transit = 0;
  let done = 0;
  for (const s of shipments.value) {
    if (s.has_exception || s.shipment_status === "EXCEPTION") ex++;
    else if (s.shipment_status === "DELIVERED" || s.shipment_status === "CLOSED") done++;
    else transit++;
  }
  const parts = [];
  if (ex > 0) parts.push(`${ex} 异常`);
  if (transit > 0) parts.push(`${transit} 在途`);
  if (done > 0) parts.push(`${done} 已签收`);
  return parts.join(" / ");
});

const formatDateTime = (v) => String(v || "").replace("T", " ").slice(0, 16);
const formatShortTime = (v) => String(v || "").replace("T", " ").slice(5, 16);
</script>

<style scoped lang="scss">
.dlv-trigger {
  display: inline-flex;
  align-items: center;
  cursor: default;
}

.dlv-tip {
  max-width: 320px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-primary);

  &__base {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  &__line {
    display: flex;
    align-items: baseline;
  }

  &__k {
    color: var(--el-text-color-secondary);
    flex-shrink: 0;
  }

  &__v {
    font-weight: 500;
    color: var(--el-text-color-primary);
  }

  &__empty {
    color: var(--el-text-color-secondary);
  }

  &__divider {
    height: 1px;
    background-color: var(--el-border-color-lighter);
    margin: 7px 0;
  }

  &__summary {
    font-size: 11px;
    color: var(--el-text-color-secondary);
    margin-bottom: 6px;
  }

  &__shipments {
    display: flex;
    flex-direction: column;
    gap: 7px;
  }

  &__ship-item {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 5px 8px;
    border-radius: 6px;
    background-color: var(--el-fill-color-light);

    &.is-exception {
      background-color: var(--el-color-danger-light-9);
    }
  }

  &__ship-head {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: nowrap;
  }

  &__ship-code {
    font-weight: 600;
    color: var(--el-color-primary);
  }

  &__ship-status {
    font-size: 11px;
    padding: 0 5px;
    border-radius: 4px;
    background-color: var(--el-color-primary-light-9);
    color: var(--el-color-primary);

    &.is-exception {
      background-color: var(--el-color-danger-light-8);
      color: var(--el-color-danger);
    }

    &.is-delivered,
    &.is-closed {
      background-color: var(--el-color-success-light-9);
      color: var(--el-color-success);
    }
  }

  &__ship-qty {
    margin-left: auto;
    font-size: 11px;
    color: var(--el-text-color-secondary);
  }

  &__ship-event {
    display: flex;
    align-items: baseline;
    gap: 5px;
    font-size: 11px;
    color: var(--el-text-color-regular);
    overflow: hidden;
  }

  &__ship-time {
    color: var(--el-text-color-secondary);
    flex-shrink: 0;
  }

  &__ship-desc {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__ship-empty {
    color: var(--el-text-color-placeholder);
  }

  &__more {
    margin-top: 6px;
    font-size: 11px;
    color: var(--el-color-primary);
    text-align: right;
  }
}

.num {
  font-variant-numeric: tabular-nums;
}
</style>
