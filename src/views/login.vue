<template>
  <!--
    两步式登录页。
    showLogin = false → 首屏欢迎态：品牌行（标志 + 系统名同一行）/ 欢迎语 / 「登录」按钮
    showLogin = true  → 欢迎语原地淡出、品牌行整体上移，居中的登录面板浮出
    两态共用同一套 --login-* 配色变量，保证前后颜色搭配一致。
  -->
  <div class="login-shell" :class="{ 'is-login': showLogin }">
    <!-- 背景：刻意不用参考图里的虚化光斑 / 蓝紫 DNA，改成细网格 + 大圆弧 + 斜切色带，
         偏「工程图纸」的克制感，和后台里那些表格、费率页更搭。
         --login-bg-image 是留的换图口子：以后要换背景图，只改这一行变量即可。 -->
    <div class="login-bg" aria-hidden="true">
      <svg
        class="bg-arcs"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
      >
        <circle cx="1180" cy="120" r="520" />
        <circle cx="1180" cy="120" r="700" />
        <circle cx="240" cy="820" r="430" />
      </svg>
      <div class="bg-band"></div>
    </div>

    <!-- 登录态只留极淡的一层，不再把背景盖成纯白（详见样式里的 .login-scrim）：
         细网格和圆弧始终可见，表单卡靠自身边框 + 阴影浮起来。
         品牌层和面板都在它之上，不受这一层影响。 -->
    <div class="login-scrim" aria-hidden="true"></div>

    <!-- 品牌组拆成两层：
         1) brand-lockup 是「标志 + 系统名」的横向组合，两者视觉等大、同一行，
            两态都保留，只用 translateY 做整体上移（不再做竖排→横排的切换）；
         2) brand-copy 是首屏问候语，登录态原地淡出，不做任何位移动画。
         用同一套 DOM 改状态而不是两套界面淡入淡出，是为了保住「向上平移」的连贯观感。 -->
    <div class="brand-layer" aria-hidden="true">
      <div class="brand-lockup">
        <span class="brand-mark">
          <svg viewBox="0 0 24 24" role="img" aria-label="宸曜星屿">
            <!-- 四角星 + 一道地平线：「星」与「屿」的抽象，纯几何、不依赖图片资源 -->
            <path
              d="M12 1.6c.7 5.6 5 9.9 10.4 10.4-5.4.5-9.7 4.8-10.4 10.4-.7-5.6-5-9.9-10.4-10.4C7 11.5 11.3 7.2 12 1.6Z"
            />
            <path class="mark-base" d="M3.5 21.4h17" />
          </svg>
        </span>
        <span class="brand-name">{{ systemTitle }}</span>
      </div>
      <div class="brand-copy">
        <h1 class="brand-title">欢迎回来</h1>
        <p class="brand-subtitle">登录以使用完整功能</p>
      </div>
    </div>

    <!-- 首屏动作：只保留「登录」，参考图里的「注册」和 Administrator 快捷入口
         在本系统里都没有对应业务（角色由登录后后端下发），所以不放。
         「亚马逊运营决策系统」这行说明也已按需求去掉，首屏不再堆重复文案。 -->
    <div class="welcome-action">
      <button type="button" class="primary-btn welcome-btn" @click="openLogin">
        <el-icon class="btn-icon"><User /></el-icon>
        <span>登录</span>
      </button>
    </div>

    <!-- 登录面板：图二那张表单卡，改为居中显示。
         v-show 而不是 v-if —— 关闭再打开时组件不销毁，用户已填的用户名不会丢。 -->
    <transition name="panel">
      <section v-show="showLogin" class="login-panel">
        <!-- 参考图右上角的 × 在网页里没有「关掉什么」的语义，
             这里让它承担「收起登录框、回到首屏」这个明确动作。 -->
        <button
          type="button"
          class="panel-close"
          aria-label="关闭登录框"
          @click="closeLogin"
        >
          <el-icon><Close /></el-icon>
        </button>

        <!-- 去掉了「请输入账号和密码」这行说明：输入框自己就有常驻标签，
             再写一遍属于重复文案，也让标题和表单挤在一起。 -->
        <div class="panel-head">
          <span class="panel-eyebrow">CYXY ADMIN</span>
          <h2>登录</h2>
        </div>

        <!-- 用原生 form 包起来，回车即可提交；不用再手动绑 keyup -->
        <form class="panel-form" @submit.prevent="handleLogin">
          <!-- 浮动标签输入框：
               1) 没有 placeholder，提示文字是这个真实的 <span class="field-label">，
                  所以打字后它不会消失，只会缩小上移（用户随时知道这栏填的是什么）；
               2) 用 label[for] + input[id] 关联而不是把 input 包在 <label> 里，
                  是为了让「显示密码」按钮不落在 label 内部——否则点按钮会连带触发
                  label 的默认聚焦行为，把刚失焦的框又点亮一下；
               3) is-float = 当前聚焦 或 已经有内容，两个条件覆盖
                  「点进来就浮起」「清空但还没离开时仍浮着」「清空并离开才落回」。 -->
          <div
            class="field"
            :class="{
              'is-float': isFieldFloat('username'),
              'is-focused': focusedField === 'username',
            }"
          >
            <span class="field-input">
              <el-icon class="field-icon"><User /></el-icon>
              <input
                id="login-username"
                v-model="form.username"
                type="text"
                autocomplete="username"
                @focus="focusedField = 'username'"
                @blur="focusedField = ''"
              />
              <label for="login-username" class="field-label">用户名</label>
            </span>
          </div>

          <div
            class="field"
            :class="{
              'is-float': isFieldFloat('password'),
              'is-focused': focusedField === 'password',
            }"
          >
            <span class="field-input">
              <el-icon class="field-icon"><Lock /></el-icon>
              <input
                id="login-password"
                v-model="form.password"
                :type="showPassword ? 'text' : 'password'"
                autocomplete="current-password"
                @focus="focusedField = 'password'"
                @blur="focusedField = ''"
              />
              <label for="login-password" class="field-label">密码</label>
              <!-- 密码显隐是纯前端切换，不碰登录逻辑；type=button 避免误触发 submit -->
              <button
                type="button"
                class="eye-btn"
                :aria-label="showPassword ? '隐藏密码' : '显示密码'"
                @click="showPassword = !showPassword"
              >
                <el-icon><View v-if="showPassword" /><Hide v-else /></el-icon>
              </button>
            </span>
          </div>

          <div class="form-row">
            <!-- 「记住我」做成真功能：只记用户名，绝不存密码（见脚本里的 REMEMBER_KEY） -->
            <el-checkbox v-model="remember">记住我</el-checkbox>
            <!-- 后台系统没有自助找回密码流程，这里给出明确指引而不是留个死链接 -->
            <a
              href="javascript:;"
              class="forgot-link"
              @click.prevent="handleForgot"
              >忘记密码？</a
            >
          </div>

          <button
            type="submit"
            class="primary-btn submit-btn"
            :disabled="isNavigating"
          >
            <template v-if="!isNavigating">
              <span>登 录</span>
              <el-icon class="btn-arrow"><Right /></el-icon>
            </template>
            <span v-else class="loading-text"
              ><i class="loading-spinner"></i>登录中...</span
            >
          </button>
        </form>

        <div class="panel-foot">Version {{ appVersion }}</div>
      </section>
    </transition>

    <!-- 首屏底部版本号；登录态时收进面板底部，避免同一屏出现两处 -->
    <div v-show="!showLogin" class="copyright">Version {{ appVersion }}</div>
  </div>
