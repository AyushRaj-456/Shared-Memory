# 05 · Data and storage

All data lives in `chrome.storage.local`. Nothing is synced or sent anywhere.

## Keys
| Key | Shape |
|---|---|
| `smai_schema` | `1` |
| `smai_state` | `{ active: bool, groupId: number, windowId: number, members: { claude?: tabId, chatgpt?: tabId, gemini?: tabId, perplexity?: tabId }, startedAt: ms }` or `null` |
| `smai_log` | array of `{ i: number, llm: llmId, role: 'user'\|'assistant', text: string, ts: ms }` (oldest first) |
| `smai_meta` | `{ nextIndex: number }` (first entry gets `i = 1`) |
| `smai_bookmarks` | `{ claude: 0, chatgpt: 0, gemini: 0, perplexity: 0 }` |
| `smai_pending` | `{ <llmId>: number }` (index promised to that AI by the last `GET_CATCHUP`) |
| `smai_settings` | `{ fullReply: false, toasts: true }` |

`llmId` ∈ `claude`, `chatgpt`, `gemini`, `perplexity`.

## Limits (constants.js)
- `MAX_LOG_ENTRIES` = 100 (drop oldest first)
- `MAX_ENTRY_CHARS` = 30000 (truncate on write)
- `LOG_TTL_MS` = 7 days (delete older entries on every write and on worker start)
- Storage budget stays far below the 10 MB default quota. If a write fails with a quota error, drop the oldest half of the log and retry once.

## Concurrency (important)
Several tabs send events at once and the service worker handles them concurrently. Every read-modify-write of `smai_log`, `smai_meta`, `smai_bookmarks`, `smai_pending` MUST go through one promise-queue mutex in `storage.js` (`withLock(fn)` runs `fn` only after the previous call finished). Never do read → await something else → write outside the lock.

## Design for testing
`log.js` = a pure core (e.g. `appendEntry(store, entry, now)`, `applyTtl`, `trim`) that takes and returns plain objects, plus a thin wrapper that loads/saves via `storage.js`. Tests only touch the pure core.

## Lifecycle
- `START_GROUP`: write `smai_state`, reset log, meta, bookmarks, pending (a new group = a new memory).
- `STOP_GROUP`: remove `smai_state`, log, meta, bookmarks, pending.
- `CLEAR_LOG`: empty log, reset meta/bookmarks/pending; keep `smai_state`.
- Tab removed: delete its member entry; if fewer than 2 members remain, behave as `STOP_GROUP`.
- Membership check is lazy: a tab is "in the group" if `smai_state.active` and `chrome.tabs.get(tabId).groupId === groupId`.
- `onInstalled`: set `smai_schema`, default settings (do not overwrite existing settings on update).
