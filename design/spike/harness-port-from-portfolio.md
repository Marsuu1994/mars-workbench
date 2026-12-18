# Harness 对齐 mars-portfolio：剩下的差异

Status: awaiting owner review

> 语言：叙述用中文，规则名、文件名、code identifier 和 skill / agent 名保持英文，和 AGENTS.md、两个仓库的原文一一对应。

## 背景

`mars-portfolio` 的 harness 改编自本仓库（`3f741cc`），之后在那边继续改进；PR #144 是第一次反向移植。PR #150 是第二次，只对齐了本仓库已经有的 4 条规则。这份 spike 把两个仓库所有文字规则的其余差异列全，由 owner 逐条决定哪些搬过来。Q1–Q18 对比的是 portfolio `f1b377f`（12-16），Q19–Q21 补上之后到 `28c1396`（12-18）的改动。

比较范围：两边的 AGENTS.md、`.claude/`（skills、agents、context、hooks、settings）、`test/README.md`、`design/specs/README.md`、`design/README.md` › Mockups、`design/spike/README.md`、`reviews/AGENTS.md`、`design/design-language/README.md` 的通用部分，以及两边都有的 `scripts/`。portfolio 的 commit 编号写在每条后面，方便去看原文。

## 已经对齐的（PR #150）

- AGENTS.md › Adding a rule：加规则前先通读要写进去的文档，找出会重复的规则（`9c12f8b`）。
- AGENTS.md › Version Control：任务需要的 harness 改动放当前 PR 还是记进 tracker，由 owner 决定；`implement-spec` 指向这条（`862aea6`）。
- AGENTS.md › Branch names：cloud session 从不用系统指定的分支名（`56ecdce`）。
- AGENTS.md › Tooling：ESLint 规则写成嵌套列表（`a080d3c`）。

`scripts/` 里两边都有的检查（mockup links、review log、theme vars、githubApi）都是本仓库为源，没有要拿回来的；Vercel 安装锁定的 npm 版本（`c2284fd`）#149 已做。

## 待决定的问题

每条写：portfolio 怎么规定、本仓库现在怎样、搬过来要动哪里、推荐。

### 一、Spec 流程

**Q1. `change-spec` 套件：owner 用文字决定的改动，一个 PR 落 spec、代码和测试** — 推荐 port

- portfolio：owner 口头改一个已实现的行为、加一个不需要设计的小行为、或删掉页面的一部分时，`change-spec` skill 在同一个 PR 里写 spec 条目、代码和测试，没有 *(pending)* 标记，owner 的原话代替 mockup（`df595db`、`0bd68e1`、`d2a1b1a`）。配套有三件：
  - 两个 spec reviewer 的触发范围改成「凡是增、改、标记、删 spec 条目的改动都跑两个 reviewer，不管是不是 skill 做的，小改动和 harness 改动也不例外」（`6119f42`）。
  - 「受牵连的条目」规则：一个改动让某个已实现条目的说法变错或变窄时，即使没人要求，也要一并改那个条目，重读它的测试并 break 一次看它变红（`design/specs/README.md`，`df595db`）。
  - `specChangeReminder.mjs` hook：session 第一次碰 `design/specs/` 时提醒它走 skill、跑两个 reviewer，只提醒不拦截，每个 session 一次，subagent 里不触发（`29c33f9`）。
- 本仓库：只有 mockup → `write-spec` → `implement-spec` 一条路。手改 spec 或 harness 改动顺手重写条目时，两个 reviewer 都不会被要求跑；被间接改错的已实现条目也没有规则管。
- 要动：新增 `.claude/skills/change-spec/`；两个 reviewer 的 description 和正文、两份 context 文件（加上「owner 的原话代替 mockup」）；AGENTS.md › Subagents 和 › UI Workflow 各一条；`design/specs/README.md` 加受牵连条目规则；新增 hook，`.claude/settings.json` 加一个 PreToolUse matcher，`knip.jsonc` 可能要加入口。
- 推荐理由：daily rhythm 之后会有很多「改一下行为」的小改动，不值得画 mockup。hook 可以选择性不要，但 reviewer 范围和受牵连条目这两条即使不要 `change-spec` 也该搬。

**Q2. Spec 子 ID 和测试标题写完整 ID** — 推荐 port，单独一个 PR

portfolio 的两条规则：

