<template>
  <!-- 顶栏右侧工具栏（用户、通知等） -->
  <!-- ml-auto 把整组工具推到顶栏最右，使「身份」成为这一行的最右侧元素 -->
  <div class="flex items-center justify-end h-full ml-auto">
    <!-- 未读邮件通知 + 更新记录（同属通知分组） -->
    <MailNotice />
    <Changelog />

    <!-- 分组分隔线：只在三卡布局（.cy-card-shell）下显示，其它三种布局默认隐藏。
         现在工具区只剩「通知 / 视图工具 / 账户(主题+身份)」三组，靠间距区分。 -->
    <span class="cy-tool-sep" aria-hidden="true" />

    <!-- 菜单搜索：需求要求先隐藏、不删除，整行注释保留，将来要恢复直接放开 -->
    <!-- <MenuFilter /> -->
    <!-- 网页全屏 -->
    <FullScreen />

    <span class="cy-tool-sep" aria-hidden="true" />

    <!-- 多语言切换：同上，先隐藏不删除 -->
    <!-- <SwitchLanguage /> -->

    <!-- 主题滑块 + 用户身份：滑块在身份左边，身份位于整行最右 -->
    <DarkMode />
    <Avatar />
    <!-- 个性化配置（齿轮设置）：需求要求摒弃，已移除 -->
  </div>
</template>

<script setup>
import Avatar from "./Avatar.vue";
import FullScreen from "./FullScreen.vue";
import DarkMode from "./DarkMode.vue";
import Changelog from "./Changelog.vue";
import MailNotice from "./MailNotice.vue";
// 以下两个组件按需求「隐藏不删除」：保留文件与 import，仅不在模板里挂载。
// import SwitchLanguage from "./SwitchLanguage.vue";
// import MenuFilter from "./MenuFilter/Index.vue";
// 齿轮设置 Customize 已摒弃，不再引入。
</script>

<style lang="scss" scoped>
/* 默认隐藏：另外三种布局不带 .cy-card-shell，分隔线不显示、外观与改造前一致。
   只有三卡布局用 card-shell.scss 的高特异性规则把它打开。 */
.cy-tool-sep {
  display: none;
}
</style>
