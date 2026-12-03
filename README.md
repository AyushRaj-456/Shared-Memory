<p align="center">
  <img src="icons/icon128.png" width="88" alt="Shared Memory AI icon" />
</p>

# Shared Memory AI

**One local shared memory across Claude, ChatGPT, Gemini, and Perplexity — with 1-click opt-in context transfer between real browser tabs.**

Shared Memory AI is a zero-dependency **Manifest V3** Chrome extension written in plain JavaScript (no bundler, no framework, no remote code). It groups 2 or 3 live AI chat tabs into a single Chrome tab group, logs turns locally in `chrome.storage.local` at zero token cost, and lets you transfer only what another AI has missed when you switch tabs.

---

## Why & Use Cases

Modern AI workflows rarely stay inside a single model:

- **Hit a rate limit mid-task:** Continue an active debugging or writing session in another AI without re-explaining your entire conversation history.
- **Second opinions & cross-verification:** Draft an architecture or solution in Claude or ChatGPT, switch to Gemini, and hand off a compact summary + latest code block for review.
- **Token-efficient lazy sync:** Unlike multi-pane wrappers that broadcast every prompt to every model simultaneously, Shared Memory AI records turns locally (`0` extra tokens) and only offers a compacted catch-up note when you actually switch tabs and choose **Yes**.
- **Works with your existing accounts:** Uses real logged-in web tabs—never iframes, never API keys, never external servers.

---

## How It Works

```text
  [Grouped AI Tab A] ──(send / reply quiet-window)──▶ Service Worker (withLock) ──▶ chrome.storage.local
                                                                                            │
  [Grouped AI Tab B] ◀──(switch tab → top-right prompt "Yes")── compact.buildNote() ◀──────┘
                                (only unseen turns from other AIs; advances bookmark on send)
```

1. **Lazy Capture (`src/content/capture.js`):**
   - Detects user sends via capture-phase `keydown` (`Enter`, non-Shift, non-composing) and send-button `click` with an `800 ms` DOM confirmation check (pressing `Enter` while the AI is still generating creates no false entry).
   - Detects finished replies using a `MutationObserver` quiet window (`2500 ms` with no DOM mutations) paired with an `isGenerating()` guard and `180 s` timeout.
   - Strips UI noise (`Copy`, `Retry`, `Edit`, `just now`, Private Use Area icon-font glyphs) and strips any previously injected catch-up markers (`stripNote`) so the log never re-ingests its own handoff notes.
2. **Per-AI Bookmarks & Concurrency (`src/background/log.js`, `storage.js`):**
   - All read-modify-write operations on `smai_log`, `smai_meta`, `smai_bookmarks`, and `smai_pending` serialize through a promise-queue mutex (`withLock`).
   - Each AI keeps its own bookmark index. Sending a catch-up note (with or without an extra question below `[End of context.]`) advances that AI's bookmark so delivered turns are never repeated to it—while other tabs in the group still receive everything they missed.
3. **Rule-Based Compaction (`src/shared/compact.js`):**
   - **Short mode (default, `6,000` char budget):** Strips conversational filler (`Sure!`, `Let me know...`), caps user turns at `1,500` chars, keeps the first `600` chars + up to `10` headings + only the last fenced code block (capped at `1,200` chars) for assistant replies, and drops oldest turns first with an omission notice if over budget.
   - **Full mode (`40,000` char budget):** Opt-in via **Include full replies (uses more tokens)** in the popup.
4. **Opt-In Tab-Switch Prompt (`src/content/toast.js`, `inject.js`, `main.js`):**
   - Switching to a grouped tab leaves the input box clean and displays a top-right bar: `Fill context message? (~N tokens) [Yes] [No]`.
   - Clicking **Yes** inserts the catch-up note (prepending above any text you already typed) without ever clicking Send. Clicking **No** dismisses that batch until new messages arrive.
5. **Mid-Session 3rd AI Slot (`src/background/group.js`):**
   - Start with 2 AIs and add a 3rd AI later via **Slot free — add one more AI** in the popup, choosing whether to **Share existing context from start** (`bookmark = 0`) or start fresh (`bookmark = latest`).

---

## Supported Sites

| AI | Host(s) | Status |
|---|---|---|
| **Claude** | `claude.ai` | Supported |
| **ChatGPT** | `chatgpt.com`, `chat.openai.com` | Supported |
| **Gemini** | `gemini.google.com` | Supported |
| **Perplexity** | `www.perplexity.ai` | Experimental (user-message selector unverified; verify via Adapter Doctor) |

---

## Installation (Chrome, Unpacked)

Requires **Chrome 114+** (for `chrome.tabGroups` and MV3 APIs).