- 子 ID（`design/specs/README.md` › Items and IDs，`3982985`、`9c12f8b`）："each bullet of an item has an ID of its own, a sub-ID: the item's ID, a dash and a number (`ROLE-1-2`, `J1-3`). A sub-ID follows every rule here for IDs, and the item's ID still names its own sentence. Sub-IDs go one level only: a bullet under a bullet has no ID, so `ROLE-1-1-1` is never written."
- 完整 ID（`test/README.md`，`29d169c`）：测试标题开头写它守住的每个条目的完整 ID，也就是 spec 文件名去掉 `.md`、冒号、ID（`home:RL-4`）。理由是每份 spec 都从 1 开始编号，短 ID（`A8`、`SEC-1`）在几份 spec 里都有，完整 ID 在全站唯一。

portfolio 的例子（`design/specs/about-section.md` 和它的测试）：

```md
- **ROLE-2** How the role words sit:
  - **ROLE-2-1** desktop: all five in one line, with a thin upright line between each two;
  - **ROLE-2-2** phone: one to a line, with no lines between them.
```

```ts
it('about-section:ROLE-2 about-section:ROLE-2-1 about-section:ROLE-2-2 desktop: the five role words on one line, …', …)
```

`check:spec` 相应多拦几种错：标题里的 ID 没带 spec 名、两份 spec 同名、子 ID 超过一层、子 ID 找不到它的条目。另有一条前提规则一起来：一个条目覆盖几种情况或几种布局时，每种一个 bullet（`0269653`）。

本仓库现状：spec v2 只有两份，`board.md`（59 个条目，其中 23 个带 bullet，共约 90 个 bullet）和 `design-console.md`（19 个条目，5 个带 bullet，约 13 个 bullet）；其余 7 份还在 `legacy.txt` 上，不受影响。测试标题里写着 ID 的地方约 180 处，现在用短 ID，文件顶部写 `// Spec: design/specs/board.md`。

好处：
- 一个条目下按宽度、按情况分的 bullet 各自要被测试认领，只测了 desktop、漏了 mobile 这种情况 `check:spec` 就能发现。现在只要有一个测试提到 `RING-1`，四个 bullet 就都算被守住了。
- 完整 ID 去掉了 `// Spec:` 注释这层间接，一个测试文件可以守两份 spec 的条目而不会混淆。

代价：
- 一次性改：两份 spec 补约 103 个子 ID，约 180 处测试标题改写，有些测试要拆或补，才能真正守住每个 bullet。
- 标题变长（portfolio 的例子能看出来）。
- `specCoverage.ts`：portfolio 的版本（`specCoverage.mts`）已写好，但去掉了 legacy 检查，所以只能把子 ID 和完整 ID 的部分合进本仓库的版本，不能整个复制。

选项：
- A：子 ID 加完整 ID 都搬（推荐）。
- B：只搬子 ID，标题继续用短 ID。省掉标题改写，但同名短 ID 的歧义还在。
- C：不搬。

计划（选 A）：一个 harness PR。先改 `design/specs/README.md`、`test/README.md` 和 `check:spec`（规则和脚本一起），再给两份 spec 编子 ID、改测试标题，按 Q1 跑两个 reviewer。超过 30 个条目，按 `implement-spec` 的规矩先问 owner 要不要拆，比如 board 和 design-console 各一个 PR。legacy 文档迁到 spec v2 时直接按新规则写。

**Q3. 一个事实写一次，还是每个条目写全** — 推荐保持本仓库的写法

- portfolio："A fact is stated once, in the item it belongs to. Another item that needs it points to that item's ID."（`0269653`）
- 本仓库正好相反："An item says its facts in full rather than pointing to another area's … two areas that agree today can part later."
- 本仓库这条来自 board 的实际教训（两个区域今天一致，以后会分开），我推荐不改。要统一的话，两边至少有一边要改。

**Q4. 每份 spec 开头的 Context 段** — owner 决定

- portfolio：每份 spec 开头先列页面结构，每个区域一句，并给术语下定义，不写行为（建站时就有）。
- 本仓库没有这一段。对 board 这种大页面有帮助，但要给每份 spec 补写。可以和 Q2 一起做，也可以等 legacy 迁移时再加。

**Q5. Mockup 的行为由什么决定：notes 加 spec 大纲，还是 script** — 推荐至少先理顺本仓库自己的矛盾

