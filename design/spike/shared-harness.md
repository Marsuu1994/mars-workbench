# Spike: workbench 和 portfolio 共用一套 harness

**Status: awaiting owner review** · 2026-12-01 · 回答 tracker 条目 *Harness engineering › Share one harness with mars-portfolio*，以及 `mars-portfolio` 的 tracker 条目 *Harness › Keep the copied harness in sync* · 相关：`mars-portfolio` 的 `e5cf4b4`（上一次手工同步）、PR #127（harness 和产品代码一起改的例子）

> 语言说明：正文中文；仓库名、文件路径、脚本名、Claude Code 的概念（skill / subagent / plugin / hook / SessionStart）保留英文，和仓库里的叫法一一对应。

## TL;DR

- **问题**：`mars-portfolio` 的 harness 是从这个仓库拷过去再改的。两边一改规则，另一边就得手工跟，而现在的文件多数不是同一份：不少只差几行项目事实，还有一批是真的分叉了。
- **先拆再同步**：submodule、subtree、plugin、同步脚本都只能共享**逐字相同**的文件。所以第一步不管选哪种机制都一样：把共享文件改写成项目中立的，每个仓库自己的事实（打开哪个页面验证、怎么启动、读哪些设计文档）放进每个仓库的 `.claude/context/project.md`，共享文件只指过去。
- **建议的机制**（选项 D）：新建 `mars-harness` 仓库，作为共享文件唯一的源头。两边仓库各自提交一份副本，放在 Claude Code 读取的真实路径上，并用 `harness.lock.json` 记下这份副本来自哪个 ref、每个文件的 hash。
  - `mars-harness` 的 main 一更新，它的 GitHub Action 就在两边各开一个 sync PR，CI 过了由 owner 合并。
  - 两边 CI 都跑 `check:harness`：受管文件和 lock 里的 hash 对不上就失败，防止有人只改了副本。
  - 不在 session 开启时自动拉取：那样拉下来的改动会混进当时的 PR，同一个 commit 在不同时间读到不同的规则，而 CI、Codex 和 Vercel 都不跑 session hook。
- **不共享的**：`AGENTS.md` 的项目部分、两边分叉的 README 和 CI、各自的配置文件（ESLint、Vitest、Playwright、Next.js）。它们是项目事实，不是共享规则。
- **待定**：Q1–Q8，见最后一节。

## 起因

- owner（2026-11-30）：两个项目的 harness 一边更新，另一边就要跟着更新，能不能像 git submodule 那样共用一套 rulesets？
- 现在的做法是 `mars-portfolio` 每个拷过去的文件在顶部写 "Copied from / Adapted from `mars-workbench`@`<sha>`"，有改进时手工移植（`mars-portfolio` 的 tracker › Harness › *Keep the copied harness in sync*）。
- 这件事的频率不低：从 portfolio 第一次拷贝的 `3f741cc`（2026-11-18）到今天，这个仓库的 9 个 commit 里有 6 个改了 harness 的路径（`AGENTS.md`、`.claude/`、`design/specs/README.md`、`design/README.md` 等）。portfolio 的 `e5cf4b4`（2026-11-25）就是一次手工同步，改了 3 个 agent、2 个 context、3 个 skill 和 `check:spec`。
- 而且 harness 的改动常常和产品代码在同一个 PR 里：PR #127 改了 21 个文件，一半是 skill、`AGENTS.md`、CI，一半是 `src/`。这一点决定了"规则改在哪里"的流程要怎么设计（选项 D › 反向）。

## 现状：哪些文件是共享的，差多少

`mars-portfolio` 有 31 个文件写着来自这个仓库。按和这个仓库同名文件的 `diff` 差异行数分三档：

