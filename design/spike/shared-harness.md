# Spike: workbench 和 portfolio 共用一套 harness

**Status: awaiting owner review** · 第 2 版 2026-12-12（第 1 版 2026-12-01，同一分支，这一版整篇重写成图 + 表的形式）· 回答 tracker 条目 *Harness engineering › Share one harness with mars-portfolio*

> 语言说明：正文中文；仓库名、文件路径、脚本名和 Claude Code 的概念（skill / subagent / hook / plugin / project thread）保留英文，和仓库里的叫法一一对应。
>
> 怎么读：只想做决定，读"一分钟版"和"六个方案放在一张表里"；想看某个方案落地是什么样，读"方案逐个看"里那一节。图是 Mermaid，GitHub 网页和手机浏览器打开这个文件时直接显示成图。

## 一分钟版

- **harness 是什么**：告诉 AI agent 在这个仓库里怎么干活的那一套东西：规则（`AGENTS.md`）、技能（`.claude/skills/`）、审查员（`.claude/agents/`）、CI 里的检查脚本、工具版本的固定（npm、Node）。可以把它想成两家店共用的一本员工手册。
- **现在的问题**：`mars-portfolio` 的手册是 11 月 19 日从 `mars-workbench` 复印过去的。之后哪边改了规则，都要有人记得手抄给另一边。到今天手抄过 4 次，每次都漏一些。
- **已经出过事**：12 月 9 日 Vercel 的构建机换了新版 npm，两个仓库的预览部署都因为 npm 版本对不上而失败。portfolio 12 月 10 日加了 `vercel.json` 修好了；workbench 没有跟，它 main 上到今天还没有这个文件，最近一次分支预览（12 月 9 日晚）仍然是 `EBADDEVENGINES` 失败。
- **想要的结果**：规则只在一个地方改，改完两边都收到；每个仓库都看得清自己跟到了哪个版本；没人能偷偷只改一边。
- **建议**：方案 D。新建一个小仓库 `mars-harness` 当"手册原件"，两边各放一份副本，原件一改就自动给两边各开一个"同步 PR"，CI 过了 Mars 点合并。理由是它是唯一一个本地 session、云端 project thread、Codex、CI、Vercel 都不用改任何设置就能用的方案。
- **不管选哪个都要先做**：把每个共享文件里"通用的做法"和"这个项目特有的事实"拆开（见"第 0 步"）。不拆，没有任何机制能共享，因为两边的文件现在本来就不一样。
- **要 Mars 定的**：Q1–Q9，在最后一节，大部分有默认建议。

## 名词小抄

| 词 | 意思 |
| --- | --- |
| harness | agent 干活用的规则、技能、审查员、检查脚本、工具版本固定的总称 |
| 源头 / 副本 | 规则唯一被修改的地方叫源头；放在每个仓库里给工具读的那份叫副本 |
| sync PR（同步 PR） | 把源头的新版本拷进某个仓库的 pull request，和普通 PR 一样过 CI、由 Mars 合并 |
| lock 文件 | `harness.lock.json`，记下这个仓库的副本来自源头的哪个版本、每个文件的指纹（hash） |
| `check:harness` | 一条 CI 检查：副本的指纹和 lock 对不上就失败，意思是"有人只改了副本" |
| submodule / subtree | git 自带的两种"把另一个仓库装进这个仓库"的办法 |
| plugin | Claude Code 打包分发 skill、subagent、hook 的格式，装在账号或机器上 |
| project thread | Claude 的 Projects 里由协调 session 开出来的云端 thread，Mars 现在大部分工作在这里做 |
| Codex | 另一个读 `AGENTS.md` 的 coding agent；它不认 Claude Code 的 plugin 和 `@` 导入 |

## 现在的样子

### 两个仓库怎么关联