- portfolio：mockup 固定四个 tab，即 design、决策、notes、spec 大纲（`80bf471`、`0d13bae`）。只有 notes 列出的行为才算设计，mockup 代码里碰巧有的不算；排序、边界情况这类画不出来的行为在 spec 大纲里定，owner 和图一起审。`write-spec` 从 spec 大纲开始写。
- 本仓库自己有两种说法：
  - `design/README.md` › Mockups：mockup 上的一切要么是今天的产品，要么是 notes 写明的设计部分；script 只做设计做的事。
  - `.claude/context/write-spec-context.md`：script 的 state 和 handlers 是 mockup 的行为模型。
- 选项：
  - A：采用 spec 大纲 tab。行为在设计阶段就由 owner 审定，`write-spec` 和它的 reviewer 改成从大纲出发。
  - B：保持 script 是行为模型，只把 `design/README.md` 的说法改成和 context 一致。
- 另外，portfolio 要求 mockup 是带 doctype 和 viewport 的完整 HTML，手机上才能按手机宽度显示。owner 常在手机上看 mockup，这条推荐直接搬。

### 二、测试

**Q6. 页面一打开就该成立的状态，不要等待** — 推荐 port

- portfolio（`test/README.md` › Every test，`df595db`）："an item that holds from the moment the page opens … is asserted straight after the render. A wait for it, in the test or a shared `beforeEach`, passes however late it comes."
- 本仓库只有反方向的 "Wait for the change before asserting"。只加一条 bullet。

**Q7. `no-floating-promises` lint** — 推荐 port

- portfolio 开了 `@typescript-eslint/no-floating-promises`，`test/README.md` 写明 "`npm run lint` catches one left floating"（`c16d164`、`4109faf`）。
- 本仓库的 "Await every promise a test starts" 只是文字规则。按本仓库 Adding a rule「能用工具检查的进工具」，应该交给 ESLint。要修掉现有的违规，数量还没量过。

**Q8. Destructuring 交给 lint** — owner 决定

- portfolio 用一条自写的 ESLint 规则检查站点数据的解构（`scripts/eslint/destructureData.mts`，`c16d164`）。
- 本仓库的 Destructure 规则只写在文档里。这条规则是 portfolio 按自己的 content 数据形状写的，搬过来要重写，适合放进 tracker 里已有的「Rules the page-structure runs were missing」一起考虑。

**Q9. 测试读文案用代码里的同一个来源** — 推荐不搬

- portfolio：测试读页面用的同一个常量或 content 文件，改文案不会弄坏测试；只有条目本身规定的文案才写死（建站时就有）。
- 本仓库的文案在 `en.json`，测试写死字符串。收益小，也会让「条目规定的文案」这类测试失去意义。

**Q10. 页面出现横向滚动就算测试失败** — owner 决定

- portfolio 的 e2e 自动 fixture（`test/homePage.ts`）在每个测试结束时检查两件事：console 没有报错，页面没有横向滚动。
- 本仓库的 `e2e/fixtures.ts` 已经检查 console 报错，只差横向滚动这一项。搬过来是在同一个 fixture 里加几行，可能要修几处现有的溢出。

### 三、版本控制和文档

**Q11. 说「合并」就收尾** — 推荐 port

- portfolio（AGENTS.md › Version Control › Remote sessions，`ae9372f`、`05afc5b`）：owner 在 session 里说**合并**（或 "merge"）时，session 依次：
  1. CI 在 PR 最新 commit 上是绿的、没有冲突时，用 merge commit 合并；否则说清卡在哪并停下；
  2. 停止订阅 PR；
  3. 一行汇报；
  4. archive 自己。GitHub 会删掉已合并的分支。
- 本仓库的 remote session 只写到「看着 PR 直到合并或关闭」，没有写由谁来合并。只改 AGENTS.md 一处，Remote sessions 那条改成 Push / Open PR / Merge 三个子项。

**Q12. 一个 PR 只做一件事** — 推荐 port

- portfolio："A PR does one thing, small enough to review in one sitting. Whether a large spec is built in one PR or several is the owner's choice, which the `implement-spec` skill asks for."（`4109faf`）
- 本仓库只在 `implement-spec` 里有「超过 30 个条目问 owner 拆不拆」，AGENTS.md 没有这条通用规则。加一行。

**Q13. 活文档只写规则的结论，不引 owner 原话、不写「owner，日期」** — owner 决定

- portfolio（AGENTS.md › Documentation Style，`fc35e77`）："It quotes no message of the owner's and dates nothing as 'the owner, <date>'; where a rule came from lives in its spike and the PR's review log."
- 本仓库的精神一致（活文档不是 agent 的工作记录），但 `design/tracker.md` 现在的写法正是 `(owner, 2026-11-18)`，AGENTS.md 里也有 `(PR #120)` 这类出处。搬过来就要决定 tracker 是否例外：tracker 的日期是用来排优先级的，删掉会丢信息。

