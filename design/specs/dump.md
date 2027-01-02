# Dump (/kanban/dump)

Spec v2 (`.claude/rules/common/specs.md`): every item starts with an ID, and each test that checks it puts that ID in its title.

## Context

The dump is where the user writes down whatever is on their mind, such as a worry or an idea, and moves on. One saved text is an *entry*. From top to bottom, the page shows:

- **Header**: the header the kanban pages share, with a week's number and dates.
- **Title bar**: the page's name and how many entries the user has.
- **Composer**: the text field and its **Dump** button.
- **Feed**: the user's entries.

Claude can also save an entry for the user, once they approve its exact text, or the transcript if they spoke (`design/specs/mcp.md`).

## States

The page shows one of two screens, depending on what the server sends:

- **ST-1 No entries** — The server sends no entry and a count of 0. The feed shows **Nothing here yet** and a line that invites the user to write anything. The header, the title bar and the composer show as usual.
- **ST-2 Entries** — The server sends the newest 20 entries and the count of all of them. The feed shows those entries (FEED-1), and loads older ones as the user scrolls (FEED-4).

## Header

- **HD-1** The header shows the number and the dates of the week today is in (in `KANBAN_TZ`), such as **Week 42 · Oct 12 – Oct 18**.

## Title bar

- **TB-1** The title bar shows the page's name, **Dump**, and at its right end how many entries the user has: **1 entry**, **21 entries**. The count includes the ones the feed hasn't loaded yet. Under the name:
  - **TB-1-1** desktop: a one-line description of the page
  - **TB-1-2** mobile: nothing

## Composer

- **CMP-1** The composer stays in its place under the title bar while the feed scrolls.
- **CMP-2** The composer asks for text and nothing else: it has one field and the **Dump** button, with no title, category or size to fill in.
- **CMP-3** The field grows with its text, up to a maximum height. A longer text scrolls inside it.
- **CMP-4** Enter starts a new line in the field, and ⌘+Enter or Ctrl+Enter dumps the entry (A2), on both widths.
- **CMP-5** Beside the button:
  - **CMP-5-1** desktop: a hint says that ⌘+Enter dumps and Enter starts a new line
  - **CMP-5-2** mobile: no hint
- **CMP-6** While the user is still composing characters with an input method, such as Chinese pinyin, no key press dumps the entry. Enter then only confirms the characters.
- **CMP-7** The **Dump** button can't be pressed, and ⌘/Ctrl+Enter does nothing, in two cases:
  - **CMP-7-1** the field is empty or holds only blank space
  - **CMP-7-2** the last entry is still being saved. The user can already type the next one, and dump it once the last one is saved.

## Feed

- **FEED-1** The feed groups the entries by the day they were saved (in `KANBAN_TZ`). The newest day is at the top, and so is the newest entry within a day. Each day's heading shows:
  - **FEED-1-1** today: **Today** and the date, such as **Wed, Oct 14**
  - **FEED-1-2** the day before: **Yesterday** and the date
  - **FEED-1-3** an earlier day: the date alone
- **FEED-2** Each entry shows the time it was saved, on a 24-hour clock in `KANBAN_TZ`, then its text with its line breaks.
- **FEED-3** An entry whose text takes more than six lines shows the first six and a **Show more** button (A3). A shorter one shows all its text and no button.
- **FEED-4** When the user scrolls to the end of the loaded entries, up to 20 older ones are added below them (A4):
  - **FEED-4-1** while they load, two placeholder cards show at the end of the feed
  - **FEED-4-2** once the oldest entry shows, nothing more loads and no placeholder shows
  - **FEED-4-3** an entry dumped in the meantime makes no other entry show twice or go missing

## Actions

| ID | Action | Where & how | Server action | Result |
| --- | --- | --- | --- | --- |
| A1 | Open the dump | click **Dump** in the sidebar (desktop) or the tab bar (mobile) | `fetchDumpEntriesAction`, `countDumpEntriesAction` | the page opens (ST-1, ST-2) |
| A2 | Dump an entry | press **Dump**, or ⌘/Ctrl+Enter in the field (CMP-4) | `createDumpEntryAction` | the entry is saved (Saving an entry) |
| A3 | Show a long entry | press **Show more** on an entry (FEED-3) | — | all its text shows, and the button becomes **Show less**, which takes it back to six lines |
| A4 | Load older entries | scroll to the end of the feed | `fetchDumpEntriesAction` | the next older entries show (FEED-4) |
| A5 | Add the dump to the home screen | the browser's own menu, on this page | — | the home screen gets an app icon named **Dump**, which opens the app on this page |

### Saving an entry

What happens when the user dumps an entry (A2):

- **SV-1** The page changes before the server answers. The field is empty again, the entry is at the top of Today, and the title bar's count goes up by one.
- **SV-2** If the server refuses the entry, the entry leaves the feed and the count goes back down. The field gets its text back, and an error shows under the composer.
- *(bug)* **SV-3** If the server can't be reached, such as with no connection, the page does the same as in SV-2.

## Rules

- **R1** An entry keeps its text as the user wrote it, line breaks included. The server only drops the blank space before and after it.
- **R2** An entry has some text:
  - **R2-1** on the page, the composer can't dump an empty one (CMP-7-1)
  - **R2-2** the server refuses a text that is empty or only blank space
- **R3** An entry has at most 10,000 characters:
  - **R3-1** on the page, the field takes no more
  - **R3-2** the server refuses a longer text
- **R4** An entry can't be changed once it is saved:
  - **R4-1** the page has no way to edit or delete one
  - **R4-2** the server has none either
- **R5** The server sends the user only their own entries, and counts only those.
- **R6** The server only stores an entry. Nothing tags it, puts it in a category or makes a task of it.
- **R7** The dump needs no plan: the page shows and saves entries in a week that has none.

## Journeys

- **J1 Clear your head - desktop**, with no entries and no plan for the week:
  - **J1-1** open the dump from the sidebar (A1): it has no entries (ST-1), and the count reads **0 entries**
  - **J1-2** type a thought of two lines, with Enter between them, and dump it with Ctrl+Enter (A2). It shows under Today with both its lines, the field is empty, and the count reads **1 entry**.
  - **J1-3** type a second thought and press **Dump** (A2): it shows above the first, and the count reads **2 entries**
  - **J1-4** reload: both thoughts are still there in the same order, and the count reads **2 entries**
- **J2 Clear your head - mobile**: J1 on a phone, with the same data and the same steps, except:
  - **J2-1** open the dump from the tab bar (A1)
  - **J2-2** dump the first thought with the **Dump** button too (A2)
- **J3 Read back - desktop**, with 21 entries, the newest one ten lines long:
  - **J3-1** the dump (ST-2): the newest entry is at the top with **Show more**, the count reads **21 entries**, and the oldest entry doesn't show
  - **J3-2** press **Show more** (A3): the entry shows all its lines
  - **J3-3** scroll to the end of the feed (A4): the oldest entry shows
- **J4 Read back - mobile**: J3 on a phone, with the same data and the same steps.
