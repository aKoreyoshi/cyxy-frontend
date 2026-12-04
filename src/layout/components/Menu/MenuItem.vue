<template>
  <!-- 菜单组 -->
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
        <span class="cy-menu-title-text">{{ menuItem[menuKey.title] }}</span>
        <span
          v-if="menuItem[menuKey.url] === '/mail/list' && mailStore.unreadCount > 0"
          class="cy-menu-mail-badge neon-block"
        >
          {{ mailStore.unreadCount > 99 ? "99+" : mailStore.unreadCount }}
        </span>
      </template>
    </el-menu-item>
  </template>
</template>

<script setup>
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
});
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
