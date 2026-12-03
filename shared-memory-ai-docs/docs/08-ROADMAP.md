# 08 · Roadmap

## v1.0 (launch scope = this repo's docs)
Tab group of 2-3 AIs · Claude, ChatGPT, Gemini, Perplexity · shared local log · plain-text toasts · catch-up note on switch (short by default, full optional) · copy fallback · Troubleshoot (Doctor) · clear/stop · store listing + privacy policy.

## v1.1 — Reliability
- Selector fixes shipped quickly after site changes (each fix = patch release).
- Optional "pause capture" toggle per tab.
- Better reply-finished detection per site if the quiet window proves flaky.

## v1.2 — More AIs
Add built-in adapters (e.g. DeepSeek, Grok, Microsoft Copilot, Mistral Le Chat) — one adapter file + one registry entry + one manifest host each. Raise the group limit above 3 only if users ask.

## v1.3 — Custom AI (best effort)
User adds any chat site by URL; extension tries a generic adapter (largest textarea/contenteditable near the bottom + common message containers) and shows Doctor results. Needs a new optional host permission prompt per site.

## v1.4 — Quality of life
Keyboard shortcut to open the popup · add another AI to an active group without stopping or clearing shared memory (joins the existing tab group with bookmark at `0` so it receives the full catch-up) · per-AI "don't send catch-up here" switch · export shared memory as a text file · token estimate in the popup before switching.

## Later / maybe
Firefox build · optional local-only summaries using the browser's built-in AI if it becomes available (only with explicit user opt-in).

## Will not do
Auto-sending the same message to every AI · cloud storage/accounts · analytics · auto-pressing Send.
