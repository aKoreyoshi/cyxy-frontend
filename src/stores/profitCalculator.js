/**
 * 利润测算页的「草稿箱」。
 *
 * 背景：main.vue 的 <router-view> 没有 keep-alive，切到别的菜单会直接销毁当前
 * 组件。原来表单是 index.vue 里的局部 ref，组件一销毁数据就跟着没了，下次进来
 * 又执行一遍 createDefaultForm()，看起来就像「被恢复成默认值」。把用户填过的
 * 内容挪到 Pinia 之后，数据活在整个应用生命周期里，切页面、刷新浏览器都不会丢；
 * 只有点「重置为示例数据 / 清空重算」或退出登录才会清掉。
 *
 * 为什么不给页面套 keep-alive：那要改全局路由出口 main.vue，十几个页面共用它，
 * 还会和标签页、组件复用时的 watch(route.fullPath) 纠缠；存草稿只影响这一个
 * 页面，风险最小，而且能精确控制「哪些字段留、哪些不留」。
 */
import { defineStore } from "pinia";

// localStorage 里的键名。退出登录时 utils/common.js 要按同一个键删除，
// 单独导出成常量，避免两边各写一份字符串、以后改了 key 漏改一处。
export const PROFIT_DRAFT_KEY = "profitCalculator";

export const useProfitCalculatorStore = defineStore("profitCalculator", {
  state: () => ({
    // null 是「还没有草稿」的哨兵。默认表单故意不在 store 里 import calc.js：
    // ① calc.js 连着一整份费率字典，会被一起打进首屏主包；
    // ② createDefaultForm() 只留一处定义，以后调初始示例值不用改两遍。
    // 页面首次进入时调 initForm() 把默认表单写进来。
    form: null,
    planName: "",
    selectedProductId: null,
    // 远程搜索下拉的选项也留着：el-select 靠它把 id 显示成产品名。
    // 否则草稿恢复了「关联产品」但选项没了，框里会显示成一串裸 id。
    productOptions: [],
    // 两个「用户手改过」的标记必须跟着草稿走，否则恢复后系统自动带出
    // 会把用户手填的汇率 / 尾程退货费冲掉（具体拦截见 index.vue）。
    exchangeRateManual: false,
    returnFeeManual: false,
    // 方案名称是否已被用户手动编辑过：未手改时，选关联产品自动填充「产品编号_日期_时间」
    planNameManual: false,
  }),
  actions: {
    /**
     * 页面进入时写入默认表单。
     * 有草稿时页面会先把「默认表单 + 草稿值」合并好再传进来：以后
     * createDefaultForm() 新增了字段，老草稿里缺的字段也能补上默认值，
     * 不会让 calculate() 吃到 undefined 算出 NaN。
     */
    initForm(defaults) {
      this.form = defaults;
    },
  },
  persist: {
    key: PROFIT_DRAFT_KEY,
    // ⚠️ 本项目的 pinia-plugin-persistedstate 是 v4，只认 pick / omit，
    //    老写法 paths 会被静默忽略、变成「整个 state 全存」。其余几个 store
    //    还留着 paths，那是历史写法，这里不动它们；本 store 用 pick 明确列字段。
    // 只落盘用户输入/选择的内容。加载中、提示文字、请求序号都是瞬时 UI 状态，
    // 重新进页面重算一遍即可，存下来反而会显示上一轮的过期提示。
    pick: [
      "form",
      "planName",
      "selectedProductId",
      "productOptions",
      "exchangeRateManual",
      "returnFeeManual",
      "planNameManual",
    ],
  },
});