| 档 | 文件 | 差异 | 差在哪 |
| --- | --- | --- | --- |
| A · 几乎相同 | `reviews/AGENTS.md`、`reviews/README.md`、`scripts/check-review-log.mjs`、`scripts/githubApi.mjs`、`.github/workflows/review-log.yml`、`.prettierrc.json`、`.nvmrc`、`tsconfig.json` | 0–2 行 | 只差顶部那行来源注释 |
| B · 同一套步骤，差项目事实 | `.claude/agents/` 的 3 个 subagent、`.claude/context/` 的 2 个、`.claude/skills/` 的 3 个 skill、`design/spike/README.md`、`.github/actions/setup/action.yml` | 2–16 行 | Design Console 和站点页面；`npm run setup -- --no-db` 和 `npm install`；有没有 Layers、`baseline.md`、`reference.md` |
| C · 真的分叉了 | `AGENTS.md`、`design/specs/README.md`、`design/README.md`、`test/README.md`、`scripts/check-theme-vars.mjs`、`scripts/specCoverage.ts`、`scripts/checkSpec.ts`、`eslint.config.mjs`、`ci.yml`、`next.config.ts`、`vitest.config.mts`、`playwright.config.ts` | 38–152 行 | daisyUI 主题和站点的两个主题；有没有数据库、integration 和 component 层；legacy spec |

B 档的差异是什么样的，以 `ui-verifier` 为例：

- 描述里一个写 "in the Design Console"，一个写 "on the site's pages"。
- 第 1 步一个写"没有 `.env.local` 就跑 `npm run setup -- --no-db`"，一个写"没有 `node_modules` 就跑 `npm install`"。
- 检查的 URL 一个是 `/design`，一个是 `/`；一个要切 scenario tab，一个要切 `colorScheme`。

步骤本身（起 dev server、按 brief 逐条检查、PASS / FAIL / UNSURE）完全一样。

## 第一步：把共享文件改写成项目中立的

不管选哪种机制都要先做这一步，否则没有可以同步的东西。

- **项目事实放进每个仓库的 `.claude/context/project.md`**：怎么装依赖、怎么起 dev server、验证时打开哪个页面、UI 的真相在哪（Design Console 或页面本身）、有哪些测试层、改哪类代码前要读哪些设计文档。共享文件只写"按 `.claude/context/project.md` › Dev server 起服务"。这和 `AGENTS.md › Adding a rule` 的"一条规则只有一个归属，其他地方只放指针"是同一个思路。
- **A 档**只要去掉顶部的来源注释，就可以直接共享。
- **B 档**按上面的方式改写，预计每个文件改几行。
- **C 档 v1 不共享**。其中的配置文件本来就是项目事实；三个分叉的 README（specs、design、test）里有一部分是通用规则（spec v2 的格式、mockup 的流程、测试怎么写），以后可以拆出通用部分，但不在 v1（Q3）。
- **`AGENTS.md`** 单独讨论（Q2）。它是每个 session 自动加载的那一份，两边的 Documentation Style、Adding a rule、General 有大段是一样的（Documentation Style 只差 8 行），但 Project Overview、Tech Stack、Layers、Commands 完全是项目自己的。

## 机制的选项

### A · git submodule

`mars-harness` 作为 submodule 挂在两边的 `harness/` 下。

- **优点**：真正只有一份；更新就是改 submodule 指向的 commit，有记录。
- **缺点**：
  - Claude Code 只从固定路径读：subagent 在 `.claude/agents/` 下（递归），skill 在 `.claude/skills/<name>/`。submodule 放在 `harness/` 下，就要给每个 skill 建 symlink 接过去（文档支持）；`reviews/AGENTS.md`、`design/spike/README.md` 这类跟着目录走的规则也要 symlink，而 Codex、GitHub 网页和 Prettier 怎么对待 symlink 各不相同。
  - 每个 checkout 都要多一步：CI 的 `actions/checkout` 要 `submodules: true`，私有 submodule 还要一个能读它的 token；Vercel 构建、实验的 lab 仓库、evals 仓库都要处理。
  - 云端 session 克隆仓库时会不会初始化 submodule，文档没有说，要实测（见"Claude Code 文档里的相关事实"）。
  - 改共享文件要在 submodule 里提交、推到 `mars-harness`，再回到外层仓库更新指针，比现在多两步，而且 agent 容易漏。