```mermaid
flowchart LR
  WB["mars-workbench<br/>harness 副本 A"]
  PF["mars-portfolio<br/>harness 副本 B<br/>文件顶部写 Adapted from workbench@sha"]
  M(("Mars 或<br/>某个 session"))
  WB -- "有人记得时：手工抄过去" --> M
  M -- "手工改写成 portfolio 的说法" --> PF
  PF -- "有人记得时：反向抄回来" --> M
  M -- "手工改写成 workbench 的说法" --> WB
```

没有哪一边是"原件"：两边都在改，靠人记得互相抄。

### 时间线：每次同步都是手工，每次都有漏

```mermaid
timeline
  title harness 的复印和手抄
  11-19 : portfolio 从 workbench@3f741cc 复印 harness
  11-25 : 手抄 workbench 到 portfolio（e5cf4b4，spec 相关的 skill 和 agent）
  11-30 : 手抄 workbench 到 portfolio（7be9ff0，mockup 链接检查）
  12-01 : 手抄 workbench 到 portfolio（be5171c，Mockup links 工作流）
  12-03 : 反向手抄 portfolio 到 workbench（PR 144，5 个 skill 和 agent 的改进）
  12-03 到 12-10 : portfolio 又改了 5 条以上规则，没有回到 workbench
  12-09 : Vercel 换 npm，两边预览部署都失败
  12-10 : portfolio 加 vercel.json 修好，workbench 至今没修
```

### 数字

- **35 个文件**在 portfolio 里写着来自 workbench（还有 `package.json`、`tsconfig.json`、`.prettierrc.json`、`.nvmrc` 这 4 个写不了注释的也是拷的）。
- **改得很勤**：11 月 18 日以来 workbench 合并了 21 个 PR，其中 15 个改了 harness 的路径；portfolio 同期有 54 个 commit 改了 harness 的路径。
- **现在两边已经不同步的规则**（portfolio 有、workbench 没有）：

| portfolio 的改动 | 日期 | 是什么 |
| --- | --- | --- |
| `c2284fd` | 12-10 | `vercel.json` 让 Vercel 先装 `package.json` 固定的 npm，再装依赖 |
| `3982985`、`9c12f8b` | 12-03 | spec item 的每个 bullet 有自己的 sub-ID，以及"不重复"规则 |
| `29d169c` | 12-10 | 测试标题用 spec item 的完整 ID |
| `56ecdce` | 12-10 | 云端 session 不用系统给的随机分支名 |
| `862aea6` | 12-10 | 一个任务需要改 harness 时，先问 Mars 是放进当前 PR 还是开 issue |

## 第 0 步：不管选哪个方案都要先做的拆分

所有机制（submodule、subtree、plugin、同步脚本）都只能共享**一字不差**的文件。现在两边的同名文件大多只差几行项目事实，所以第一步是把它们拆开：

```mermaid
flowchart LR
  subgraph today["今天：一个文件里混着两种东西"]
    F["ui-verifier.md<br/>通用步骤：起 dev server、逐条检查、给 PASS / FAIL / UNSURE<br/>+ 项目事实：打开 /design 还是 /、先跑 setup 还是 npm install"]
  end
  subgraph after["拆完以后"]
    S["ui-verifier.md（共享，两边一字不差）<br/>通用步骤 + 一句：按 project.md 起服务、打开页面"]
    P1["workbench 的 .claude/context/project.md<br/>Design Console、npm run setup、四层测试"]
    P2["portfolio 的 .claude/context/project.md<br/>站点页面、npm install、两个主题"]
  end
  F --> S
  F --> P1
  F --> P2
  S -. "指向" .-> P1
  S -. "指向" .-> P2
```

这和 `AGENTS.md › Adding a rule` 的"一条规则只有一个家，其他地方只放指针"是同一个思路。

按今天两边同名文件的差异行数分三档（12-12 重算）：

