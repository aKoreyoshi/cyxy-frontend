<template>
  <!-- 布局-竖向菜单 -->
  <!-- cy-card-shell 只挂在这一种布局上：外壳背景、页面卡、两卡间隙全部由
       styles/card-shell.scss 用这个 class 收口，另外三种布局不带它、保持原样。
       用户这次要的是「悬浮双卡」结构，一次只改一个布局、一个维度。 -->
  <el-container class="layout cy-card-shell">
    <!-- 卡片式侧栏皮肤：只给这一种布局挂 .cy-sidebar-card，其它三种布局的
         侧栏保持模板原样。因为用户这次只要求改「侧边栏菜单」，一次只动一个维度，
         将来若要统一到全部布局，把同一个 class 加到对应 el-aside 即可。 -->
    <el-aside class="layout-aside cy-sidebar-card" :class="[menuFold ? 'fold' : 'expand', isDark ? 'dark' : '']">
      <HeaderTitle />
      <!-- popper-class 只给这一种布局传：折叠后的子菜单弹层挂在 body 上，
           需要一个独立 class 才能被侧栏皮肤精确命中，又不会误伤其它布局。 -->
      <Menu class="layout-aside-menu sideMenu" :menu="menu" popper-class="cy-sidebar-popup" />
      <!-- 底部收口条：参考图里是一条灰色占位横条，这里换成有实际功能的
           折叠/展开按钮（与顶栏 SidebarFolder 共用同一个 store 状态）。
           aria-label 在折叠态也要有，否则只剩图标时读屏用户不知道这是什么。 -->
      <div class="cy-sidebar-card__footer">
        <button
          type="button"
          class="cy-sidebar-card__fold"
          :aria-label="menuFold ? '展开菜单' : '收起菜单'"
          :title="menuFold ? '展开菜单' : '收起菜单'"
          @click="toggleMenuFold"
        >
          <el-icon :size="16"><Expand v-if="menuFold" /><Fold v-else /></el-icon>
          <span v-show="!menuFold">收起菜单</span>
        </button>
      </div>
    </el-aside>
    <!-- 右侧纵向栈：顶栏卡 + 内容卡，各自独立成卡、共用同一套圆角/发丝线/底色。
         顶栏卡与侧栏卡顶部齐平；外框四边与顶栏↔内容间距都读 card-shell.scss
         的 :root 变量（10px），所有菜单页共用这一套，新增页面无需另写样式。
         ⚠️ 这里去掉了历史标签栏：面包屑与标签信息重复，且那条横条会把卡片横切。
         去掉后顶栏左右都只剩一行，高度齐平 —— 这是用户本次的明确要求。 -->
    <div class="cy-card-shell__column">
      <!-- 顶栏卡：左边包屑 + 折叠按钮，右边工具区 -->
      <el-header class="layout-header cy-topbar-card" :class="[isDark ? 'dark' : '']">
        <div class="flex items-center">
          <SidebarFolder class="ml-3" />
          <Breadcrumb class="ml-3" />
        </div>
        <HeaderRightTools />
      </el-header>

      <!-- 内容卡：只装业务内容，顶栏已经独立成上一张卡。
           同步绑定 is-dashboard（按 route.path 驱动，而不是等异步组件挂载后 :has(.dashboard) 才突变），
           配合 main.vue 的 out-in 淡入淡出过渡，消除首页与普通页面互切时外层大卡片突然闪现/卡顿的问题。 -->
      <el-container class="cy-card-shell__main" :class="{ 'is-dashboard': isDashboard }">
        <el-main class="layout-main-content" :class="[isTransparent ? 'transparent' : '']">
          <div
            :class="['main-wrapper', wrapExtraClass]"
            v-loading="isNavigating"
            :element-loading-text="contentAreaLoadingText"
            :element-loading-spinner="contentAreaLoadingSvg"
          >
            <slot></slot>
          </div>
          <el-backtop target=".layout-main-content" />
        </el-main>
      </el-container>
    </div>
  </el-container>
</template>

<script setup>
import HeaderTitle from "@/layout/components/HeaderTitle.vue";
import SidebarFolder from "@/layout/components/SidebarFolder.vue";
import Menu from "@/layout/components/Menu/Index.vue";
import HeaderRightTools from "@/layout/components/HeaderRightTools.vue";
import Breadcrumb from "@/layout/components/Breadcrumb.vue";
import { useLayout } from "@/hooks/useLayout.js";
import { computed, ref, onMounted } from "vue";
import { useRoute } from "vue-router";

const route = useRoute();
const isDashboard = computed(() => route.path === "/home");

const {
  menuFold,
  isDark,
  isTransparent,
  wrapExtraClass,
  isNavigating,
  contentAreaLoadingText,
  contentAreaLoadingSvg,
  getMenu,
  toggleMenuFold,
} = useLayout();

const menu = ref([]);
onMounted(() => {
  menu.value = getMenu();
});
</script>

<style lang="scss" scoped>
@use "./common.scss";
</style>
