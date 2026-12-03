# Shared Memory AI — Progress

## Done
- **Phase 1 — Scaffold, manifest, constants, tooling**
  - Created exact file tree, `manifest.json`, `src/shared/constants.js`, placeholder PNG icons via `scripts/make-icons.js`, `scripts/validate.js`, `tests/validate.test.js`, and initial service worker / popup shell.
- **Phase 2 — Storage, log, messages, tab group**
  - Implemented `src/background/storage.js`, `src/background/log.js`, `src/background/group.js`, `src/background/service-worker.js` message router, functional popup UI, and `tests/log.test.js`.
- **Phase 3 — Site adapters and the Adapter Doctor**
  - Implemented the 4 adapters (`claude.js`, `chatgpt.js`, `gemini.js`, `perplexity.js`), `src/content/doctor.js`, minimal `src/content/main.js`, worker `RUN_DOCTOR_ON_ACTIVE` relay, popup Troubleshoot UI, and `cleanText` tests.
- **Phase 4 — Capture and toasts**
  - Implemented `stripNote` and `estimateTokens` in `src/shared/compact.js`, `src/content/toast.js`, `src/content/capture.js`, `LOG_EVENT` wiring in `main.js` and `service-worker.js`, and initial `tests/compact.test.js`.
- **Phase 5 — Catch-up notes (the core feature)**
  - Completed `buildNote` in `src/shared/compact.js`, full `tests/compact.test.js`, `GET_CATCHUP` / `PREVIEW_CATCHUP`, `src/content/inject.js`, catch-up insertion in `main.js`, and popup settings / `Copy catch-up`.
- **Phase 6 — Hardening and polish**
  - Added quota-error fallback in `src/background/log.js`, `try/catch` guards across content timers/observers/handlers, `capture.getCounts()` + single-listener test, popup `:focus-visible` outlines, centralized `STRINGS`, and negative validator tests.
- **Phase 7 — QA, packaging, release files**
  - Implemented `scripts/package.js` and built `dist/shared-memory-ai/` (unpacked, ready for **Load unpacked**) plus `dist/shared-memory-ai-v1.0.0.zip` containing only `manifest.json`, `icons/`, and `src/` (23 entries).
  - Created `README.md` at project root, standalone `site/privacy.html` (no external assets, `[DATE]` and `[YOUR EMAIL]` preserved), and `shared-memory-ai-docs/docs/QA-RESULTS.md`.
  - Applied owner-requested UX updates (`D-34`, `D-35`): changed `MARKER_END` to `[End of context.]` and replaced automatic input box filling on tab switch with a top-right `Fill context message? (~N tokens) [Yes] [No]` prompt.
  - Added mid-session 3rd-AI joining (`D-36`: `"Slot free — add one more AI"` + `"Share existing context from start"` in popup/`group.js`/`service-worker.js`) and stripped PUA icon-font glyphs, standalone chevron lines, and `just now` timestamps in adapters and `compact.js` (`D-37`).
  - Replaced placeholder PNGs in `icons/` with store-safe rounded-square brain-memory hub icons (`16/32/48/128` px, no third-party logos) (`D-38`).
  - Ran final audit, validation (`node scripts/validate.js`), and test suite (`node --test "tests/*.test.js"`).

## Next
- Unzip `dist/shared-memory-ai-v1.0.0.zip` to a fresh folder, Load unpacked in Chrome, run the Ocean-essay acceptance scenario and manual QA matrix in `shared-memory-ai-docs/docs/QA-RESULTS.md`, and refine any failing site selectors via Adapter Doctor.

## Known issues
- Selector lists in `src/content/adapters/*.js` remain unverified against live AI site DOMs (Perplexity `user` selector is `[]`).
- On Windows with Node v24.11.1, `node --test tests/` fails with `MODULE_NOT_FOUND` on the `tests` directory path; running `node --test "tests/*.test.js"` or `node --test` passes all tests.
- Chrome runtime testing (Ocean-essay scenario and manual QA matrix 1–24) has not yet been executed in Chrome.
