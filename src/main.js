import { createApp } from "vue";
import { createPinia } from "pinia";
import piniaPluginPersistedstate from "pinia-plugin-persistedstate";

import App from "./App.vue";
import router from "./router";

// Element Plus
import ElementPlus from "element-plus";
import "element-plus/dist/index.css";
import "element-plus/theme-chalk/dark/css-vars.css";
import * as ElementPlusIconsVue from "@element-plus/icons-vue";

// 样式
import "./styles/element-theme.scss"; // Element Plus 主题定制
// 荧光青柠点睛工具类：只提供 .neon-text / .neon-block / .neon-btn 三个按需类，
// 不定义全局主色、不覆盖任何 Element 组件。哪里要点一抹绿，就在哪里加 class。
import "./styles/accent-theme.scss";
import "./styles/dark.scss"; // 暗黑模式样式
import "./styles/iconfont/iconfont.css"; // Iconfont 图标（直接替换文件夹内容即可更新）
import "./styles/tailwind.css"; // Tailwind CSS
import "./styles/tailwind-reset.scss"; // Tailwind 重置（防止覆盖 Element Plus 样式）
import "@fontsource-variable/inter"; // 本地轻量化 Inter 可变字体（按 unicode-range 仅加载拉丁/数字子集）
import "./styles/common.scss"; // 全局公共样式
import "./styles/page-tokens.scss"; // 全站页面字体、字号阶梯、留白与降噪链接 Token
// 卡片外壳：定义两张卡共用的圆角/间距/背景 token，并把右侧内容区收成第二张卡。
// 放在侧栏皮肤之前，因为侧栏的圆角要读这里定义的 --cy-card-radius。
import "./styles/card-shell.scss";
// 侧栏皮肤：放在最后引入。它要覆盖 element-theme.scss / dark.scss 里对
// Element 菜单的全局规则，顺序靠后才能少写 !important（原因见文件头注释）。
import "./styles/sidebar-card.scss";

// 项目模块
import globalComponents from "@/components/index.js"; // 全局组件
import directives from "./directives"; // 全局指令

// 创建应用
const app = createApp(App);
const pinia = createPinia().use(piniaPluginPersistedstate);

// 注册插件
app.use(pinia);
app.use(router);
app.use(ElementPlus);
app.use(globalComponents);

// 注册 Element Plus Icons
// 使用方式：<el-icon><Xxx /></el-icon> 或 icon="Xxx"
// 注意：:icon="Xxx" 动态绑定方式仍需在组件内单独引入
Object.entries(ElementPlusIconsVue).forEach(([name, component]) => {
  app.component(name, component);
});

// 注册全局指令
Object.entries(directives).forEach(([name, directive]) => {
  app.directive(name, directive);
});

// 挂载应用
app.mount("#app");