| 档 | 文件（举例） | 差几行 | 怎么处理 |
| --- | --- | --- | --- |
| A · 几乎一样 | `reviews/AGENTS.md`、`reviews/README.md`、`scripts/check-review-log.mjs`、`scripts/check-mockup-links.mjs`、`scripts/githubApi.mjs`、两个 workflow（review-log、mockup-links）、reviewer 的 hook（`.claude/hooks/reviewerCommands.mjs`、`.claude/settings.json`） | 0–4 | 去掉顶部的来源注释就能共享 |
| B · 同样的步骤，差项目事实 | 3 个 subagent、2 个 context、4 个 skill、`design/spike/README.md`、`.github/actions/setup`、`.github/actions/chromium` | 4–24 | 把项目事实搬进 `project.md`，每个文件改几行 |
| C · 真的分叉了 | `AGENTS.md`、`design/specs/README.md`、`design/README.md`、`test/README.md`、`ci.yml`、`checkSpec`、`specCoverage`、ESLint / Vitest / Playwright / Next.js 配置 | 42–384 | v1 不共享；配置文件本来就是项目事实。三个 README 里通用的部分以后再拆（Q3） |

`AGENTS.md` 单独决定（Q2）：它是每个 session 自动加载的那一份，两边有大段一样（Documentation Style、Adding a rule、Coding Conventions 的大部分），但 Project Overview、Tech Stack、Layers、Commands 完全是各自的。

**第 0 步的准备清单**（任何方案都一样）：

1. 列出受管文件清单：A 档 + B 档，约 20 个文件。
2. 写两份 `.claude/context/project.md`：怎么装依赖、怎么起 dev server、验证打开哪个页面、UI 的真相在哪、有哪些测试层、改哪类代码前读哪些设计文档、未完成的工作记在哪（workbench 是 `design/tracker.md`，portfolio 是 GitHub issues）。
3. 把 B 档文件改写成只引用 `project.md`，两边逐字对齐。
4. 把上面"已经不同步"表格里的 5 条规则先补齐到两边，作为共享的起点。

## 六个方案放在一张表里

| 方案 | 一句话 | 改一条规则要几步 | 云端 project thread | CI / Codex / Vercel | 前期准备 | 最大的代价 |
| --- | --- | --- | --- | --- | --- | --- |
| 0 · 手工 + 报警 | 还是手抄，但每周自动比一次，有差异就开 issue | 2 个仓库各一个 PR | 不受影响 | 不受影响 | 一个 workflow | 活还是人干，只是不再漏 |
| A · submodule | 原件仓库挂进两边的 `harness/` 目录 | 3 步：改原件 → 推 → 回来改指针 | 要实测 thread 会不会拉 submodule | CI 要加 `submodules: true` | symlink 接到真实路径 | 每个 checkout 多一步，symlink 在各工具里表现不一 |
| B · subtree | 原件仓库的文件整体拷进两边的一个子目录 | 2 步，但反向推回很难 | 正常 | 正常 | symlink 接到真实路径 | 合并 commit 乱，看不出跟到哪个版本 |
| C · plugin | skill 和 agent 打包成 plugin，装在 Mars 的账号上 | 1 步，但所有仓库同时生效 | 账号级 plugin 能用；仓库里声明的不行 | Codex、CI 都读不到 | 打包、改名字（带命名空间） | 只管得了 `.claude/` 的一部分，`AGENTS.md`、CI 脚本仍要另一种办法 |
| **D · 原件仓库 + 同步 PR（建议）** | 新建 `mars-harness`，两边放普通副本，原件一改自动开同步 PR | 2 步：改原件 → 合两个自动开出来的 PR | 正常 | 正常 | 新仓库、同步脚本、一个有写权限的 token | 多一个仓库；在产品 PR 里顺手改规则要拆成两个 PR |
| E · workbench 当原件 | 同 D，但原件就是 workbench 自己 | workbench 里 1 步；portfolio 里 2 步 | 正常 | 正常 | 同步脚本、token | 只能单向；以后第三个仓库要依赖一个产品仓库 |

怎么选，可以按这张图走：