1. Clone this repository:
   ```bash
   git clone https://github.com/AyushRaj-456/Shared-Memory.git
   ```
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select `dist/shared-memory-ai` (or the repository root folder).
4. Pin **Shared Memory AI** from the Chrome Extensions toolbar menu.

---

## Usage

1. **Start a group:** Click the extension icon, choose 2 or 3 AIs, and click **Start group**. Existing unpinned tabs in the current window are reused (or new tabs are created) inside a purple Chrome tab group named **Shared Memory**.
2. **Chat normally:** Send a prompt in any grouped tab. Subtle borderless toasts confirm `Saved: "…" · <AI>` and `<AI> replied · saved`.
3. **Transfer context on demand:** Switch to another AI tab in the group and click **Yes** on the top-right `Fill context message?` prompt (or use **Copy catch-up** in the popup), add any follow-up question below `[End of context.]`, and press **Enter**.
4. **Manage session:** Use the popup to add a 3rd AI mid-session, toggle **Include full replies** or **Show notifications**, **Clear shared memory** (new topic), or **Stop group** (clears local state and stops watching tabs).

---

## Adapter Doctor (Troubleshooting Site Updates)

Web AI interfaces change frequently. Built-in **Adapter Doctor** (`src/content/doctor.js`) lets you diagnose broken selectors in seconds on any supported tab (even without an active group):

1. Open a chat with at least one prompt and one reply on screen.
2. Click the extension icon → **Troubleshoot this page**.
3. Check the status of `input`, `root`, `lastUser`, `lastAssistant`, `generating`, and `sendButton`, or click **Copy report** to export the diagnostic JSON.
4. Site selectors live exclusively in `src/content/adapters/{claude,chatgpt,gemini,perplexity}.js` as ordered fallback lists.

---

## Privacy, Security & Permissions

- **Zero network requests:** No backend servers, no analytics, no telemetry, no CDNs, no remote scripts.
- **No auto-submit:** The extension never clicks Send or dispatches synthetic `Enter` events.
- **Strict DOM & CSP hygiene:** Zero `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `eval`, or `new Function`; all injected UI uses `textContent` and inline `element.style.*`.
- **Automatic retention limit:** Logs cap at `100` entries (`30,000` chars max per entry), auto-expire after `7` days, and wipe immediately on **Clear shared memory**, **Stop group**, or when fewer than 2 tabs remain in the group.
- **Least-privilege manifest permissions:**
  - `storage` — Persist local log, bookmarks, group state, and settings.
  - `tabGroups` — Create and label the **Shared Memory** tab group.
  - `scripting` — Inject content scripts on demand into already-open AI tabs.
  - Host access restricted strictly to the 4 supported AI origins (`claude.ai`, `chatgpt.com`, `chat.openai.com`, `gemini.google.com`, `www.perplexity.ai`). No `tabs`, `history`, `cookies`, or `<all_urls>` permissions.
- Privacy policy template: [site/privacy.html](site/privacy.html) (update `[DATE]` and `[YOUR EMAIL]` before hosting).

---

## Project Structure & Development

```text
manifest.json                 # MV3 manifest (no build step, classic scripts)
icons/                        # Extension icons (16, 32, 48, 128 px)
src/
  shared/                     # constants.js, compact.js (pure compaction & stripping)
  background/                 # storage.js, log.js, group.js, service-worker.js
  content/
    adapters/                 # claude.js, chatgpt.js, gemini.js, perplexity.js
    toast.js                  # Borderless status toasts + top-right fill prompt
    inject.js                 # Native textarea setter & contenteditable insertion
    capture.js                # Send detection + MutationObserver quiet-window capture
    doctor.js                 # Read-only DOM selector diagnostic tool
    main.js                   # Content script orchestrator & message handler
  popup/                      # popup.html, popup.css, popup.js (light/dark aware)
scripts/
  validate.js                 # Manifest, syntax, URL, and forbidden-pattern checks
  package.js                  # Builds dist/shared-memory-ai/ & dist/shared-memory-ai-v<ver>.zip
  make-icons.js               # Node built-in fallback PNG generator
tests/                        # Node built-in test runner (compact, log, validate)
site/privacy.html             # Standalone static privacy policy page
shared-memory-ai-docs/        # Architecture, PRD, handoff spec, QA matrix, decisions
```

Run checks locally with Node.js (zero npm dependencies):

```bash
# Validate manifest, JS syntax, content-script order, and security rules
node scripts/validate.js

# Run all unit tests
node --test "tests/*.test.js"

# Build clean unpacked folder (dist/shared-memory-ai/) and Web Store zip (dist/shared-memory-ai-v1.0.0.zip)
node scripts/package.js
```

---

## Disclaimer

Shared Memory AI is an independent open-source project and is not affiliated with, endorsed by, or sponsored by Anthropic, OpenAI, Google, or Perplexity.