**Q14. README Current State 什么时候改** — 推荐不搬

- portfolio：Current State 固定为一行状态加一张表，只在某部分增删、内容变、状态变时改；只写了 spec 没实现、样式调整、bug 修复都不改（`8d6b9fa`、`5fcf73f`）。
- 本仓库的 README 结构不同（"rewrite the sections the change touches"）。要搬得先把 README 改成表格，和这次对齐无关。

**Q15. 引用 owner 原话时，改正语音识别的错字** — 推荐 port

- portfolio：`reviews/AGENTS.md` 规则 4 补了 "The owner often dictates, so put right what speech recognition misheard (`join` for `drawing`, `dog` for `doc`, `Cloud` for `Claude`), and change nothing else."；`design/spike/README.md` 引 owner 原话时也照此办（`555a1ab`）。
- 本仓库只有 "Quote each comment verbatim"。owner 两边都用语音输入，改两处各一句。

### 四、代码风格

**Q16. `'use client'` 加在最小的那个组件上** — 推荐 port

- portfolio 在 "add `'use client'` only when interactivity requires it" 后面加了 ", on the smallest component that needs it"。本仓库补半句。

**Q17. 长 class 列表按用途分组** — 推荐不搬

- portfolio：长 class 列表走 `classNames` helper，一组一行，每行注释；复用或过长的值提成 theme token 或 `@utility`（`a008240`）。
- 本仓库有 daisyUI 和 `fx-*` 层，按这条改动面太大。真有需要时再单独开 spike。

**Q18. 测试也读的文案放进常量** — 不搬，理由同 Q9。

### 五、#150 开出之后 portfolio 又加的（12-17 至 12-18）

比较到 portfolio main `28c1396`（12-18）。#150 开出时对比的是 `f1b377f`（12-16）。这两天合进 portfolio 的 harness 改动有三件，都还没进本仓库。

**Q19. 文书风格做成棘轮（ratchet）：Documentation Style 重写，加 `check:docs`、词数预算和 `doc-growth` label** — 推荐分两步 port，预算部分 owner 决定

- portfolio（spike `design/spike/doc-style-ratchet.md`；PR #138、#148、#150）：
  - Documentation Style 的三条改写成九条短 bullet：每份 doc 一个工作、只写现在成立的、改写而不追加、标题和 bullet（最多两层列表）、大白话、一条规则一个家、每条规则最多一对 Bad / Good、每份 doc 有词数预算、`check:docs` 守形状。Q13（不引 owner 原话、不写日期）已经并在「只写现在成立的」里。
  - `npm run check:docs`（CI）：
    - 只查 PR 改到的块：块长、句长、列表层数、连续段落。老块不动，被改到时才按新标准重写，这就是棘轮。
    - 全仓库查：`File › Heading` 指针能不能找到，标题层级，skill 和 agent 的 description 不超过 600 字符。
    - 改到的块列出全仓库最像它的 3 块（TF-IDF），只报告不拦，给 reviewer 找重复。
    - 豁免写在块前一行：`<!-- doc-style: allow <rule> — <reason> -->`。
  - 词数预算（`scripts/docBudgets.json`）：AGENTS.md 2,500 词，规则 README 1,500，skill 和 agent 800，context 300。已经超的文件冻结在现在的大小，只能变小。
  - 变大要 owner 批准：owner 在 GitHub 上给 PR 加 `doc-growth` label，CI 才放行（`doc-growth.yml`）。云端 session 经 Claude GitHub App 加的 label 不算，所以 agent 不能自己批。
  - 脚本约 1,450 行，加约 760 行单元测试；spike 里计划的 `doc-reviewer` agent 还没做。
- 本仓库：Documentation Style 只有两条长 bullet，没有任何机械检查。文书比 portfolio 大得多：AGENTS.md 4,790 词，`design/design-language/README.md` 4,046，`test/README.md` 2,647，`design/specs/README.md` 1,879。
- 要动：
  - 第一步，规则加形状检查：改写 AGENTS.md › Documentation Style；搬 `docStyle.mts`、`checkDocs.mts` 和它们的测试，进 `package.json`、`ci.yml`、Before every push；先修掉全仓库检查报出的悬空指针和标题问题。
  - 第二步，预算：搬 `docBudgets.*`、`checkDocGrowth.mts`、`doc-growth.yml`，在 GitHub 上建 `doc-growth` label，按本仓库现在的大小填基线表。