```mermaid
flowchart TD
  Q1{"愿意多维护一个小仓库吗？"}
  Q2{"能接受 portfolio 的改进<br/>要回 workbench 开 PR 才能共享吗？"}
  Q3{"只是想先别再漏，<br/>暂时不想改流程？"}
  Q1 -- "愿意" --> D["D · 原件仓库 + 同步 PR"]
  Q1 -- "不愿意" --> Q2
  Q2 -- "能" --> E["E · workbench 当原件"]
  Q2 -- "不能" --> Q3
  Q3 -- "是" --> Z["0 · 手工 + 报警"]
  Q3 -- "不是" --> D
```

A、B、C 不在图上：A 和 B 都要用 symlink 把文件接到 Claude Code 读取的固定路径，C 管不了规则文字和 CI，三者都比 D 多一层麻烦而不多给什么。

## 方案逐个看

每个方案回答同样四个问题：仓库之间怎么连、改一条规则怎么流到两边、前期准备、怎么从今天迁过去。

### 方案 0 · 保持手工，加一个漂移报警

**仓库关系**：和今天一样，只是两边各多一个每周跑一次的 GitHub Action，拿受管文件和对方 main 上的同名文件比（两个仓库都是公开的，读对方不需要 token）。

```mermaid
flowchart LR
  WB["mars-workbench"] <-- "仍然手抄" --> PF["mars-portfolio"]
  A1["每周 drift-check"] -. "读对方 main，比受管文件" .-> WB
  A1 -. "有差异：开一个 harness drift issue" .-> PF
```

**改一条规则怎么流**：在一边改完合并 → 最迟一周后报警开 issue → 有人照 issue 去另一边开 PR。

**前期准备**：第 0 步的拆分（不拆的话，报警每周都会响，因为两边本来就不一样）；一个比较脚本和一个 workflow。

**迁移**：第 0 步 → 两边各加 workflow → 完。

**好处**：最小改动，不新建仓库，不加 token，随时可以升级成 D（D 的第 0 步和受管清单可以直接复用）。

**代价**：手抄的活一点没少，只是不会漏超过一周；两边仍可能各自改同一个文件，然后要人来合。

### 方案 A · git submodule

**仓库关系**：`mars-harness` 作为 submodule 挂在两边的 `harness/` 目录下，两边各自记一个"指向原件第几版"的指针。

```mermaid
flowchart LR
  H["mars-harness<br/>原件"]
  subgraph WB["mars-workbench"]
    WS["harness/ 目录<br/>指向 mars-harness 某个 commit"]
    WL[".claude/skills/xxx<br/>symlink 指到 harness/"]
  end
  subgraph PF["mars-portfolio"]
    PS["harness/ 目录<br/>指向 mars-harness 某个 commit"]
    PL[".claude/skills/xxx<br/>symlink 指到 harness/"]
  end
  H -- "submodule" --> WS
  H -- "submodule" --> PS
  WS --> WL
  PS --> PL
```

**改一条规则怎么流**：

```mermaid
sequenceDiagram
  participant S as session
  participant H as mars-harness
  participant W as mars-workbench
  participant P as mars-portfolio
  S->>H: 在 harness/ 里改、提交、推到原件
  S->>W: 回到外层仓库，把 submodule 指针改到新 commit，开 PR
  S->>P: 再去 portfolio，同样改指针，开 PR
  Note over S,P: 少做任何一步，原件和某一边就对不上
```

**前期准备**：第 0 步；建 `mars-harness`；两边 `git submodule add`；给每个 skill 建 symlink 接到 `.claude/skills/<name>`（Claude Code 支持），跟目录走的规则（`reviews/AGENTS.md`、`design/spike/README.md`）也要 symlink；CI 的 checkout 加 `submodules: true`；实测云端 thread 克隆时会不会初始化 submodule（文档没有写）。

**迁移**：第 0 步 → 建原件仓库 → workbench 挂 submodule + symlink + CI → portfolio 同样 → 删掉两边原来的副本。

**好处**：真正只有一份文件，版本指针有记录。

**代价**：每个 checkout 都多一步（CI、Vercel、实验用的 lab 仓库）；symlink 在 GitHub 网页、Prettier、Codex 里的表现各不相同；改规则多两步，agent 容易漏掉"回来改指针"那一步。

