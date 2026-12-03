# 07 · Testing and QA

## Automated (Node built-in runner: `node --test tests/`)
No dependencies.
**compact.test.js** — filler removal; closing-line removal; user cap 1500; assistant short mode (600 chars, headings, only last code block, 1200 cap); full mode; budget trimming drops oldest and adds omission line; newest entry always kept; empty entries → `null`; token estimate; `stripNote` (note at start, note in middle, only one marker, no marker); note starts/ends with the exact markers; labels `Me to X:` and `X:`.
**log.test.js** — index increments from 1; cap 100; TTL; entry truncation; bookmark advance only when `noteUsed`; own entries excluded; pending cleared after use.
**validate.test.js** — validator catches: name > 45, description > 132, missing file referenced by manifest, bad JSON.

**scripts/validate.js** (`node scripts/validate.js` → prints PASS/FAIL list, exit code 1 on fail): manifest parses; name ≤ 45; description ≤ 132; every file in `content_scripts.js`, `background`, `action`, `icons` exists; every `src/**/*.js` passes `node --check`; no `innerHTML`, `eval(`, `new Function` anywhere in `src/`; no `http://`/`https://` strings in `src/` except the host list in constants.js and the AI site URLs; content-script order matches 02.

## Manual matrix (Chrome, logged in to each AI)
Run for ChatGPT, Claude, Gemini, Perplexity as applicable. Mark ✓/✗.
| # | Test | Expected |
|---|---|---|
| 1 | Load unpacked | No errors on chrome://extensions |
| 2 | Start group with 3 AIs | Tab group `Shared Memory`, purple, 3 tabs |
| 3 | Start with 1 AI | Error `Pick at least 2 different AIs.` |
| 4 | Send a message | Toast `Saved…`, popup count +1 |
| 5 | Reply finishes | Toast `… replied · saved`, count +1 |
| 6 | Press Enter while AI is still generating | No new entry |
| 7 | Long reply (> 1000 chars) with a code block | Entry saved; short note keeps 600 chars + last code |
| 8 | Switch to another AI tab | Box pre-filled; toast with `~N tokens` |
| 9 | Type your own text, switch away and back | Your text untouched, nothing inserted |
| 10 | Switch away and back with note untouched | Still exactly one note (replaced, not duplicated) |
| 11 | Send the note + question | Log gets only your question (no note text); that AI's next note excludes what it already got |
| 12 | Delete the note, send only a question | Bookmark does not move; next switch rebuilds the note |
| 13 | Full replies ON | Next note contains whole replies |
| 14 | Popup `Copy catch-up` | Clipboard holds the note |
| 15 | Reload a grouped tab | Capture resumes; no console errors |
| 16 | chrome://extensions → service worker → Stop, then send a message | Still logged (state restored from storage) |
| 17 | Reload the extension while tabs stay open | Old tabs fail silently; `Not connected - reload this tab`; after reload they work |
| 18 | Close one of 3 tabs | Group continues with 2 |
| 19 | Close until 1 left | Group stops; memory cleared |
| 20 | Drag a tab out of the group | That tab stops logging |
| 21 | Start a new chat inside a tab | Capture still works; memory kept |
| 22 | Troubleshoot this page | All required checks ✓ on each site |
| 23 | Light and dark mode | Popup readable; toast readable on both site themes |
| 24 | Acceptance scenario "Ocean essay" (01) | Passes end to end |

## Regression rule
After any selector fix, re-run tests 4, 5, 8 and 22 on that site only.

## Bug report template (for the AI)
`Site / Chrome version / steps / expected / actual / console error text / Doctor report JSON`.
