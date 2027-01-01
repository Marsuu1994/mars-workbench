# Spike: Design Console 的 spec 怎么写

**Status: awaiting owner review** · 回答 #191

> 语言约定：叙述用中文；产品名词、状态和代码标识保留英文（gallery / scenario / tab / specimen / frame、`play`、`InteractionShield`），和代码、issue 一一对应。

## TL;DR

- **现在**：Design Console 有四种页面，`design/specs/design-console.md` 只覆盖了 Demos 页和 gallery 顶上的两张卡片。Gallery 的四个 tab、scenario 页和切 theme 的按钮都没有 spec item。
- **建议的写法**：只写 console 这个「壳」的行为，不写里面展示了什么。大约 24 条 item，都加进现有的那份 spec，一个 PR 连 test 一起做完。
- **顺手查出一个 bug**：在手机宽度打开 Board 的四个 `(desktop)` scenario，弹出的 sheet 点不掉，整页卡住（`› 查出的 bug`）。
- **要你定的有四个**，在 `› 待定的问题`。

## 起因 · Trigger

#191 要求：gallery 的 tab 和 scenario 页要有 spec item，每条由一个 test 守住。难点是这个页面和别的页面不一样：它展示的东西就是别的页面。照 board 的写法一条条描述它展示了什么，等于把别的 spec 再抄一遍。

所以先要定的不是措辞，而是：**哪些是 console 自己的行为，哪些只是它展示的内容。**

## 现在的 state

### 有哪些页面

| 页面 | 地址 | 有什么 | 有 spec 吗 |
| --- | --- | --- | --- |
| Gallery | `/design` | 两张入口卡片；四个 tab（Tokens & FX、UI、Application、Domain），共 35 个 section | 只有卡片和 header（ENTRY-1、ENTRY-2） |
| Scenarios index | `/design/scenarios` | 六张卡片，一个 feature 一张 | 只有「能打开」（A1） |
| Scenario 页 | `/design/scenarios/<feature>` | 一个状态一个 tab，六页共 49 个 tab | 没有 |
| Demos | `/design/demo` | 产品短片 | 完整（ST、PAGE、PL、FX） |

- 六个 scenario 页的 tab 数：Board 12、Priorities 12、Projects 12、Auth 6、Plan 5、Dump 2。其中 11 个 tab 靠 `play` 自动点到要展示的状态。
- 四种页面共用一个外框（`DesignShell`）：右下角有一个切 theme 的按钮，三个 theme 轮着来。它也没有 spec。

### 行为写在哪里

没有 spec 的部分，行为散在三个地方：

- `src/app/design/README.md`：frame 的三种高度、点击为什么没反应、倒计时为什么停住。它混着写「看得到的行为」和「怎么实现的」。
- `.claude/rules/project/design-console.md`：怎么加一个 tab。这是给写代码的 session 看的规则，不是页面的行为。
- 代码里的注释：theme 怎么切、离开时怎么还原，只写在 `DesignShell.tsx` 里。

### 有哪些 test

| 行为 | 现在有没有 test |
| --- | --- |
| 每个 tab 都能渲染，console 不报错，`play` 不失败 | 有：`e2e/designConsole.spec.ts` 的 smoke test，只跑桌面宽度，标题里没有 ID |
| 两张入口卡片、Demos 页 | 有，都带 ID |
| 切 theme，换页后保留，不写 cookie | 没有 |
| 点 scenario 里的按钮不会有反应，也不会写数据 | 没有 |
| Frame 的高度 | 没有 |
| 换 tab 会从头开始 | 没有 |
| 不登录也能打开 | 部分：J1 和 J2 不登录走过 gallery、index 和 Demos；没有走到具体的 scenario 页 |

Component test 已经直接用 scenario 的 fixture，所以 fixture 本身有人守。没人守的是展示它们的壳。

### 实际跑了一遍

我在本地用 Chromium 打开了全部 49 个 tab，宽度是 1280 和 390：

- 没有一个 tab 的 `play` 失败，也没有一个 tab 让页面横向溢出。
- Board 的 scenario 里，点卡片、按 Enter 都没有反应，没有发出任何写请求。输入框可以打字。
- Theme 换页后保留，刷新后回到 app 自己的 theme，没有写 cookie。
- 选中的 tab 不在地址里：刷新后回到第一个 tab，也没法把链接直接指到某个状态。Demos 页有 `?demo=`，这两种页面没有。

