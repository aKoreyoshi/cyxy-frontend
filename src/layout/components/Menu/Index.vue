<template>
  <!-- 菜单 -->
  <el-menu
    class="menu"
    :class="[isDark ? 'dark' : '', mode]"
    router
    unique-opened
    :mode="mode"
    :collapse="menuFold"
    :collapse-transition="false"
    :default-active="$route.meta.targetMenuPath || $route.path"
    :popper-class="popperClass"
  >
    <template v-for="menuItem in menu">
      <template v-if="menuItem[menuKey.children] && menuItem[menuKey.children].length > 0">
        <el-sub-menu :key="menuItem[menuKey.id]" :index="menuItem[menuKey.id]">
          <template #title>
            <i
              :class="['iconfont text-base mr-2 menuItem-ew-icon', resolveMenuIcon(menuItem)]"
              v-if="resolveMenuIcon(menuItem)"
            ></i>
            <span>{{ menuItem[menuKey.title] }}</span>
          </template>
          <MenuItem :menu="menuItem[menuKey.children]" />
        </el-sub-menu>
      </template>

      <el-menu-item v-else-if="menuItem[menuKey.url]" :index="menuItem[menuKey.url]" :key="menuItem[menuKey.id]">
        <i
          :class="['iconfont text-base mr-2 menuItem-ew-icon', resolveMenuIcon(menuItem)]"
          v-if="resolveMenuIcon(menuItem)"
        ></i>
        <template #title>
          <span>{{ menuItem[menuKey.title] }}</span>
        </template>
      </el-menu-item>
    </template>
  </el-menu>
</template>

<script setup>
import MenuItem from "./MenuItem.vue";
import { ref, computed, onMounted } from "vue";
import { useLayout } from "@/hooks/useLayout.js";
import { menuKey, resolveMenuIcon } from "@/router/menuConfig.js";

const props = defineProps({
  menu: {
    type: Array,
    default: () => [],
  },
  // 折叠态的子菜单会被 Element Plus teleport 到 <body>，挂在侧栏容器上的
  // 局部变量和 `.cy-sidebar-card` 作用域选择器都够不着它。Element 的 el-menu
  // 支持 popperClass：它会同时加到 popper 根节点和内部 .el-menu--popup-container
  // 上（源码 sub-menu.mjs 里 subMenuPopperClass 取自 rootMenu.props.popperClass）。
  // 由使用方传入而不是写死，是因为本组件被 4 种布局共用：只有卡片式侧栏需要
  // 这套浅色弹层，顶栏横向菜单 / 经典布局的弹层必须保持原来的暗色规则。
  popperClass: {
    type: String,
    default: undefined,
  },
});
const { isDark, menuFold, layoutType, getMenu } = useLayout();
const mode = computed(() => {
  return layoutType.value === "LayoutHeadMenu" ? "horizontal" : "vertical";
});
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
