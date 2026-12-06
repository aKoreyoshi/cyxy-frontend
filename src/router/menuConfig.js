/**
 * /router/menu.json 是一个接口返回的菜单组织示例，一般情况下，你可以要求后端按这个json格式返回。但是在一些项目中，可能会遇到字段
 * 与示例数据不一致的情况，这时候，只需要修改本文件中对应的 key 即可保证项目正常运行。比如：接口返回 PId，则对应 parentId: "pId"。
 */
export const menuKey = {
  id: "id", // id
  parentId: "parentId", // parentId
  children: "children", // children
  url: "url", // 路由跳转
  title: "title", // 菜单名称
  icon: "icon", // 菜单icon
  // 下面这俩，其实就是 menu.json 里，"menuType": 0 的 key 和 value 的拆解
  menuType: "menuType", // 菜单类型：菜单、业务页面
  menuValue: "0", // 菜单的值，0-菜单，其它-隐藏
};

/* ---------------------------------------------------------------------------
 * 菜单图标兜底（2026-11-22）
 *
 * 背景：菜单由后端 GET /api/auth/menus 下发，图标取 item.icon 拼成 class。
 * 「利润测算」这一行在数据库 sys_menu 里 icon 是空的，于是侧栏该行没有
 * <i>，文字比其它同级菜单往左凸一截。用户要的是「给这个导航前加一个 icon」。
 *
 * 为什么在前端兜底，而不改数据库：
 *   ① 线上 3 个账号 / 2 个角色在用，动 sys_menu 属于改线上数据，风险不对等；
 *   ② 图标纯属表现层，和权限、路由、菜单结构无关，放渲染层最贴切；
 *   ③ 前端零后端改动、刷新即生效；将来后端若补了 icon，下面的
 *      `menuKey.icon || fallback` 会自动让真实值优先，不会打架。
 *
 * ⚠️ 这里只负责「返回 class 名」，真正的图形在 styles/iconfont/iconfont.css：
 *    字体文件原生只有 8 个图标，新图标走 CSS mask + SVG，且必须同时登记到
 *    文件里那两组选择器（含 :before{content:""}），否则会多顶出一个空白字符。
 *    新增其它菜单图标时，往这张表加一行即可，不用再改菜单组件。
 * ------------------------------------------------------------------------- */
export const MENU_ICON_FALLBACK = {
  "/tools/profit-calculator": "icon-profit", // 利润测算：计算器
};

export function resolveMenuIcon(menuItem) {
  if (!menuItem) return "";
  return (
    menuItem[menuKey.icon] ||
    MENU_ICON_FALLBACK[menuItem[menuKey.url]] ||
    ""
  );
}

/* ---------------------------------------------------------------------------
 * 侧边栏外层一级菜单分组（2026-12-07）
 *
 * 纯前端表现层视觉分组，不修改数据库 sys_menu 结构，不破坏 RBAC 权限与菜单管理。
 * - 工作台：首页、消息中心
 * - 核心业务：产品管理、物流管理、利润分析
 * - 系统与配置：参数列表、系统管理（其余未显式归类的自定义目录自动兜底归入此组）
 * ------------------------------------------------------------------------- */
export const SIDEBAR_MENU_GROUPS = [
  {
    key: "workspace",
    label: "工作台",
    routeNames: ["HOME", "MESSAGE_ROOT"],
    urls: ["/home"],
    titles: ["首页", "消息中心"],
  },
  {
    key: "business",
    label: "核心业务",
    routeNames: ["PRODUCT_ROOT", "LOGISTICS_ROOT", "PROFIT_ROOT"],
    urls: [],
    titles: ["产品管理", "物流管理", "利润分析"],
  },
  {
    key: "system",
    label: "系统与配置",
    routeNames: ["PARAMS_ROOT", "SYSTEM_ROOT", "TOOLS_ROOT"],
    urls: [],
    titles: ["参数列表", "系统管理", "运营工具"],
  },
];

/** 判断单个一级菜单是否可渲染（有可见子节点，或自身带跳转 url） */
function isRenderableRootMenu(item) {
  if (!item) return false;
  const children = item[menuKey.children];
  if (Array.isArray(children) && children.length > 0) return true;
  return Boolean(item[menuKey.url]);
}

function matchGroup(item) {
  const rn = item.routeName || item.route_name || item.name || "";
  const url = item[menuKey.url] || "";
  const title = item[menuKey.title] || "";
  for (const g of SIDEBAR_MENU_GROUPS) {
    if (rn && g.routeNames.includes(rn)) return g.key;
    if (url && g.urls.includes(url)) return g.key;
    if (title && g.titles.includes(title)) return g.key;
  }
  return "system";
}

function orderInGroup(item, group) {
  const rn = item.routeName || item.route_name || item.name || "";
  const title = item[menuKey.title] || "";
  const rnIdx = group.routeNames.indexOf(rn);
  if (rnIdx !== -1) return rnIdx;
  const titleIdx = group.titles.indexOf(title);
  if (titleIdx !== -1) return titleIdx;
  return 999;
}

/**
 * 将后端下发的一级菜单树按 3 大视觉分组归类并排序。
 * 自动剔除空目录与空分组（如普通角色无「系统管理」权限时只显示有权限项）。
 */
export function groupSidebarMenu(menu = []) {
  const buckets = new Map(SIDEBAR_MENU_GROUPS.map((g) => [g.key, []]));
  for (const item of menu || []) {
    if (!isRenderableRootMenu(item)) continue;
    const key = matchGroup(item);
    buckets.get(key).push(item);
  }
  return SIDEBAR_MENU_GROUPS.map((g) => {
    const items = (buckets.get(g.key) || []).sort(
      (a, b) => orderInGroup(a, g) - orderInGroup(b, g)
    );
    return { key: g.key, label: g.label, items };
  }).filter((g) => g.items.length > 0);
}