### 方案 B · git subtree

**仓库关系**：`mars-harness` 的内容用 `git subtree add --squash` 整个拷进两边的一个子目录，变成普通提交。

```mermaid
flowchart LR
  H["mars-harness<br/>原件"]
  WB["mars-workbench<br/>harness/ 子目录：普通文件<br/>+ symlink 接到 .claude/"]
  PF["mars-portfolio<br/>harness/ 子目录：普通文件<br/>+ symlink 接到 .claude/"]
  H -- "subtree pull，拷进来" --> WB
  H -- "subtree pull，拷进来" --> PF
  WB -. "subtree push，反向拆 commit 推回，很慢" .-> H
```

**改一条规则怎么流**：在原件改 → 两边各跑一次 `subtree pull` 开 PR。反向（在产品仓库里改了想推回）要 `subtree push`，要从整个历史里拆 commit。

**前期准备**：第 0 步；建原件；symlink 同 A。

**迁移**：第 0 步 → 建原件 → 两边 `subtree add` + symlink → 删旧副本。

**好处**：clone 不需要额外步骤。

**代价**：仍然要 symlink；`subtree pull` 的合并 commit 很乱，看不出现在跟到上游哪一版；反向推回容易出错。它能做的 D 都能做，而 D 没有这些毛病。

### 方案 C · Claude Code plugin

**仓库关系**：`mars-harness` 做成 plugin 市场，skill、subagent、hook 打成一个 plugin。12 月 12 日重新查了文档：仓库 `.claude/settings.json` 里声明的市场在云端 session 不会被添加，但**装在 Mars 的 claude.ai 账号上的 plugin，云端 thread 会加载**。所以可行的版本是账号级 plugin。

```mermaid
flowchart LR
  H["mars-harness<br/>plugin 市场"]
  ACC["Mars 的 claude.ai 账号<br/>启用 harness plugin"]
  T["云端 project thread"]
  L["本地 Claude Code<br/>要各自 install"]
  WB["mars-workbench<br/>仍然有 AGENTS.md、CI 脚本"]
  PF["mars-portfolio<br/>仍然有 AGENTS.md、CI 脚本"]
  H --> ACC
  ACC --> T
  H --> L
  T --> WB
  T --> PF
  X["AGENTS.md、reviews 规则、CI 检查脚本<br/>plugin 装不下，要另一种办法"] -.-> WB
  X -.-> PF
```

**改一条规则怎么流**：改原件 → plugin 新版本 → 账号上所有 session 立刻用新版。没有"某个仓库还在用旧版"这回事，好处和坏处都在这里：一个仓库的 PR 中途规则就变了，而且仓库的 git 历史里看不到当时用的是哪一版。

**前期准备**：第 0 步；给 `mars-harness` 加 plugin 清单；在账号上启用；所有 `AGENTS.md` 和 skill 之间的引用改成带命名空间的名字（`harness:implement-spec`）；本地机器 install。

**迁移**：第 0 步 → 打包 → 账号启用 → 删掉两边 `.claude/skills/` 和 `.claude/agents/` 的副本 → 剩下的文件（`AGENTS.md`、reviews、CI 脚本）再选 0、D 或 E 之一来管。

**好处**：这是 Claude Code 为分发 skill 设计的方式，不用拷文件。

**代价**：只覆盖 `.claude/` 的一部分；Codex 和 CI 读不到；版本不跟着仓库走；最后仍要第二套机制，等于做两次。

### 方案 D · `mars-harness` 当原件，两边放副本，自动开同步 PR（建议）

**仓库关系**：

