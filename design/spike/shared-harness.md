# Spike: 几个项目共用一套 harness

Status: awaiting owner review

> 第 4 版，2026-12-23。回答 [mars-portfolio#166](https://github.com/Marsuu1994/mars-portfolio/issues/166)。方向已经和 Mars 聊定（› 已定），只剩 3 题（› 待定的问题）。旧版在 git 历史里：第 3 版 `git show b1e4312:design/spike/shared-harness.md`，第 2 版 `git show 16499c5:design/spike/shared-harness.md`。
>
> 语言：叙述用中文；文件名、命令、标题和 Claude Code 的概念（skill、agent、hook、plugin、rule）保持英文，和仓库一一对应。

## 一分钟版

- **harness**：告诉 agent 怎么干活的那一套，包括规则、skill、agent、hook 和 CI 检查脚本。
- **先定稿，再搬家**：portfolio 的文字改完，搬进 `.claude/rules/`，然后整套冻结。
- **原件放 `mars-harness`**：一个小仓库，每个项目里放一份拷贝。
- **平时在哪个项目就在哪改**，只在换项目时同步。不会每改一条规则就要开几个 PR。
- **workbench 默认按 portfolio 的来**，只留下自己独有的规则。旧文档不 migrate。

## 为什么要做

- **两份手抄的拷贝会过期。** workbench 的 PR #150 是一次手抄，12-17 开的，到 12-23 已经有三题问的东西变了。
- **项目是一阵一阵的。** 同一时间基本只有一个项目在动，接下来是 workbench，以后还有一个 native 项目。
- **每个 task 都要弄一次 harness。** 主要因为 portfolio 有两条规则写成了「每次都问 Mars」（› 冻结）。

## 已定

Mars 在 2026-12-23 的讨论里定的：

1. **搬全部**：规则、skill、sub agent、hook 和文书检查，不只是规则。
2. **流程以 portfolio 为准**：两边不一样的地方，workbench 默认跟 portfolio。
3. **规则放 `.claude/rules/`**：只用 Claude，所以不用管 Codex 读不读得到。
4. **先冻结，再建 `mars-harness`**：顺序见 › 步骤。
5. **规则 ID 这次不加**：单独记在 [mars-portfolio#177](https://github.com/Marsuu1994/mars-portfolio/issues/177)。
6. **冻结期间只记不改**：记在每个项目一个固定的 issue 里（› 冻结）。

## 什么共享，什么留在项目里

判断标准：换一个项目，这条还成立吗？

| 共享，放 `mars-harness` | 留在项目里 |
| --- | --- |
| 怎么和 Mars 互动，什么算同意合并，PR 描述怎么写 | 项目介绍、目录、命令 |
| 代码 taste | 项目自己的架构：workbench 的分层、数据库、MCP、i18n |
| 文书写法、spec 格式、测试怎么写 | 每份 spec、每个组件的 README、词数预算的数字 |
| 设计原则（Principles） | 颜色、字体、主题 |
| skill、agent、hook | UI 去哪看、本地环境怎么起 |
| 文书检查、review log、mockup 链接的脚本和 workflow | `ci.yml`、`check:spec`、ESLint 配置 |

- **`AGENTS.md` 不共享**：#162 搬完以后，它只剩项目自己的内容和一些索引。
- **共享文件里不写项目的事实。** 比如 `ui-verifier` 现在写着 "The site needs no database and no sign-in"。这类句子搬进项目自己的 `AGENTS.md`，共享文件指过去，不另外加新文件。
- **`check:spec` 先不共享**：workbench 的版本认得旧格式的 spec，portfolio 的不认得。

## 怎么同步

```mermaid
flowchart LR
  H["mars-harness<br/>原件"]
  P["mars-portfolio<br/>拷贝"]
  W["mars-workbench<br/>拷贝，现在在这里干活"]
  N["native 项目<br/>拷贝，以后"]
  W -- "离开时：送回攒下的改动" --> H
  H -- "开始时：拉最新的" --> P
  H -- "开始时：拉最新的" --> N
```

**什么时候同步**：按事情，不按时间。

- **换项目时**：Mars 说「同步 harness」。离开的项目把改动送回，要去的项目拉最新的。一次换项目是两个 PR，改了 1 条还是 20 条都一样。
- **同一个问题记了第二次**：Mars 决定要不要把攒下的一次改完。改在当前的项目里，换项目时再送回。

**怎么记录**

- `mars-harness` 里的文件和项目里的路径一样，所以不用另写一份清单：在里面的就是共享的。
- 每个项目记一行：上次拿的是 `mars-harness` 的哪个 commit。
- 改过什么不用手写，拿项目里的文件和那个 commit 比就知道。
- 两边都改了同一处时，session 把两种写法给 Mars 看，由 Mars 选。

**风险**

| 风险 | 怎么防 |
| --- | --- |
| 离开时忘了送回 | 开始一个项目时，session 先查其他项目有没有没送回的改动 |
| 两个项目同时在做 | 同步得勤一点；真的长期这样，再考虑自动开同步 PR |
| 共享文件里混进项目的事实 | 送回时 session 读一遍改动，把项目的事实挪回 `AGENTS.md` |
| 不想要这套了 | 停止同步就行，每个项目里都是普通文件 |

## 冻结

现在催着 session 去动 harness 的是 portfolio 的两条规则。收尾 PR 把它们改成「只记不问」，草稿在 [mars-portfolio#22 的评论](https://github.com/Marsuu1994/mars-portfolio/issues/22#issuecomment-7987025054)：

- `AGENTS.md › Version Control` 的 harness change：现在每次都问 Mars 在哪个 PR 里改。
- `.claude/rules/doc-style.md › EDIT-6`：现在碰到写得不合规的旧段落，就报给 Mars 决定。

**冻结的是**：`AGENTS.md`、`.claude/`、讲规则的 README、检查脚本和 CI。spec、组件的 README 和产品代码不冻结。

**能当场改的只有三种情况**，而且只改最小的一处，在 PR 描述里写明：

1. 不改，task 就做不下去。
2. 照着规则做会做错。
3. Mars 开口让改。

**怎么记**：每个项目开一个固定的 issue，叫 `Harness notes`，一个问题一条评论。

- 评论写四样：哪里、发生了什么、想怎么改、在哪个 PR 碰到的。
- 记之前先看有没有同样的。有的话写明是第二次，并在 task 做完时告诉 Mars。
- 先不加 CI 检查来守冻结。session 还是会乱改的话，再加。

## 步骤

| # | 在哪 | 做什么 | 状态 |
| --- | --- | --- | --- |
| 1 | portfolio | #169–#173：文书审查出来的规则改动 | 已合并 |
| 2 | portfolio | 收尾 PR（#22）：改顺旧段落，加上冻结的两条。**合并后文字定稿** | 下一步 |
| 3 | portfolio | #162：规则搬进 `.claude/rules/`，不改字，用脚本比对。**合并后整套冻结** | 等第 2 步 |
| 4 | `mars-harness`、portfolio | 建仓库，放进共享文件。项目的事实挪进 `AGENTS.md`，portfolio 用一个 PR 换成同样的版本 | 等第 3 步 |
| 5 | workbench | 从 `mars-harness` 拷第一次，一个 PR | 等第 4 步 |

workbench 的 feature 不用等这些：搬家不碰产品代码。第 5 步合并之前，feature 用的是 workbench 现在的流程。

### 第 5 步里不是照拷的部分

- **留下 workbench 自己的规则**：Layers、Data & State、i18n、MCP、Design Console，和它们在 `design/baseline.md`、`design/reference.md` 里的说明。
- **几句会被盖掉的话先搬走**，搬进 workbench 的 `AGENTS.md`：
  - 建完 UI 要同步 Design Console；
  - 遇到 `design/specs/legacy.txt` 里的页面，先迁移再写 spec；
  - 改数据或服务器规则之前先问 Mars；
  - spec 的 Actions 表有 Server action 一列，UI 的限制在服务器上也要有一条。
- **spec 格式跟 portfolio**：比如一个事实只写一次，别处指过去。workbench 现在的规则正相反，每条都写全。已经写好的 spec 不改。
- **旧文档不 migrate**：
  - `check:docs` 的写法检查只看改到的段落；词数预算按现在的大小冻结。
  - 指针检查看的是整个仓库。12-23 用 #173 之前和之后的格式各试过一次，workbench 要修约 40 处和约 230 处，多数只是换反引号的位置，用脚本改。
- **新的待办开 GitHub issue**：`design/tracker.md` 里旧的留着慢慢做完，不搬。

Mars 要看的，是第 4、5 步里改了字的句子。PR 描述把它们逐句列出来。

## 比较过的方案

| 方案 | 好处 | 代价 | 结论 |
| --- | --- | --- | --- |
| 只手抄，没有原件 | 什么都不用建 | 三个项目两两互抄，分不清哪份新 | 不用 |
| portfolio 当原件 | 不用新仓库 | 在 workbench 发现的改动要先绕去 portfolio | 不用：接下来主要在 workbench 干活 |
| `mars-harness`，每次改动自动开同步 PR | 各项目一直是最新的 | 改一条规则要三个 PR，还要一个能写几个仓库的 token | 不用：同一时间只有一个项目在动 |
| **`mars-harness`，换项目时才同步** | 平时改一条还是一个 PR | 没在做的项目会旧一阵；靠人记得说「同步」 | **选这个** |
| plugin | skill 和 agent 改一处，处处生效 | 装不了规则和 CI 脚本；要装在账号上，仓库里声明的，云端 session 不会装 | 不用 |
| git submodule、subtree | git 自带 | 文件要用 symlink 接到 Claude Code 读的路径，每个 checkout 多一步 | 不用 |

## 查到的事实

2026-12-23 核对 code.claude.com/docs。

| 问题 | 文档怎么说 | 出处 |
| --- | --- | --- |
| rule 什么时候加载 | 不写 `paths` 的，每个 session 一开始就读。写了的，用 Read、Write、Edit 或 `cat`、`head` 碰到匹配的文件才读，`sed -i` 不算 | `memory` |
| plugin 能装什么 | skill、agent、hook、MCP 等；根目录的 `CLAUDE.md` 不加载，没有提到规则 | `plugins/components` |
| 仓库里声明的 plugin 市场 | 云端 session 不会添加；要装在 claude.ai 账号上 | `cloud-environments`、`plugins/loading` |
| 挂多个仓库的云端 session | 不读任何一个仓库的 hook 和权限规则 | `settings` |

讨论用的 session 同时挂着两个仓库，还看到一件事：同名的 agent 只加载了 workbench 的那份，没有提示。所以两边的 agent 不一样时，一个 session 只挂一个仓库更稳。

## 以后再做

- **native 项目开始时**：代码 taste 分成通用的和 TypeScript / React 的两份，native 按自己的语言拿。
- **规则 ID**：mars-portfolio#177，在 `mars-harness` 里加一次。
- **`check:spec` 合成一份**：等 workbench 的旧格式 spec 都迁移完。

## 待定的问题

1. **PR #148 怎么办**：它是这份 spike 的 PR，还停在第 2 版。
   - a. 把第 4 版推到 #148，在那里合并。推荐，讨论和结论留在一处。
   - b. 关掉它，给这个分支另开一个 PR。
2. **PR #150 怎么办**：它是旧的手抄，第 5 步会取代它。
   - a. 第 5 步的 PR 开出来时关掉，里面还有用的题先记进 issue。推荐。
   - b. 现在就关。
3. **`mars-harness` 公开还是私有**
   - a. 私有。推荐，以后随时可以改成公开；反过来，公开过的内容收不回来。
   - b. 公开，和 portfolio 一样。