</template>

<script setup>
import { onMounted, reactive, ref } from "vue";
import { useRouter } from "vue-router";
import { storeToRefs } from "pinia";
import { ElMessage } from "element-plus";
import cookies from "js-cookie";
import { User, Lock, View, Hide, Close, Right } from "@element-plus/icons-vue";

import { useUserStore } from "@/stores/user.js";
import { useLayoutStore } from "@/stores/layout.js";
// 登录成功要清掉上一次会话残留的产品录入草稿，键名与 store persist key 共用常量
import {
  useProductDraftStore,
  PRODUCT_DRAFT_KEY,
} from "@/stores/productDraft.js";
import {
  setLocalStorage,
  getLocalStorage,
  removeLocalStorage,
} from "@/utils/index.js";
import { login, getMenus } from "@/api/user";

// 版本号由 vite.config.mjs 把 version.json 注入成全局常量，发版只改 version.json 一处。
const appVersion = __APP_VERSION__;
// 系统名读 .env 的 VITE_SYSTEM_TITLE，不在页面里写死「宸曜星屿」，
// 以后改名不用翻组件。Vite 默认会把 VITE_ 前缀的变量暴露到 import.meta.env。
const systemTitle = import.meta.env.VITE_SYSTEM_TITLE || "宸曜星屿";

