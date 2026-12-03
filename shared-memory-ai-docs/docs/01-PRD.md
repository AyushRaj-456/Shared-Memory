# 01 · Product Requirements (PRD)

## Product
- **Manifest name (42 chars, limit 45):** `Shared Memory AI - Work with 3 AIs at once`
- **Type:** Chrome extension, Manifest V3, plain JavaScript, no build step.
- **One line:** Put up to 3 AI chats (Claude, ChatGPT, Gemini, Perplexity) in one Chrome tab group with one shared memory. Talk to one AI; when you switch to another, it gets a short catch-up note of only what it missed.

## Problem
People use several AIs (limits, second opinions, better explanations). Each AI has its own separate chat, so after switching, the new AI has no idea what was already discussed. Re-pasting everything wastes time and tokens.

## Core idea: lazy sync
1. Everything said in any grouped tab is saved to ONE local log. This costs zero tokens.
2. Nothing is ever sent to the other AIs automatically.
3. When the user switches to another AI's tab, the extension fills that AI's message box with a short catch-up note containing only what that AI has not seen. The user types their question below it and presses Enter. One message. Tokens are spent once, only for the missing part, only for the AI actually used.

## Goals
- Switching AIs feels seamless: no re-explaining.
- Low token cost by default (short catch-up); full replies only when the user asks.
- Works with real logged-in tabs (no iframes, no blocked pages).
- Simple, trustworthy, local-only.

## Non-goals (v1)
Sending the same question to all AIs · any AI/LLM inside the extension · cloud sync, accounts, analytics · auto-submitting messages · side-by-side iframes · mobile · Firefox/Safari · custom user-added LLMs (see roadmap).

## Users
Students and heavy AI users on desktop Chrome who already use 2+ AIs.

## Features and acceptance criteria

**F1 Start a group.** Popup: choose Main AI + Second AI (+ optional Third AI), click **Start group**. Tabs open (or existing ones in the same window are reused) and are placed in one Chrome tab group titled `Shared Memory`, colour purple. Main AI tab is first and active.
AC: group exists; 2 or 3 distinct AIs; fewer than 2 distinct shows error `Pick at least 2 different AIs.`; pinned tabs and tabs in other windows are not reused (new tab opened instead).

**F2 Capture.** In every grouped tab the extension notices (a) when the user sends a message and (b) when the AI finishes replying, and saves each to the shared log.
AC: one log entry per sent message and per finished reply; Enter pressed while the AI is still generating (message not actually sent) creates no entry; no entries from tabs outside the group.

**F3 Shared log.** One ordered local log, capped (see 05). Never leaves the device.

**F4 Notifications (toasts).** Plain text, no border/box, fades in, stays ~1.5 s, fades out (ease-in-out). Exact strings in "UX copy".
AC: toast shows on the tab where the event happened; never blocks clicks; unreadable-background safe (text shadow).

**F5 Catch-up on switch.** When a grouped tab becomes visible/focused and the log holds entries that AI has not seen, the extension inserts a catch-up note into its empty message box (spec in 04). Never submits.
AC: note appears once, not duplicated; if the box already has user-typed text, nothing is inserted; user sending the note advances that AI's bookmark; ignoring/deleting the note does not.

**F5b Copy catch-up (fallback).** Popup button copies the catch-up note for the current tab's AI to the clipboard, for when insertion fails.

**F6 Full replies option.** Popup checkbox `Include full replies (uses more tokens)`, off by default. Changes how the NEXT catch-up note is built.

**F7 Clear / Stop.** `Clear shared memory` empties log + bookmarks (group stays). `Stop group` clears everything and ungroups nothing else (tabs stay open, extension stops watching them).

**F8 Troubleshoot.** Popup `Troubleshoot this page` runs the Adapter Doctor on the current tab and shows pass/fail per check, with `Copy report` (JSON).

**F9 Safety.** The extension never presses Send, never changes the user's typed text, never makes network requests.

## UX copy (use exactly)
| Key | Text |
|---|---|
| toast.saved | `Saved: "{first 6 words}…" · {LLM}` (omit `…` if 6 words or fewer) |
| toast.replied | `{LLM} replied · saved` |
| toast.catchup | `Catch-up added from {LLM list} (~{N} tokens)` |
| toast.insertFailed | `Couldn't add catch-up. Use "Copy catch-up" in the extension.` |
| popup.title | `Shared Memory AI` |
| popup.tagline | `Work with 3 AIs at once` |
| popup.start | `Start a group` |
| popup.labels | `Main AI` · `Second AI` · `Third AI (optional)` |
| popup.startBtn | `Start group` |
| popup.connected | `Connected` / `Not connected - reload this tab` |
| popup.full | `Include full replies (uses more tokens)` |
| popup.toasts | `Show notifications` |
| popup.count | `{n} messages in shared memory` |
| popup.copy | `Copy catch-up` |
| popup.clear | `Clear shared memory` |
| popup.stop | `Stop group` |
| popup.footer | `Nothing is sent to other AIs until you switch to them and press Enter.` |
| popup.trouble | `Troubleshoot this page` / `Copy report` |
| err.min2 | `Pick at least 2 different AIs.` |

## Acceptance scenario ("Ocean essay") — v1 is done when this passes
1. Start a group: Gemini (main), Claude, ChatGPT.
2. In Gemini ask `write an essay about the ocean`. Toast: `Saved: "write an essay about the ocean" · Gemini`. After the reply: `Gemini replied · saved`.
3. Click the Claude tab. Its box is pre-filled with a catch-up note (toast `Catch-up added from Gemini (~N tokens)`). Type `make it shorter` below it, press Enter. Claude answers with awareness of the essay.
4. Click the ChatGPT tab. Its note contains Gemini's reply AND the Claude exchange. The note does NOT contain the earlier catch-up text itself.
5. Click Gemini. Its note contains only the Claude and ChatGPT parts.
6. Popup shows the message count; `Clear shared memory` resets it to 0.
