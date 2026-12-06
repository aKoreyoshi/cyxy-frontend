<template>
  <!-- 菜单组 -->
  <template v-for="menuItem in menu" :key="menuItem[menuKey.id]">
    <template v-if="menuItem[menuKey.children] && menuItem[menuKey.children].length > 0">
      <el-sub-menu :index="String(menuItem[menuKey.id])">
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
          :enable-pill="enablePill"
        />
      </el-sub-menu>
    </template>

    <el-menu-item
      v-else-if="menuItem[menuKey.url]"
      :index="menuItem[menuKey.url]"
    >
      <!-- 独立激活胶囊背景层：同父级目录共用 view-transition-name，实现组内丝滑滑动、跨组淡入淡出 -->
      <span
        v-if="enablePill && activePath === menuItem[menuKey.url]"
        class="cy-nav-pill"
        :style="pillStyle"
        aria-hidden="true"
      ></span>
      <i
        :class="['iconfont text-base mr-2 menuItem-ew-icon cy-nav-item-fg', resolveMenuIcon(menuItem)]"
        v-if="resolveMenuIcon(menuItem)"
      ></i>
      <template #title>
        <span class="cy-menu-title-text cy-nav-item-fg">{{ menuItem[menuKey.title] }}</span>
        <span
          v-if="menuItem[menuKey.url] === '/mail/list' && mailStore.unreadCount > 0"
          class="cy-menu-mail-badge neon-block cy-nav-item-fg"
        >
          {{ mailStore.unreadCount > 99 ? "99+" : mailStore.unreadCount }}
        </span>
      </template>
    </el-menu-item>
  </template>
</template>

<script setup>
import { computed } from "vue";
import { menuKey, resolveMenuIcon } from "@/router/menuConfig.js";
import { useMailStore } from "@/stores/mail.js";

const mailStore = useMailStore();

const props = defineProps({
  menu: {
    type: Array,
    default() {
      return [];
    },
  },
  /** 父级目录 ID，用于同一目录下子菜单共用 view-transition-name 实现组内滑动 */
  parentScopeId: {
    type: String,
    default: "",
  },
  activePath: {
    type: String,
    default: "",
  },
  enablePill: {
    type: Boolean,
    default: false,
  },
});

const pillStyle = computed(() =>
  props.parentScopeId
    ? { viewTransitionName: `cy-nav-pill-p-${props.parentScopeId}` }
    : undefined
);
</script>

<style lang="scss" scoped>
.cy-menu-title-text {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cy-menu-mail-badge {
  margin-left: auto;
  padding: 0 6px;
  height: 18px;
  line-height: 18px;
  border-radius: 99px;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}
</style>