const router = useRouter();
const layoutStore = useLayoutStore();
const { isNavigating } = storeToRefs(layoutStore);

/* ---------- 两态与表单 ---------- */
const showLogin = ref(false);
const showPassword = ref(false);
const remember = ref(false);
const form = reactive({ username: "", password: "" });

// 当前拿到焦点的输入框（'' / 'username' / 'password'）。
// 为什么单独存一个状态、不直接用 CSS 的 :focus-within：
// 「有内容时标签一直停在上面」和「清空并离开才落回」需要同时看焦点和内容，
// 交给一个显式的 class 控制，比叠一堆伪类更好读、也方便以后加校验态。
const focusedField = ref("");
const isFieldFloat = (key) => focusedField.value === key || !!form[key];

// 退出登录也不会清这个 key：记住用户名本来就该跨会话保留，这正是「记住我」的语义。
// 只存用户名，密码绝不落盘。
const REMEMBER_KEY = "cyxy_login_remember_username";

onMounted(() => {
  const saved = getLocalStorage(REMEMBER_KEY);
  if (saved) {
    form.username = saved;
    remember.value = true;
  }
});

// 不做自动聚焦：由用户自己点进输入框，浮动标签「缩小上移 + 边框亮起」
// 的动效才会被他亲手触发、看得见。打开就聚焦会让标签一上来就浮在上方，
// 这段动效等于没有；因此这里只切状态，不再挂定时器、也不再拿 input 的 ref。
const openLogin = () => {
  showLogin.value = true;
};

const closeLogin = () => {
  showLogin.value = false;
  showPassword.value = false;
  // 元素被隐藏不一定会派发 blur，手动清掉焦点标记，
  // 免得下次打开时标签还停在上方、边框还亮着。
  focusedField.value = "";
  // 不重置 form.username：关掉再打开要接着上一次的输入
};

const handleForgot = () => {
  ElMessage.info("忘记密码请联系系统管理员重置");
};

/* ---------- 登录主流程（与原实现保持一致，未改动顺序） ---------- */
const handleLogin = async () => {
  // 前端先做一次空值校验，减少无意义的请求
  if (!form.username.trim()) {
    ElMessage.warning("请输入用户名");
    return;
  }
  if (!form.password) {
    ElMessage.warning("请输入密码");
    return;
  }

  const userStore = useUserStore();
  layoutStore.$patch((state) => {
    state.isNavigating = true;
  });

  try {
    // 账号密码交给后端查 sys_user + BCrypt 校验
    const res = await login({
      username: form.username.trim(),
      password: form.password,
    });

    // 必须先写 cookie：request.js 的请求拦截器从 cookie 读 Authorization，
    // 紧接着拿菜单树这一步就已经需要带 token 了。
    cookies.set("Authorization", res.token);

    // 菜单由后端按角色下发，返回的就是带 children 的树，
    // 直接存即可，不要再套 arr2tree（会重复挂 children 把层级弄乱）。
    const menu = await getMenus();

    userStore.$patch((state) => {
      state.userInfo = res.user;
      state.menu = menu;
    });
    // 同步写 localStorage，确保路由守卫跳转时已能读到登录信息
    setLocalStorage("user", { userInfo: res.user, menu });

    // 登录成功才处理「记住我」：勾选只存用户名，取消就把旧记录删掉。
    // 放在成功分支里，避免输错密码也把账号名留在本机。
    if (remember.value) setLocalStorage(REMEMBER_KEY, form.username.trim());
    else removeLocalStorage(REMEMBER_KEY);

    // 「下次登录时来到录入产品信息页应该是空白」——在这里清草稿。
    // 退出登录已经由 utils/common.js 清过一次，但关掉浏览器 / cookie 过期时
    // 未必会走那条路径，localStorage 里的草稿会一直留着；登录成功是唯一
    // 每次新会话都必定经过的点，在这里再兜一次底最可靠。
    // ⚠️ 顺序不能反：$reset() 会触发 persist 把初始 state 重新写回 localStorage，
    //    必须先重置内存、再删 key，否则删掉的键马上又被写回来。
    try {
      useProductDraftStore().$reset();
    } catch (e) {
      console.error("[login] clear product draft", e);
    }
    removeLocalStorage(PRODUCT_DRAFT_KEY);

    ElMessage.success("登录成功");
    router.replace({ path: "/" });
  } catch (e) {
    // 失败提示已由 request 响应拦截器统一弹出。
    // 但如果菜单树没拿到，cookie 已经写进去了，得撤掉，
    // 否则会留下「有 token 却没有菜单」的半登录状态。
    cookies.remove("Authorization");
  } finally {
    layoutStore.$patch((state) => {
      state.isNavigating = false;
    });
  }
};
</script>

