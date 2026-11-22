<template>
  <!--
    主题切换滑块（顶栏工具区，位于「身份」左侧）。
    交互：点太阳 → 亮色，点月亮 → 暗色；thumb 丝滑平移到对应一侧。
    切主题时用 View Transitions API，让新配色以「本滑块中心」为圆心圆形扩散铺满全屏。
    ⚠️ 主题真源只有 isDark（useLayout → useDark），本组件只负责「怎么切、怎么过渡」，
       不新增任何颜色状态，避免和全局配色三层架构打架。
  -->
  <div ref="trackRef" class="theme-toggle" role="group" aria-label="主题切换">
    <!-- 滑块 thumb：亮色停左侧(太阳)，暗色平移到右侧(月亮)，只动 transform 保证丝滑 -->
    <span class="theme-toggle__thumb" :class="{ 'is-dark': isDark }" aria-hidden="true" />

    <button
      type="button"
      class="theme-toggle__opt theme-toggle__opt--sun"
      :class="{ 'is-active': !isDark }"
      :aria-pressed="!isDark"
      aria-label="切换到亮色主题"
      @click="setTheme(false)"
    >
      <el-icon :size="13"><Sunny /></el-icon>
    </button>
    <button
      type="button"
      class="theme-toggle__opt theme-toggle__opt--moon"
      :class="{ 'is-active': isDark }"
      :aria-pressed="isDark"
      aria-label="切换到暗色主题"
      @click="setTheme(true)"
    >
      <el-icon :size="13"><Moon /></el-icon>
    </button>
  </div>
</template>

<script setup>
import { ref, nextTick } from "vue";
import { Sunny, Moon } from "@element-plus/icons-vue";
import { useLayout } from "@/hooks/useLayout.js";

const { isDark } = useLayout();
const trackRef = ref(null);

// 动画进行中的锁：View Transition 期间若再点，会出现 thumb 已到位、扩散却中途被
// 新动画打断的不同步。锁住直到本次扩散结束（用 transition/animation 的 finished）。
let switching = false;

/**
 * 切换主题。
 * @param {boolean} target 目标：false=亮色，true=暗色
 */
async function setTheme(target) {
  // 点已激活的一侧或动画中，直接忽略——不产生多余动画
  if (switching || target === isDark.value) return;

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const supportVT =
    typeof document !== "undefined" && typeof document.startViewTransition === "function";

  // 降级：浏览器不支持 View Transition，或系统要求「减少动态效果」→ 只切主题，
  // 不做圆形扩散。无障碍要求：reduced-motion 下必须提供无动画路径。
  if (!supportVT || reduceMotion) {
    isDark.value = target;
    return;
  }

  switching = true;

  // 圆心取滑块中心（视口坐标）。clip-path 与 getBoundingClientRect 都是视口坐标系，
  // 两者必须用同一套坐标，否则扩散起点会偏。
  const rect = trackRef.value?.getBoundingClientRect();
  const cx = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
  const cy = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;
  // 半径取圆心到视口四角的最大距离，保证扩散最终覆盖整个屏幕（含顶栏/侧栏）
  const endRadius = Math.hypot(
    Math.max(cx, window.innerWidth - cx),
    Math.max(cy, window.innerHeight - cy)
  );

  const transition = document.startViewTransition(async () => {
    // 必须 await nextTick：isDark 改完到 html.dark class 落到 DOM 是 Vue 异步更新，
    // 不等它，新快照截到的还是旧主题，扩散出来颜色不翻转。
    isDark.value = target;
    await nextTick();
  });

  try {
    await transition.ready;
    // 让「新页面」从圆心 0 半径扩散到覆盖全屏；旧页面保持原样在下层。
    // 用 ease-out-quint：起步快、收尾稳，扩散更有"铺开"的质感（ motion skill 建议）。
    const anim = document.documentElement.animate(
      {
        clipPath: [
          `circle(0px at ${cx}px ${cy}px)`,
          `circle(${endRadius}px at ${cx}px ${cy}px)`,
        ],
      },
      {
        duration: 480,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        pseudoElement: "::view-transition-new(root)",
      }
    );
    await anim.finished.catch(() => {});
  } catch {
    // transition 被跳过（如快速连点/路由跳转）时 ready/finished 会 reject，吞掉即可
  } finally {
    switching = false;
  }
}
</script>

<style lang="scss" scoped>
.theme-toggle {
  position: relative;
  display: inline-flex;
  align-items: center;
  height: 26px;
  padding: 2px;
  box-sizing: border-box;
  border: 1px solid var(--el-border-color);
  border-radius: 999px;
  background: var(--el-fill-color-light);
}

.theme-toggle__thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 24px;
  height: 20px;
  border-radius: 999px;
  background: var(--el-color-primary);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.16);
  /* 只过渡 transform：位移不触发重排，丝滑且不掉帧。
     ease-out-quint 与扩散动画同一条曲线，视觉节奏统一。 */
  transition: transform 300ms cubic-bezier(0.22, 1, 0.36, 1);

  &.is-dark {
    transform: translateX(24px);
  }
}

.theme-toggle__opt {
  position: relative;
  z-index: 1; /* 图标压在 thumb 之上 */
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 20px;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--el-text-color-placeholder);
  cursor: pointer;

  /* 当前主题的图标落在主色(蓝) thumb 上，用白色保证对比度 */
  &.is-active {
    color: #fff;
  }

  /* 键盘可达：焦点环用主色，不直接 outline:none */
  &:focus-visible {
    outline: 2px solid var(--el-color-primary);
    outline-offset: 2px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .theme-toggle__thumb {
    transition: none;
  }
}
</style>

<!--
  View Transition 伪元素规则必须写「非 scoped」样式块：
  scoped 会给选择器加 [data-v-xxx]，而 ::view-transition-* 是挂在 root 上的全局伪元素，
  带属性选择器就匹配不到、扩散动画会退化成默认交叉淡入。
  - animation:none + mix-blend-mode:normal：关掉默认 cross-fade，只留我们要的 clip-path；
  - z-index：让新页面在上、旧页面在下，扩散才能"新盖旧"。
  这段只在支持 View Transition 的浏览器生效，其它浏览器忽略、走上面的降级路径。
-->
<style lang="scss">
::view-transition-old(root),
::view-transition-new(root) {
  animation: none;
  mix-blend-mode: normal;
}
::view-transition-old(root) {
  z-index: 1;
}
::view-transition-new(root) {
  z-index: 9999;
}
</style>
