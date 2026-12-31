# Spike: 手机端打开时的白屏 · Mobile launch white screen

**Status: awaiting owner review** · 2026-12-31 · 相关：[#169](https://github.com/Marsuu1994/mars-workbench/issues/169)（First visit: decide per page whether to drop the skeleton）

> 语言约定：叙述用中文；产品名词、状态和代码标识保留英文（Board、skeleton、`loading.tsx`、`ensureSynced`、service worker），和代码、issue 一一对应。

## 起因 · Trigger

Owner 在 iPhone 上打开装好的 PWA：先白屏很久，然后 loading 一闪，数据马上出来。问题是白屏从哪来，是不是 PWA 自己的限制。

## 结论 · Short answer

- **白屏的大头是在等服务器。** 线上量到的一次冷启动，第一个字节用了 1648 ms。这之前浏览器没有任何内容可画。
- **PWA 的限制决定了这段时间是白色。** iOS 不用 manifest 的 `background_color`，我们又没有配启动图，所以露出来的是白底。
- **Loading 一闪也有原因。** 根 layout 等完登录和数据库才输出 HTML，所以 skeleton 出现时数据也快好了。React 还会让 skeleton 至少停 300 ms。
- **建议先做选项 A 和 C，并在 A 里带上线上分段计时。** 量完再决定要不要做 D。A 去掉等数据库的那段，C 有机会盖住剩下的冷启动，但要在手机上确认。

## 现状 · What happens on a launch

1. iOS 启动 web app，显示启动图。没有配图时显示白屏。
2. `public/sw.js` 不缓存任何东西，所以请求每次都走网络。
3. Vercel 的 function 如果睡着了，先冷启动。
4. `src/proxy.ts` 验证 session。冷启动时要先向 Supabase 取一次 JWKS（验签用的公钥）。
5. `src/app/layout.tsx` 等 `getAppShellAction()`：再验一次 session，然后 `ensureSynced` 读数据库。当天第一次打开还要跑 daily sync。
6. 到这里才输出第一段 HTML，里面有 dock 和 `src/app/kanban/loading.tsx` 的 skeleton。
7. Board 的四个查询回来，数据跟着同一个响应流到手机。

第 5 步是关键：`loading.tsx` 在根 layout 里面，layout 没返回，skeleton 就出不来。

## 数据 · Measurements

### 线上 · Production

来自 Vercel 的 function metrics，每行只有一次请求。这个 plan 只能查最近 30 分钟，所以样本很少。

| 请求 | 启动 | 第一个字节 | function 响应 |
| --- | --- | --- | --- |
| `/kanban`，owner 的 iPhone | 冷 | 1648 ms | 1373 ms |
| `/auth/login`，没登录，不读数据库 | 冷 | 1097 ms | 981 ms |
| `/api/mcp`，第 1 次 | 冷 | 1180 ms | 990 ms |
| `/api/mcp`，第 2 次 | 冷 | 1693 ms | 1535 ms |
| `/api/mcp`，第 3 次 | 冷 | 1428 ms | 1270 ms |

从这张表能推断的（不是直接量到的）：

- **冷启动本身约 1 秒。** `/auth/login` 不读数据库，冷的时候也要 981 ms。
- **登录和数据库约 0.4 秒。** 这是 `/kanban` 和 `/auth/login` 的差（1373 − 981 = 392 ms）。两边各一个样本，误差可能很大。
- **function 之外约 0.3 秒**（1648 − 1373 = 275 ms），包括路由，可能也包括 proxy。

### 本地 · Local production build

云端容器里跑 `next build` 和 `next start`，连本地 Supabase。数据库和 Auth 前面加一个代理，模拟不同的网络往返时间（RTT）。数字是中位数，只看形状，不能当成线上数字。

「现在」是 main，「A」是选项 A 的原型。每格是 skeleton 到达 / Board 数据到达，单位 ms。Skeleton 总是跟着第一个字节一起到。

| 场景 | RTT | 现在 | A |
| --- | --- | --- | --- |
| 冷启动（n=8） | 0 | 338 / 373 | 267 / 389 |
| 冷启动（n=8） | 20 | 491 / 582 | 311 / 627 |
| 冷启动（n=8） | 70 | 892 / 1239 | 410 / 1270 |
| 热启动（n=20） | 0 | 19 / 22 | 14 / 26 |
| 热启动（n=20） | 20 | 37 / 58 | 14 / 59 |
| 热启动（n=20） | 70 | 87 / 159 | 14 / 160 |
| 当天第一次打开，热（n=8） | 20 | 195 / 214 | 14 / 216 |
| 当天第一次打开，热（n=8） | 70 | 651 / 721 | 14 / 723 |

由此得出：

- **现在的第一个字节跟着数据库走。** 冷启动要等约 8 个 RTT，热启动 1 个，当天第一次打开再加约 8 个。线上每次新连接还要做 TLS，本地没有，所以线上只会更多。
- **A 之后，热启动的第一个字节和数据库无关。** 冷启动还剩约 2 个 RTT，是 proxy 取 JWKS。
- **A 不让数据更快。** 冷启动时数据反而晚了 16–45 ms。

### Skeleton 的 300 ms · #169

HTML 里 React 自带的脚本规定：内容最早在第一次绘制后 300 ms 才换掉 skeleton。所以整页打开和站内导航一样有这个下限。

- 热启动时数据早就到了，这 300 ms 是白等，正是 [#169](https://github.com/Marsuu1994/mars-workbench/issues/169) 的问题。
- 冷启动时 skeleton 是唯一能先出来的东西。去掉 Board 的 `loading.tsx`，A 就只剩一个空的外壳。
- 所以 #169 对 Board 的答案取决于这份 spike。`loading.tsx` 先留着，用 A 的线上计时再判断。

### 还没量到的 · Not measured

- **手机上实际白多久**，以及白屏里 iOS 自己占多少。只有手机录屏能看到。
- **启动图停到什么时候。** 没找到 Apple 的说明。它可能停到第一次绘制，也可能更早消失。这决定 C 能不能单独盖住冷启动。
- **线上那 0.4 秒怎么分**，以及 Supabase 在哪个 region。Function 在 `iad1`（美国东部）。
- **浏览器里的绘制时间。** 容器里没有浏览器，本地只量了 HTML 到达的时间。

## 选项 · Options

### A · 先输出外壳，数据后到

根 layout 不再 `await getAppShellAction()`，把 promise 传给 `AppShell`。侧栏和 dock 各自包在 `<Suspense>` 里等它。Skeleton 和 dock 随第一段 HTML 出来。

- **优点**：每种打开 skeleton 都更早出来，当天第一次打开最明显。用的是 Next 推荐的写法，改动集中在 layout 和 `AppShell`。也是 E 的前提。
- **缺点**：盖不住约 1 秒的冷启动。按上面的推断，线上那次大约从 1.65 秒降到 1.25 秒。
- **缺点**：HTML 开始输出后，数据库出错不能再改状态码，外壳要有自己的 error boundary。

实施，一个 PR：

1. `layout.tsx` 传 promise。`AppShell` 里拆出两个等数据的小组件。
2. Dock 的 fallback 是同样的 dock，但 Plan 先不能点：没有 `activePlanId` 时它会指向 `plans/new`。
3. 按主题 cookie 输出 `color-scheme`，这样 CSS 到达之前底色也是深色。CSS 压缩后约 41 KB，在它到达前页面不会绘制。
4. 加线上分段计时：proxy、验证 session、读 plan、Board 查询，各记一行 log。量完删掉。
5. 测试：shell 数据没到时 skeleton 和 dock 已经在。Spec 改 `design/specs/shared.md`。

### B · 不再每次冷启动都取 JWKS

`getClaims()` 可以直接收公钥。把公钥放进环境变量，proxy 和 layout 就不用去取。本地原型在 A 之上，冷启动第一个字节不再随 RTT 变（RTT 70 时 410 → 281 ms，n=6）。

- **优点**：改动只有两处。冷启动时第一个字节少等约 2 个 RTT，数据少等约 3 个。
- **缺点**：在 Supabase 撤销一把 key 之后，要改环境变量并重新部署，旧 key 才会失效。
- **缺点**：如果 Supabase 就在美国东部，RTT 只有几毫秒，省下的几乎看不见。

实施：等 A 的计时出来，proxy 那段明显才做。加环境变量，改 `src/lib/supabase/middleware.ts` 和 `src/lib/auth/getSessionClaims.ts`，并写下换 key 的步骤。

### C · iOS 启动图

给 `buildAppleWebApp` 加 `startupImage`：深色底加 logo 的 PNG，一种 iPhone 尺寸一张。

- **优点**：直接针对「白」。不碰数据流，也不影响桌面端。
- **缺点**：不让任何东西变快。启动图什么时候消失没有文档，可能只盖住一部分。
- **缺点**：尺寸必须和设备完全一致，新机型要补图。图也不会跟着 app 里选的主题变。
- **缺点**：可能要删掉主屏图标重新添加才生效。WebKit [313800](https://bugs.webkit.org/show_bug.cgi?id=313800) 里有人说在 iOS 27 beta 上新加的图标底部会多一条空白，所以先在一台设备上试。
- WebKit [311569](https://bugs.webkit.org/show_bug.cgi?id=311569) 还开着：深色模式下冷启动，启动图之后可能仍有一两帧白。

实施，一个 PR：写脚本用现有 icon 生成图，先只做 owner 的机型。录屏确认有效，再补其他尺寸。Dump 的单独图标走同一个函数。

### D · Service worker 秒开启动页

`sw.js` 预先缓存一张静态页（深色底加 skeleton）。从主屏打开时先给它，再由它跳到真正的 `/kanban`。

- **优点**：唯一不靠网络就能画出 skeleton 的办法，冷启动再久也不白。没有用户数据进缓存。
- **缺点**：多一层要维护的逻辑：登录跳转、刷新、缓存更新、和真 skeleton 保持一致。
- **缺点**：从启动页换到真页面时可能又闪一下，只有手机上能验证。没有做原型。

实施，一个 PR：静态 `public/launch.html` 读主题 cookie；`sw.js` 只拦从主屏打开的那次导航；加版本号和清理；e2e 覆盖登录过期。先在 preview 上用手机试。

### E · Cache Components 静态外壳

打开 Next 的 `cacheComponents`，外壳在 build 时生成，由 CDN 直接返回。

- **优点**：外壳不等页面的 function，是框架层面的长期方向。
- **缺点**：是全 app 的迁移。原型只打开开关、去掉 layout 里的 cookie，build 就停在 `/auth/login`，每个读请求数据的 route 都要改。
- **缺点**：proxy 仍然跑在 CDN 缓存之前，它自己的冷启动还在。主题也要改成用 inline script 设置。

实施：先做 A，再按 route 分几个 PR 迁移，每个 PR 带着自己的测试。这么大的改动需要一份自己的 spike。

### F · 避免冷启动

- **Vercel Pro**：官方说 Pro 的 production 部署在 14 天内有访问，就一直留一个实例，不用改代码。这是付费 plan，这份 spike 没有核对价格。
- **定时 ping**：用外部定时器每几分钟请求一次。不用换 plan，但会持续占用 function 用量，也不保证每次都热。

实施：Pro 只需要在 Vercel 换 plan；ping 需要一个外部定时器和一个不读数据的 endpoint。两种都留到 A 的计时说明冷启动有多频繁之后。

## 对比 · Comparison

| 选项 | 等数据库的白 | 冷启动的白 | 工作量 | 主要风险 |
| --- | --- | --- | --- | --- |
| A 先输出外壳 | 去掉 | 不变 | 小 | 外壳的出错处理 |
| B 固定 JWKS | 少 2 个 RTT | 不变 | 很小 | 撤销 key 要重新部署 |
| C 启动图 | 可能盖住 | 可能盖住 | 小 | iOS 行为没有文档 |
| D 启动页 | 盖住 | 盖住 | 中 | 换页时可能闪 |
| E 静态外壳 | 去掉 | 部分 | 大 | 全 app 迁移 |
| F 避免冷启动 | 不变 | 去掉或减少 | 很小 | 费用或用量 |

建议的顺序：

1. A，带线上分段计时。它对每次打开都有用，也给后面的决定提供数据。
2. C，先做一个机型，看启动图停到什么时候。
3. 如果启动图盖不住冷启动，再做 D。B、E、F 等数据。

和 [#214](https://github.com/Marsuu1994/mars-workbench/pull/214) 不冲突：它管 app 还活着、切回来超过 60 秒的情况。iOS 杀掉 app 之后再打开，走的是这里的路径。

## 手机录屏 · What to record

A 之前和之后各录一次，才能比较手机上的效果：

1. 至少 15 分钟不用 app，让服务器睡着。
2. 从 app switcher 里划掉 Mars Workbench，打开系统录屏。
3. 从主屏点开，等 Board 出来。
4. 马上再划掉、再点开一次。这次服务器是热的。
5. 记下时间，并在 30 分钟内发出来，这样还能对上 Vercel 的数据。

## 待定问题 · Open questions

1. **先做哪几个？** 建议 A，然后 C。
   - A 单独：等数据库的那段没了，冷启动仍有约 1 秒白。
   - A 加 C：再试着用启动图盖住剩下的，可能要重新添加主屏图标。
   - 直接做 D：白屏去得最彻底，但逻辑最多，要在手机上反复试。
2. **A 的 fallback 里，Plan 在数据到之前怎么显示？** 建议显示但不能点。另一种是整个 dock 等数据，代价是 dock 会晚一点跳出来。
3. **Board 的 `loading.tsx` 是否先留着，等 A 的线上计时再回答 #169？** 建议留。
4. **Supabase 项目在哪个 region？** Dashboard 的项目设置里能看到。如果不在美国东部，B 和换 region 都值得重新算。

## 来源 · Sources

- [web.dev: PWA enhancements](https://web.dev/learn/pwa/enhancements)：没有启动图时 iOS 显示白屏；尺寸必须完全一致。
- [firt.dev: iOS PWA compatibility](https://firt.dev/notes/pwa-ios/)：iOS 不支持 `background_color`。
- [Vercel: Scale to one](https://vercel.com/blog/scale-to-one-how-fluid-solves-cold-starts)：Pro 和 Enterprise 的常驻实例。
- `node_modules/next/dist/docs/` 里的 `authentication-with-cache-components.md` 和 `cdn-caching.md`：外壳和 proxy 的顺序。