```mermaid
flowchart TB
  H["mars-harness（新建）<br/>files/：受管文件的原件<br/>sync 脚本 + 消费仓库名单 + 分发 Action"]
  subgraph WB["mars-workbench"]
    WF["受管文件的副本<br/>放在 Claude Code 读的真实路径上"]
    WLk["harness.lock.json<br/>跟到原件哪一版 + 每个文件的指纹"]
    WP[".claude/context/project.md<br/>workbench 自己的事实，不受管"]
  end
  subgraph PF["mars-portfolio"]
    PFf["受管文件的副本"]
    PLk["harness.lock.json"]
    PP[".claude/context/project.md<br/>portfolio 自己的事实，不受管"]
  end
  H -- "同步 PR" --> WF
  H -- "同步 PR" --> PFf
  WF -. "指向" .-> WP
  PFf -. "指向" .-> PP
```

对 Claude Code、Codex、CI、Vercel 来说，副本就是普通文件，没有 symlink，没有 submodule，没有 plugin，什么设置都不用改。

**正向：改一条规则怎么流到两边**

```mermaid
sequenceDiagram
  participant S as session
  participant H as mars-harness
  participant A as 分发 Action
  participant W as mars-workbench
  participant P as mars-portfolio
  participant M as Mars
  S->>H: 开 PR 改规则
  M->>H: 合并
  H->>A: main 更新，触发
  A->>W: 拷新版、写 lock，开或更新同步 PR
  A->>P: 拷新版、写 lock，开或更新同步 PR
  W->>W: CI 照常跑
  P->>P: CI 照常跑
  M->>W: 合并
  M->>P: 合并，可以晚几天
```

同步 PR 没合之前，那个仓库的 session 用的还是旧规则。这是有意的：仓库里的文件就是那个 commit 的规则，回看任何一个 PR 都知道它当时守的是哪一版。

**反向：在产品仓库里发现规则要改**（比如 PR #127 那样，产品 PR 做着做着发现 skill 要改）

```mermaid
flowchart TD
  A["产品 PR 里发现某个受管文件要改"]
  B{"直接改了副本？"}
  C["check:harness 在 CI 失败：<br/>这个文件由 mars-harness 管，去那里改"]
  D["session 把 mars-harness 加进来，<br/>在那边开一个规则 PR"]
  E{"产品 PR 依赖这条新规则吗？"}
  F["产品 PR 照常合并"]
  G["产品 PR 等同步 PR 合了再合"]
  H["规则 PR 合并后，同步 PR 把它带回两边"]
  A --> B
  B -- "是" --> C --> D
  B -- "否" --> D
  D --> E
  E -- "不依赖" --> F
  E -- "依赖" --> G
  D --> H
```

portfolio 已经有一条规则（`862aea6`）："任务需要改 harness 时，先问 Mars 放进当前 PR 还是开 issue"。D 之后这条变成"放进 `mars-harness` 的一个 PR，还是开 issue"。

**前期准备**：

1. 第 0 步的拆分。
2. Mars 新建 `mars-harness` 仓库（Q7 定公开还是私有；现在两个产品仓库都是公开的）。
3. 一个能往两个产品仓库推分支、开 PR 的 token（fine-grained PAT 或 GitHub App，只给这两个仓库的 contents 和 pull requests 写权限），存成 `mars-harness` 的 secret。这一步只有 Mars 能做。
4. `mars-harness` 里写好 sync 脚本、消费仓库名单、分发 Action。

**怎么迁移**：

```mermaid
flowchart LR
  P0["PR 0 · workbench<br/>先补 vercel.json<br/>独立小修，Q9"]
  P1["PR 1 · workbench<br/>这份 spike"]
  P2["PR 2 · mars-harness<br/>第一版原件：A 档原样，B 档改写成中立；<br/>sync 脚本、名单、Action"]
  P3["PR 3 · workbench<br/>第一次同步：project.md、lock、<br/>harness:sync、check:harness 进 CI"]
  P4["PR 4 · portfolio<br/>同 PR 3；Adapted from 换成 Managed by"]
  P5["之后<br/>每次改规则都是自动开出来的同步 PR"]
  P1 --> P2
  P2 --> P3
  P2 --> P4
  P3 --> P5
  P4 --> P5
```

PR 0 和整件事无关，随时可以做；PR 3 和 PR 4 互不依赖，可以并行。

