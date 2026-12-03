# 03 · Site adapters, capture and the Doctor

Adapters hold ALL site-specific knowledge. Everything else is site-agnostic. Websites change their HTML often, so adapters use ordered fallback selectors and the Doctor makes failures visible and fixable in minutes.

## Adapter interface
```
SMAI.adapters.<llmId> = {
  id, name,
  getInput()              // element: the message box (textarea OR contenteditable) or null
  readInput()             // string typed in the box ('' if none)
  getRoot()               // element that contains the conversation, fallback document.body
  getLastUserText()       // string|null  - text of the newest user message on screen
  getLastAssistantText()  // string|null  - text of the newest AI reply on screen
  isGenerating()          // boolean, optional; return false if unknown
  isSendButton(el)        // boolean, optional
}
```
Helpers (in each adapter file or a tiny shared helper): `firstMatch(selectorList)` returns the first element any selector matches; `lastMatch(selectorList)` returns the last element of the first selector that matches anything. Text = `element.innerText`, trimmed; then drop lines that exactly equal an entry in `UI_NOISE` (`Copy`, `Retry`, `Edit`, `Share`, `Good response`, `Bad response`, `Like`, `Dislike`).

## Selector starting points — UNVERIFIED
These are best guesses from memory. Treat them as a first attempt and confirm with the Doctor on the real page. Never invent a selector without it appearing in the Doctor output or a DOM snippet the user pasted.

| AI | input | user message | AI reply | generating | send button | root |
|---|---|---|---|---|---|---|
| ChatGPT | `#prompt-textarea` | `[data-message-author-role="user"]` | `[data-message-author-role="assistant"]` | `button[data-testid="stop-button"]` | `button[data-testid="send-button"]` | `main` |
| Claude | `div[contenteditable="true"].ProseMirror`, `[contenteditable="true"][role="textbox"]` | `[data-testid="user-message"]` | `.font-claude-response`, `[data-testid="assistant-message"]` | `button[aria-label*="Stop"]` | `button[aria-label*="Send"]` | `main` |
| Gemini | `rich-textarea .ql-editor`, `div.ql-editor[contenteditable="true"]` | `user-query .query-text`, `user-query` | `model-response message-content`, `model-response` | `button[aria-label*="Stop"]` | `button[aria-label*="Send"]` | `main` |
| Perplexity | `#ask-input`, `[contenteditable="true"][role="textbox"]`, `textarea` | unknown — find with Doctor | `[id^="markdown-content"]`, `.prose` | `button[aria-label*="Stop"]` | `button[aria-label*="Submit"]`, `button[aria-label*="Send"]` | `main` |

Do not rely on visible English text for logic where a structural selector exists (the UI language may differ).

## Capture rules (capture.js, site-agnostic)
**Detect send.** Two capture-phase listeners on `document`:
- `keydown`: `Enter`, no Shift, not `isComposing`, and the event target is inside `adapter.getInput()`.
- `click`: target's closest `button` satisfies `adapter.isSendButton(btn)` OR has `aria-label`/`data-testid` matching `/send|submit/i`.
On either: read `text = adapter.readInput()` immediately (before the site clears it). If empty, stop. Wait 800 ms; if the box is now empty or its text changed, the message was really sent → `noteUsed = text.includes(MARKER_START)` → send `LOG_EVENT(user, text, noteUsed)` → toast. Otherwise ignore (nothing was sent).

**Detect reply finished (no stop-button dependence).** After a confirmed send: remember `before = adapter.getLastAssistantText()` and set state `awaiting`. A `MutationObserver` on `adapter.getRoot()` (subtree, childList, characterData) records `lastMutationAt`. A 500 ms interval checks: if `awaiting` and `now - lastMutationAt >= QUIET_MS (2500)` and `!adapter.isGenerating()` and `adapter.getLastAssistantText()` is non-empty and differs from `before` → reply finished → `LOG_EVENT(assistant, text, false)` → toast → state `idle`. Give up after `MAX_WAIT_MS (180000)` with no event. If the observer's root disappears (site navigated), re-attach on the next interval.

**New chat inside a tab.** If the page URL path changes, reset to `idle` and re-attach. The shared log is NOT cleared (user may clear it in the popup).

## Inserting text (inject.js)
`insertText(input, text)` returns true/false.
- `<textarea>` / `<input>`: set value with the native setter from `HTMLTextAreaElement.prototype`, then dispatch a bubbling `input` event.
- contenteditable: `input.focus()`, select all contents (`document.execCommand('selectAll')`), then `document.execCommand('insertText', false, text)`. Fallback: dispatch a `paste` event with a `DataTransfer` holding `text/plain`.
- After inserting, verify: `readInput()` contains the first 20 characters of `text`. If not → return false (caller shows `toast.insertFailed`).
- Never click Send. Place the caret at the end (the note ends with a blank line for the user's message).

## Adapter Doctor (doctor.js)
Runs on the current tab, read-only. Returns:
```
{ llm, url, time, checks: {
  input: {ok, selector}, root: {ok, selector},
  lastUser: {ok, selector, sample}, lastAssistant: {ok, selector, sample},
  generating: {ok|"n/a"}, sendButton: {ok|"n/a"} } }
```
`sample` = first 60 characters. Required checks for a working adapter: input, root, lastUser, lastAssistant (the last two need at least one exchange on the page). Popup shows ✓/✗ per check and `Copy report`.

## How the user gives a DOM snippet when a check fails
Right-click the element on the page → Inspect → in DevTools right-click the highlighted node → Copy → Copy outerHTML → paste it (trim to ~60 lines). The AI then writes a selector from that real HTML.
