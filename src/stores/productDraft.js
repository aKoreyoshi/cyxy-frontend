/**
 * 「录入产品信息」页的草稿箱。
 *
 * 背景：main.vue 的 <router-view> 没有 keep-alive，切到别的菜单会销毁当前组件；
 * 刷新浏览器则会重建整个 Vue 应用。原来 form 是 form/index.vue 里的局部 ref，
 * 组件一销毁数据就没了，回来又造一份空表单 —— 用户填了半页全白费。
 * 把 form 挪到 Pinia（生命周期跟着整个应用）并配 persist 落 localStorage 后，
 * 切页面、刷新都能接着上次继续填。
 *
 * 什么时候该清空（用户 2026-11-22 明确的三条边界）：
 *   1. 用户自己点「重置」→ form/index.vue 的 handleReset 把 form 写回默认空表单；
 *   2. 提交成功 → 复用 handleReset，草稿同步变空，下次进来是空白；
 *   3. 下次登录 → utils/common.js 的 removeAllLoginInfo()（退出登录 / 401 被动登出）
 *      和 views/login.vue 登录成功分支都会清一次，保证换个账号或重新登录后
 *      不会看到上一个人 / 上一次会话留下的半页数据。
 *   除此之外（切换菜单、刷新页面）一律保留。
 *
 * ⚠️ 只服务「新增录入页」：详情页编辑态的 form 来自后端 getProductDetail()，
 *    绝不能读草稿，所以 detail/index.vue 不 import 本 store。
 */
import { defineStore } from "pinia";

// localStorage 键名。退出登录时 utils/common.js 要按同一个键删除，
// 单独导出成常量，避免两边各写一份字符串、以后改了 key 漏改一处。
export const PRODUCT_DRAFT_KEY = "productFormDraft";

export const useProductDraftStore = defineStore("productFormDraft", {
  state: () => ({
    // null 是「还没有草稿」的哨兵。默认表单故意不放进 store：
    // createDefaultForm() 只留 form/index.vue 一处定义，以后加字段不用改两遍。
    // 页面进入时调 initForm() 把「默认值 + 草稿值」合并好再写进来。
    form: null,
  }),
  actions: {
    /**
     * 页面进入时写入表单。传进来的 defaults 已经是「默认表单 + 旧草稿」合并结果，
     * 这样以后 createDefaultForm() 新增了字段，老草稿里缺的也能补上默认值，
     * 不会让模板读到 undefined。
     */
    initForm(defaults) {
      this.form = defaults;
    },
    /** 清空草稿（登录 / 退出登录时调用）。置回哨兵，下次进页面重新用默认表单。 */
    clearDraft() {
      this.form = null;
    },
  },
  persist: {
    key: PRODUCT_DRAFT_KEY,
    // ⚠️ 本项目的 pinia-plugin-persistedstate 是 v4，只认 pick / omit，
    //    老写法 paths 会被静默忽略、变成「整个 state 全存」。这里用 pick 明确列字段。
    // 只落盘表单内容；上传中、类目加载态这类瞬时 UI 状态由各组件自己重建。
    pick: ["form"],
  },
});