<style lang="scss" scoped>
/* ============================================================
   统一配色：两态、背景、面板、按钮全部只引用下面这组变量。
   想整体换色只改这里，不会出现「首屏一个色、弹框另一个色」。
   暗色模式由 html.dark 覆盖同一组变量，结构完全不用动。
   ============================================================ */
.login-shell {
  /* 电光青柠配色（2026-11-22 全站换主色）——只换变量，版式一行不动。
     骨架保持中性冷灰，荧光绿只作强调：品牌标记、按钮底、聚焦描边。 */
  --login-bg: #eef0f2;
  --login-grid: rgba(63, 107, 0, 0.05);
  --login-arc: rgba(63, 107, 0, 0.09);
  --login-band: rgba(63, 107, 0, 0.045);
  --login-ink: #171717;
  --login-ink-2: #525252;
  --login-ink-3: #8a8f94;
  --login-surface: #ffffff;
  --login-field: #f6f7f5;
  --login-field-border: #e2e5df;
  /* accent：色块填充（荧光绿）。accent-dark：按钮 hover 用压深一档的绿，
     保证 hover 时深字仍清晰。accent-ink：荧光绿当文字/描边时在浅底要压深。
     accent-on：放在荧光绿块上的字，恒深墨 —— 绝不是白字（1.21:1 看不见）。 */
  --login-accent: #b4ff39;
  --login-accent-dark: #90cc2e;
  --login-accent-ink: #3f6b00;
  --login-accent-on: #10160a;
  --login-accent-soft: #f0ffd6;
  --login-shadow: 0 24px 64px rgba(23, 23, 23, 0.13);

  // 动效时长集中在这里：品牌平移、遮罩、面板共用同一组节奏。
  // 以后觉得「还是太快」，只调 --login-move / --login-panel-in 两个值即可。
  // 入场用缓出（落位减速），离场用缓入且明显更短，界面才「进得从容、退得利落」。
  --login-move: 0.92s;
  --login-panel-in: 0.62s;
  --login-panel-out: 0.28s;
  --login-panel-delay: 0.18s;
  --login-fade: 0.5s;
  --login-ease-out: cubic-bezier(0.22, 0.8, 0.25, 1);
  --login-ease-in: cubic-bezier(0.4, 0, 1, 1);

  // 换背景图的口子：默认 none（只用网格 + 圆弧），
  // 以后想换成实拍图，把这里改成 url(...) 并按需调 background-size 即可。
  --login-bg-image: none;

  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: 100vh;
  overflow: hidden;
  background: var(--login-bg);
  color: var(--login-ink);
  font-family: -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif;
}

/* ---------- 背景 ---------- */
.login-bg {
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  // 细网格是「数据 / 工程」感，刻意避开参考图的圆点虚化光斑；
  // 第一层留作以后换背景图，后面两层画 48px 网格。
  background-image: var(--login-bg-image),
    linear-gradient(var(--login-grid) 1px, transparent 1px),
    linear-gradient(90deg, var(--login-grid) 1px, transparent 1px);
  background-size: cover, 48px 48px, 48px 48px;

  .bg-arcs {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;

    // 只描边不填充：超大半径的圆在屏幕里只露出几段弧线，
    // 比「飘动的球」安静得多，也不会抢表单的注意力。
    circle {
      fill: none;
      stroke: var(--login-arc);
      stroke-width: 1;
    }
  }

  .bg-band {
    position: absolute;
    right: -12%;
    bottom: -55%;
    width: 62%;
    height: 110%;
    background: var(--login-band);
    transform: rotate(-18deg);
    border-radius: 40% 0 0 0;
  }
}

.login-scrim {
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  // 原来是「0.72 不透明底色 + blur(8px)」，等于把细网格和大圆弧几乎全盖掉，
  // 登录态看起来就是一整片纯白，和首屏的质感完全断开、视觉很平。
  // 现在只留极淡的一层且不加模糊：背景纹理始终清晰可见，
  // 白卡靠自身的 1px 边框 + box-shadow 浮起来，不需要靠遮罩抹平背景。
  background: var(--login-bg);
  opacity: 0;
  transition: opacity var(--login-move) ease;
}
.is-login .login-scrim {
  // 0.12 只让背景稍微「退后」一点点，网格和圆弧仍完整可见；
  // 底色沿用 --login-bg，暗色模式自动跟随，不会露出色差
  opacity: 0.12;
}