**消费仓库这边多出来的东西**：

- **副本**：每个受管文件原样放在真实路径。能写注释的文件顶部一行 "Managed by `mars-harness`: edit it there"（Markdown 写在 frontmatter 之后），JSON 不写，以 lock 为准。
- **`harness.lock.json`**：原件仓库、版本、每个受管文件的 sha256。
- **`npm run harness:sync -- <版本>`**：从原件的这个版本拷文件、写 lock。Action 和 session 用的是同一个脚本。
- **`npm run check:harness`**（CI）：重算每个受管文件的指纹，和 lock 比。它只读本仓库的文件，所以 CI 不需要访问原件。
- **`AGENTS.md › Where the rules live`** 加一行：lock 里列出的文件在 `mars-harness` 改。

**好处**：所有工具零改动；每个仓库按自己的节奏跟；git 历史里每次同步都看得到；以后加第三个仓库（比如 iOS app）只是名单里多一行；想退出时删掉 lock 和检查就行，文件本来就是普通文件。

**代价**：多一个仓库、一个脚本、一个 Action 和一个 token；在产品 PR 里顺手改规则要拆成两个 PR。

### 方案 E · workbench 自己当原件

**仓库关系**：

```mermaid
flowchart LR
  WB["mars-workbench<br/>原件 + sync 脚本 + 分发 Action"]
  PF["mars-portfolio<br/>副本 + lock"]
  WB -- "同步 PR" --> PF
  PF -. "portfolio 的改进要回 workbench 开 PR" .-> WB
```

**改一条规则怎么流**：在 workbench 改（可以在产品 PR 里一起改，和今天一样）→ 合并后 Action 给 portfolio 开同步 PR → 合并。portfolio 发现的改进，要去 workbench 开 PR。

**前期准备**：第 0 步；workbench 里放受管清单、sync 脚本和 Action；token 只要 portfolio 一个仓库的写权限。

**迁移**：第 0 步 → workbench 加脚本和 Action → portfolio 第一次同步。

**好处**：少一个仓库；workbench 里改规则和今天完全一样。

**代价**：

- 单向。12 月 3 日到 10 日 portfolio 的改进比 workbench 多（见上面的表），这些都要绕回 workbench。
- 共享文件里不小心写进 workbench 的项目事实，workbench 这边没有工具拦，要等 portfolio 同步时才发现。
- 以后第三个仓库依赖的是一个产品仓库。

## 风险和退路（以 D 为例）

| 风险 | 会怎样 | 怎么防 / 怎么退 |
| --- | --- | --- |
| 同步 PR 堆着没合 | 那个仓库一直用旧规则 | 每个仓库只有一个固定分支的同步 PR，新版本覆盖它，不会越堆越多 |
| 同步把项目事实冲掉 | 共享文件里写了某个项目的事 | 只同步 lock 列出的文件；`project.md` 不在清单里，永远不被覆盖 |
| 有人只改了副本 | 两边悄悄分叉 | `check:harness` 在 CI 失败，错误信息说去哪里改 |
| 新规则有问题 | 两边一起出问题 | revert 那个同步 PR 就回到上一版；原件 revert 后再分发一次 |
| token 泄露 | 别人能往两个仓库推分支 | token 只给两个仓库、只给 contents 和 pull requests；分支保护让 main 只能经 PR 合并 |
| 想放弃这个机制 | — | 删掉 lock、`check:harness` 和 Action；副本本来就是普通文件，什么都不用搬 |

## 文档里查到的事实（2026-12-12 重新核对 code.claude.com/docs）

这几条决定了 A 和 C 能走多远，也解释了为什么"文件就提交在仓库里、放在真实路径上"是唯一处处能用的办法。

