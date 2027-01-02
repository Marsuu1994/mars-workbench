# Spike: 生产环境的报错追踪 — Sentry

**Status: awaiting owner review** · 2026-12-21 · 回答 issue #179 *Track production errors* · 基于 main `6296fa9`（#194）· 相关：`src/mcp/middleware/runTool.ts`、`src/hooks/useOptimisticTasks.ts`、`next.config.ts`、`src/lib/prisma.ts`

> 语言约定：叙述用中文；产品名、SDK API、文件名、env 变量和代码标识保留英文（Sentry、DSN、issue、breadcrumb、`onRequestError`、`captureException`、`runTool`），和代码、Sentry 控制台一一对应。

这份 spike 分六部分：

1. 起因和现状
2. 需要什么
3. Sentry 101：概念加通用代码示例，给没用过 Sentry 的读者
4. 在本项目里怎么接
5. 几个方案的对比
6. 实施计划和待 owner 决定的问题

**结论先行**：推荐方案 A，接 Sentry 免费档，只管报错和告警。

- 服务端：报错由 Next.js 的 `onRequestError` 自动交给 Sentry。
- MCP 工具：报错在 `runTool` 里手动上报。
- 客户端：崩溃由 `global-error.tsx` 上报。
- 告警：新 issue 发邮件给 owner。
- Sentry 抓不到的平台级问题（比如 Vercel 的 300 秒超时）：继续交给已有的每日巡检。
- 日志保留、指标、tracing：这一期都不做。

## 起因和现状

三次生产问题，都是 owner 自己撞上才知道的，发生时没有任何通知：

1. **2026-10-30**：手机 PWA 上把一张 daily 卡拖到 Done，页面变成 Next.js 的 "Application error"。写入其实成功了，但没有日志或报告能说明为什么崩（就是 issue #179 的起因）。
2. **10-07 起**：`/api/mcp` 的 POST 在 Vercel 上超时（300 秒）了 285 次，两个多月没人发现。原因是 MCP 的 `subscriptions/listen` 流不关，PR #149 修了。
3. **12-02**：随机 mark done 一个任务后页面崩溃，屏幕上只有一个 digest 编号。原因是 Supabase pooler 的 session 模式连接被占满（`EMAXCONNSESSION`），PR #152 加上把 `DATABASE_URL` 切到 transaction 模式修了。

现在能用来查问题的东西：

- **Vercel Observability › Errors**：按类型归类的运行时报错，能往回看 7 天左右。第 2、3 次就是从这里查到的。缺点是要人记得去看。
- **Vercel Logs**：单条日志。Hobby 计划只留 1 小时，出事后很快就查不到细节。
- **Claude 的两个定时任务**（12-21 建）：每天早上用 Vercel connector 查一次运行时报错，每周一汇总一次，有新问题才推送到手机。最多晚一天知道，而且只看得到服务端。
- **代码里**：`runTool` 和几个客户端写入失败时 `console.error`，打到 Vercel Logs（服务端，1 小时）或浏览器控制台（客户端，谁也看不到）。没有 `error.tsx`，也没有 `global-error.tsx`。

所以现在是「事后能补查一部分，但没人主动告诉你，细节也留不住，客户端完全是盲区」。

## 需要什么

按「出了事你要什么」分四块：

| 块 | 回答的问题 | 现在 |
| --- | --- | --- |
| 1. 报错和堆栈 | 哪里崩了，为什么 | Vercel 有归类，但客户端没有，生产的报错信息被 Next.js 隐藏成 digest |
| 2. 日志 | 出事前后发生了什么 | 只留 1 小时 |
| 3. 指标 | 崩之前有没有苗头（连接数、耗时） | 没有 |
| 4. 告警 | 前三样出问题时推给我 | 只有每日巡检 |

这是 owner 一个人用的 app。完整的日志加指标加 tracing 栈维护成本高，价值不大。第 1 块和第 4 块最缺，而且一个工具就能补上。

### 「出事当下就收到通知」之后，还需要「事后查得清」吗？

大部分情况下不用单独做。Sentry 的每一条报错本身就带着「出事前发生了什么」：