### 查出的 bug

在 390 宽度打开 Board 的这四个 tab，整页会被遮住：**Today's list (desktop)**、**Board — backlog open (desktop)**、**Backlog — a project's queue (desktop)**、**Backlog — all on deck (desktop)**。

- **原因**：`play` 点开的东西在手机宽度是一个真的 sheet，它盖在整个窗口上，不受 frame 限制。关掉它的点击又被 `InteractionShield` 拦住了。
- **结果**：点 × 和点变暗的地方都没用，只有 Esc 或浏览器的返回能出去。手机上没有 Esc。
- **为什么没发现**：smoke test 只跑桌面宽度。

## 选项

### A. 只写壳的行为（建议）

Item 只说 console 自己做什么：有哪些 tab、按什么顺序、frame 怎么显示、点了会怎样、theme 怎么切。展示了哪些 component、哪些状态，一概不列。

- **好处**：加一个 scenario tab 或一个 specimen 不用改 spec，和今天一样。每条都能用一个 test 判断对错。
- **好处**：和 `.claude/rules/common/specs.md › Content` 是同一个思路：spec 说有这个部分，内容留在代码里。
- **坏处**：少了一个 scenario tab，spec 不会报错。例如有人删掉 Board 的 **Returning** tab，只能靠 review 看出来。

### B. 连展示的内容一起写

每个 scenario 页一节，每个状态一条 item；gallery 每个 section 一条。

- **好处**：少一个状态，CI 会发现。
- **坏处**：要多写 84 条（49 个 tab 加 35 个 section），比 board 的 spec 还难维护。
- **坏处**：同一件事说两遍。Board 有哪些状态，`design/specs/board.md` 的 States 已经写了。

### C. 不写 spec，只补 test

关掉 #191，README 照旧，给没有 test 的行为补上 component test。

- **好处**：最省事。Console 是给开发用的页面，不是产品功能。
- **坏处**：同一个页面一半有 spec、一半没有，test 也没有 ID 可以对应。
- **坏处**：README 里的行为描述没有检查守着，写错了没人知道。

### 为什么建议 A

B 守住的东西大部分已经有人守：状态对不对由各个 feature 的 spec 和 component test 管，tab 能不能渲染由 smoke test 管。B 唯一多出来的是「tab 没有少」，为它写 84 条不值得。

C 省下的是大约 24 条英文 item，但 test 两边都要写。多花的这一点，换来的是行为有一个说得清的地方。

## 选 A 的话，spec 长什么样

下面是 item 的提纲，用来看范围和粒度，不是定稿的措辞。正式的 item 用英文写，格式按 `.claude/rules/common/specs.md › Spec v2`。

### 新增的部分

**Context**（`design/specs/catch-up.txt` 里欠着的，加 item 时必须补上）：四种页面各一句，加上 theme 按钮、specimen、scenario、frame 这几个词的意思。

**Theme**

- THEME-1：每一页的右下角都有一个按钮，写着现在预览的 theme；打开时是 app 自己的 theme。
- THEME-2：按一下换到下一个，顺序是 Sora dark、Sora light、P5 dark，再回到 Sora dark；整页一起变。
- THEME-3：在 console 里换页，theme 保留；刷新或离开后，回到 app 自己的 theme。

**Gallery**

- GAL-1：四个 tab 的顺序；打开时在 Tokens & FX；一次只显示一个。
- GAL-2：每个 tab 由 section 组成，每个 section 有标题、一句说明和它的 specimen。
- GAL-3：Domain 按 feature 分组；有 scenario 页的 feature，标题右边有一个链接过去。
- GAL-4：在 gallery 里按 specimen，不会保存任何东西，也不会离开这一页。

**Scenarios index**

- IDX-1：一个 feature 一张卡片，固定的顺序，每张有图标、标题、一句说明和箭头。

**Scenario 页**

