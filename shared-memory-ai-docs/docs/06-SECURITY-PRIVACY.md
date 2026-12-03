# 06 · Security and privacy

## Principles
Local-only · least permissions · no remote code · never act on the user's behalf without them pressing Enter.

## Data
- Reads conversation text ONLY on the 4 supported AI sites and ONLY in tabs that are in the user's active group.
- Stores it in `chrome.storage.local` on the user's device (plain text). Auto-deleted after 7 days, on `Clear shared memory`, and on `Stop group`.
- No network requests of any kind from the extension. No analytics, telemetry, ads, accounts, fonts, or CDNs.

## Permissions (and why)
| Permission | Why |
|---|---|
| `storage` | Keep the shared log, bookmarks and settings on the device. |
| `tabGroups` | Create and label the tab group. |
| `scripting` | Inject the content scripts into AI tabs that were already open. |
| Host access to the 4 AI sites | Read messages and insert the catch-up note there. Nothing else. |

No `tabs`, `history`, `cookies`, `webRequest`, `<all_urls>`, or `activeTab`.

## Code rules
1. Never `innerHTML`/`outerHTML`/`insertAdjacentHTML` with anything derived from a page or an AI reply. Use `textContent`.
2. No `eval`, `new Function`, inline handlers, or remote scripts (MV3 CSP already forbids; do not work around it).
3. Toast styling via `element.style.*` only; `pointer-events:none`; `role="status"`.
4. Messages: validate `type` and field types on every handler; unknown types return `{ok:false}`.
5. Only accept messages from this extension (`sender.id === chrome.runtime.id`).
6. Never auto-submit: no `click()` on send buttons, no synthetic Enter events.
7. Truncate text before storing (`MAX_ENTRY_CHARS`).
8. Log (console) never includes message text; only counts and event names.

## Risks accepted in v1
- Stored text is not encrypted (same as the browser's own profile data). Mitigated by short retention and easy clearing.
- Site layout changes can break capture; failure mode is "does nothing", never "sends something wrong".

## Store compliance
Single purpose (see 09). Not affiliated with any AI company; do not use their logos. Privacy policy in 10 must be hosted at a public URL.
