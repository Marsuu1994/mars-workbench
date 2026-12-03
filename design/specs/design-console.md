# Design Console (/design)

The Design Console is the public page that shows the app's real components with sample data (`src/app/design/README.md`). This spec covers only its way in to the demos and the Demos page at `/design/demo`, where short videos show Mars Workbench in real use, each played once as the user scrolls to it. The rest of the console — the gallery's tabs and the scenario pages — isn't specified yet: the README describes it, and `design/tracker.md` › Cross-cutting › Future › Spec v2 holds the item that writes its spec.

Spec v2 (`specs/README.md`): every item starts with an ID, and each test that checks it puts that ID in its title.

## Gallery

- *(pending)* **ENTRY-1** Two link cards sit between the gallery's header and its tabs: **Scenarios**, which opens the scenario pages (A1), and **Demos**, which opens the Demos page (A2). Each card shows an icon, its title, a one-line description and an arrow at its right end, and the whole card is the link.
  - desktop (768 px and wider): the two cards sit side by side, each half the width, Scenarios on the left.
  - mobile: the cards are stacked, Scenarios on top.
- *(pending)* **ENTRY-2** The gallery's header holds only the console's title and its description, across the header's full width: it has no Scenarios button, since the Scenarios card is the way in.

## States

The Demos page reads nothing from the server: its demos are a list kept in the code, newest first. A demo has a title, a two-line description, its length, a caption, and two cuts of its video (Player). The page shows one of two screens, depending on how many demos the list holds.

- *(pending)* **ST-1 One demo** — The page shows the demo under the page's header, with no tabs. The demo's title shows, with the demo's length on the same line at its right end.
- *(pending)* **ST-2 Several demos** — A row of tabs sits under the page's header, one tab per demo, each labelled with the demo's title, in the list's order: the newest on the left. Only the selected demo shows below the tabs. Its title isn't repeated above it, since its tab names it: its description sits on the left and its length on the right. When the tabs don't fit on one row, as three can't on a phone, they wrap onto more rows.

## Demos page

- *(pending)* **PAGE-1** The page's header shows **← Design Console**, which goes back to the gallery (A3), the title **Demos**, and a one-line description. The page is as wide as the gallery.
- *(pending)* **PAGE-2** A demo shows, from top to bottom: its title and length as its screen says (ST-1, ST-2), its two-line description, its video (Player), and a one-line caption under the video. The length reads in minutes and seconds (**0:34**).
- *(pending)* **PAGE-3** Which demo is selected with several demos (ST-2):
  - the address names it, as `?demo=<slug>`, each demo having its own short name, so a link can open the page on one demo.
  - without `?demo=`, or with a name no demo has, the newest is selected, and the address names it.
  - pressing another tab (A4) selects its demo and puts its name in the address. The video that was showing stops, and the new demo's video starts as a new one: its poster, then playing once half of it is in the window (PL-3).

## Player

Each demo's video is played by the same player. One button in the video's bottom-right corner pauses, plays and replays it.

- *(pending)* **PL-1** Which cut the player shows, by the window's width:
  - 768 px and wider: the desktop cut, 16:10, which shows a laptop and a phone.
  - narrower: the mobile cut, 4:5, which shows only the phone.
- *(pending)* **PL-11** The video is muted and plays once, never looping. It plays inside the page, with no progress bar or other controls of its own, and it can't go full screen.
- *(pending)* **PL-2** Until the video starts, the player shows the cut's poster, a still from the demo, and no button, unless the video waits for a press (PL-7).
- *(pending)* **PL-3** The video starts from its beginning once at least half of it is in the window, taking the poster's place at once, with no transition. While it plays, the corner button is **Pause**.
- *(pending)* **PL-4** When less than half of the playing video is in the window, it pauses, and once half of it is back in the window, it goes on from where it paused. The corner button stays **Pause** meanwhile.
- *(pending)* **PL-5** Pressing **Pause** (A5) pauses the video and turns the button into **Play**. The video then stays paused even when it leaves the window and comes back; pressing **Play** (A6) goes on from where it paused, and the button is **Pause** again.
- *(pending)* **PL-6** When the video has played to its end, it stays on its last frame, and the corner button is **Replay**. Pressing it (A7) plays the video again from its beginning. Nothing else shows over the video: no button in its centre.
- *(pending)* **PL-7** The video doesn't start by itself when the system asks for reduced motion, or when the browser refuses to start it without a press: the player shows the poster and the corner button is **Play** from the start. Pressing it (A6) starts the video.
- *(pending)* **PL-8** When the video fails to load, the player shows its poster and no button.
- *(pending)* **PL-9** When the window's width crosses 768 px (a tablet turned), the player switches to the other cut (PL-1) and starts again from that cut's poster (PL-2).
- *(pending)* **PL-10** A screen reader reads the video by a name that says what the demo shows and on which devices, one name per cut, and reads the corner button by what it does: **Pause demo video**, **Play demo video** or **Replay demo video**. The button shows only its icon.

## Motion

How each motion looks (what moves, for how long) is its `fx-*` utility's, in `design/design-language/README.md` › Motion and › FX utility layer. Each ends with the layout as it is at rest.

- *(pending)* **FX-1** The corner button fades in with `fx-fade-in` each time it appears:
  - where there was no button: once the video starts (**Pause**), and when it waits for a press from the start (**Play**, PL-7).
  - at the end: when the video has played to its end and **Pause** gives way to **Replay**.

  A press doesn't fade the button in again: when **Pause** turns into **Play** or back, or **Replay** into **Pause**, the icon changes at once (the press still shrinks the button, FX-2). Under reduced motion the button always appears at once.
- *(pending)* **FX-2** Pressing the corner button shrinks it a little for as long as it is held, with `fx-press`, and it comes back when it is let go. Under reduced motion it doesn't shrink.

## Actions

| ID | Action | Where | Server action | Result |
| --- | --- | --- | --- | --- |
| *(pending)* A1 | Open the scenarios | the gallery's Scenarios card | — | the scenario pages' index opens (`/design/scenarios`) |
| *(pending)* A2 | Open the demos | the gallery's Demos card | — | the Demos page opens (`/design/demo`) |
| *(pending)* A3 | Back to the gallery | **← Design Console** on the Demos page | — | the gallery opens (`/design`) |
| *(pending)* A4 | Pick a demo | a tab, with several demos (ST-2) | — | its demo shows and the address names it (PAGE-3) |
| *(pending)* A5 | Pause | the corner **Pause** | — | the video pauses and stays paused until **Play** is pressed (PL-5) |
| *(pending)* A6 | Play | the corner **Play** | — | the video starts, or goes on from where it paused (PL-5, PL-7) |
| *(pending)* A7 | Replay | the corner **Replay** | — | the video plays again from its beginning (PL-6) |

## Rules

- *(pending)* **R1** Anyone can open the Demos page and load its videos and posters without signing in, in every build, like the rest of the Design Console (`specs/auth.md` › Rules).

## Journeys

- *(pending)* **J1 From the gallery to a demo - desktop**, signed out, with the one demo the list holds today:
  - the gallery: the Scenarios and Demos cards sit side by side under the header, and the header has no Scenarios button
  - open the demos (A2): the Demos page opens with the demo's title and length, no tabs (ST-1), and its video is the desktop cut, which loads without signing in (R1)
  - go back to the gallery (A3): the gallery opens
  - open the scenarios (A1): the scenario pages' index opens
- *(pending)* **J2 From the gallery to a demo - mobile**: J1 on a phone, with the same data and the same steps, except that the cards are stacked, Scenarios on top, and the video is the mobile cut.
