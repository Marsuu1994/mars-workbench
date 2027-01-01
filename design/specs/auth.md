# Sign-in, connecting a client, and Settings (/auth/login, /oauth/consent)

Spec v2 (`.claude/rules/common/specs.md`): every item starts with an ID, and each test that checks it puts its full ID (`auth:R1`) in its title.

## Context

This spec covers who may use the app, and the two things a user sets for themselves: their theme and signing out.

- **Sign-in page** (`/auth/login`): where a signed-out visitor signs in with Google.
- **Consent page** (`/oauth/consent`): where a signed-in user decides whether a client may use their account.
  - **Client**: another app that asks to connect, such as Claude. It sends the user here, and the user goes back to it afterwards.
  - **Request**: one client asking one time. The page's address names it.
  - **Scopes**: the client's own short names for what it asks for, such as `email`.
- **Settings**: an overlay that opens over the page the user is on. It holds the theme and signing out.
- **MCP endpoint** (`/api/mcp`): the address a connected client works through. It has no screen. What a client can do there: `design/specs/mcp.md`.
  - **Token**: the pass a client gets once the user allows it. The client sends it with every call.

How a client gets its token, step by step: `design/baseline.md › Connecting a client`.

## States

### Sign-in page

- **ST-1 Signed out** — The server sends no user. The sign-in page shows, with no error (SIGN-1).
- **ST-2 Sign-in failed** — When a sign-in doesn't go through, the server sends the user back to the sign-in page, marked as failed. The page says **Sign-in failed. Please try again.** above its button. The next try still leads to the page the user asked for (R2).
- **ST-3 Already signed in** — The server sends the user's name and email, as on every page, and the page itself then moves the user on. The sign-in page doesn't show. The user goes straight to where a sign-in would have led (R2).

### Consent page

- **ST-4 Waiting for a decision** — The user hasn't allowed this client yet, or not with these scopes. The server sends the client's name and logo, the site it takes the user back to, its scopes and the user's email. The page shows the consent screen (CONS-1).
- **ST-5 Already allowed** — The user allowed this client before, with the same scopes. The server sends only the address to go back to, and the browser goes there with no screen in between.
- **ST-6 Invalid request** — The address names no request, or one that is unknown, expired, already decided or another account's (R7). The server sends nothing, and the page shows the invalid screen (CONS-7).

## Sign-in page

- **SIGN-1** The page shows, from top to bottom: the app's mark, name and tagline, the **Sign in with Google** button (A1), and a line about the terms of use.
- **SIGN-2** The page shows neither the app's sidebar nor its tab bar.

## Consent page

- **CONS-1** The consent screen shows, from top to bottom:
  - **CONS-1-1** who is asking: the client's tile (CONS-2) beside the app's mark, and a title that names the client
  - **CONS-1-2** whose account it is: the email the user is signed in with
  - **CONS-1-3** what the client will be able to do (CONS-3)
  - **CONS-1-4** where the user goes back to (CONS-4), with a reminder to allow only a connection they started themselves
  - **CONS-1-5** the two buttons, **Deny** on the left and **Allow** on the right (A2, A3)
- **CONS-2** The client's tile shows its logo. A client with no logo, or with one that isn't at an `https` address, gets the first letter of its name instead.
- **CONS-3** What the client will be able to do is a list of two: read the planning context, and create and update weekly plans. The list is the same for every client, whatever its scopes.
- **CONS-4** The page names the site the user goes back to, such as `claude.ai`. A client chooses its own name, so the site is the part the user can trust.
- **CONS-5** The client's scopes show in small, faint text under the buttons. A client with no scopes has no such line.
- **CONS-6** While a decision is being saved, the pressed button shows a spinner and reads **Allowing…** or **Denying…**. The other button is dimmed, and pressing either does nothing.
- **CONS-7** The invalid screen says that the link isn't valid, that it may have expired or been used, and to start again from the client. Under that is the **Go to Mars Workbench** button (A4). The screen reads the same whatever is wrong with the request.
- **CONS-8** The page shows neither the app's sidebar nor its tab bar.

