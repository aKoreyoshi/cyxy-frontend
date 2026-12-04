import { defineStore } from "pinia";
import { ElNotification } from "element-plus";
import { getMailUnreadSummary, markAllMailsRead } from "@/api/mail.js";
import { useUserStore } from "@/stores/user.js";
import router from "@/router/index.js";

const POLL_INTERVAL_MS = 60_000;

let pollTimer = null;
let visibilityBound = false;
let visibilityHandler = null;

/**
 * 全局邮件未读状态 Store：
 * 顶栏未读悬浮卡、侧边栏角标、首页 /home 未读卡片、邮件列表页四处共享此单一真源。
 * 轮询采用 60s 轻量查询 + document.visibilityState 切后台自动暂停，对服务器几乎零开销。
 */
export const useMailStore = defineStore("mail", {
  state: () => ({
    unreadCount: 0,
    unreadItems: [],
    lastSyncTime: null,
    accountName: "",
    loading: false,
    initialized: false,
    lastTopUnreadId: null,
  }),

  getters: {
    /** 当前登录用户是否拥有「邮件列表」菜单权限 */
    hasMailPermission() {
      const userStore = useUserStore();
      const list = userStore.menuArr || [];
      return list.some(item => item.url === "/mail/list");
    },
  },

  actions: {
    async fetchUnreadSummary({ silent = true, notifyOnIncrease = false, limit = 100 } = {}) {
      if (!this.hasMailPermission) {
        return;
      }
      if (!silent) {
        this.loading = true;
      }
      try {
        const prevCount = this.unreadCount;
        const prevTopId = this.lastTopUnreadId;
        const data = await getMailUnreadSummary(limit);
        const nextCount = Number(data?.unread_count ?? 0);
        const nextItems = Array.isArray(data?.items) ? data.items : [];
        const nextTopId = nextItems.length > 0 ? nextItems[0].id : null;

        this.unreadCount = nextCount;
        this.unreadItems = nextItems;
        this.lastSyncTime = data?.last_sync_time || null;
        this.accountName = data?.account_name || "";

        // 仅在已完成首次初始化、未读数增加且顶部出现新邮件时弹出轻量通知
        if (
          notifyOnIncrease &&
          this.initialized &&
          nextCount > prevCount &&
          nextTopId &&
          nextTopId !== prevTopId
        ) {
          const newest = nextItems[0];
          ElNotification({
            title: "收到新邮件",
            message: `${newest.from_name || newest.from_address}：${newest.subject || "(无主题)"}`,
            type: "info",
            duration: 5000,
            onClick: () => {
              router.push({ path: "/mail/list", query: { id: String(newest.id) } });
            },
          });
        }

        this.lastTopUnreadId = nextTopId;
        this.initialized = true;
      } catch {
        // 轮询静默容错，不反复打扰用户
      } finally {
        if (!silent) {
          this.loading = false;
        }
      }
    },

    async markAllRead() {
      await markAllMailsRead();
      this.unreadCount = 0;
      this.unreadItems = [];
      this.lastTopUnreadId = null;
    },

    startPolling() {
      if (!this.hasMailPermission) {
        return;
      }
      if (pollTimer) {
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
          if (document.visibilityState === "visible" && this.hasMailPermission) {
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
