# 09 · Chrome Web Store listing

**Name (from manifest):** Shared Memory AI - Work with 3 AIs at once
**Category:** Productivity · **Language:** English

## Summary (≤132 chars, same as manifest description)
One shared memory across Claude, ChatGPT and Gemini. Switch AIs without repeating yourself. Nothing is sent until you press Enter.

## Detailed description
Use Claude, ChatGPT, Gemini and Perplexity like one AI.

Do you start a topic in one AI, hit a limit or want a second opinion, and then have to explain everything again in another AI? Shared Memory AI fixes that.

HOW IT WORKS
1. Click the extension and start a group of 2 or 3 AIs. They open together in one Chrome tab group.
2. Chat normally. A small note appears when your message and the AI's reply are saved to your shared memory.
3. Switch to another AI's tab. Its message box is filled with a short catch-up note of only what it missed. Add your question and press Enter.

WHY IT SAVES TOKENS
- Your other AIs are NOT sent every message. Nothing is sent until you switch and press Enter.
- Catch-up notes are short by default (key points, headings, latest code). Tick "Include full replies" only when you need everything.
- Each AI only receives what it has not seen yet.

PRIVATE BY DESIGN
- Everything stays on your device. No accounts, no servers, no analytics.
- Works only on the supported AI sites, only in tabs you grouped.
- Clear the memory any time. It also deletes itself after 7 days.

SUPPORTED: Claude (claude.ai), ChatGPT (chatgpt.com), Gemini (gemini.google.com), Perplexity (perplexity.ai).

If an AI site changes its layout, use "Troubleshoot this page" in the popup and send us the report.

Shared Memory AI is an independent tool and is not affiliated with Anthropic, OpenAI, Google or Perplexity.

## Single purpose statement
Share conversation context between AI chat tabs in a Chrome tab group by saving messages locally and offering a short catch-up note when the user switches tabs.

## Permission justifications (paste into the dashboard)
- **storage:** Saves the shared conversation log, bookmarks and settings locally on the device.
- **tabGroups:** Creates and labels the tab group that holds the user's AI tabs.
- **scripting:** Injects the extension's own content scripts into supported AI tabs that were already open when the group is started.
- **Host permissions (claude.ai, chatgpt.com, chat.openai.com, gemini.google.com, www.perplexity.ai):** Reads chat messages on these sites to save them to the shared memory and inserts the catch-up note into the message box. No other sites are accessed.
- **Remote code:** No, the extension does not use remote code.

## Data usage disclosures (Privacy tab)
- Collects "Website content" / "Personal communications" (chat text): handled locally only, not transmitted, not sold, not used for unrelated purposes, not used for creditworthiness or lending.
- Certify all three Limited Use statements.
- Privacy policy URL: host `10-PRIVACY-POLICY.md` as a public page (GitHub Pages or a public gist) and paste the link.

## Assets to prepare
- Icon 128×128 (already in `icons/`).
- Screenshots 1280×800 (min 1, aim for 5): (1) tab group with 3 AIs; (2) the "Saved…" toast over a chat; (3) a pre-filled catch-up note in a message box; (4) the popup with a running group; (5) "Include full replies" off vs on, with token estimate toast.
- Small promo tile 440×280 (text: "3 AIs. 1 memory. Fewer tokens.").
- Support email and a public support/homepage link (GitHub repo is fine).

## Submission checklist
Run `node scripts/validate.js` and the QA matrix in 07 · build the store zip with `node scripts/package.js` (contains only manifest, icons, src) · version in manifest matches the release · privacy policy URL live · screenshots uploaded · permission justifications pasted.
