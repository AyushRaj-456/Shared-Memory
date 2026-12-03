(function () {
  const SMAI = (globalThis.SMAI = globalThis.SMAI || {});

  const FILLER_REGEX = /^(sure|certainly|of course|absolutely|great question)[!,.]\s*/i;
  const CLOSING_REGEX = /^(let me know|i hope this helps|feel free to|would you like me to)\b/i;
  const BOLD_HEADING_REGEX = /^\*\*[^*].*\*\*$/;
  const PUA_GLYPH_REGEX = /[\uE000-\uF8FF\u200B]|[\uDB80-\uDBFF][\uDC00-\uDFFF]/g;
  const ICON_ONLY_LINE_REGEX = /^[\^v\u2039\u203A\u2303\u2304\u25B2\u25BC\u25B4\u25BE\u2191\u2193]+$/;

  function getConstants() {
    return SMAI.constants;
  }

  function stripNote(text) {
    if (typeof text !== 'string') return '';
    const { MARKER_START, MARKER_END } = getConstants();
    const startIdx = text.indexOf(MARKER_START);
    if (startIdx === -1) return text;
    const endIdx = text.indexOf(MARKER_END, startIdx + MARKER_START.length);
    if (endIdx === -1) return text;

    const before = text.slice(0, startIdx);
    const after = text.slice(endIdx + MARKER_END.length);
    return (before + after).trim();
  }

  function estimateTokens(text) {
    if (typeof text !== 'string' || text.length === 0) return 0;
    return Math.ceil(text.length / 4);
  }

  function cleanUiNoise(raw) {
    if (typeof raw !== 'string') return '';
    const noiseList = (getConstants() && getConstants().UI_NOISE) || [];
    const noise = new Set(noiseList.map((item) => String(item).toLowerCase()));
    const stripped = raw.replace(PUA_GLYPH_REGEX, '').replace(/\r\n?/g, '\n');
    const kept = stripped.split('\n').filter((line) => {
      const trimmed = line.trim();
      if (!trimmed) return true;
      if (noise.has(trimmed.toLowerCase())) return false;
      if (ICON_ONLY_LINE_REGEX.test(trimmed)) return false;
      return true;
    });
    return kept.join('\n').trim();
  }

  function cleanEntryText(raw) {
    if (typeof raw !== 'string') return '';
    let text = cleanUiNoise(raw)
      .replace(/ {2,}/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    text = text.replace(FILLER_REGEX, '').trim();

    const lines = text.split('\n');
    while (lines.length > 0) {
      const last = lines[lines.length - 1].trim();
      if (!last || CLOSING_REGEX.test(last)) {
        lines.pop();
      } else {
        break;
      }
    }
    return lines.join('\n').trim();
  }

  function cutAtBoundary(text, maxChars, preferSentence) {
    if (text.length <= maxChars) return text;
    const slice = text.slice(0, maxChars);
    if (preferSentence) {
      let best = -1;
      for (const sep of ['. ', '! ', '? ', '.\n', '!\n', '?\n']) {
        const idx = slice.lastIndexOf(sep);
        if (idx > best) best = idx;
      }
      if (best >= Math.floor(maxChars * 0.4)) {
        return slice.slice(0, best + 1).trimEnd() + '\u2026';
      }
    }
    const lastSpace = Math.max(slice.lastIndexOf(' '), slice.lastIndexOf('\n'));
    if (lastSpace >= Math.floor(maxChars * 0.4)) {
      return slice.slice(0, lastSpace).trimEnd() + '\u2026';
    }
    return slice.trimEnd() + '\u2026';
  }

  function extractHeadingsAndLastCode(text, preview) {
    const lines = text.split('\n');
    const previewSet = new Set(
      preview
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
    );

    const headings = [];
    const codeBlocks = [];
    let inFence = false;
    let currentBlock = [];

    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed.startsWith('```')) {
        if (!inFence) {
          inFence = true;
          currentBlock = [line];
        } else {
          currentBlock.push(line);
          codeBlocks.push(currentBlock.join('\n'));
          currentBlock = [];
          inFence = false;
        }
        continue;
      }

      if (inFence) {
        currentBlock.push(line);
        continue;
      }

      const isHeading =
        (trimmed.startsWith('#') && trimmed.length > 1) ||
        BOLD_HEADING_REGEX.test(trimmed);
      if (isHeading && headings.length < 10 && !previewSet.has(trimmed)) {
        headings.push(trimmed);
      }
    }

    if (inFence && currentBlock.length > 0) {
      codeBlocks.push(currentBlock.join('\n'));
    }

    let lastCode = codeBlocks.length > 0 ? codeBlocks[codeBlocks.length - 1] : '';
    if (lastCode && preview.includes(lastCode)) {
      lastCode = '';
    } else if (lastCode.length > 1200) {
      lastCode = lastCode.slice(0, 1195).trimEnd() + '\u2026\n```';
    }

    return { headings, lastCode };
  }

  function formatAssistantShort(cleaned) {
    if (cleaned.length <= 600) return cleaned;
    const preview = cutAtBoundary(cleaned, 600, true);
    const { headings, lastCode } = extractHeadingsAndLastCode(cleaned, preview);
    const parts = [preview];
    if (headings.length > 0) parts.push(headings.join('\n'));
    if (lastCode) parts.push(lastCode);
    return parts.join('\n');
  }

  function formatEntry(entry, fullReply) {
    const { LLMS, MAX_ENTRY_CHARS } = getConstants();
    const llmName =
      LLMS[entry.llm] && LLMS[entry.llm].name ? LLMS[entry.llm].name : entry.llm;
    const label = entry.role === 'user' ? `Me to ${llmName}:` : `${llmName}:`;
    const raw = typeof entry.text === 'string' ? entry.text : '';
    const cleaned = cleanEntryText(raw) || raw.trim();

    let body = cleaned;
    if (entry.role === 'user') {
      body = fullReply
        ? cleaned.slice(0, MAX_ENTRY_CHARS)
        : cutAtBoundary(cleaned, 1500, false);
    } else if (fullReply) {
      body = cleaned.slice(0, MAX_ENTRY_CHARS);
    } else {
      body = formatAssistantShort(cleaned);
    }

    return `${label} ${body}`.trim();
  }

  function assembleNote(lines, omittedCount) {
    const { MARKER_START, NOTE_INSTRUCTION, MARKER_END } = getConstants();
    const parts = [MARKER_START, NOTE_INSTRUCTION];
    if (omittedCount > 0) {
      parts.push(`(${omittedCount} earlier messages omitted)`);
    }
    for (const line of lines) {
      parts.push(line);
    }
    return `${parts.join('\n')}\n${MARKER_END}\n\n`;
  }

  function buildNote(options) {
    const { entries, fullReply, budgetChars } = options || {};
    if (!Array.isArray(entries) || entries.length === 0) return null;

    const { BUDGET_SHORT, BUDGET_FULL } = getConstants();
    const budget =
      typeof budgetChars === 'number' && budgetChars > 0
        ? budgetChars
        : fullReply
          ? BUDGET_FULL
          : BUDGET_SHORT;

    const formatted = entries.map((entry) => ({
      entry,
      line: formatEntry(entry, Boolean(fullReply)),
    }));

    let dropped = 0;
    while (formatted.length - dropped > 1) {
      const candidate = assembleNote(
        formatted.slice(dropped).map((item) => item.line),
        dropped
      );
      if (candidate.length <= budget) break;
      dropped += 1;
    }

    const kept = formatted.slice(dropped);
    const lines = kept.map((item) => item.line);
    let note = assembleNote(lines, dropped);

    if (note.length > budget && lines.length === 1) {
      const overhead = assembleNote([''], dropped).length;
      const maxLineChars = Math.max(10, budget - overhead);
      if (lines[0].length > maxLineChars) {
        lines[0] = lines[0].slice(0, Math.max(1, maxLineChars - 1)).trimEnd() + '\u2026';
        note = assembleNote(lines, dropped);
      }
    }

    const from = [];
    for (const item of kept) {
      if (item.entry && item.entry.llm && !from.includes(item.entry.llm)) {
        from.push(item.entry.llm);
      }
    }
    const lastIndex = kept[kept.length - 1].entry.i;

    return {
      note,
      tokens: estimateTokens(note),
      from,
      lastIndex,
    };
  }

  SMAI.compact = {
    stripNote,
    estimateTokens,
    cleanUiNoise,
    cleanEntryText,
    buildNote,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = SMAI.compact;
})();