- **实现**：建 `mars-harness`；两边 `git submodule add`；在真实路径建 symlink；CI 加 `submodules: true` 和 token。

### B · git subtree

把 `mars-harness` 用 `git subtree add --squash` 拷进两边。

- **优点**：文件就是仓库里普通的提交，clone 不需要任何额外步骤。
- **缺点**：`subtree` 只能整体放在一个前缀目录下，仍然要 symlink 接到真实路径；`subtree pull` 产生的合并 commit 很乱，看不出现在跟到了上游哪个版本；反向推回（`subtree push`）要从整个历史里拆 commit，又慢又容易出错。

### C · Claude Code plugin

`mars-harness` 做成一个 plugin marketplace，skill、subagent、hook 打包成一个 plugin，两边的 `.claude/settings.json` 声明并启用它。

- **优点**：这是 Claude Code 为分发 skill 和 subagent 设计的方式，有版本，不用拷文件。
- **缺点**：
  - 只覆盖 `.claude/` 那一部分。`AGENTS.md`、`reviews/AGENTS.md`、`design/spike/README.md`、CI 的检查脚本都不能放进 plugin。
  - plugin 的 skill 名字带命名空间（`harness:implement-spec`），两边 `AGENTS.md` 和 skill 之间的引用都要改。
  - Codex 读不到 plugin。
  - **云端 session 不添加仓库声明的 marketplace**，所以仓库里写的 plugin 在云端不生效；本地每个人还要各自 install 一次（见"Claude Code 文档里的相关事实"）。
- **实现**：`mars-harness` 加 `.claude-plugin/marketplace.json` 和 plugin 目录；两边 `.claude/settings.json` 写 `extraKnownMarketplaces` 和 `enabledPlugins`；删掉两边的 `.claude/skills/`、`.claude/agents/` 副本。其余文件仍要另一种机制。

### D · `mars-harness` 作为源头，两边提交副本，sync PR 分发（建议）

- **优点**：
  - Claude Code、Codex、CI、Vercel、实验的 lab 仓库看到的都是普通文件，不改任何工具，不需要 symlink，也不需要跨仓库的 token 才能 checkout。
  - 每个仓库跟到哪个版本写在 `harness.lock.json` 里，`git log` 就能看到每次同步。
  - 每个仓库按自己的节奏合并 sync PR；portfolio 在做 skeleton 时可以晚几天再跟。
- **缺点**：
  - 多一个仓库要维护，还有一个同步脚本和一个 Action。
  - 规则要改在 `mars-harness`。像 PR #127 那样在产品 PR 里顺手改 skill，现在要拆成两个 PR（见下面"反向"）。
  - `mars-harness` 的 Action 要往两个仓库开 PR，需要一个有写权限的 token（fine-grained PAT 或 GitHub App），存成 `mars-harness` 的 secret。
- **实现**：见下一节。

### E · 不建新仓库，这个仓库作为源头

和 D 一样，只是源头是 `mars-workbench` 自己：manifest 和同步脚本放在这里，portfolio 从这个仓库的某个 commit 拉文件。

- **优点**：少一个仓库；workbench 里改规则还和现在一样，在产品 PR 里一起改。
- **缺点**：
  - 只有单向：portfolio 发现的改进要回到 workbench 开 PR 才能共享。
  - 共享文件里不能写 workbench 的项目事实，这一点在 workbench 里没有工具能拦住，只有 portfolio 同步时才会发现。
  - 以后有第三个项目，它依赖的是一个产品仓库。

## 选项 D 的设计

### `mars-harness` 仓库

```text
mars-harness/
├── files/                 # 共享文件，路径就是它在消费仓库里的路径
│   ├── .claude/agents/ui-verifier.md
│   ├── .claude/skills/implement-spec/SKILL.md
│   ├── reviews/AGENTS.md
│   └── …
├── blocks/                # AGENTS.md 里共享的段落（只在 Q2 选 b 时有）
├── scripts/sync.mjs       # 把 files/ 拷进一个消费仓库，写 lock
├── consumers.json         # 消费仓库列表：Marsuu1994/mars-workbench、Marsuu1994/mars-portfolio
└── .github/workflows/distribute.yml
```

