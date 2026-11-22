<!--
  主题色选择器 · 已停用（2026-11-22 架构重构）
  ---------------------------------------------------------------------------
  主题现在只有亮/暗两套，全局主色固定为 Element 原生蓝 #409eff，荧光绿改为
  accent-theme.scss 里按需引用的 .neon-* 类。因此不再需要运行时选色。

  本文件保留为空占位（Customize.vue 已移除引用），不删除源文件以兼容用户原有
  资产约定；未来若恢复选色功能，需一并恢复 store 的 colorPrimary* 字段与
  useLayout 的 calcThemeColor / setElementUIThemeColor。
-->
<template>
  <!-- 已停用：不渲染任何内容 -->
</template>

<script setup></script>

<style lang="scss" scoped></style>