/* ---------- 品牌组：两态之间平移 ---------- */
.brand-layer {
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
}

// 两层都以屏幕中心为锚点绝对定位，只用 transform 改位置。
// 为什么不用 flex-direction 切换：布局方向不可动画，硬切会「跳」；
// 用 transform 才能做出连续的向上平移，且走 GPU 不触发重排。
.brand-lockup,
.brand-copy {
  position: absolute;
  left: 50%;
  top: 50%;
}

// 「宸曜星屿」和标志同一行、视觉等大：标志去掉原来的 64px 深色方块底，
// 直接用一个 38px 主题色图标，和 34px 的系统名并排成一组完整字标；
// 两者同高、同一基线，才不会有「图标很大、名字很小」的失衡感。
.brand-lockup {
  display: flex;
  align-items: center;
  gap: 14px;
  white-space: nowrap;
  transform: translate(-50%, -150px);
  // 登录态只改 Y（和轻微 scale），X 始终 -50% 居中，不再左右横移
  transition: transform var(--login-move) var(--login-ease-out);

  .brand-mark {
    width: 38px;
    height: 38px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex: none;

    svg {
      width: 38px;
      height: 38px;
      fill: var(--login-accent-ink); /* 标记描边色：亮底压深绿，暗底荧光绿 */
    }
    .mark-base {
      fill: none;
      stroke: var(--login-accent-ink);
      stroke-width: 1.6;
      stroke-linecap: round;
      opacity: 0.55;
    }
  }

  .brand-name {
    font-size: 34px;
    font-weight: 600;
    letter-spacing: 3px;
    color: var(--login-ink);
  }
}

// 问候语降级成次要说明：品牌名放大到 34px 之后，
// 这里保持 22px 才不会两行大字上下打架。
// 登录态它只淡出、不做任何位移 —— 用户明确不要「欢迎回来」再有上浮动画。
.brand-copy {
  width: 320px;
  text-align: center;
  transform: translate(-50%, -78px);
  transition: opacity var(--login-fade) ease;

  .brand-title {
    font-size: 22px;
    font-weight: 500;
    letter-spacing: 2px;
    margin: 0 0 10px;
    color: var(--login-ink-2);
    white-space: nowrap;
  }
  .brand-subtitle {
    font-size: 13px;
    color: var(--login-ink-3);
    margin: 0;
  }
}

// 登录态：品牌行整体上移（保留用户上一轮要的「向上平移」，但现在本来就是横排，
// 所以只改 Y，不再做竖排→横排的重排）；问候语原地淡出。
// Y 取 -310 是算过间距的：面板高约 460px、居中后顶边约 -230px，
// 品牌行缩放后底边约 -274px，中间留 44px 呼吸空间，不会贴到表单卡上。
.is-login .brand-lockup {
  transform: translate(-50%, -310px) scale(0.82);
}
.is-login .brand-copy {
  opacity: 0;
}

/* ---------- 首屏动作 ---------- */
.welcome-action {
  position: absolute;
  z-index: 2;
  left: 50%;
  top: 50%;
  transform: translate(-50%, 30px);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 24px;
  // 首屏按钮退场比品牌平移短，点「登录」后它先让位，视觉重心才会跟着上移
  transition: opacity var(--login-panel-out) ease,
    transform var(--login-fade) var(--login-ease-in);
}
.is-login .welcome-action {
  opacity: 0;
  transform: translate(-50%, 0);
  pointer-events: none;
}

/* ---------- 主按钮：两态共用同一个强调色 ---------- */
.primary-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  width: 100%;
  height: 48px;
  border: none;
  border-radius: 12px;
  background: var(--login-accent); /* 荧光绿底 */
  color: var(--login-accent-on); /* ⚠️ 深字：白字在荧光绿上仅 1.21:1，看不见 */
  font-size: 15px;
  font-weight: 600;
  letter-spacing: 2px;
  cursor: pointer;
  transition: background 0.2s ease, transform 0.2s ease, box-shadow 0.2s ease;

  &:hover:not(:disabled) {
    background: var(--login-accent-dark);
    transform: translateY(-2px);
    box-shadow: 0 12px 26px rgba(63, 107, 0, 0.24); /* 中性偏绿的柔影，不用蓝紫彩色阴影 */
  }
  &:active:not(:disabled) {
    transform: translateY(0);
  }
  &:disabled {
    cursor: not-allowed;
    opacity: 0.75;
  }
  .btn-icon {
    font-size: 17px;
  }
  .btn-arrow {
    font-size: 16px;
  }
}
.welcome-btn {
  width: 232px;
}