### 消费仓库这边

- **副本**：每个共享文件原样放在真实路径上。能写注释的文件顶部有一行 "Managed by `mars-harness` — edit it there"，替代现在的 "Adapted from"；Markdown 写在 frontmatter 之后，JSON 不写，以 lock 为准。
- **`harness.lock.json`**：源头仓库、ref、每个受管文件的 sha256。
- **`npm run harness:sync -- <ref>`**：从 `mars-harness` 的这个 ref 拷文件、写 lock。session 里手动跑，Action 里也用它。
- **`npm run check:harness`**（CI）：重算每个受管文件的 hash，和 lock 对比。只读本仓库的文件，所以 CI 不需要访问 `mars-harness`。失败信息写清楚："这个文件由 `mars-harness` 管理，在那里改，然后同步"。
- **`AGENTS.md › Where the rules live`** 加一行：受管文件（lock 里列出的）在 `mars-harness` 改。

### 分发（正向）

1. 在 `mars-harness` 开 PR 改规则，合进 main。
2. `distribute.yml` 在 main 更新时，对 `consumers.json` 里每个仓库：checkout、跑 `harness:sync -- <新 sha>`、推到固定分支 `claude/harness-sync`、开或更新一个 PR。
3. 两边 CI 照常跑，owner 合并。sync PR 没合之前，那个仓库的 session 用的还是旧规则，这是有意的：仓库里的文件就是那个 commit 的规则。

### 改规则的地方（反向）

在 workbench 的产品 session 里发现 skill 要改（像 PR #127）时：

- 默认做法：session 用 `add_repo` 挂上 `mars-harness`，在那边开一个 PR 改规则；产品 PR 只放产品代码。规则 PR 合并后，sync PR 把它带回两边。
- 产品 PR 依赖这条新规则时（比如新的检查脚本），产品 PR 等 sync PR 合了再合。
- 只在本地改了副本、忘了回源头：`check:harness` 在 CI 里失败。
- 可选（Q5）：`npm run harness:upstream`，把本仓库改过的受管文件推到 `mars-harness` 的一个分支并开 PR，省掉手工拷贝。

### session 开启时

不自动拉取（理由见 TL;DR）。可选（Q6）：一个只读的 SessionStart hook，比较 lock 的 ref 和 `mars-harness` 的 main，落后时提示一行"harness 落后 N 个 commit，sync PR #x 待合并"，不改任何文件。

## 迁移计划

| PR | 仓库 | 内容 |
| --- | --- | --- |
| 1 | `mars-workbench` | 这份 spike |
| 2 | `mars-harness`（owner 建仓库） | `files/` 的第一版：A 档原样，B 档改写成项目中立；`sync.mjs`、`consumers.json`、`distribute.yml` 和它要的 token |
| 3 | `mars-workbench` | 第一次同步：加 `.claude/context/project.md`、`harness.lock.json`、`harness:sync`、`check:harness` 进 CI；`AGENTS.md` 的索引加一行 |
| 4 | `mars-portfolio` | 同 3；去掉 31 个文件的 "Adapted from" 头（受管的换成 "Managed by"，不受管的保留来源）；删掉 tracker 的 *Keep the copied harness in sync* |
| 5（可选） | 三个仓库 | Q2 选 b 时：`AGENTS.md` 的共享段落；Q3 决定的 C 档拆分 |

3 和 4 互不依赖，可以并行。之后每次分发都是自动开出来的 sync PR。

## Claude Code 文档里的相关事实

2026-12-01 查的 Claude Code 文档（code.claude.com/docs），决定了选项 A 和 C 能走多远：

