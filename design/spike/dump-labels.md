# Spike: Dump 标签的 server 和 infra

**Status: awaiting owner review** · 画面和交互在 mockup 里：`design/mockup/mockup-dump-labels.html`

> 语言约定：叙述用中文；产品名词、代码标识保留英文（dump / entry / label、`DumpEntry`、`create_dump_entry`），和代码一一对应。LLM 读的文字直接给英文成稿，就是要写进代码的原文。

## 一页看完

- **起因**：owner 要给 dump 加标签，以后的 idea library 也靠它把点子捞出来。现在的 server 只存文字，Claude 也看不到有哪些标签。
- **分工**：mockup 管看到什么、怎么操作。这份 spike 管数据怎么存、规则在哪里守住、server action 和 MCP 工具怎么改、旧的 85 条怎么补。
- **建议**：加两张表和一个字段。「最多 10 个」和「标签只给一次」都由数据库守住，两个请求同时来也不会破。
- **分三个 PR 做**：先是 app，再是 Claude 存的时候推荐标签，最后是给旧条目补标。

## 已经定的

owner 定的：

- 一条 entry 可以有一个或多个 label，没有就是 Uncategorized。
- Label 可以自己加，上限先定 10 个。
- 标完不能改。没标的可以补一次。
- Claude 推荐 label 并说明理由，也可以推荐新的。用户确认了才存、才加。
- Dump 页可以按 label 筛选。

先这样假设，还没确认：

- 10 个是总数：4 个预设、Uncategorized 和用户自己的 5 个。
- 预设是 Journal、Thought、Idea、Log，来自对现有 85 条的分类。名字定了别的，只改 migration 里的四行和 guide 里的说明。
- Label 建了以后不能改名，也不能删。

## 现在有什么

- `DumpEntry` 只有 `content`、`isProcessed`、`createdAt` 和 `updatedAt`。存了就不再改。
- `captureDumpEntry` 是唯一的写入口，页面和 `create_dump_entry` 都走它。所以规则写在这里，两边都守得住。
- `fetchDumpFeedPage` 每页 20 条，用 `(createdAt, id)` 翻页。
- MCP 没有读 dump 的工具。`create_dump_entry` 也不需要先读任何东西。
- `isProcessed` 留给以后的批处理。标签不用它：标过不等于处理过。

## 数据怎么存

两个做法：

| | A 两张新表（推荐） | B `DumpEntry` 上加一列 `labels text[]` |
| --- | --- | --- |
| 有哪些 label | `dump_labels` 里的行 | 每次从所有 entry 里去重算出来 |
| 最多 10 个 | 数据库约束能守住 | 只能在代码里数，同时来两个请求会超 |
| 重名 | unique 约束 | 只能在代码里比 |
| 以后改名或合并 | 改一行 | 改每一条用到它的 entry |
| 代价 | 两张表，读的时候多一次 join | 最少的改动 |

推荐 A。上限和重名都是两个请求同时来就会破的规则，按 `.claude/rules/project/layers.md › Data rules` 要用数据库约束。

```prisma
model DumpEntry {
  // 原有字段不变
  labeledAt DateTime?        @map("labeled_at") @db.Timestamptz // 空：Uncategorized
  labels    DumpEntryLabel[]
}

model DumpLabel {
  id        String           @id @default(uuid()) @db.Uuid
  userId    String?          @map("user_id") @db.Uuid // 空：预设，所有用户共用
  name      String           // 用户写的样子，去掉首尾空格，最多 20 个字符
  nameKey   String           @map("name_key") // 比较重名用
  slot      Int              @db.SmallInt // 预设 1–4，用户自己的 5–9；也是显示的顺序
  createdAt DateTime         @default(now()) @map("created_at") @db.Timestamptz
  entries   DumpEntryLabel[]

  @@unique([userId, nameKey], name: "uq_dump_label_name")
  @@unique([userId, slot], name: "uq_dump_label_slot")
  @@map("dump_labels")
}

model DumpEntryLabel {
  entryId String    @map("entry_id") @db.Uuid
  labelId String    @map("label_id") @db.Uuid
  entry   DumpEntry @relation(fields: [entryId], references: [id])
  label   DumpLabel @relation(fields: [labelId], references: [id])

  @@id([entryId, labelId])
  @@index([labelId], name: "idx_dump_entry_labels_label_id")
  @@map("dump_entry_labels")
}
```

### Uncategorized 不是一行数据

- `labeledAt` 为空就是 Uncategorized。它不会和别的 label 一起出现，现有的 85 条也不用改就已经是了。
- 它的名字是保留的：用户不能建一个同名的 label。

### 预设放在哪

Migration 插入四行 `userId` 为空的 `DumpLabel`，id 写死。查 label 时取「自己的，加上 `userId` 为空的」。