/* ---------- 登录面板 ---------- */
/* 间距统一按 8pt 递增（24 / 32 / 40）：原来 18~26px 的堆叠偏密，
   卡片看着像一串挤在一起的控件。加高输入框、拉开每组间距之后，
   标题 / 表单 / 辅助行 / 按钮 / 页脚才形成清晰的呼吸节奏。 */
.login-panel {
  position: relative;
  z-index: 3;
  width: 420px;
  padding: 40px 40px 32px;
  background: var(--login-surface);
  border: 1px solid var(--login-field-border);
  border-radius: 20px;
  box-shadow: var(--login-shadow);
}

.panel-close {
  position: absolute;
  top: 18px;
  right: 18px;
  // 36px 点击区比原来的 30px 更好点，也更接近常见的最小可点尺寸
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 10px;
  background: transparent;
  color: var(--login-ink-3);
  font-size: 17px;
  cursor: pointer;
  transition: background 0.2s ease, color 0.2s ease;

  &:hover {
    background: var(--login-field);
    color: var(--login-ink);
  }
}

.panel-head {
  // 删掉「请输入账号和密码」后，标题与表单之间就靠这段留白建立层次
  margin-bottom: 32px;

  .panel-eyebrow {
    display: block;
    font-size: 11px;
    letter-spacing: 2px;
    color: var(--login-accent-ink);
    margin-bottom: 12px;
  }
  h2 {
    font-size: 26px;
    font-weight: 600;
    margin: 0;
    color: var(--login-ink);
  }
}

