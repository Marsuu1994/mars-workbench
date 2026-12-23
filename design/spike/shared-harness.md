# Spike: workbench 和 portfolio 共用一套 harness

Status: awaiting owner review

> 第 3 版，2026-12-23。回答 [mars-portfolio#166](https://github.com/Marsuu1994/mars-portfolio/issues/166)。第 2 版（12-12）在 git 历史里：`git show 16499c5:design/spike/shared-harness.md`。
>
> 语言：叙述用中文；文件名、命令、标题和 Claude Code 的概念（skill、agent、hook、plugin）保持英文，和仓库一一对应。

## 一分钟版

- **harness**：告诉 agent 怎么干活的那一套，包括规则、skill、agent、hook 和 CI 检查脚本。
- **问题没变**：两个仓库各有一份，靠手抄同步，抄完就过期。
- **情况变了**：12-12 以来，能共享的文件在 portfolio 改了 10 次，在 workbench 改了 0 次。原件事实上已经是 portfolio。
- **建议也变了**：第 2 版建议新建 `mars-harness` 仓库（方案 D）。现在建议先用方案 E：portfolio 当原件，workbench 定期同步。
  - 在 portfolio 改规则，不多一个 PR。D 每次都要先去第三个仓库改。
  - E 用的清单、同步脚本和 lock，以后升级到 D 时照样能用。
- **真正要先定的**：workbench 是否默认跟 portfolio 的工作流程。两边现在差的主要是流程，不是项目事实。
- **工作量比想的小**：实测把 portfolio 的共享文件盖到 workbench 上，文书指针只缺 6 个标题。
- **要 Mars 定的**：8 题，在 › 待定的问题。

## 第 2 版之后变了什么

比较基准：portfolio `951c4cf`（12-21），workbench `b480064`（12-23）。

### portfolio 往前走了一大步

- **文书规则**：Documentation Style 搬进 `.claude/rules/doc-style.md`，每条规则有 ID。配套有 `doc-reviewer` agent、`check:docs`、词数预算、`check:doc-review`。
- **小改动的流程**：新 skill `spec-and-build`，spec、代码和测试在一个 PR 里做完。
- **PR 流程**：分支按类型起名（`design/`、`build/`、`harness/`……）、owner 说「合并」就收尾、PR 描述里有 `For Mars to confirm`。
- **怎么和 owner 说话**：先回答再要决定，见 portfolio `AGENTS.md` › Talking with the owner。
- **还在路上**：portfolio 的 PR #170、#171、#172、#173 都没合。它们会改到大部分共享文件，#172 还会删掉所有 "Adapted from `mars-workbench`" 的来源注释。

### workbench 只修了一件

- `vercel.json` 已补上（#149，12-16），第 2 版的第 9 题关掉。
- 其余没动。portfolio 上面那几件，workbench 都没有。

### 手抄又一次过期

workbench 的 PR #150（12-17 开，还没合）是第二次反向手抄，还列了 21 道题。到今天，至少三题问的东西已经不是那样了：

| #150 的题 | 它推荐搬什么 | portfolio 现在 |
| --- | --- | --- |
| Q1 | `change-spec` skill | 改名 `spec-and-build`，适用范围也变了（#169） |
| Q12 | "A PR does one thing" 这条规则 | 已删掉（#169） |
| Q19 | 用 `doc-growth` label 批准文书变长 | 改成 PR 描述里写一行；当时没做的 `doc-reviewer` 也做好了 |

## 两边现在差在哪

### 能共享的有 35 个文件

- **17 个两边都有**。其中 6 个除了来源注释一字不差：`check-review-log.mjs`、`check-mockup-links.mjs`、`githubApi.mjs`、两个 workflow、`reviews/README.md`。
- **18 个只有 portfolio 有**：`doc-reviewer`、`spec-and-build`、`doc-style.md`、两个提醒 hook，以及文书检查的脚本、测试和 workflow。

清单：

- `.claude/`：4 个 agent、5 个 skill、3 个 hook、`rules/doc-style.md`、`settings.json`。
- `scripts/`：文书检查 11 个文件，加 mockup 链接、review log、`githubApi.mjs`。
- `.github/workflows/`：`doc-growth`、`doc-review`、`mockup-links`、`review-log`。
- 其他：`reviews/AGENTS.md`、`reviews/README.md`、`design/spike/README.md`。

### 第 2 版判断错的一点

第 2 版说，同名文件「大多只差几行项目事实」。逐个读完 skill 和 agent 的差异，今天有三种，第二种最多：

| 差异 | 例子 | 怎么处理 |
| --- | --- | --- |
| 项目事实 | UI 看 Design Console 还是看页面；要不要起数据库 | 每个仓库自己写，共享文件指过去 |
| 流程 | 小改动走不走 mockup；spec 从 spec outline 写还是从图写；分支怎么起名 | **owner 选一种**，两边一样 |
| 只有一边有的东西 | portfolio 的 drawings；workbench 的 Layers、MCP、数据库 | 不共享 |

流程不统一，用哪个方案都共享不了。所以这是第 1 步，也是第 2 题。

### 实测：盖过去会断什么

在 workbench 的临时副本里，用 portfolio 的文件盖掉同名文件，再跑 portfolio 的 `check:docs`。

- **脚本**：不用改代码就能跑，不依赖任何 npm 包。单元测试没有在 workbench 里跑过。
- **共享文书的指针**：缺 6 个标题，补上就通：
  - `AGENTS.md`：Issues、Merge、The owner approves a merge、The PR description；
  - `design/specs/README.md`：Content；
  - `test/README.md`：Copy。
- **workbench 自己的文书**：41 处指针要修，15 处在 `design/tracker.md`。portfolio #173 合并后指针格式更严，会变成约 224 处，多数只是换反引号的位置。
- **词数预算**：每个仓库有自己的 `docBudgets.json`，workbench 按现在的大小冻结，不用先瘦身。

盖过去以后，workbench 有几句自己的话会丢，要先搬进 `project.md`：

- 建完 UI 要同步 Design Console；
- 遇到 `legacy.txt` 里的页面，先迁移再写 spec；
- 改数据或服务器规则之前先问 owner。

这几条脚本查不出来，第一次同步时要人读一遍。

## 新发现：一个 session 挂两个仓库

这次讨论的 session 同时挂了两个仓库，看到两件事：

- **同名 agent 只剩一份。** `ui-verifier`、`write-spec-reviewer`、`implement-spec-reviewer` 加载的都是 workbench 版。在这种 session 里做 portfolio 的任务，审查用的是 workbench 的旧标准，而且没有提示。
- **同名 skill 两份都在。** portfolio 的用原名，workbench 的带前缀 `mars-workbench:`。

官方文档还说，挂多个仓库的 session 不跑任何一个仓库的 hook（› 查到的事实）。所以只读 reviewer 在这种 session 里没有 hook 拦着。

共享以后，两边的 agent 一字不差，加载哪份都一样。前提是 agent 去读**被审的那个仓库**的 `project.md`，所以 brief 要写明仓库路径。

## 方案

| 方案 | 一句话 | 在 portfolio 改一条规则 | 要什么 | 结论 |
| --- | --- | --- | --- | --- |
| 0 · 手工 + 报警 | 照旧手抄，每周比一次 | 改一次，再手抄一次 | 一个比较脚本 | 活没少 |
| A · submodule | 原件仓库挂进两边 | 改原件，两边各改一次指针 | symlink、CI 设置 | 不建议 |
| B · subtree | 原件仓库拷进子目录 | 改原件，两边各 pull 一次 | symlink | 不建议 |
| C · plugin | skill 和 agent 装在账号上 | 改原件，所有 session 立刻生效 | 打包、改名字 | 不建议 |
| D · 新建 `mars-harness` | 第三个仓库当原件，自动开同步 PR | 改原件，再合两个同步 PR | 新仓库、token | 以后再升级 |
| **E · portfolio 当原件** | workbench 定期从 portfolio 同步 | **和今天一样，一个 PR** | 清单、同步脚本 | **建议** |

### E · portfolio 当原件（建议）

```mermaid
flowchart LR
  subgraph PF["mars-portfolio（原件）"]
    M["harness.json<br/>共享文件清单"]
    F["35 个共享文件"]
    P1["project.md<br/>站点自己的事实"]
  end
  subgraph WB["mars-workbench（副本）"]
    L["harness.lock.json<br/>跟到哪个 commit<br/>+ 每个文件的指纹"]
    C["35 个共享文件的副本"]
    P2["project.md<br/>产品自己的事实"]
  end
  F -- "npm run harness:sync<br/>开同步 PR" --> C
  M --> L
  F -. "指向" .-> P1
  C -. "指向" .-> P2
```

**平时怎么走**：

1. 在 portfolio 改规则，和今天一样，可以和产品改动放在一个 PR 里。
2. workbench 里跑 `npm run harness:sync`，它从 portfolio 的 `main` 拷文件、写 lock。portfolio 是公开仓库，不需要 token。
3. session 开一个同步 PR，描述里列出这次带来了哪些 portfolio PR。没合之前又有新改动，就更新同一个 PR。
4. `check:docs` 报出指向 workbench 没有的标题，session 在同一个 PR 里补。
5. owner 合并。

**两道保护**：

- **`check:harness`（workbench 的 CI）**：共享文件和 lock 的指纹对不上就失败，并说明该去 portfolio 改。
- **`doc-reviewer`（portfolio）**：共享文件里不能写站点自己的事实。这条规则要新加。

**在 workbench 发现规则要改**：去 portfolio 开一个 `harness/` PR，合并后再同步回来。12-03 以来，workbench 只有一次改动碰到共享文件，就是手抄用的 #144。

**代价**：

- workbench 发现的改进要绕一圈。
- 产品仓库依赖一个个人站的仓库，看起来有点别扭。
- 共享文件里漏进站点的事实，可能到同步时才发现。

**什么时候升级到 D**：有第三个仓库要用，或者 workbench 也开始经常改共享文件。升级时把 35 个文件和清单搬到新仓库，portfolio 也变成副本。

### D · 新建 `mars-harness`

```mermaid
flowchart TB
  H["mars-harness<br/>原件 + 清单 + 分发 Action"]
  H -- "同步 PR" --> WB["mars-workbench<br/>副本 + lock"]
  H -- "同步 PR" --> PF["mars-portfolio<br/>副本 + lock"]
```

- **好处**：两边地位一样；加第三个仓库只是名单多一行；不会混进某个产品的事实。
- **代价**：
  - 改一条规则要三个 PR。按 12-12 以来的频率，10 次改动最多是 30 个 PR。
  - 这 10 次里有 4 次同时改了站点的代码、spec 或设计，要拆开做。
  - 规则改完，要等同步 PR 合并才能在 portfolio 用上。
  - Action 要一个能往两个仓库推分支的 token。
- **为什么不是现在**：portfolio 的规则正在边做边改，这时候多一道手续最疼。

### 0 · 手工 + 报警

脚本每周比较两边的共享文件，有差异就开 issue。它同样要先统一流程，不然每周都会响。做完这些准备，离 E 只差一个拷文件的脚本，所以不如直接做 E。

### A、B、C 为什么不建议

- **A · submodule**：
  - 文件要用 symlink 接到 Claude Code 读的固定路径，每个 checkout 都多一步。
  - 官方文档没说云端 session 克隆时会不会拉 submodule。
- **B · subtree**：
  - 同样要 symlink，合并记录乱，看不出跟到了哪一版。
  - 它能做的，D 和 E 都能做。
- **C · plugin**：
  - plugin 装不下 `.claude/rules/`、`AGENTS.md` 和 CI 脚本，还要第二套办法。
  - 版本跟着账号走，不跟着仓库走，回看一个 PR 时不知道它当时守哪版规则。

## `AGENTS.md` 怎么办

第 2 版建议用标记把共享段落圈起来，由脚本替换。现在建议 v1 不共享它：

- portfolio #162 正打算把 `AGENTS.md` 的一部分拆进 `.claude/rules/`。拆出来的整份文件可以直接进清单，不需要标记。
- 但按 #162 现在的计划，两边最该一样的 Talking with the owner 和 Version Control 会留在 `AGENTS.md`。要共享这两节，可以在做 #162 时把它们也拆出去，或者到时再用标记。
- v1 先手工对齐一次：把这两节和缺的那几个标题搬到 workbench。
- 之后 `AGENTS.md` 仍可能分叉。`check:docs` 只能发现标题没了，发现不了内容变了。

**要留意**：`.claude/rules/` 里带 `paths:` 的规则，只在 session 用 Read、Edit 或 Write 碰到匹配的文件时才加载，用 `sed` 改不会触发。workbench 的 `AGENTS.md` 还写着 Codex 直接读它，而 Codex 不会自动加载 `.claude/rules/`。

## 实施计划（按 E）

先等 portfolio #170–#173 合并，不然第一步会和它们全面冲突。

1. **portfolio：共享文件变中立**
   - 新建 `.claude/context/project.md`，收下站点的事实：打开哪些页面、怎么起服务、主题和宽度、内容在哪、问 owner 的条件。
   - `ui-verifier`、`implement-spec`、`ui-design` 改成指向它。两份现有的 context 文件各仓库自己留，不进清单。
   - `doc-style.md` 的 NOW-1（"what the site is now"）和 NOW-2（"What's still open lives in the issues"）改成两边都成立的说法。
   - 加清单 `harness.json`，和「共享文件不写站点事实」这条规则。
2. **workbench：对齐流程**
   - `AGENTS.md` 搬入 Talking with the owner、Version Control 和 4 个缺的标题；另外两份 README 各补一个。
   - `design/README.md` › Mockups 加 spec outline 这个 tab，因为 `write-spec` 从它写起。
   - 写 workbench 自己的 `project.md`，收下 › 实测 里会丢的那几句。
3. **workbench：第一次同步**
   - 加 `harness:sync`、`check:harness` 和 lock，拷入 35 个文件。
   - `check:docs` 进 CI，修 workbench 自己的指针，填自己的预算基线。
4. **收尾**：更新 tracker，归档这份 spike。

v1 不管的，以后一件一件加：

- `check:spec` 和 `design/specs/README.md`：portfolio 用子 ID 和完整 ID，workbench 还有旧格式的 spec。要先改完 workbench 的 spec 和测试标题（#150 › Q2）。
- `test/README.md`、`design/README.md`、`ci.yml`、ESLint 配置：差别大多是两个项目本身不同。

## 风险

| 风险 | 怎么防 |
| --- | --- |
| 同步 PR 一直没合 | 只有一个同步 PR，不会堆；每周那次运行会再报告一次 |
| 有人在 workbench 直接改了副本 | `check:harness` 失败，并说明去哪改 |
| 检查红了还是合了 | workbench 的 `main` 现在没有任何保护，要先加 ruleset（第 7 题） |
| portfolio 的新规则不适合 workbench | 同步 PR 先不合，回 portfolio 改成中立的写法 |
| 不想要这套机制了 | 删掉 lock 和检查；副本本来就是普通文件 |

## 查到的事实

2026-12-23 重新核对 code.claude.com/docs。

| 问题 | 文档怎么说 | 出处 |
| --- | --- | --- |
| 云端 session 读仓库里的什么 | `CLAUDE.md`、`.claude/rules/`、skill、agent 都读 | `cloud-environments` |
| 仓库里的 hook 跑不跑 | 只挂一个仓库、之后也没加过仓库时才跑；project thread 里不跑 | `cloud-environments`、`claude-projects` |
| 挂多个仓库时的 `settings.json` | 只读 plugin 相关的两项，hook 和权限规则都不读 | `settings` |
| 仓库里声明的 plugin 市场 | 云端 session 不会添加；账号上装的 plugin 会加载 | `plugins/loading` |
| plugin 能装什么 | skill、agent、hook、MCP 等；规则不在列，根目录的 `CLAUDE.md` 不加载 | `plugins/components` |
| 两个仓库有同名 agent 时用哪个 | 没写。这次实测只剩一份 | `sub-agents` |

第 2 版说 hook 在 project thread 里不跑，这点没变。新的是：普通云端 session 只挂一个仓库时，hook 会跑。

## 待定的问题

1. **用哪个方案**
   - a. E，portfolio 当原件，以后需要再升级到 D。推荐。
   - b. D，现在就建 `mars-harness`。
   - c. 0，只加报警。
2. **workbench 要不要默认跟 portfolio 的流程**
   - a. 默认全跟，只列例外。推荐，因为两边是同一个 owner、同一种工作习惯。
   - b. 像 #150 那样逐条决定。两边的差异会一直在，能共享的文件也少。
3. **未完成的工作记在哪**：portfolio 用 issue，workbench 用 `design/tracker.md`，共享的 skill 指向 `AGENTS.md` › Issues。
   - a. 两边的标题都改成 Open work，内容各写各的。推荐，不用搬 tracker。
   - b. workbench 也改用 issue，把 tracker 搬过去。
4. **`AGENTS.md`**
   - a. v1 不共享，先手工对齐一次，做 #162 时再定哪些节拆出来共享。推荐。
   - b. 用标记圈出共享段落，现在就做。
5. **什么时候开始**
   - a. 等 portfolio #170–#173 合并。推荐。
   - b. 现在就开始，之后再解决冲突。
6. **同步由谁触发**
   - a. 每周一次定时任务：落后了就开或更新同步 PR，没落后就什么都不做。推荐，不靠人记得。
   - b. owner 说「同步 harness」时才跑。
7. **workbench 的 `main` 加不加 ruleset**：portfolio 的 `common-main` 要求 15 个检查全绿才能合并，workbench 没有。
   - a. 加一份，按 workbench 自己的检查来列。推荐，不然 `check:harness` 红了也能合。
   - b. 不加。
8. **workbench #150 怎么办**
   - a. 第 2 题选 a 的话，关掉它。还没被取代的题（spec 格式 Q2–Q4，测试、README 和代码 Q6–Q10、Q14、Q16–Q18、Q20、Q21）记进 tracker。推荐。
   - b. 先合它的 4 条规则，再做同步。

第 2 版其余的题：公开还是私有、跟 commit 还是打 tag、反向脚本，都只和 D 有关，升级时再问。落后提醒并进第 6 题。