## Settings

- **SET-1** Settings shows, from top to bottom: its title with a close button, the user's initials, name and email, the theme cards (SET-3), **Sign out** (SET-4), and the app's version.
- **SET-2** Where Settings opens:
  - **SET-2-1** desktop: in the middle of the window, over the page
  - **SET-2-2** mobile: in a sheet at the bottom of the screen, as wide as the screen
- **SET-3** The themes are three cards side by side: **Sora light**, **Sora dark** and **P5 dark**, in that order. Each card shows a small preview of the theme's colours, its name and its tagline. Only the current theme's card has a check.
- **SET-4** Signing out takes two presses. The first turns **Sign out** into a question, **Sign out?**, with **Cancel** and **Sign out**. Settings that is closed and opened again has dropped the question.
- **SET-5** While the user is being signed out, neither **Cancel** nor **Sign out** can be pressed.

### Theme

- **TH-1** A picked theme shows at once on the whole page, and the check moves to its card. The page neither reloads nor waits for the server to save the choice.
- **TH-2** The server saves the theme in the user's browser for a year. Every page then arrives already in that theme, with no flash of another one.
- **TH-3** The theme is **Sora dark** until the user picks one, and when the saved one isn't a theme the app has. Neither the time of day nor the system's light or dark setting changes it.
- **TH-4** When the save fails, the page keeps the picked theme until it is loaded again. It then shows the last one saved.

## Motion

How each `fx-*` motion looks is in `.claude/rules/project/design.md › Motion` and `design/design-language/README.md › FX utility layer`. Each leaves the layout as it is at rest.

- **FX-1** When the sign-in page or the consent page opens, its parts fade in one after another, the top ones first. This is the `fadeUp` animation, which has no `fx-*` utility.
- **FX-2** Behind the sign-in page and the consent page, a faint grid moves slowly the whole time, with `fx-grid-flow`. Under reduced motion it stands still.
- **FX-3** The shadow around the app's mark, on the sign-in page and the consent screen, slowly fades in and out the whole time, with `fx-glow-pulse`. Under reduced motion it holds still, at full strength.
- **FX-4** Each time Settings opens, it moves into place with daisyUI's own `modal` transition, not an `fx-*` utility:
  - **FX-4-1** desktop: it rises a little as it grows to its size
  - **FX-4-2** mobile: it slides up from below the bottom edge

## Actions

| ID | Action | Where & how | Server action | Result |
| --- | --- | --- | --- | --- |
| A1 | Sign in | press **Sign in with Google** on the sign-in page | — | Google's own sign-in opens. Once the user is done there, the app opens where R2 says, or the sign-in page says that it failed (ST-2). |
| A2 | Allow | press **Allow** on the consent screen | `submitConsentDecisionAction` → `approve` | the browser goes back to the client, which can now get a token (R5) |
| A3 | Deny | press **Deny** on the consent screen | `submitConsentDecisionAction` → `deny` | the browser goes back to the client, which is told that the user said no |
| A4 | Leave an invalid request | press **Go to Mars Workbench** on the invalid screen | — | the board opens |
| A5 | Open Settings | press the user's row at the bottom of the sidebar (desktop), or **Settings** in the tab bar (mobile) | — | Settings opens (SET-2) |
| A6 | Close Settings | press its close button, press outside it, or press Esc | — | Settings closes, and the page behind it is as it was |
| A7 | Pick a theme | press a theme's card in Settings | `updateThemeAction` | the theme changes (TH-1) and is saved (TH-2). Pressing the current theme's card does nothing. |
| A8 | Sign out | press **Sign out** in Settings, then **Sign out** in the question | — | the user is signed out, Settings closes, and the sign-in page opens |
| A9 | Stay signed in | press **Cancel** in the question | — | the question turns back into **Sign out** |