| 问题 | 文档怎么说 | 对选项的影响 |
| --- | --- | --- |
| plugin 能带什么 | skill、subagent、hook、MCP server、output style 等；**不加载 plugin 根目录的 `CLAUDE.md`**，规则文字带不进去（`plugins/components.md`） | C 管不了 `AGENTS.md` |
| plugin 里的名字 | skill 是 `<plugin>:<skill>`，subagent 是 `<plugin>:<name>`（同上） | C 要改所有引用 |
| 仓库声明 plugin | `.claude/settings.json` 可以写 `extraKnownMarketplaces` 和 `enabledPlugins`，但每个人仍要在自己机器上 install 一次；marketplace 要等文件夹被信任后才注册；私有仓库可以，认证用机器上已有的 git 凭据（`plugins/loading.md`、`plugins/host-marketplace.md`） | C 在本地要多一步 |
| 云端 session 和 plugin | **云端 session 不添加仓库 `extraKnownMarketplaces` 里的 marketplace**，因为这要信任对话框，而云端不显示；同步到 claude.ai 账号的 plugin 会加载（`cloud-environments.md`、`settings.md`） | C 在云端 session 里不生效，除非走账号级的 plugin；这个仓库的大部分工作在云端 session 里做 |
| subagent 的目录 | `.claude/agents/` 递归扫描，可以分子目录，名字只看 frontmatter（`sub-agents.md`） | A 可以不用 symlink 接 subagent，但目录要在 `.claude/agents/` 下面 |
| skill 的 symlink | `.claude/skills/<name>` 可以是指向别处目录的 symlink（`skills.md`） | A、B 可以用 symlink 接 skill |
| `CLAUDE.md` 的 `@` 导入 | 可以用绝对路径和 `~/`；指到工作目录之外时，每个人第一次要批准，拒绝后就一直禁用；最多四层（`memory.md`） | 用 `@` 引一个仓库外的共享规则文件不可靠；Codex 也不跟 `@` |
| 云端 session 的 submodule | 文档没有说克隆时会不会初始化 submodule；setup script 里可以跑 `git submodule update --init`，未实测 | A 在云端要先实测 |
| SessionStart hook | 本地和云端都会跑 `.claude/settings.json` 里的 hook；云端 `CLAUDE_CODE_REMOTE=true`（`hooks.md`、`cloud-environments.md`） | Q6 的只读提示两边都能做 |

结论：能同时覆盖本地 session、云端 session、Codex 和 CI 的，只有"文件就提交在仓库里、放在真实路径上"这一条路，也就是选项 D 和 E。

## 待定的问题

1. **机制**：D（新仓库作源头，建议）还是 E（这个仓库作源头）？A 和 C 因为云端 session 的限制不建议，除非 owner 想先实测 A。
2. **`AGENTS.md`**：
   - a. 完全不共享，每个仓库自己写（最简单；两边相同的段落继续手工跟）。
   - b. 受管段落：`AGENTS.md` 里用 `<!-- harness:begin <name> -->` 和 `<!-- harness:end -->` 包起来的段落由同步脚本替换，其余是项目自己的。自动加载、Codex 都不受影响。
   - c. 共享规则挪进一个单独的受管文件，`AGENTS.md` 在 Session start 里要求读它。缺点是它不再自动加载。
3. **v1 管哪些文件**：A 档和 B 档（建议）；还是先只管 A 档，B 档等改写好再加？C 档里三个 README 的通用部分什么时候拆？
4. **分发**：`mars-harness` 的 Action 自动开 sync PR（要一个有两边写权限的 token），还是由 session 手动跑 `harness:sync` 开 PR？
5. **反向**：只靠 `check:harness` 拦住、手工去 `mars-harness` 改，还是加 `harness:upstream` 脚本？
6. **SessionStart**：不做，还是做一个只读的落后提示？
7. **`mars-harness` 的可见性**：私有（Action 和 session 都要权限），还是公开？公开的话同步脚本可以不认证直接拉，但里面的 review 规则、实验相关的说明会公开。
8. **版本**：消费仓库跟 `mars-harness` 的 commit sha，还是打 tag（`v1`、`v2`）只同步 tag？