- SCN-1：页面从上到下是返回链接、标题、说明、tab、frame；打开时在第一个 tab。
- SCN-2：frame 上面写着这个状态的名字和说明，里面是真的页面加样例数据。
- SCN-3：frame 的高度，三种情况各一个 sub-ID：在自己里面滚动的页面、整页滚动的页面、单独的一块。
- SCN-4：frame 里可以 hover、滚动、打字；按按钮、按链接、提交都没有反应。
- SCN-5：要点几下才到的状态，打开 tab 就已经在那里；到不了时，标题下面显示一行错误。
- SCN-6：换 tab 再换回来，从头开始，之前打的字不在了。
- SCN-7：frame 里的倒计时停住不动。
- SCN-8：手机上那四个 tab 怎么显示，等 Q3 的答案。

**Actions**：换 theme、换 gallery 的 tab、从 Domain 去 scenario 页、从 index 打开一个 feature、换 scenario 的 tab、返回，共 6 条（A8 到 A13）。

**Journeys**：「看一个状态」，desktop 和 mobile 各一条（J3、J4）：从 gallery 到 index，打开 Board，选一个 tab，换 theme，再返回。

### 要改的旧 item

- **R1**：现在只说 Demos 页不登录也能看，改成整个 console。
- **开头那段**：「这份 spec 只覆盖……」和指向 #191 的那句删掉。

### 不写进 spec 的

- 有哪些 specimen、哪些状态、fixture 里是什么：在 `src/app/design/` 的代码里。
- `play` 怎么找按钮、点击怎么拦、theme 怎么贴到 `<html>`：留在 README 和代码。
- 怎么加一个 tab：留在 `.claude/rules/project/design-console.md`。

README 的 Frames 一节会跟着改：看得到的行为搬进 spec，README 只留实现和指向 ID 的链接，这样同一条规则只有一个地方。

### 每条由哪一层 test 守

| Item | 层 | 怎么测 |
| --- | --- | --- |
| THEME、GAL、IDX、SCN | component | 渲染 `DesignShell`、`DesignGallery`、index 页和 `ScenarioTabs`，用几个小的假 tab，不依赖真的 scenario |
| Actions | component 或 e2e | 换 tab 和换 theme 用 component；换页在 journey 里走 |
| R1、J3、J4 | e2e | 不登录走一遍；J4 像 J2 一样自己设手机的窗口 |

现有的 smoke test 照旧，不加 ID：它查的是「没有报错」，不是某一条 item。

## 实施计划

选 A 是一个 PR，用 `spec-and-build` skill：没有要画的设计，行为也都已经有了。步骤：

1. 写 Context 和新 item，改 R1 和开头，从 `design/specs/catch-up.txt` 删掉 `design-console:Context`。
2. 补 component test 和 J3、J4。行为已经存在，所以每个 test 都先弄坏代码看它变红一次。
3. 按 Q3 的答案修 bug，先写会失败的 test。
4. 精简 README，改 `.claude/rules/project/` 里说到这份 spec 的句子，归档这份 spike，关 #191。

选 B 也走同样的步骤，但要按 feature 拆成大约六个 PR。选 C 只做第 2、3 步，test 不带 ID，#191 直接关掉。

这件事不挡旧 doc 的迁移（#190），也不用等它：改的文件基本不重叠。

## 待定的问题

- **Q1 写到多细？** A 只写壳；B 连每个状态一起写；C 不写 spec，只补 test。建议 A。
- **Q2 一份还是两份？** 建议一份。
  - 一份：都加在 `design/specs/design-console.md`，从大约 1,500 词长到 2,300 词左右，是 board 的三分之一。
  - 两份：Demos 搬去自己的 spec。更贴近「一个页面一份」的规则，但 Demos 现有的 item 和 test 都要搬。
- **Q3 手机上点不掉的 sheet 怎么办？** 建议第一种。
  - 让它能关：点 × 或变暗的地方就关上，和按 Esc 一样。只改 console，不碰产品代码。我试过用代码走 Esc 那条路，list 的 sheet 能正常关上；完整的改法还没写。
  - 手机上不自动打开：这四个 tab 在窄窗口只显示一句「请用宽一点的窗口看」。
  - 先不修：spec 里写一句 `Left open on purpose`，console 在手机上就是会卡住。
- **Q4 选中的 tab 要不要进地址？** 建议这次不做，spec 只写现在的行为；想要的话另开 issue。
  - 做了之后，PR 和 issue 里的链接可以直接指到某个状态，刷新也不会丢。
  - 这是新功能，不是给现有行为写 spec，混在一起会让 PR 变大。
