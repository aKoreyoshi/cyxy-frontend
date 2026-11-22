<template>
  <!-- 国际化 -->
  <el-tooltip effect="dark" :content="`${isZh ? 'English' : '中文'}`" placement="bottom" :show-after="250">
    <div
      class="flex items-center px-3 h-full cursor-pointer"
      :class="headerToolHoverClasses"
      @click.self="handleChangeLanguage"
    >
      <!-- 去掉模板写死的正红 #ee1c25 / 深蓝 #002164：那对高饱和色在卡片顶栏里
           是全屏最跳的一块。改成读 --cy-lang-* 变量并保留原色兜底 ——
           另外三种布局没有这两个变量，仍是原来的红蓝、外观不变；只有三卡布局
           （card-shell.scss）会把它们覆盖成中性灰。 -->
      <el-switch
        v-model="isZh"
        inline-prompt
        class="cy-lang-switch"
        active-text="中"
        inactive-text="EN"
      />
    </div>
  </el-tooltip>
</template>

<script setup>
import { useLayout } from "@/hooks/useLayout.js";

const { layoutStore, isZh, headerToolHoverClasses } = useLayout();

// 切换语言
const handleChangeLanguage = () => {
  layoutStore.$patch(state => {
    state.isZh = !isZh.value;
  });
};
</script>

<style lang="scss" scoped>
/* 原样的红蓝只作为兜底值：不用 CSS 变量是因为这个开关被四种布局共用，
   只有三卡布局要换成中性灰，其它三种必须保持原样（见 card-shell.scss）。 */
.cy-lang-switch {
  --el-switch-on-color: var(--cy-lang-on, #ee1c25);
  --el-switch-off-color: var(--cy-lang-off, #002164);
}
</style>