## Rules

- **R1** On the server, every page needs a signed-in user. A signed-out visitor who opens one gets the sign-in page instead. What opens without signing in:
  - **R1-1** the sign-in page, and the step that brings the user back from Google
  - **R1-2** the Design Console, which shows sample data only
  - **R1-3** images and videos, and the files a browser needs to install the app
  - **R1-4** the MCP endpoint, which asks for a token instead (R5), and the public page that tells a client where to get one
- **R2** A sign-in leads to one place:
  - **R2-1** on the server, the page the user had asked for, with the whole address it was opened with. A user who had asked for none gets the board.
  - **R2-2** on the server, never a page outside the app. When the address names one, the user gets the board.
  - **R2-3** on the sign-in page, never where an earlier, unfinished sign-in was going. The page forgets it when a new sign-in starts.
- **R3** A sign-in renews itself while the user uses the app. A renewal that fails once, while the sign-in service is down, doesn't sign the user out.
- **R4** There is no separate sign-up. A new user signs in the same way, and lands where R2 says. Their board then asks for a first plan (`design/specs/board.md › ST-1`).
- **R5** On the server, the MCP endpoint answers only a call with a token that a client got because the user allowed it (A2). It refuses every other call, and says where to connect, so the client can ask the user again. It refuses:
  - **R5-1** a call with no token. Only the app on a developer's own machine takes one, acting as its sample user.
  - **R5-2** a token that has expired or can't be read
  - **R5-3** a token from another sign-in service
  - **R5-4** the token of the user's own sign-in in the browser
- **R6** An allowed client acts as the user who allowed it, and can use every tool, whatever its scopes.
- **R7** On the server, a request belongs to the first account that opens it. For any other account it is invalid (ST-6), so a user on the wrong account starts again from the client.
- **R8** On the server, a request is decided once. When it has ended by the time the user presses **Allow** or **Deny**, the page shows the invalid screen (CONS-7).
- **R9** On the server, the consent page never shows inside another site's page, so no site can trick the user into pressing **Allow**.

## Journeys

- **J1 Sign in - desktop**, signed out:
  - **J1-1** open the Projects page: the sign-in page shows (ST-1, R1)
  - **J1-2** sign in (A1): the Projects page opens (R2)
- **J2 Sign in - mobile**: J1 on a phone, with the same data and the same steps.
- **J3 Connect Claude - desktop**, signed in, with Claude not allowed yet:
  - **J3-1** Claude opens its request: the consent screen names Claude, the user's email and the site Claude goes back to (ST-4)
  - **J3-2** allow it (A2): the browser is back at Claude, which can get its token
  - **J3-3** Claude asks again: the browser goes straight back to Claude (ST-5)
- **J4 Connect Claude - mobile**: J3 on a phone, with the same data and the same steps.
- **J5 Change the theme - desktop**, with no theme picked yet:
  - **J5-1** open the board: it shows in Sora dark (TH-3)
  - **J5-2** open Settings from the sidebar (A5): Sora dark's card has the check
  - **J5-3** pick P5 dark (A7): the page changes at once, and the check moves (TH-1)
  - **J5-4** close Settings (A6) and reload: the board arrives in P5 dark (TH-2)
- **J6 Change the theme - mobile**: J5 on a phone, with the same data and the same steps, except that Settings opens from the tab bar, in a sheet (SET-2).
- **J7 Sign out - desktop**, signed in:
  - **J7-1** open Settings from the sidebar (A5), and press **Sign out**: the question shows (SET-4)
  - **J7-2** sign out (A8): the sign-in page shows
  - **J7-3** open the board: the sign-in page shows again (R1)
- **J8 Sign out - mobile**: J7 on a phone, with the same data and the same steps, except that Settings opens from the tab bar, in a sheet (SET-2).