- **堆栈**：上传 source map 后是原始的 TypeScript 文件和行号。
- **breadcrumbs**：报错之前同一个请求（服务端）或同一个页面（客户端）里的 `console` 输出、`fetch` 请求、页面跳转，SDK 自动记录。
- **上下文**：路由、`routeType`（`render` / `action` / `route`）、浏览器和系统、release（哪次部署）、user id。

拿第 3 次为例：Sentry 里会直接看到 `EMAXCONNSESSION` 的完整报错、它出在 `/kanban` 的哪个 server action、哪次部署、同一个函数实例之前打过什么日志。这已经够定位了。

真正需要「按时间翻日志」的，是那种没有抛错、只是变慢或者行为不对的问题。到那时再考虑 Sentry Logs（见方案 B）。

### 把日志写进自己的数据库？

不推荐：

- **出事时它也挂了**：最需要日志的时候，往往就是数据库出问题的时候。第 3 次正是连接池满了，日志写不进去，还会再多占一个连接。
- **和业务抢资源**：日志写入占 Supabase 的连接、存储和计算，免费档的额度本来就紧。
- **得自己造工具**：查询、归类、告警、保留期限都要自己写，这正是 Sentry 这类服务替你做的事。

## Sentry 101

Sentry 是一个托管的报错追踪服务。应用里装上它的 SDK，报错发生时 SDK 把报错和上下文发到 Sentry，Sentry 归类、存起来，按你设的规则通知你。

### 核心概念

- **DSN**（Data Source Name）：一个 URL，告诉 SDK 把数据发到哪个 Sentry project。它不是密钥，可以出现在浏览器代码里，最坏情况是别人往你的 project 里发垃圾数据。
- **Event**：一次报错（或一条消息）。SDK 每捕获一次就发一个 event。
- **Issue**：Sentry 把堆栈相同的 event 归成一个 issue。同一个 bug 出现 100 次，是 1 个 issue、100 个 event。告警和处理都以 issue 为单位：新 issue 出现、已解决的 issue 又出现（regression）、某个 issue 一小时内出现超过 N 次，都可以触发通知。
- **Environment**：`production`、`preview`、`development`，用来过滤。
- **Release**：这个 event 来自哪个版本，一般用 git commit SHA。在 Vercel 上 SDK 会自动读出来。有了它，Sentry 能告诉你某个 issue 从哪次部署开始出现。
- **Source map**：生产代码是压缩过的，堆栈里只有 `a.js:1:23456`。构建时把 source map 上传到 Sentry（需要 `SENTRY_AUTH_TOKEN`），堆栈就会显示回原始文件和行号。Source map 只上传给 Sentry，不对外公开。
- **Breadcrumbs**：报错前的足迹，SDK 自动记录，见上一节。
- **Tags 和 context**：你自己加的键值对，比如 `mcp.tool: create_plan`。可以按 tag 搜索和过滤。
- **Sampling**：报错默认 100% 上报。性能 tracing 一般只采样一部分（`tracesSampleRate: 0.1` 表示 10%），设为 0 就不采。

### 免费档（Developer）能用什么

