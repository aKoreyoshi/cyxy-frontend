<template>
  <!-- 菜单：竖向侧栏按三大视觉分组渲染，并由 @select 接管 View Transitions 过渡 -->
  <el-menu
    class="menu"
    :class="[isDark ? 'dark' : '', mode]"
    :router="mode === 'horizontal'"
    unique-opened
    :mode="mode"
    :collapse="menuFold"
    :collapse-transition="false"
    :default-active="activePath"
    :popper-class="popperClass"
    @select="handleMenuSelect"
  >
    <!-- 竖向侧栏：按「工作台 / 核心业务 / 系统与配置」分组平级渲染，不套外层 div 以保留 el-menu--collapse 直子级规则 -->
    <template v-if="mode === 'vertical'">
      <template v-for="(group, gIdx) in groupedMenu" :key="group.key">
        <li
          class="cy-nav-group-label"
          :class="{ 'is-first': gIdx === 0 }"
          role="presentation"
          aria-hidden="true"
        >
          <span class="cy-nav-group-label__text">{{ group.label }}</span>
        </li>

        <template v-for="menuItem in group.items" :key="menuItem[menuKey.id]">
          <el-sub-menu
            v-if="menuItem[menuKey.children] && menuItem[menuKey.children].length > 0"
            :index="String(menuItem[menuKey.id])"
          >
            <template #title>
              <i
                :class="['iconfont text-base mr-2 menuItem-ew-icon', resolveMenuIcon(menuItem)]"
                v-if="resolveMenuIcon(menuItem)"
              ></i>
              <span>{{ menuItem[menuKey.title] }}</span>
            </template>
            <MenuItem
              :menu="menuItem[menuKey.children]"
              :parent-scope-id="String(menuItem[menuKey.id])"
              :active-path="activePath"
              :enable-pill="!menuFold"
            />
          </el-sub-menu>

          <el-menu-item
            v-else-if="menuItem[menuKey.url]"
            :index="menuItem[menuKey.url]"
          >
            <span
              v-if="!menuFold && activePath === menuItem[menuKey.url]"
              class="cy-nav-pill"
              :style="{ viewTransitionName: `cy-nav-pill-leaf-${menuItem[menuKey.id]}` }"
              aria-hidden="true"
            ></span>
            <i
              :class="['iconfont text-base mr-2 menuItem-ew-icon cy-nav-item-fg', resolveMenuIcon(menuItem)]"
              v-if="resolveMenuIcon(menuItem)"
            ></i>
            <template #title>
              <span class="cy-nav-item-fg">{{ menuItem[menuKey.title] }}</span>
            </template>
          </el-menu-item>
        </template>
      </template>
    </template>

    <!-- 横向顶栏模式：保持原扁平结构 -->
    <template v-else>
      <template v-for="menuItem in menu" :key="menuItem[menuKey.id]">
        <el-sub-menu
          v-if="menuItem[menuKey.children] && menuItem[menuKey.children].length > 0"
          :index="String(menuItem[menuKey.id])"
        >
          <template #title>
            <i
              :class="['iconfont text-base mr-2 menuItem-ew-icon', resolveMenuIcon(menuItem)]"
              v-if="resolveMenuIcon(menuItem)"
            ></i>
            <span>{{ menuItem[menuKey.title] }}</span>
          </template>
          <MenuItem :menu="menuItem[menuKey.children]" />
        </el-sub-menu>

        <el-menu-item
          v-else-if="menuItem[menuKey.url]"
          :index="menuItem[menuKey.url]"
        >
          <i
            :class="['iconfont text-base mr-2 menuItem-ew-icon', resolveMenuIcon(menuItem)]"
            v-if="resolveMenuIcon(menuItem)"
          ></i>
          <template #title>
            <span>{{ menuItem[menuKey.title] }}</span>
          </template>
        </el-menu-item>
      </template>
    </template>
  </el-menu>
</template>

<script setup>
import { computed, nextTick } from "vue";
import { useRoute, useRouter } from "vue-router";
import MenuItem from "./MenuItem.vue";
import { useLayout } from "@/hooks/useLayout.js";
import {
  menuKey,
  resolveMenuIcon,
  groupSidebarMenu,
} from "@/router/menuConfig.js";

const props = defineProps({
  menu: {
    type: Array,
    default: () => [],
  },
  popperClass: {
    type: String,
    default: undefined,
  },
});

const route = useRoute();
const router = useRouter();
const { isDark, menuFold, layoutType } = useLayout();

const mode = computed(() =>
  layoutType.value === "LayoutHeadMenu" ? "horizontal" : "vertical"
);

const activePath = computed(() => route.meta?.targetMenuPath || route.path);

const groupedMenu = computed(() => groupSidebarMenu(props.menu));

/**
 * 竖向侧栏导航：使用 View Transitions API 驱动选中胶囊动效。
 * - 同父级目录子菜单共用同一 view-transition-name → 平滑上下滑动；
 * - 跨目录或跨分组名称不同 → 淡入淡出；
 * - 不支持或用户开启 prefers-reduced-motion 时无痛降级为普通 router.push。
 */
const handleMenuSelect = (index) => {
  if (mode.value === "horizontal") return;
  if (!index || index === route.path) return;

  const prefersReduced =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

  if (
    typeof document !== "undefined" &&
    typeof document.startViewTransition === "function" &&
    !prefersReduced &&
    !menuFold.value
  ) {
    document.startViewTransition(async () => {
      await router.push(index);
      await nextTick();
    });
  } else {
    router.push(index);
  }
};
</script>

<style lang="scss" scoped>
@use "@/layout/types/common.scss" as *;

.menu {
  &.horizontal {
    height: $headerHeight;
  }
  &.dark {
    background-color: var(--el-bg-color-overlay);
  }
}
</style>