.panel-form {
  .field {
    // 输入框高度抽成变量：浮动标签的初始位置和上移距离都按它算，
    // 矮屏只改这一个值就能整体收紧，不用再单独换算标签坐标。
    --login-field-h: 54px;
    display: block;
    margin-bottom: 26px;
  }

  // 输入框用 span 包着而不是 el-input，是为了完全统一到 --login-* 配色，
  // 不被 Element Plus 的默认浅色边框在暗色下带偏。
  .field-input {
    position: relative;
    display: flex;
    align-items: center;
    height: var(--login-field-h);
    padding: 0 16px;
    // 输入框底色与面板底色统一成同一个变量：标签浮到边框线上时，
    // 它垫的那块底色才能和框内框外完全接上，不会露出一圈色差白斑。
    // 输入框改由 1px 描边区分（标准 outlined 样式），也更衬浮动标签的「缺口」。
    background: var(--login-surface);
    border: 1px solid var(--login-field-border);
    border-radius: 12px;
    transition: border-color 0.2s ease, background-color 0.2s ease;

    // 「边框从中间向两边亮起」：额外画一层主题色边框，
    // 用 clip-path 从左右各裁掉 50% 起步，聚焦时裁到 0。
    // 为什么不用 scaleX：缩放会连圆角一起压扁，展开过程四个角是变形的；
    // clip-path 只是「揭示」，边框形状自始至终完整。
    // z-index 必须显式压在标签之下：这层 2px 亮边原先按 DOM 顺序画在
    // 标签之上，正是「上浮时边框线穿过标签文字」的根因。
    &::after {
      content: "";
      position: absolute;
      z-index: 1;
      inset: -1px;
      border: 2px solid var(--login-accent-ink);
      border-radius: 12px;
      pointer-events: none;
      opacity: 0;
      clip-path: inset(0 50% 0 50%);
      transition: clip-path 0.28s ease-out, opacity 0.18s ease-out;
    }

    .field-icon {
      font-size: 16px;
      color: var(--login-ink-3);
      margin-right: 9px;
      flex: none;
    }

    input {
      flex: 1;
      min-width: 0;
      height: 100%;
      border: none;
      outline: none;
      background: transparent;
      font-size: 15px;
      color: var(--login-ink);

      // 浏览器自动填充会自带黄底，统一回输入框底色，别在框里露一块
      &:-webkit-autofill {
        -webkit-text-fill-color: var(--login-ink);
        box-shadow: 0 0 0 100px var(--login-surface) inset;
      }
    }
  }

  /* 浮动标签：常驻可见的真实 <label>，不用 placeholder。
     没输入时居中在框里；聚焦或有内容时缩到 0.8 倍、上移到边框线上。
     位移 = 半个输入框高度，正好让标签中心压在边框上。 */
  .field-label {
    position: absolute;
    // 关键：标签要画在亮起的那层 ::after 边框「之上」，
    // 它垫的底色才能把边框线咬出一个缺口、文字也不会被线穿过。
    // z-index: 2 > ::after 的 1，层级写死，不依赖 DOM 先后顺序。
    z-index: 2;
    // 16(左内边距) + 16(图标) + 9(图标间距) = 41px 是输入文字的起点；
    // 标签 left 35 + padding 6，文字正好和输入文字对齐。
    left: 35px;
    top: calc((var(--login-field-h) - 20px) / 2);
    padding: 0 6px;
    line-height: 20px;
    font-size: 15px;
    color: var(--login-ink-3);
    background: transparent;
    border-radius: 4px;
    transform-origin: left center;
    cursor: text;
    // 用户指定的 200ms / ease-out：缩小、上移、变色同步完成
    transition: transform 0.2s ease-out, color 0.2s ease-out,
      background-color 0.2s ease-out;
  }

  .field.is-float .field-label {
    transform: translateY(calc(var(--login-field-h) / -2)) scale(0.8);
    color: var(--login-accent-ink);
    // 垫一块与输入框 / 面板完全相同的底色：底色一致 + 层级在上，
    // 才能把边框线「咬」出干净的缺口，文字清晰且不留色差斑。
    background: var(--login-surface);
  }

  // 浏览器「记住密码」自动填充时 v-model 不一定立刻同步，兜底让标签照样浮起，
  // 避免提示文字和已填内容叠在一起。
  // 单独写一条规则、不合并进上面的选择器列表：CSS 只要列表里有一个
  // 浏览器不认识的伪类，整条规则都会被丢弃，主效果会跟着一起失效。
  .field:has(input:-webkit-autofill) .field-label {
    transform: translateY(calc(var(--login-field-h) / -2)) scale(0.8);
    color: var(--login-accent-ink);
    background: var(--login-surface);
  }

  .field.is-focused .field-input::after {
    opacity: 1;
    clip-path: inset(0 0 0 0);
  }

  .eye-btn {
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    padding: 0;
    border: none;
    background: transparent;
    color: var(--login-ink-3);
    font-size: 16px;
    cursor: pointer;
    flex: none;

    &:hover {
      color: var(--login-accent-ink);
    }
  }

  .form-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin: 8px 0 26px;

    :deep(.el-checkbox) {
      --el-checkbox-text-color: var(--login-ink-2);
      --el-checkbox-checked-text-color: var(--login-ink);
      height: auto;
      margin-right: 0;
    }
    :deep(.el-checkbox__label) {
      font-size: 13px;
    }

    .forgot-link {
      font-size: 13px;
      color: var(--login-ink-2);
      text-decoration: none;

      &:hover {
        color: var(--login-accent-ink);
      }
    }
  }

  .submit-btn {
    height: 52px;
  }

  .loading-text {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    letter-spacing: 1px;
  }
  .loading-spinner {
    width: 16px;
    height: 16px;
    border: 2px solid rgba(255, 255, 255, 0.35);
    border-top-color: #fff;
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
  }
}

.panel-foot {
  margin-top: 26px;
  text-align: center;
  font-size: 12px;
  color: var(--login-ink-3);
}

.copyright {
  position: absolute;
  z-index: 2;
  bottom: 24px;
  left: 50%;
  transform: translateX(-50%);
  font-size: 12px;
  color: var(--login-ink-3);
}