2026-12-21 从 [sentry.io/pricing](https://sentry.io/pricing) 查到：

- 每月 5,000 个报错 event
- 5 GB 日志，500 万个 tracing span，50 个 session replay
- 1 个用户，数据保留 30 天
- 告警只能发邮件，不能发 Slack
- 1 个 uptime monitor 和 1 个 cron monitor

付费的 Team 档是每月 $26（年付）或 $29（月付）。

一个人用的 app，正常情况下每月的报错远到不了 5,000。如果某个 bug 在循环里疯狂报错，超出额度后当月剩下的 event 会被丢弃，不会扣钱。

### 通用代码示例

下面是脱离本项目的示例，说明 SDK 的几个基本用法。

**初始化**（每个运行环境一次，服务端、浏览器各一份）：

```ts
import * as Sentry from '@sentry/nextjs';

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  environment: process.env.VERCEL_ENV ?? 'development',
  tracesSampleRate: 0, // 只要报错，不要性能 tracing
  sendDefaultPii: false, // 不自动带上 IP、cookie、请求头
});
```

**自动捕获**：没被 catch 的报错会被 SDK 自动抓到，不用写代码。

**手动上报一个被 catch 住的报错**：catch 住报错又不往外抛时，SDK 看不到它，要自己报。

```ts
try {
  await chargeCard(order);
} catch (error) {
  Sentry.captureException(error, {
    tags: {feature: 'checkout'},
    extra: {orderId: order.id},
  });
  return {error: 'paymentFailed'};
}
```

**标记是谁遇到的**：只放 id，不放邮箱。

```ts
Sentry.setUser({id: userId});
```

**在一段代码里加上下文**：只影响这个 scope 里发出的 event。

```ts
Sentry.withScope(scope => {
  scope.setTag('mcp.tool', 'create_plan');
  Sentry.captureException(error);
});
```

**结构化日志**（方案 B 才用）：

```ts
Sentry.logger.info('Plan created', {planId, habitCount});
```

### Next.js 上它挂在哪几个地方

按 Sentry 的 [Next.js 手动接入文档](https://docs.sentry.io/platforms/javascript/guides/nextjs/manual-setup/)（Next.js 15+、App Router、Turbopack），一共五个文件：

| 文件 | 作用 |
| --- | --- |
| `instrumentation-client.ts` | 浏览器端 `Sentry.init`。导出 `onRouterTransitionStart` 是给 tracing 用的，不开 tracing 可以不要 |
| `sentry.server.config.ts` / `sentry.edge.config.ts` | Node 和 Edge 运行时各自的 `Sentry.init` |
| `instrumentation.ts` | Next.js 的约定文件。`register()` 按运行时加载上面两个之一；`export const onRequestError = Sentry.captureRequestError` 让 Next.js 在服务端每次报错时交给 Sentry |
| `app/global-error.tsx` | 根布局崩溃时 Next.js 显示的页面。在里面 `Sentry.captureException(error)`，客户端的渲染崩溃才能报上去 |
| `next.config.ts` | 用 `withSentryConfig` 包一层，构建时上传 source map |

`onRequestError` 是关键：Next.js 在 Server Component 渲染、route handler、server action、proxy 里报错时都会调用它，`context.routeType` 分别是 `render`、`route`、`action`、`proxy`（见 Next.js 16 的 instrumentation 文档）。所以服务端大部分报错不需要改业务代码。

## 在本项目里怎么接

### 每个报错来源各由谁接

| 来源 | 例子 | 由谁上报 | 要改代码吗 |
| --- | --- | --- | --- |
| Server Component 渲染 | 打开 `/kanban` 时 DAL 查询失败 | `onRequestError` | 不用 |
| Server action 里意料之外的报错 | 第 3 次的 `EMAXCONNSESSION` | `onRequestError`。我们的 action 只把意料之中的错误（表单校验、`TemplateNotFoundError`）作为 `{error}` 返回，其他的往外抛，所以 Next.js 能看到 | 不用 |
| Server action 返回的 `{error}` | 表单校验不过 | 不上报，这是正常流程 | 不用 |
| MCP 工具 | `create_plan` 里数据库报错 | `runTool` 把非 `PlanningError` 的报错 catch 住，返回通用的 `MCP_ERROR.UNEXPECTED`，Next.js 看不到。要在那里加 `Sentry.captureException`，带上工具名 | 要，一处 |
| 客户端渲染崩溃 | 第 1 次的 "Application error" | `global-error.tsx` | 要，新文件 |
| 客户端里没 catch 的报错 | 事件处理函数抛错 | `instrumentation-client.ts` 里的 SDK 自动抓 | 不用 |
| 客户端写入失败 | `useOptimisticTasks` 的 catch | 如果是 server action 在服务端抛的错，服务端已经报过了；剩下的是网络断开之类，不值得报。保持 `console.error`，它会成为下一个报错的 breadcrumb | 不用 |
| 平台级问题 | Vercel 的 300 秒超时、函数被 OOM 结束 | Sentry 看不到，因为函数是被 Vercel 直接结束的，不经过 Next.js | 交给每日巡检 |
| 数据库层 | 连接数逼近上限 | Supabase 控制台的数据库报表 | 不用 |

### 代码改动草图

**`src/instrumentation.ts`**（项目用 `src/app`，所以放在 `src/` 下）：

```ts
import * as Sentry from '@sentry/nextjs';

export const register = async () => {
  if (process.env.NEXT_RUNTIME === 'nodejs') await import('../sentry.server.config');
  if (process.env.NEXT_RUNTIME === 'edge') await import('../sentry.edge.config');
};

export const onRequestError = Sentry.captureRequestError;
```

**`sentry.server.config.ts`**（edge 那份一样）：

```ts
import * as Sentry from '@sentry/nextjs';

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  // Only deployed builds report. Local dev, CI and tests have no DSN, so the
  // SDK stays off without a branch of our own.
  enabled: Boolean(process.env.NEXT_PUBLIC_SENTRY_DSN),
  environment: process.env.VERCEL_ENV,
  tracesSampleRate: 0,
  sendDefaultPii: false,
});
```

**`src/mcp/middleware/runTool.ts`** 的 catch：

```ts
} catch (error) {
  if (error instanceof PlanningError) return buildErrorResult(error.message);
  if (error instanceof TemplateNotFoundError) { … }
  Sentry.captureException(error, {tags: {'mcp.tool': toolName}});
  console.error('MCP tool failed:', error);
  return buildErrorResult(MCP_ERROR.UNEXPECTED);
}
```

`runTool` 现在拿不到工具名，要多一个参数，每个工具文件调用时传进来。

其余几处：

- **`src/app/global-error.tsx`**：照 Sentry 文档的写法，`useEffect` 里 `Sentry.captureException(error)`。它显示的页面本身属于 issue #178（error handling 的 presentation 部分），这一期只放一个最简单的版本，文案走 next-intl。
- **`next.config.ts`**：现在已经是 `withNextIntl(nextConfig)`，改成 `withSentryConfig(withNextIntl(nextConfig), {org, project, authToken: process.env.SENTRY_AUTH_TOKEN, silent: !process.env.CI, widenClientFileUpload: true})`。
- **用户**：在 `getCurrentUserId` 之后 `Sentry.setUser({id: userId})`，只有 Supabase 的 user id。`sendDefaultPii: false` 让 SDK 不带 IP 和请求头。

### 环境变量和账号

| 变量 | 放在哪 | 说明 |
| --- | --- | --- |
| `NEXT_PUBLIC_SENTRY_DSN` | Vercel，Production（要不要 Preview 见 Q4） | 本地、CI 不设，SDK 就不启用 |
| `SENTRY_AUTH_TOKEN` | Vercel，构建时用 | 上传 source map。是密钥，不进仓库 |
| `SENTRY_ORG` / `SENTRY_PROJECT` | Vercel，或直接写在 `next.config.ts` | 不是密钥 |

建账号有两条路：

- **Vercel Marketplace 原生集成**：在 Vercel 里一键建 Sentry 账号和 project，环境变量自动填好，账单走 Vercel。只适用于还没有 Sentry 账号的人。
- **在 sentry.io 注册，再装 Sentry 的 Vercel 集成**：账号在 Sentry 那边，集成也会自动填 `SENTRY_ORG`、`SENTRY_PROJECT`、`SENTRY_AUTH_TOKEN`、`NEXT_PUBLIC_SENTRY_DSN`。

两条路 Sentry 文档都列了 Developer 档，但没有明说免费档能不能走 Marketplace，要建的时候确认（Q2）。

### 几个要注意的地方

- **广告拦截**：有些浏览器插件会拦 `*.sentry.io` 的请求，客户端报错就丢了。Sentry 的 `tunnel` 选项把上报改成发到我们自己的域名再转发。owner 的 iPhone Safari 一般不拦，先不开，发现客户端报错收不到再加。
- **Service worker**：`public/sw.js` 是空的 fetch 处理，不拦截请求，不影响上报。
- **构建时间**：上传 source map 会让 Vercel 的构建变长，多多少没实测，实施时看一眼。
- **测试**：本地和 CI 没有 DSN，SDK 不启用，现有测试不受影响。`runTool` 的上报可以在 unit test 里 mock `@sentry/nextjs` 验证。
- **依赖升级**：`@sentry/nextjs` 和 Next.js 的大版本绑得比较紧，以后升 Next.js 要一起看 Sentry 的兼容性。

## 方案对比

| | A. Sentry 只管报错（推荐） | B. A 加 Sentry Logs 和 tracing | C. 不接 Sentry，只靠巡检 | D. 升 Vercel Pro，用 Drains |
| --- | --- | --- | --- | --- |
| 当下收到通知 | 是，邮件 | 是 | 否，最多晚一天 | 要另接告警服务 |
| 客户端报错 | 有 | 有 | 没有 | 没有 |
| 完整堆栈 | 有 | 有 | 只有 Vercel 的归类 | 只有日志 |
| 翻日志 | breadcrumbs，只在报错时 | 30 天 | 1 小时 | 随目的地 |
| 平台级超时 | 靠巡检 | 靠巡检 | 有 | 有 |
| 花费 | 免费 | 免费档内 | 每次巡检一个 session 的额度 | Pro 的月费，外加 Drains 每 GB $0.50 |
| 代码改动 | 五个文件加 `runTool` | A 的基础上，在关键路径加 `Sentry.logger`，开 tracing 采样 | 无 | 无 |

- **A**：补上最缺的两块，改动小，一个 PR。缺点：多一个第三方服务和依赖；平台级问题还是要靠巡检。
- **B**：A 之上再加日志和性能。现在没有具体问题需要它，等出现「没抛错但行为不对」的问题再加，A 的接入已经为它铺好路。
- **C**：零改动，但客户端是盲区，而第 1 次就是客户端的问题。
- **D**：Drains 只在 Pro 和 Enterprise 计划上有（[Vercel 文档](https://vercel.com/docs/drains)）。为了日志升级计划，对一个人用的 app 不划算。

## 实施计划（方案 A）

一个 PR：

1. owner 建 Sentry 账号和一个 Next.js project，拿到 DSN，在 Vercel 加上环境变量（或者走集成自动加）。这一步要 owner 自己做，agent 没有 Sentry 账号。
2. 装 `@sentry/nextjs`，加 `instrumentation.ts`、`instrumentation-client.ts`、`sentry.server.config.ts`、`sentry.edge.config.ts`、`global-error.tsx`，包 `next.config.ts`。
3. `runTool` 加上报和工具名参数，unit test 覆盖。
4. 文档：`design/baseline.md` › Architecture Decision 加一段「报错怎么上报」；`.env.example` 注释说明本地不需要 DSN。PR 写 `Closes #179`，并在 issue #178 上说明 `global-error.tsx` 已经有了、只差它的样子和文案。
5. 部署后验证：在 preview 上故意触发一次服务端报错和一次客户端报错，确认 Sentry 里看得到、堆栈是原始文件、邮件收到了。触发用的代码不合进 main。
6. 在 Sentry 里设告警：新 issue 和 regression 发邮件（默认规则基本就是这样）。

之后：

- 每日巡检保留，只看 Sentry 看不到的平台级问题。如果 Sentry 有可用的 MCP connector，巡检也可以顺便读 Sentry 的 issue，把两边汇总成一条推送（要接的时候再确认这个 connector 的情况）。
- issue #178 做 `error.tsx` 时，记得在里面也上报。

## 待 owner 决定的问题

1. **方案**：A、B、C 还是 D？推荐 A。
2. **账号**：走 Vercel Marketplace 一键建，还是在 sentry.io 注册再装集成？推荐先看 Marketplace 是否提供免费档，有的话走它，环境变量全自动。
3. **客户端 Session Replay**：要不要开？它会录下报错前用户在页面上的操作（默认遮住所有文字和输入），免费档每月 50 次。推荐先不开：一个人用的 app，自己知道刚才点了什么。
4. **Preview 部署要不要上报**？推荐要，environment 标成 `preview`，告警只针对 `production`。这样验证 Sentry 接入本身也能在 preview 上做。
5. **告警渠道**：免费档只能发邮件。够用吗，还是希望推到手机？如果要推手机，可以让每日巡检读 Sentry，再由它推送。
6. **每日巡检**：接上 Sentry 后保留、缩小到只看平台级问题，还是停掉？推荐保留，因为 300 秒超时这类问题只有它能看到。
