import { defineStore } from "pinia";
import { ElNotification } from "element-plus";
import {
  getShipmentNoticeUnreadSummary,
  markShipmentNoticeRead,
  markAllShipmentNoticesRead,
} from "@/api/shipment.js";
import { useUserStore } from "@/stores/user.js";
import router from "@/router/index.js";

const POLL_INTERVAL_MS = 60_000;

let pollTimer = null;
let visibilityBound = false;
let visibilityHandler = null;

/**
 * 全局货件关键提醒未读状态 Store：
 * 与 useMailStore 并行挂载在顶栏统一通知中心（MailNotice.vue），
 * 仅在关键事件/预警（异常、延误、滞留、已签收）时触发未读提醒。
 */
export const useShipmentNoticeStore = defineStore("shipmentNotice", {
  state: () => ({
    unreadCount: 0,
    unreadItems: [],
    loading: false,
    initialized: false,
    lastTopUnreadId: null,
  }),

  getters: {
    hasShipmentPermission() {
      const userStore = useUserStore();
      const list = userStore.menuArr || [];
      return list.some(item => item.url === "/shipment/list");
    },
  },

  actions: {
    async fetchUnreadSummary({ silent = true, notifyOnIncrease = false } = {}) {
      if (!this.hasShipmentPermission) {
        return;
      }
      if (!silent) {
        this.loading = true;
      }
      try {
        const prevCount = this.unreadCount;
        const prevTopId = this.lastTopUnreadId;
        const data = await getShipmentNoticeUnreadSummary();
        const nextCount = Number(data?.unread_count ?? 0);
        const nextItems = Array.isArray(data?.items) ? data.items : [];
        const nextTopId = nextItems.length > 0 ? nextItems[0].id : null;

        this.unreadCount = nextCount;
        this.unreadItems = nextItems;

        if (
          notifyOnIncrease &&
          this.initialized &&
          nextCount > prevCount &&
          nextTopId &&
          nextTopId !== prevTopId
        ) {
          const newest = nextItems[0];
          const isRisk = newest.notice_type === "EXCEPTION" || newest.notice_type === "DELAYED" || newest.notice_type === "STALE";
          ElNotification({
            title: isRisk ? "货件物流预警" : "货件动态更新",
            message: newest.title || newest.content || newest.shipment_code,
            type: isRisk ? "warning" : "success",
            duration: 6000,
            onClick: () => {
              this.markOneRead(newest.id);
              router.push({ path: "/shipment/list", query: { openId: String(newest.shipment_id) } });
            },
          });
        }

        this.lastTopUnreadId = nextTopId;
        this.initialized = true;
      } catch {
        // 轮询静默容错
      } finally {
        if (!silent) {
          this.loading = false;
        }
      }
    },

    async markOneRead(id) {
      if (!id) return;
      try {
        await markShipmentNoticeRead(id);
        this.unreadItems = this.unreadItems.filter(it => it.id !== id);
        this.unreadCount = Math.max(0, this.unreadCount - 1);
      } catch {
        // ignore
      }
    },

    async markAllRead() {
      await markAllShipmentNoticesRead();
      this.unreadCount = 0;
      this.unreadItems = [];
      this.lastTopUnreadId = null;
    },

    startPolling() {
      if (!this.hasShipmentPermission || pollTimer) {
        return;
      }
      this.fetchUnreadSummary({ silent: true, notifyOnIncrease: false });
      pollTimer = window.setInterval(() => {
        if (document.visibilityState === "visible") {
          this.fetchUnreadSummary({ silent: true, notifyOnIncrease: true });
        }
      }, POLL_INTERVAL_MS);

      if (!visibilityBound) {
        visibilityHandler = () => {
          if (document.visibilityState === "visible" && this.hasShipmentPermission) {
            this.fetchUnreadSummary({ silent: true, notifyOnIncrease: true });
          }
        };
        document.addEventListener("visibilitychange", visibilityHandler);
        visibilityBound = true;
      }
    },

    stopPolling() {
      if (pollTimer) {
        window.clearInterval(pollTimer);
        pollTimer = null;
      }
      if (visibilityBound && visibilityHandler) {
        document.removeEventListener("visibilitychange", visibilityHandler);
        visibilityBound = false;
        visibilityHandler = null;
      }
    },

    resetAll() {
      this.stopPolling();
      this.$reset();
    },
  },
});
