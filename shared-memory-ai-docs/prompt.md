# prompt.md — Build prompts for "Shared Memory AI"

## How to use (read once)
1. Unzip into your project folder so you have `docs/` and `prompt.md`. Open that folder in Antigravity.
2. Start a new chat. Paste **MASTER RULES** first.
3. Paste **one PHASE** at a time. Wait for its report. Do the **"Your check"** steps in Chrome. Only when they pass, paste the next phase.
4. If something fails, paste the exact error (chrome://extensions → Errors, or the page's DevTools Console) with: `Fix only this. Do not change anything else.`
5. New chat later? Paste MASTER RULES + `Read PROGRESS.md and docs/, then continue with Phase N.`

---

## MASTER RULES (paste first, every new chat)
```

You are building a Chrome extension called "Shared Memory AI". The docs in /docs are the single source of truth. Follow them exactly.

1. Before writing code in each phase, read the docs that phase lists, fully. If a doc and your idea disagree, the doc wins. If the docs are missing a detail, choose the simplest option, and record it in docs/DECISIONS.md (new row). Do not ask me about tiny details; ask only if two docs contradict each other.
2. Stack is fixed: Manifest V3, plain JavaScript as classic scripts, NO build step, NO npm packages, NO frameworks, NO TypeScript, NO React, NO bundler. Node is only for tests and scripts.
3. Use the module pattern from docs/02 in every JS file (IIFE + global SMAI namespace + Node export footer).
4. Never use innerHTML, eval, new Function, inline event handlers, or remote scripts. Never make network requests. Never auto-click Send.
5. Do only the current phase. Do not start later phases and do not refactor earlier work unless a bug requires it.
6. Never invent website selectors. Use only the hints in docs/03 as unverified starting points and rely on the Adapter Doctor output I paste back.
7. After writing code, RUN `node scripts/validate.js` and `node --test tests/` (once they exist) and fix every failure before reporting. Show the real output.
8. Keep functions small and name things as in the docs. Add a short comment only where the logic is not obvious.
9. If something cannot be verified without Chrome, say so plainly in the report under "Could not verify". Never claim a thing works if you did not run it.
10. At the end of every phase: update PROGRESS.md (done / next / known issues), then give the report below and STOP.

REPORT FORMAT: (1) files created or changed, (2) commands run with a short result, (3) what you could not verify, (4) decisions you made that are not in the docs, (5) exact steps for me to check in Chrome.

Reply "Ready" and wait for Phase 1.
```

---

## PHASE 1 — Scaffold, manifest, constants, tooling
```
PHASE 1. Read: docs/02-ARCHITECTURE.md, docs/04-HANDOFF-SPEC.md (markers only), docs/05-DATA-AND-STORAGE.md (keys and limits), docs/01-PRD.md (UX copy), docs/DECISIONS.md.

Build:
1. Create the exact file tree from docs/02. Every file that belongs to a later phase gets only the module boilerplate and a comment "implemented in phase N".
2. manifest.json with the exact values from docs/02 (name, short_name, version, description, permissions, host_permissions, background, action, icons, content_scripts in the exact order, minimum_chrome_version).
3. src/shared/constants.js, fully implemented: LLM registry (id, name, hosts, url for claude, chatgpt, gemini, perplexity), MARKER_START, MARKER_END, NOTE_INSTRUCTION, limits (MAX_LOG_ENTRIES, MAX_ENTRY_CHARS, LOG_TTL_MS, QUIET_MS 2500, MAX_WAIT_MS 180000, TOAST timings, budgets 6000 and 40000), UI_NOISE list, STORAGE_KEYS, DEFAULT_SETTINGS, STRINGS (every UX copy string from docs/01).
4. scripts/make-icons.js using ONLY Node built-ins (fs, zlib) to write solid purple placeholder PNGs at 16, 32, 48, 128 px into icons/. Run it.
5. src/background/service-worker.js: classic worker; importScripts of the helper files from docs/02; console.log("Shared Memory AI ready") once; onInstalled sets smai_schema=1 and default settings without overwriting existing ones.
6. Popup shell: popup.html, popup.css, popup.js. Static for now: title, tagline, text "Not set up yet". 320px wide, system font, works in light and dark mode.
7. scripts/validate.js exactly as described in docs/07 (manifest parses, name <= 45, description <= 132, referenced files exist, node --check on every src JS file, forbidden patterns, content script order). Print a PASS/FAIL line per check; exit code 1 on any failure.
8. One trivial passing test in tests/ so `node --test tests/` runs. Create PROGRESS.md.

Done when: `node scripts/validate.js` prints all PASS; `node --test tests/` passes.
Do NOT: add any package.json dependency, any logic beyond the above, or any selectors.

Your check (Chrome): chrome://extensions → turn on Developer mode → Load unpacked → choose the project root folder. Expect: no errors. Click the extension icon: popup opens. Click "service worker" on the extension card: console shows "Shared Memory AI ready".
```

---

## PHASE 2 — Storage, log, messages, tab group
```

PHASE 2. Read: docs/05-DATA-AND-STORAGE.md, docs/02-ARCHITECTURE.md (message contract, Start group flow, MV3 rules), docs/01-PRD.md (F1, F7), docs/06-SECURITY-PRIVACY.md (code rules 4, 5).

Build:
1. src/background/storage.js: promise wrappers for chrome.storage.local get/set/remove, plus the promise-queue mutex withLock(fn) exactly as docs/05 describes.
2. src/background/log.js: a PURE core (appendEntry, applyTtl, trimToMax, truncateEntry, getUnseen(entries, targetLlm, bookmark), advanceBookmark rules) with no Chrome calls, plus a thin wrapper that loads/saves through storage.js inside withLock. Log indexes start at 1.
3. src/background/group.js: startGroup(llms), stopGroup(), reuse rules (only unpinned tabs in the current window), chrome.tabs.group + chrome.tabGroups.update({title:"Shared Memory", color:"purple"}), PING each tab, inject content scripts with chrome.scripting.executeScript when a tab does not answer (same file list and order as manifest), membership check isMember(tabId) using chrome.tabs.get(...).groupId, tabs.onRemoved cleanup (fewer than 2 members → stop group, wipe memory).
4. service-worker.js: the message router for every message in docs/02. Validate sender.id and message shape. All handlers async and return {ok:false,error} on failure, never throw. GET_CATCHUP and PREVIEW_CATCHUP return {ok:true, note:null} for now. TTL cleanup on worker start.
5. Popup (functional): shows Main/Second/Third AI selectors (preselect the current tab's AI if it is a supported site), Start group button, error "Pick at least 2 different AIs.", and when active: member list with Connected / "Not connected - reload this tab", message count, Clear shared memory, Stop group. Use only textContent and DOM APIs.
6. tests/log.test.js for the pure core: index starts at 1, cap, TTL, truncation, unseen entries exclude the target's own, bookmark advance.

Done when: validate PASS; all tests pass.

Your check (Chrome): reload the extension. Open claude.ai, click the icon, choose Claude + ChatGPT + Gemini, Start group. Expect a purple "Shared Memory" tab group with 3 tabs, and the popup showing all Connected (reload a tab if one says Not connected). Start with only 1 AI → error text. Stop group → popup returns to the start screen. Close tabs until 1 remains → group stops.
```

---

## PHASE 3 — Site adapters and the Adapter Doctor
```

PHASE 3. Read: docs/03-SITE-ADAPTERS.md fully, docs/02-ARCHITECTURE.md (content script order, MV3 rules), docs/06 (code rules).

Build:
1. The four adapters (claude.js, chatgpt.js, gemini.js, perplexity.js) implementing the interface in docs/03 with ORDERED FALLBACK SELECTOR LISTS from the table (they are unverified guesses). Include firstMatch/lastMatch helpers and UI_NOISE line filtering. Every getter must return null/'' safely and never throw.
2. src/content/doctor.js: runDoctor() returns the report object from docs/03 (checks, selector that matched, 60-char samples). Read-only. Never changes the page.
3. src/content/main.js (minimal for now): the double-injection guard, pick adapter by hostname, answer PING and RUN_DOCTOR messages. Nothing else yet.
4. Worker: handle RUN_DOCTOR_ON_ACTIVE by relaying to the active tab. Popup: "Troubleshoot this page" button showing a check per line (✓/✗ plus the matched selector or "not found") and "Copy report" copying the JSON. Works on any supported tab even when no group is running.
5. A pure function test for the text cleaning helper (UI_NOISE removal, trimming).

Done when: validate PASS, tests pass.

Your check: on EACH of the 4 sites, have at least one question and one answer on screen, click the icon → Troubleshoot this page. Required ✓: input, root, last user message, last AI reply. Then paste me all failing reports like this: "Site: X" + the JSON. 
```
**After you paste the reports, send this follow-up (repeat until all four sites pass):**
```
Here are the Doctor reports and DOM snippets for the failing sites: [paste]. Update ONLY the selector lists for those sites, using selectors that appear in the pasted HTML. Keep older selectors as later fallbacks. Do not change any other file. Re-run validate and tests, then report.
```

---

## PHASE 4 — Capture and toasts
```

PHASE 4. Read: docs/03-SITE-ADAPTERS.md (Capture rules), docs/01-PRD.md (F2, F3, F4, UX copy), docs/02 (User sends / Reply finishes flows), docs/04 (stripNote).

Build:
1. src/shared/compact.js: implement ONLY stripNote(text) and estimateTokens(text) now (rest in phase 5), with tests in tests/compact.test.js (note at start, note in middle, only one marker, no marker; token estimate).
2. src/content/toast.js: showToast(text). Plain text, NO border and NO background box, fixed on the right edge vertically centred, z-index 2147483647, pointer-events none, role="status", white text with a dark text-shadow so it is readable on light and dark pages. Fade in 250 ms, hold 1500 ms, fade out 400 ms, ease-in-out. Style ONLY through element.style. If a toast is showing, replace it. Respect the settings.toasts flag.
3. src/content/capture.js exactly as docs/03: send detection (keydown capture + click capture, read input immediately, 800 ms confirm), reply-finished detection (MutationObserver on adapter.getRoot(), 500 ms interval, QUIET_MS, isGenerating guard, MAX_WAIT_MS, re-attach when the root disappears or the URL path changes). First-six-words helper for toasts.
4. main.js: ask GROUP_STATUS; if inGroup start capture; on events send LOG_EVENT (try/catch; on "Extension context invalidated" stop silently) and show the toasts with the exact strings from docs/01.
5. Worker: LOG_EVENT handler strips the note, truncates, appends under the lock, returns the index. Popup count updates from GET_STATE.

Done when: validate PASS, tests pass.

Your check: start a group of 2-3 AIs. Ask a question in one tab → toast "Saved: "…" · Name" and the popup count goes up by 1. When the reply finishes → "Name replied · saved", count +1. Press Enter while the AI is still answering → count must NOT change. Open a tab outside the group on the same site → nothing is logged. If the reply-finished toast comes too early or never, tell me the site and what you saw.
```

---

## PHASE 5 — Catch-up notes (the core feature)
```
PHASE 5. Read: docs/04-HANDOFF-SPEC.md fully, docs/03 (Inserting text), docs/05 (bookmarks, pending), docs/01 (F5, F5b, F6).

Build:
1. src/shared/compact.js: complete buildNote({entries,targetLlm,fullReply,budgetChars}) exactly per docs/04 (cleaning rules, short mode, full mode, budget trimming with omission line, always keep newest entry, null when empty, exact markers and labels, token estimate, from[], lastIndex). Pure, no Chrome calls.
2. tests/compact.test.js: extend with every case listed in docs/07 for compact.js. They must all pass.
3. Worker: GET_CATCHUP (uses unseen entries for the caller's AI, current settings.fullReply, writes pending[llm]=lastIndex under the lock), PREVIEW_CATCHUP (no side effects), and in LOG_EVENT: if role is user and noteUsed, set bookmarks[llm]=pending[llm] then clear pending.
4. src/content/inject.js: insertText(input,text) exactly per docs/03 (textarea native setter; contenteditable selectAll + execCommand insertText; paste-event fallback; verify the first 20 chars landed; return true/false). Never clicks Send.
5. main.js: on visibilitychange (visible), window focus, and once at start (debounce 400 ms, at most once per 3 s) call GET_CATCHUP; insert only if the box is empty or contains only an older catch-up note (replace it). Never touch user-typed text. Toast "Catch-up added from {names} (~{N} tokens)" or the insertFailed toast.
6. Popup: checkbox "Include full replies (uses more tokens)" (SET_SETTINGS), checkbox "Show notifications", and "Copy catch-up" which asks PREVIEW_CATCHUP for the current tab's AI and copies it to the clipboard.

Done when: validate PASS; all tests pass.

Your check: run the "Ocean essay" scenario in docs/01 end to end with 3 AIs. Then: type your own text in a box, switch away and back → your text must be untouched. Switch away and back with the note untouched → still ONE note. Send the note + a question, then look at the next note for that AI → it must not repeat what it already got and must not contain the earlier note text. Turn on full replies → next note holds the whole reply.
```

---

## PHASE 6 — Hardening and polish
```

PHASE 6. Read: docs/02 (MV3 rules), docs/05 (Lifecycle, Limits), docs/06, docs/07 (manual matrix rows 15-23).

Build / verify, fixing every gap you find:
1. Service worker restarts: nothing important kept in memory; every handler reads storage first. Add a quota-error fallback (drop oldest half of the log and retry once).
2. Content script safety: every chrome.runtime call wrapped; "Extension context invalidated" stops that script quietly; double-injection guard works; no uncaught errors anywhere (add try/catch at message handlers and timers).
3. SPA behaviour: URL changes inside a tab re-attach capture; adapters never cache DOM nodes; observers and intervals are cleaned up when capture restarts (no duplicate listeners — add a test hook or a counter and prove one listener per page).
4. Group lifecycle: closing a tab, dragging a tab out of the group, closing the window, stopping the group — behaviour exactly as docs/05.
5. Popup polish: clear states (no group, active group, error), disabled Start button while starting, status refresh when the popup opens, keyboard-focusable controls, labels tied to inputs, readable in dark and light mode. Footer line from docs/01.
6. Consistency pass: all user-facing strings come from STRINGS in constants.js; no console output contains message text.
7. Re-run validate and tests; add any missing tests for bugs you fix.

Done when: validate PASS, tests pass, and you list for each of manual matrix rows 15-23 whether it is covered by code and how.

Your check: run matrix rows 15-23 from docs/07 yourself and tell me which fail.
```

---

## PHASE 7 — QA, packaging, release files
```
PHASE 7. Read: docs/07-TESTING-QA.md, docs/09-STORE-LISTING.md, docs/10-PRIVACY-POLICY.md, docs/06-SECURITY-PRIVACY.md.

Build:
1. scripts/package.js: builds dist/shared-memory-ai-v<version>.zip containing ONLY manifest.json, icons/ and src/ (no docs, tests, scripts, prompt.md, PROGRESS.md). Use the OS tool (PowerShell Compress-Archive on Windows, `zip` elsewhere) through child_process; if none is available print the manual steps. Then list the zip contents and fail if anything extra is inside.
2. Run a final audit and report each item: validate PASS; tests PASS; no innerHTML/eval/new Function/network calls in src; permissions exactly storage, tabGroups, scripting + the 5 hosts; manifest name length and description length; every UX string matches docs/01.
3. README.md at the project root: what it is, install from source (Load unpacked), how to use in 3 steps, Troubleshoot, privacy in 2 lines, not affiliated notice.
4. site/privacy.html: docs/10-PRIVACY-POLICY.md converted to a simple standalone HTML page (no external assets), keeping the [DATE] and [YOUR EMAIL] placeholders.
5. docs/QA-RESULTS.md: the manual matrix as a table with a Result column left empty for me, plus the Ocean-essay scenario.
6. Update PROGRESS.md and docs/DECISIONS.md with everything decided during the build.

Done when: the zip exists, contains only the allowed files, and validate and tests pass.

Your check: unzip the dist zip to a new folder, Load unpacked from it, run the Ocean-essay scenario once more. Then fill docs/QA-RESULTS.md and send me every ✗ row.
```

---

## Emergency prompts
**An AI site changed and capture stopped**
```
The extension stopped working on [site]. Troubleshoot report: [paste JSON]. DOM snippet of the failing element: [paste outerHTML]. Update ONLY src/content/adapters/[site].js: add a selector that matches the pasted HTML and keep old selectors as fallbacks. Run validate and tests. Report in the standard format.
```
**The AI went off-script**
```
Stop. You changed files outside this phase / ignored the docs. Revert those changes, re-read MASTER RULES and docs/[number], and redo only what Phase N asks. List what you reverted.
```
**New chat, lost context**
```
Read MASTER RULES in prompt.md, PROGRESS.md, and every file in docs/. Summarise in 10 lines where the project stands and what Phase N still needs. Do not write code until I say go.
```
