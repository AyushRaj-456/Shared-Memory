# 02 · Architecture

## Stack rules
Manifest V3 · plain JavaScript (classic scripts) · no npm packages, no bundler, no TypeScript, no frameworks · Node is used ONLY for tests and scripts. Target: current desktop Chrome (min 114).

## File tree (create exactly this)
```
manifest.json
icons/ icon16.png icon32.png icon48.png icon128.png
src/
  shared/    constants.js  compact.js
  background/ storage.js  log.js  group.js  service-worker.js
  content/   adapters/claude.js chatgpt.js gemini.js perplexity.js
             toast.js  inject.js  capture.js  doctor.js  main.js
  popup/     popup.html  popup.css  popup.js
scripts/     validate.js  package.js  make-icons.js
tests/       compact.test.js  log.test.js  validate.test.js
docs/  prompt.md (project root)  PROGRESS.md (project root, created in phase 1)
```

## Module pattern (every JS file)
Classic script, wrapped in an IIFE, attaches to a global namespace, and exports for Node tests:
```
(function () {
  const SMAI = (globalThis.SMAI = globalThis.SMAI || {});
  SMAI.someModule = { /* ... */ };
  if (typeof module !== 'undefined' && module.exports) module.exports = SMAI.someModule;
})();
```
In Node tests, `require('../src/shared/constants.js')` first (it sets `globalThis.SMAI`), then the module under test. Chrome APIs are never touched at load time in `shared/`.

## manifest.json (exact values)
- `manifest_version`: 3 · `version`: `1.0.0` · `minimum_chrome_version`: `114`
- `name`: `Shared Memory AI - Work with 3 AIs at once` · `short_name`: `Shared Memory AI`
- `description` (130 chars): `One shared memory across Claude, ChatGPT and Gemini. Switch AIs without repeating yourself. Nothing is sent until you press Enter.`
- `permissions`: `["storage","tabGroups","scripting"]` (do NOT add `tabs`; if an API call fails for lack of it, stop and report)
- `host_permissions` AND content-script `matches`: `https://claude.ai/*`, `https://chatgpt.com/*`, `https://chat.openai.com/*`, `https://gemini.google.com/*`, `https://www.perplexity.ai/*`
- `background`: `{ "service_worker": "src/background/service-worker.js" }` (classic, no `type: module`)
- `action`: `{ "default_popup": "src/popup/popup.html", "default_title": "Shared Memory AI" }` + icons
- `content_scripts`: one entry, `run_at: document_idle`, `all_frames: false`, `js` in THIS order:
  `src/shared/constants.js, src/shared/compact.js, src/content/adapters/claude.js, .../chatgpt.js, .../gemini.js, .../perplexity.js, src/content/toast.js, src/content/inject.js, src/content/capture.js, src/content/doctor.js, src/content/main.js`
- Service worker loads its helpers with `importScripts('../shared/constants.js','../shared/compact.js','storage.js','log.js','group.js')`.

## Components
- **Service worker (brain).** Owns the log, bookmarks, group state, settings, and builds catch-up notes. Stateless between wake-ups: every handler reads from `chrome.storage.local` first.
- **Content script (eyes + hands) per AI tab.** `main.js` picks the adapter by hostname, asks the worker `GROUP_STATUS`; if in a group it starts capture, shows toasts, and inserts catch-up notes. If not in a group it does nothing.
- **Adapters.** Per-site DOM knowledge only (03).
- **Popup.** Start/stop group, settings, status, copy catch-up, troubleshoot. Talks only to the worker.

## Message contract (all JSON, all handlers async with `return true`)
Content → worker
- `{type:'GROUP_STATUS'}` → `{ok, inGroup, llm, settings}`
- `{type:'LOG_EVENT', role:'user'|'assistant', text, noteUsed}` → `{ok, index}`
- `{type:'GET_CATCHUP'}` → `{ok, note|null, tokens, from:[llm], lastIndex}` (also remembers `pending[llm]=lastIndex`)

Popup → worker
- `{type:'GET_STATE'}` → `{ok, active, members:[{llm,tabId,connected}], count, settings}`
- `{type:'START_GROUP', llms:[llm,...]}` → `{ok}` or `{ok:false,error}`
- `{type:'STOP_GROUP'}` · `{type:'CLEAR_LOG'}` · `{type:'SET_SETTINGS', settings}`
- `{type:'PREVIEW_CATCHUP', llm}` → `{ok, note|null}` (does not touch bookmarks/pending)
- `{type:'RUN_DOCTOR_ON_ACTIVE'}` → `{ok, report}` (worker relays to the active tab)

Worker → content: `{type:'PING'}` → `{ok, llm}` · `{type:'RUN_DOCTOR'}` → `{ok, report}`

All errors return `{ok:false, error:'short message'}`. Never throw across a message boundary.

## Main flows
**Start group.** Popup → `START_GROUP` → worker finds/creates one tab per AI (reuse only unpinned tabs in the current window), `chrome.tabs.group`, `chrome.tabGroups.update(groupId,{title:'Shared Memory',color:'purple'})`, saves state, `PING`s each tab; if a tab does not answer, inject the content scripts with `chrome.scripting.executeScript` (same file list/order as the manifest), then `PING` again.

**User sends.** capture.js detects send → `LOG_EVENT(user)` → worker strips any catch-up note from the text, appends entry, and if `noteUsed` sets `bookmarks[llm]=pending[llm]` → toast `Saved`.

**Reply finishes.** capture.js (quiet-window, see 03) → `LOG_EVENT(assistant)` → toast `replied`.

**Switch.** Tab becomes visible/focused → content asks `GET_CATCHUP` → if note and box is empty (or holds only an old note) → inject.js inserts it → toast `catchup`.

## MV3 rules that prevent most bugs
1. The service worker can be killed any time. No in-memory state that matters. Use storage + the mutex in 05.
2. Content scripts are not injected into tabs that were already open before install/reload → inject on demand (above).
3. After the extension is reloaded, old content scripts lose their connection (`Extension context invalidated`). Wrap every `chrome.runtime.sendMessage` in try/catch; on that error stop silently.
4. Guard against double injection: `if (globalThis.__SMAI_LOADED__) return; globalThis.__SMAI_LOADED__ = true;` at top of `main.js`.
5. Never use `innerHTML`, `eval`, inline event attributes, or remote scripts.
6. Style injected UI with `element.style.*` only (page CSP can block `<style>` tags).
7. Sites are single-page apps: re-find elements lazily (call the adapter getter each time; never cache a DOM node for long).