- 推荐理由：本仓库的 AGENTS.md 比 portfolio 的还大一倍，膨胀问题更重；棘轮不要求一次重写，日常 PR 顺手变好。预算是否要、上限定多少，牵涉 owner 每次点 label 的操作成本，由 owner 决定。

**Q20. e2e 也在 WebKit 里跑** — 推荐 port，owner 决定

- portfolio（PR #146）：Playwright 的项目从 4 个变成 8 个，Chromium 和 WebKit 各一套，CI 里两个引擎各一个 job 并行跑。WebKit 是 iPhone 上唯一的引擎。只有一个引擎能守住的检查放在 `browserName` 后面，写 `Workaround` 注释。
- 本仓库：只有 Chromium（`desktop`、`mobile`、`design-console` 三个项目）。AGENTS.md › UI Workflow 写着只在设备上出现的 bug（iOS / WebKit、PWA）先问 owner 要截图。
- 推荐理由：owner 主要在手机上用 board，WebKit 能在 CI 里先抓到一部分 Safari 才有的问题。代价是 CI 多一个 job，以及第一次跑时可能要修几处 WebKit 才有的失败。

**Q21. 分支上只跑改动需要的 e2e spec** — owner 决定，和 Q20 一起考虑

- portfolio（`scripts/e2eScope.mts`）：分支上按改动的路径决定跑哪些 e2e spec；只改文书和 harness 时不跑 e2e；共用的代码或认不出的路径跑全部；push 到 main 跑全部。
- 本仓库每个 PR 都跑全部 e2e。路径和 spec 的对应要按本仓库的结构重写（board、plan、priorities、projects、dump、design-console），不能照搬。
- 推荐理由：Q20 让 e2e 翻倍以后，这条能把纯文书和 harness 的 PR 省下来。只做 Q20 不做这条也可以，只是 CI 慢一些。

`design/specs/README.md` › Ordinary use first 在 portfolio 拆成了几条 bullet，只是文风改动，不用单独搬：Q19 的棘轮会在下次改到它时做。

## 不搬的（portfolio 专属）

- Issues 工作流：六个 label，design → feature-spec → feature-implement 三个 issue，`Closes #n`。本仓库用 `design/tracker.md`。
- drawings：`site/drawings/`、`firmPen(...)` lint、Displayed objects 一节和它的测试方法、按 drawing 分 spec 的 `drawings/` 目录。
- 两个主题（paper / ink）、fonts 和 licence、Radix Primitives、只有英文不用 i18n、`ui/` 和 `site/` 两层组件、content 文件。
- Motion 按组件名称呼和具体秒数、"No accessibility yet"、`design/brainstorm/`、common specs（`common/`，等本仓库真有共用部件时再说）。
- Motion › When it moves（离开窗口就暂停）：本仓库的环境动画很少，收益小。
- 各文件顶部的 "Adapted from …" 来源声明：本仓库是源头，不需要。

## 本仓库领先的（不用动，记一笔）

Layers、Data & State、Page structure、Design Console 三条、DRY 的类型部分和 `check:duplicate-types`、`errorMessages.ts`、Workaround 规则、legacy docs 和 `legacy.txt`、Actions 表的 Server action 列、integration 测试层和 coverage floors、规则里的 Bad / Good 例子、Subagents 的委派说明、本地 session 的 PR description 规则。portfolio 想对齐时可以从这里拿。

## 实施计划（按上面的推荐）

1. 小规则一个 PR：Q6、Q11、Q12、Q15、Q16，以及 Q5 里的 doctype 和 viewport。只改文档，半天内能完成。
2. `change-spec` 套件一个 PR（Q1）。
3. 子 ID 和完整 ID 一个 harness PR（Q2），可能按 spec 拆成两个；它会改到很多条目，所以排在 Q1 之后，让两个 reviewer 都能按新范围跑。
4. `no-floating-promises` 一个 PR（Q7），先量现有违规数量。
5. 文书棘轮的第一步（Q19：Documentation Style 加 `check:docs` 的形状检查）一个 PR；Q13 随它一起定。预算和 `doc-growth` label 是第二步，等 owner 决定。
6. WebKit e2e（Q20）一个 PR；Q21 的 e2e 范围脚本可以跟在后面。
7. Q3、Q4、Q5（大纲 tab）、Q8、Q10 等 owner 答完再排。