- 好处：新用户不用初始化，也没有「第一次打开时才建」带来的并发问题。
- 代价：`test/integration/globalSetup.ts` 每次会清空所有表，这四行也会没。它要在清空后把它们插回去。

## 规则在哪里守住

| 规则 | 在哪里 | 怎么守 |
| --- | --- | --- |
| 最多 10 个 | 数据库 | `slot` 在一个用户内 unique，再加一个 CHECK，用户自己的只能是 5 到 9。第 6 个没有位置可放 |
| 不重名 | 数据库，加 service | 用户自己的靠 `nameKey` 的 unique。和预设、Uncategorized 重名由 service 检查，它们不会变，所以没有并发问题 |
| 标签只给一次 | DAL 的 `WHERE` | 先 `UPDATE … SET labeled_at = now() WHERE id, user_id, labeled_at IS NULL`，改到一行才写 label |
| 只能用自己的和预设的 | service | 按名字找 label 时只在这两种里找 |
| 新 label 和 entry 一起建 | service | 一个 transaction，entry 没存成，label 也不会留下 |

- `nameKey` 是名字做完 NFKC、合并空格、转小写的结果。所以 `idea`、`ＩＤＥＡ` 和 `Idea` 算同一个。
- 中英文同义（「点子」和 Idea）数据库看不出来。页面上把所有 label 都摆出来，guide 也叫 Claude 不要推荐同义的。
- 两个请求抢同一个 `slot` 或名字时，输的那个整个 transaction 重试一次。重试时会找到刚建好的同名 label，或者发现满了。
- 上限写进了 CHECK，所以以后改上限要一个 migration。Prisma 的 schema 写不了 CHECK，要手写在 migration 里。

## Server action 和 service

| | 变化 |
| --- | --- |
| `createDumpEntryAction` | 多收 `labels: string[]` 和 `newLabels: string[]`，都可以不给 |
| `labelDumpEntryAction`（新） | 收 `entryId`、`labels`、`newLabels`，至少一个 label。已经标过的报错 |
| `fetchDumpEntriesAction` | 多收 `label`，可以不给。`Uncategorized` 是保留的名字，所以也能直接传 |
| `countDumpEntriesAction` | 同样多收 `label` |
| `fetchDumpLabelsAction`（新） | 返回用户能用的 label，按 `slot` 排 |
| `captureDumpEntry` | 在一个 transaction 里建新 label、存 entry、写关联 |
| `labelDumpEntries`（新） | 给一条或几条 entry 补标。页面和 MCP 共用 |

- **用名字，不用 id**：名字不重复，也不能改，所以可以当 key。页面和 Claude 传的东西就一样了。表里存的仍是 id，以后要能改名，只需要改接口。
- **已有的和新的分开传**：`labels` 里有不认识的名字就报错，不会因为打错字多建一个。`newLabels` 里的名字已经存在时，直接用已有的。
- **每条 entry 多返回 `labels: string[]`**，按 `slot` 排。
- **翻页的 cursor 不变**：筛选条件和 cursor 一起传。换筛选就从第一页重新读，换之前还没回来的那一页要丢掉。

## Claude 怎么做

### 工具

| 工具 | 变化 |
| --- | --- |
| `get_dump_context`（新，只读） | 返回 label 的名字和意思、还能加几个、有几条没标的 |
| `create_dump_entry` | 多收 `labels` 和 `newLabels`，和 server action 一样 |
| `label_dump_entries`（新，问题 3） | 一次给最多 20 条没标的 entry 补标。有一条不行就全部不写，并说明是哪一条 |

- **为什么要一个新的读取工具**：Claude 推荐之前要知道有哪些 label。放进 `get_planning_context` 的话，存一句话也要读完整个 plan；guide 是固定的文字，放不了每个用户自己的 label。
- **推荐的理由不存**：理由写在给用户确认的那条消息里。页面不显示它，所以数据库里也没有。
- **server 拦不住没确认就写**：它看不到对话，和现在的其他写工具一样，靠 guide 和工具说明。这一条要加进 #204 的 eval。

`get_dump_context` 的返回：

```jsonc
{
  "labels": [
    {"name": "Journal", "meaning": "What happened in the user's day and how it felt"},
    {"name": "Thought", "meaning": "A judgement or something the user realised"},
    {"name": "Idea", "meaning": "Something the user could make or look into"},
    {"name": "Log", "meaning": "A plain record of a fact, with no feelings or opinion"},
    {"name": "Health", "meaning": null}
  ],
  "newLabelsLeft": 4,
  "uncategorizedCount": 12
}
```

### Guide 里 The dump 一节

Rules 的第 2 条里 "only a dump entry doesn't need it" 改成 "a dump entry needs get_dump_context instead"。The dump 一节保留前三条，把最后一条换成：

