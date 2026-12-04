<template>
  <!-- 外层布局 -->
  <Layout>
    <!-- 路由 -->
    <router-view v-slot="{ Component, route }">
      <!-- 2026-12-05：改用 out-in 轻量纵向微淡入淡出（90ms 退场 + 160ms 入场），
           替代原先无 mode 的 300ms 横向 translateX(20px)，彻底消除首页独立多卡与
           普通页面大卡片互切时的卡顿、错位与外层卡片突然闪现。 -->
      <transition name="page-fade" mode="out-in">
        <component :is="Component" :key="route.path" />
      </transition>
    </router-view>
  </Layout>
</template>

<script setup>
import Layout from "@/layout/Index.vue";
</script>

<style lang="scss" scoped>
.page-fade-enter-active {
  transition:
    opacity 160ms cubic-bezier(0.22, 1, 0.36, 1),
    transform 160ms cubic-bezier(0.22, 1, 0.36, 1);
}

.page-fade-leave-active {
  transition: opacity 90ms ease-in;
}

.page-fade-enter-from {
  opacity: 0;
  transform: translateY(4px);
}

.page-fade-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .page-fade-enter-active,
  .page-fade-leave-active {
    transition: none;
  }
  .page-fade-enter-from {
    transform: none;
  }
}
</style>
