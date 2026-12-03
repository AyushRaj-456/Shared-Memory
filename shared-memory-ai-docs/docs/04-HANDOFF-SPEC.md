# 04 · Catch-up note (handoff) specification

Pure logic in `src/shared/compact.js`. No Chrome APIs. Fully unit-tested in Node.

## Inputs
`buildNote({ entries, targetLlm, fullReply, budgetChars })` → `{ note, tokens, from, lastIndex } | null`
- `entries`: log entries `{i, llm, role, text, ts}` that the target has NOT seen: `llm !== targetLlm` and `i > bookmarks[targetLlm]`, in order.
- `fullReply`: boolean setting. `budgetChars`: default 6000 (short mode) or 40000 (full mode).
- Returns `null` when `entries` is empty.

## Note format (exact)
```
[Shared Memory AI | context from my other AI chats]
Use this as background only. Do not reply to it separately; answer my message below.
Me to Gemini: write an essay about the ocean
Gemini: The ocean covers more than 70% of Earth's surface...
## Key sections kept as headings
(2 earlier messages omitted)
[End of context. My message:]

```
- Markers are constants `MARKER_START` and `MARKER_END` in constants.js (`MARKER_END` = `[End of context. My message:]`). The note always ends with the end marker + two newlines so the user types below it.
- Labels: user entries → `Me to {LLM Name}:` · assistant entries → `{LLM Name}:`. Chronological order. Plain text only (no markdown decoration added by us).
- The omission line `(N earlier messages omitted)` is placed right after the instruction line when entries were dropped for budget.

## Cleaning rules (all entries)
1. Normalise line endings, trim, collapse 3+ newlines to 2, collapse runs of spaces.
2. Remove a leading filler sentence matching `^(sure|certainly|of course|absolutely|great question)[!,.]\s*`.
3. Remove trailing closing lines that start with `Let me know`, `I hope this helps`, `Feel free to`, `Would you like me to`.

## Short mode (default)
- **User entry:** keep up to 1500 chars (cut at a word boundary, add `…`).
- **Assistant entry:** keep, in order: (a) the first 600 chars (cut at a sentence/word boundary, add `…`); (b) up to 10 heading lines (lines starting with `#`, or lines that are entirely bold `**...**`); (c) ONLY the last fenced code block, cut to 1200 chars. Earlier code blocks are dropped.
## Full mode
Assistant entries are kept in full (cap 30000 chars each). User entries unchanged.

## Budget
Sum of kept text must be ≤ `budgetChars`. If over: drop OLDEST entries first and write the omission line. Always keep the newest entry (hard-truncate it with `…` if it alone exceeds the budget).

## Token estimate
`tokens = Math.ceil(note.length / 4)`. Shown in the toast.

## Stripping on capture (prevents the log from growing with its own notes)
`stripNote(text)`: if `text` contains `MARKER_START` and `MARKER_END`, remove everything from the start of `MARKER_START` through the end of `MARKER_END` and trim. If only one marker is present, return the text unchanged. `noteUsed` = text contained `MARKER_START`.

## Bookmarks
- `bookmarks[llm]` = highest log index already delivered to that AI. Default 0 (log indexes start at 1).
- When `GET_CATCHUP` builds a note, store `pending[llm] = lastIndex` (last entry included).
- When a `LOG_EVENT(user)` from `llm` arrives with `noteUsed=true`, set `bookmarks[llm] = pending[llm]` (if set), then clear pending.
- Entries written by an AI are implicitly seen by that AI (they are excluded by `llm !== targetLlm`).
- If the user deletes the note and sends without it, the bookmark does not move; the next switch rebuilds the note.

## When to insert (content side)
On `visibilitychange` to visible, window `focus`, and once after `main.js` starts (debounced 400 ms, max once per 3 s): call `GET_CATCHUP`. Insert only if the box is empty OR contains only an earlier catch-up note (then replace it with the refreshed one). If the user typed anything of their own, do nothing.

## Worked example
Log: 1 `Me to Gemini` "write an essay about the ocean", 2 `Gemini` reply (long).
- User opens Claude (bookmark 0): note = entries 1-2 (reply cut to ~600 chars + headings), `from:['gemini']`, `lastIndex:2`.
- User types "make it shorter" below the note and sends: entry 3 = `Me to Claude: make it shorter` (note stripped), `bookmarks.claude = 2`. Claude replies: entry 4.
- User opens ChatGPT (bookmark 0): note = entries 1-4.
- User opens Gemini (bookmark 0): its own entries 1-2 are excluded, so note = entries 3-4 only.
