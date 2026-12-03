# DECISIONS (locked — do not change without asking the owner)

Append new entries at the bottom: `D-xx · date · decision · why`.

| ID | Decision | Why |
|---|---|---|
| D-01 | Name: `Shared Memory AI - Work with 3 AIs at once` (set in manifest) | Store takes the name from the manifest; 42 chars fits the 45 limit; says what it is. |
| D-02 | Chrome tab group, real tabs. No iframes / side-by-side panes. | Sites block embedding and logins break in iframes; real tabs always work. |
| D-03 | Lazy sync: log locally, send a catch-up note only when the user switches to that AI. | A background push would burn the other AIs' tokens/limits and look like "same message to every AI". |
| D-04 | The extension NEVER presses Send. It only pre-fills the box. | Trust, safety, store policy. |
| D-05 | No AI inside the extension. Summaries are rule-based (04). | Zero cost, no keys, private, predictable. |
| D-06 | Short catch-up by default; checkbox `Include full replies`. | Saves tokens; full detail available on demand. |
| D-07 | Reply-finished = quiet window (2.5 s no DOM changes) plus optional `isGenerating()`. | Survives site layout changes better than stop-button selectors. |
| D-08 | Plain JavaScript, classic scripts, no build step, no packages, no TypeScript, no React. | The popup is tiny; zero tooling means far fewer errors when vibe coding. |
| D-09 | Max 3 AIs per group in v1 (min 2). Built-in: Claude, ChatGPT, Gemini, Perplexity. | Keeps UI and testing simple. |
| D-10 | Toasts: plain text, no border, fade in, ~1.5 s, fade out; styled via `element.style`. | User's design; site CSP can block `<style>` tags. |
| D-11 | Everything local; 7-day retention; Stop group wipes memory. | Privacy by default. |
| D-12 | Permissions: `storage`, `tabGroups`, `scripting` + 5 host patterns. No `tabs`. | Fewer scary install warnings. |
| D-13 | A new group starts with an empty memory. `Clear shared memory` is the "new topic" button. | Simple mental model. |
| D-14 | Adapters use ordered fallback selectors and ship with a Doctor; selectors in 03 are unverified hints. | Honest about site fragility; makes fixes fast. |
| D-15 | The note is wrapped in exact markers and stripped before logging. | Prevents the log from re-ingesting its own notes. |
| D-16 | 2026-12-02 · Keep docs in `shared-memory-ai-docs/docs/` and build extension files in workspace root. | Preserves the user's unzipped docs directory while keeping `manifest.json` at the extension root. |
| D-17 | 2026-12-02 · Solid `#7C3AED` RGBA PNG placeholder icons in `scripts/make-icons.js`. | Simple valid PNG output using only Node `fs` and `zlib`, matching the purple group theme. |
| D-18 | 2026-12-02 · Organize `STRINGS` in `constants.js` as nested objects (`toast`, `popup`, `err`, `group`) and add `STRINGS.popup.notSetUp`. | Matches the dot-key taxonomy in `01-PRD.md` and supports the Phase 1 static popup shell. |
| D-19 | 2026-12-02 · Export `validateProject` from `scripts/validate.js` and run CLI only when `require.main === module`. | Allows `tests/validate.test.js` to test the validator directly without side effects. |
| D-20 | 2026-12-02 · Return `currentTabLlm` inside `GET_STATE` from `group.getState()`. | Allows popup to preselect the active tab's AI while talking only to the service worker. |
| D-21 | 2026-12-02 · `ensureContentScripts` reads `chrome.runtime.getManifest().content_scripts[0].js`. | Guarantees on-demand injection file list/order stays identical to `manifest.json`. |
| D-22 | 2026-12-02 · Prefer the active matching unpinned tab in `findReusableTab`, else the first match. | Avoids switching away from the tab the user is currently using if two tabs for the same AI are open. |
| D-23 | 2026-12-02 · `RUN_DOCTOR_ON_ACTIVE` calls `ensureContentScripts(tabId)` before `RUN_DOCTOR`, and `doctor.js` reports `ok: "n/a"` when `generating`/`sendButton` are not currently visible. | Allows troubleshooting already-open tabs without reload and distinguishes idle-hidden buttons from broken required selectors. |
| D-24 | 2026-12-02 · `capture.js` snapshots `before = adapter.getLastAssistantText()` at send trigger (before the 800 ms confirmation wait). | Prevents missing fast AI replies that start streaming inside the 800 ms window. |
| D-25 | 2026-12-02 · `main.js` syncs `GROUP_STATUS` on `PING`, `visibilitychange` (visible), and `focus`. | Lets already-open tabs begin or stop capturing when a group starts/stops without reloading the tab. |
| D-26 | 2026-12-02 · `main.js` strips catch-up note markers before extracting the 6-word `Saved` toast preview. | Ensures the toast previews the user's message rather than the catch-up header. |
| D-27 | 2026-12-02 · In `compact.js` short mode, replies <= 600 chars are kept intact; longer replies skip headings already in the preview or inside fences, and skip section (c) if the last code block is already completely inside the preview. | Avoids duplicating short replies, headings, or code blocks in short catch-up notes. |
| D-28 | 2026-12-02 · `buildNote` enforces `note.length <= budgetChars` and derives `from` from kept entries in order of appearance. | Keeps total note size strictly within budget and accurately reflects included AIs. |
| D-29 | 2026-12-02 · `main.js` skips `tryCatchup` while hidden, checks `canInsertIntoBox` before/after `GET_CATCHUP`, and skips re-insertion if the box already matches `res.note`. | Avoids burning `pending[llm]` in background tabs or overwriting identical notes / user text. |
| D-30 | 2026-12-02 · `log.append` catches quota errors on `storage.set`, drops the oldest half of the log (`dropOldestHalf`), and retries once; `capture.js` exposes `getCounts()` for listener/observer/interval verification. | Implements the `docs/05` quota fallback and allows automated verification of zero duplicate listeners across restarts. |
| D-31 | 2026-12-02 · `scripts/package.js` suppresses PowerShell progress (`$ProgressPreference = 'SilentlyContinue'`) for `Compress-Archive` and inspects entries via `System.IO.Compression.ZipFile` on Windows (and `zip`/`unzip` on POSIX). | Prevents `Write-Progress` console-buffer errors in non-interactive shells and verifies zip contents cleanly with zero dependencies. |
| D-32 | 2026-12-02 · `scripts/package.js` also outputs an unpacked `dist/shared-memory-ai/` folder alongside `dist/shared-memory-ai-v1.0.0.zip`. | Lets the user load `dist/shared-memory-ai` directly in Chrome **Load unpacked** without unzipping anything. |
| D-33 | 2026-12-02 · When a user sends a catch-up note with no additional text below `[End of context. My message:]`, `LOG_EVENT` advances `bookmarks[llm]` via `commitPending(llm)` without appending an empty user entry; `main.js` normalizes whitespace when checking if the box already holds the current catch-up note. | Prevents the exact same context from re-autofilling after sending a note-only prompt or across ProseMirror/Quill newline normalization. |
| D-34 | 2026-12-02 · Owner-requested change: `MARKER_END` changed from `[End of context. My message:]` to `[End of context.]`. | Stops AIs from treating a note-only prompt as an empty follow-up question after `My message:`. |
| D-35 | 2026-12-02 · Owner-requested change: On tab switch, `main.js` previews catch-up (`PREVIEW_CATCHUP`) and shows a top-right `"Fill context message? (~N tokens)"` (`Yes` / `No`) prompt instead of auto-filling the input box; clicking `Yes` calls `GET_CATCHUP` and inserts the note (prepending above any typed text), while `No` dismisses that `lastIndex` without touching the box. | Keeps the input box clean when the user wants to type their own message without attaching cross-AI context. |
| D-36 | 2026-12-03 · Owner-requested feature: When an active group has `< 3` members, the popup displays `"Slot free — add one more AI"` (`ADD_TO_GROUP`) with a `"Share existing context from start"` option (`bookmark = 0` when checked, `nextIndex - 1` when unchecked). | Lets users add a 3rd AI mid-session without stopping or wiping the existing shared memory. |
| D-37 | 2026-12-03 · Strip Private Use Area icon-font glyphs (`\uE000-\uF8FF`, astral PUA), standalone chevron/arrow lines, and case-insensitive `just now` UI timestamps in `cleanText` and `compact.cleanEntryText`. | Prevents UI icon glyphs and timestamps inside AI response containers from wasting catch-up tokens. |
| D-38 | 2026-12-03 · Replaced solid-purple placeholder icons with rounded-square `16/32/48/128` PNGs featuring a central brain-memory cylinder and 4 reversed-palette abstract geometric nodes (zero brand logos or text). | Gives the extension a store-ready icon matching the user's hub concept while complying with `06-SECURITY-PRIVACY.md` (no third-party AI company logos). |
