/**
 * 布局组合式函数
 * 提供布局配置、主题色、菜单等功能
 */
import { computed } from "vue";
import { storeToRefs } from "pinia";
import { useDark } from "@vueuse/core";
import { debounce } from "lodash-es";
// TinyColor 移除：主题色选择器已删，不再需要运行时计算 9 档色阶写进 html。
import { useLayoutStore } from "@/stores/layout.js";
import { useUserStore } from "@/stores/user.js";
import { addClass, removeClass, arr2tree } from "@/utils/index.js";
import { menuKey } from "@/router/menuConfig.js";

// 内容区 Loading 配置
const contentAreaLoadingText = "加载中...";
const contentAreaLoadingSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><path fill="var(--el-color-primary)" d="M512 64a32 32 0 0 1 32 32v192a32 32 0 0 1-64 0V96a32 32 0 0 1 32-32m0 640a32 32 0 0 1 32 32v192a32 32 0 1 1-64 0V736a32 32 0 0 1 32-32m448-192a32 32 0 0 1-32 32H736a32 32 0 1 1 0-64h192a32 32 0 0 1 32 32m-640 0a32 32 0 0 1-32 32H96a32 32 0 0 1 0-64h192a32 32 0 0 1 32 32M195.2 195.2a32 32 0 0 1 45.248 0L376.32 331.008a32 32 0 0 1-45.248 45.248L195.2 240.448a32 32 0 0 1 0-45.248zm452.544 452.544a32 32 0 0 1 45.248 0L828.8 783.552a32 32 0 0 1-45.248 45.248L647.744 692.992a32 32 0 0 1 0-45.248zM828.8 195.264a32 32 0 0 1 0 45.184L692.992 376.32a32 32 0 0 1-45.248-45.248l135.808-135.808a32 32 0 0 1 45.248 0m-452.544 452.48a32 32 0 0 1 0 45.248L240.448 828.8a32 32 0 0 1-45.248-45.248l135.808-135.808a32 32 0 0 1 45.248 0z"></path></svg>`;

export function useLayout() {
  const layoutStore = useLayoutStore();
  const userStore = useUserStore();
  // 亮/暗双主题：主题只有这两套，正文色由 Element dark mode 的
  // --el-text-color-* 自动翻转（亮底深字 / 暗底浅字），无需任何额外逻辑。
  // 用 initialValue 而不是写死：useDark 用 localStorage 记忆用户选择，
  // initialValue 只在「从未选过」时生效——新用户进来是浅色，老用户的偏好保留。
  // ⚠️ 本地已存过 dark 的浏览器不会自动变浅，需手动切一次或清 vueuse-color-scheme。
  const isDark = useDark({ disableTransition: false, initialValue: "light" });

  const {
    headerMenuActiveIdx,
    layoutType,
    menuFold,
    isGray,
    isZh,
    isTransparent,
    isNoBreadcrumb,
    isNavigating,
    wrapperType,
    menuFilterDialogVisible,
  } = storeToRefs(layoutStore);

  /**
   * 获取菜单（仅菜单类型）
   */
  const getMenu = () => {
    return arr2tree(
      userStore.menuArr.filter(i => i[menuKey.menuType] == menuKey.menuValue),
      { id: menuKey.id, parentId: menuKey.parentId, children: menuKey.children },
    );
  };

  /**
   * 获取全部菜单
   */
  const getAllMenu = () => {
    return arr2tree(userStore.menuArr, {
      id: menuKey.id,
      parentId: menuKey.parentId,
      children: menuKey.children,
    });
  };

  /**
   * Header 工具区 hover 背景色
   */
  const headerToolHoverClasses = computed(() => {
    const hoverClasses = {
      LayoutHeadMenu: "hover:bg-[#405270]",
      LayoutMix: "hover:bg-[#405270]",
      default: "hover:bg-[var(--el-fill-color)]",
    };
    return hoverClasses[layoutType.value] ?? hoverClasses.default;
  });

  /**
   * 内容区额外 class（根据 wrapperType）
   * - flowPage: 流体布局，适用于大篇幅页面（如分析页）
   * - fullPage: 固定全屏，适用于简单 IO 页面（如添加、编辑）
   * - 默认: 延展全屏，适用于大多数页面（如列表页）
   */
  const wrapExtraClass = computed(() => {
    const classMap = {
      flowPage: "h-auto",
      fullPage: "h-full",
    };
    return classMap[wrapperType.value] || "min-h-full";
  });

  /**
   * 切换全站置灰
   */
  const toggleGray = () => {
    const el = document.documentElement;
    isGray.value ? addClass(el, "gray") : removeClass(el, "gray");
  };

  /**
   * 切换侧边栏折叠/展开
   */
  const toggleMenuFold = debounce(() => {
    layoutStore.$patch(state => {
      state.menuFold = !menuFold.value;
    });
  }, 150);

  // ⚠️ 已移除 calcThemeColor / setElementUIThemeColor：
  // 主题色选择器删掉后，全局主色固定为 element-theme.scss 里的 Element 原生蓝，
  // 不再有运行时写 html 内联变量覆盖一切的逻辑。亮/暗切换只翻 --el-text-color-*。

  return {
    // Store
    layoutStore,
    menuKey,
    // 状态
    isDark,
    layoutType,
    menuFold,
    isGray,
    isZh,
    isTransparent,
    isNoBreadcrumb,
    isNavigating,
    menuFilterDialogVisible,
    headerMenuActiveIdx,
    // 计算属性
    wrapExtraClass,
    headerToolHoverClasses,
    // 方法
    getMenu,
    getAllMenu,
    toggleGray,
    toggleMenuFold,
    // Loading 配置
    contentAreaLoadingText,
    contentAreaLoadingSvg,
  };
}