| 问题 | 文档怎么说 | 影响 |
| --- | --- | --- |
| project thread 读仓库里的什么 | 每个仓库的 `CLAUDE.md` 和 `.claude/rules/` 在 thread 开始时加载；skill、agent、command 从**每个**仓库加载；`.claude/settings.json` 的 hook、权限规则、`env` **都不生效**（`claude-projects.md › What threads pick up from your repositories`） | 普通文件（D、E、0）在 thread 里完全可用；靠 hook 的东西在 thread 里不跑 |
| 仓库里声明的 plugin 市场 | 云端 session 不添加仓库 `extraKnownMarketplaces` 里的市场（`cloud-environments.md`） | C 只能走账号级 plugin |
| 账号级 plugin | 在 claude.ai 账号上启用的 plugin，Claude 开出来的云端 thread 会加载（`claude-projects.md`） | C 在云端能用，但版本不跟仓库走 |
| plugin 能带什么 | skill、subagent、hook、MCP 等；不带规则文字，名字带命名空间 `<plugin>:<skill>`（第 1 版查过） | C 管不了 `AGENTS.md` |
| skill 的 symlink | `.claude/skills/<name>` 可以是 symlink（第 1 版查过） | A、B 能接上，但多一层 |
| 云端克隆和 submodule | 文档没写云端克隆时会不会初始化 submodule | A 要先实测 |
| `CLAUDE.md` 的 `@` 导入仓库外的文件 | 每个人第一次要批准，拒绝后一直禁用；Codex 不认 `@`（第 1 版查过） | 不能靠 `@` 引一个仓库外的共享规则 |

**顺带发现的两件事**（不属于这个 spike 的决定，记下来供参考）：

- workbench 的 `implement-spec-reviewer` 靠 `.claude/settings.json` 里的 PreToolUse hook 把自己限制为只读。按上面第一条，这个 hook 在 project thread 里不跑。Mars 大部分 build 在 thread 里做，所以 thread 里的 reviewer 目前只靠文字约束。
- 写这份 spike 的这个 thread 同时挂了两个仓库。它的 skill 列表里两边的 `ui-design`、`write-spec`、`implement-spec`、`design-handoff` 都没有出现。原因没有确认，可能和两个仓库有同名 skill 有关。如果是这样，任何方案下"一个 project 挂两个仓库"都会遇到，值得单独实测。

## 待定的问题

1. **机制**：D（建议）、E、还是先做 0？A、B、C 不建议，理由见"六个方案放在一张表里"下面那段。
2. **`AGENTS.md` 怎么处理**：
   - a. 不共享，每个仓库自己写（最简单；两边一样的段落继续手抄，0 的报警可以只盯这几段）。
   - b. 受管段落：`AGENTS.md` 里用 `<!-- harness:begin <name> -->` 和 `<!-- harness:end -->` 包起来的段落由同步脚本替换，其余是项目自己的。自动加载和 Codex 都不受影响。**建议 b**。
   - c. 共享规则挪进一个单独的受管文件，`AGENTS.md` 要求先读它。缺点是它不再自动加载。
3. **v1 管哪些文件**：A 档 + B 档（建议）；还是先只管 A 档？C 档三个 README 的通用部分什么时候拆？
4. **分发**：原件的 Action 自动开同步 PR（建议，要 token），还是 session 手动跑 `harness:sync` 开 PR？
5. **反向**：只靠 `check:harness` 拦住、手动去原件改；还是加一个 `harness:upstream` 脚本，把本仓库改过的受管文件推到原件的一个分支并开 PR？
6. **落后提醒**：第 1 版提议过用 SessionStart hook 提示"harness 落后 N 个版本"。hook 在 project thread 里不跑，所以建议不做；同步 PR 本身就是提醒。
7. **`mars-harness` 公开还是私有**：两个产品仓库现在都是公开的，公开最省事（同步脚本不用认证就能拉），但 review 规则和实验相关的说明也会公开。
8. **版本**：两边跟原件的 commit，还是打 tag（`v1`、`v2`）只分发 tag？建议先跟 commit，用起来嫌乱再加 tag。
9. **workbench 的 `vercel.json` 现在先补吗**：和整个机制无关，一个独立的小 PR（照搬 portfolio 的 `c2284fd`）就能让 workbench 的分支预览恢复。