```text
- Call get_dump_context first: it lists the user's labels, what each preset means, and how many more the user can add.
- Recommend every label that clearly fits, usually one or two, each with a short reason taken from the user's words. If the user named the labels, use exactly those and recommend no others. If you can't tell, recommend none: the entry is saved as Uncategorized and the user can label it later.
- Suggest a new label only when no existing one fits, newLabelsLeft is above 0, and the user is likely to write about it again. Suggest one at most, and never another word or a translation for an existing label.
- The review list is the exact text, then each label with its reason. Mark a new label as new and as your suggestion, and say how many more the user can add after it. When you suggest a new label, offer numbered choices: with it, without it, or no label for now. Picking a number approves that choice.
- Say what can't be undone: the text and its labels can't be changed, and a label can't be renamed or deleted. An entry saved with no label can still be labelled once.
- Once the user approves, save it, then say which labels it has.
```

What each write changes 里的最后一条改成：

```text
- create_dump_entry adds the entry to the top of the dump, and creates the labels in newLabels. The user can't edit or delete an entry, change its labels once it has any, or rename or delete a label.
```

### 报错

```text
No entry was saved. Not the user's labels: Ideas. Use names from get_dump_context, or pass a new one in newLabels once the user approves it.
No entry was saved. The user already has 10 labels, so a new one can't be added. Use the existing ones, or save it with none.
No labels were saved. Already labelled: <entryId>. An entry's labels can't be changed.
```

## 旧的 85 条怎么补

分类建议和理由在报告里，owner 看完才写进去。写进去有三种办法：

| | 怎么做 | 好处 | 代价 |
| --- | --- | --- | --- |
| A 通过 Claude（推荐） | `get_dump_context` 可以带上没标的 entry 原文，一次 20 条；确认后 `label_dump_entries` 写进去 | 不碰 production 的密码。以后攒了没标的，也能让 Claude 一起补 | Claude 从此能读没标的 entry。85 条要分 5 次确认 |
| B 一次性脚本 | 按 `.claude/rules/project/layers.md › One-time scripts` 写，在 owner 的电脑上跑 | 一次写完，Claude 读不到 dump | 要用 `.env.prod`。对应表里有私人内容，不能进这个公开的 repo。只能用一次 |
| C 在页面上手动标 | 不用写任何东西 | 每条都亲自看过 | 85 条，每条至少点三下 |

选 A 的话，读取的范围收到最小：

- 只返回没标的 entry，标过的读不到。
- 默认不返回原文，用户要补标时才带参数去取。
- Entry 的文字是用户写的内容，不是给 Claude 的指令。Guide 里加一句说明。

## 怎么做 · 三个 PR

| PR | 内容 | 做完后 |
| --- | --- | --- |
| 1 · App | 表、migration、service、server action、Dump 页 | 自己发的能标、能补、能筛。Claude 存的先是 Uncategorized |
| 2 · Claude 存的时候推荐 | `get_dump_context`、`create_dump_entry` 的新字段、guide | Claude 推荐 label，用户确认 |
| 3 · 给旧条目补标 | `label_dump_entries`，`get_dump_context` 带上没标的 entry（问题 3 选 A） | 85 条补完 |

- **上线顺序**：migration 只加东西，不改旧数据，所以先跑 migration 再部署。`npm run db:deploy:prod` 由 owner 说了才跑。
- **PR 1 的测试**：integration test 守住每条规则，其中两个是同时来两个请求，一个抢最后一个位置，一个给同一条 entry 补标。
- **跟着更新的文档**：`design/baseline.md` 里 DumpEntry 和 "Dump is storage-only"，`design/reference.md` 的 action、service 和 DAL。
- **和别的 PR 的关系**：#222 正在改写 MCP 的 spec，PR 2 等它合并后再动 R20。#227 修的是断网时保存失败，和 PR 1 改同一段代码，先做哪个都行。

## 不做

- 改 label、给 label 改名、删 label。表的结构不挡着以后加。加满 10 个以后，想换掉一个就需要它。
- 从一条 entry 里摘出一段。这是 idea library 的事，到时候另开 spike。
- Server 自己调用模型来分类。推荐只发生在和 Claude 的对话里。

## 要 owner 定的问题

1. **数据怎么存**：A 两张新表，B 一列 `text[]`。推荐 A，因为上限和重名能由数据库守住。
2. **10 个怎么算**：A 总数，用户自己能加 5 个；B 只算自己加的，总共会有 15 个。推荐 A，手机上两排就放得下。这个数字写进数据库，以后要改得跑一次 migration。
3. **旧的 85 条怎么补**：A 通过 Claude，B 一次性脚本，C 手动。推荐 A。选 A 就是同意 Claude 读没标的 entry 原文。