/* ---------- 面板进出场 ---------- */
// 打开：0.62s 缓出 + 0.18s 延迟，让品牌先开始上移、面板随后浮出，
// 两步读起来像一个连贯动作，而不是一起「闪」出来。
.panel-enter-active {
  transition: opacity var(--login-panel-in) ease-out,
    transform var(--login-panel-in) var(--login-ease-out);
  transition-delay: var(--login-panel-delay);
}
// 关闭：约入场的一半时长，点 × 要立刻收走，不能慢吞吞拖着
.panel-leave-active {
  transition: opacity var(--login-panel-out) ease-in,
    transform var(--login-panel-out) var(--login-ease-in);
}
.panel-enter-from,
.panel-leave-to {
  opacity: 0;
  // 时长拉长后行程也跟着放大一点，否则 0.62s 只挪 18px 会显得「慢而黏」
  transform: translateY(26px) scale(0.96);
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

/* ---------- 暗色：只换同一组变量，版式一行不动 ---------- */
:global(html.dark) .login-shell {
  /* 暗色骨架用深墨（不是纯黑），荧光绿在这种底上可以直接当文字，13.85:1。
     色块填充仍是荧光绿 + 深字；文字/描边换成荧光绿本体（深底够亮）。 */
  --login-bg: #0e100f;
  --login-grid: rgba(180, 255, 57, 0.045);
  --login-arc: rgba(180, 255, 57, 0.1);
  --login-band: rgba(180, 255, 57, 0.045);
  --login-ink: #edefe9;
  --login-ink-2: #a6aea8;
  --login-ink-3: #828a84;
  --login-surface: #171a18;
  --login-field: #20241f;
  --login-field-border: #323732;
  --login-accent: #b4ff39;
  --login-accent-dark: #c3ff61;
  --login-accent-ink: #b4ff39;
  --login-accent-on: #10160a;
  --login-accent-soft: rgba(180, 255, 57, 0.14);
  --login-shadow: 0 24px 64px rgba(0, 0, 0, 0.42);
}
// 标志是纯主题色图标（不再是深色方块），明暗两态都读 --login-accent
// （荧光绿）：亮色深字方块感、暗色直接发光，无需单独写反色覆盖。

/* ---------- 窄屏 / 矮屏收敛 ---------- */
@media (max-width: 640px) {
  .login-panel {
    width: calc(100vw - 40px);
    padding: 32px 24px 24px;
  }
  .brand-copy {
    width: 260px;
  }
  // 窄屏把整行品牌收一号，避免 4 个大字 + 图标挤出屏幕；
  // X 始终 -50% 居中，只动字号和图标尺寸，Y 保持桌面一致
  .brand-lockup {
    gap: 10px;

    .brand-mark,
    .brand-mark svg {
      width: 30px;
      height: 30px;
    }
    .brand-name {
      font-size: 27px;
      letter-spacing: 2px;
    }
  }
}

@media (max-height: 720px) {
  // 首屏整体上收，给按钮和底部版本号留出位置
  .brand-lockup {
    transform: translate(-50%, -128px);
  }
  .brand-copy {
    transform: translate(-50%, -64px);
  }
  .welcome-action {
    transform: translate(-50%, 18px);
  }
  // 矮屏空间紧：品牌行少上移一些（-252），同时把面板压薄、下移一点，
  // 两者就不会打架。面板压缩后顶边约 -164，品牌底边约 -218，间隔约 54px。
  // 只覆盖 transform，不动 opacity —— 问候语仍按 .is-login 规则原地淡出。
  .is-login .brand-lockup {
    transform: translate(-50%, -252px) scale(0.76);
  }
  .login-panel {
    margin-top: 36px;
    padding: 26px 28px 20px;
  }
  .panel-head {
    margin-bottom: 20px;
  }
  // 这里改 --login-field-h 一处，标签的初始位置和上移距离会跟着一起变，
  // 不用再为矮屏单独算一套标签坐标
  .panel-form .field {
    --login-field-h: 48px;
    margin-bottom: 16px;
  }
  .panel-form .form-row {
    margin: 6px 0 18px;
  }
  .panel-form .submit-btn {
    height: 46px;
  }
  .panel-foot {
    margin-top: 16px;
  }
}

/* ---------- 减少动态效果 ---------- */
// 系统开了「减少动态效果」就把两态位移、标签上移、边框展开全收掉。
// 状态照常切换（标签还是在上方、边框还是亮的），只是不再有位移过程：
// 既不打断操作，也照顾对动效敏感的用户。
@media (prefers-reduced-motion: reduce) {
  .login-shell {
    --login-move: 0.01ms;
    --login-panel-in: 0.01ms;
    --login-panel-out: 0.01ms;
    --login-panel-delay: 0ms;
    --login-fade: 0.01ms;
  }
  .login-shell *,
  .login-shell *::after,
  .login-shell *::before {
    transition-duration: 0.01ms !important;
    transition-delay: 0ms !important;
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
  }
}
</style>
