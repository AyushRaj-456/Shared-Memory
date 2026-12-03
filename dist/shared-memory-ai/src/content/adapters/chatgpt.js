(function () {
  const SMAI = (globalThis.SMAI = globalThis.SMAI || {});

  const SELECTORS = {
    input: [
      '[data-composer-input] [contenteditable="true"][role="textbox"]',
      '[contenteditable="true"][data-composer-markdown]',
      'div[contenteditable="true"].ProseMirror',
      '#prompt-textarea',
    ],
    user: [
      '[data-user-message-bubble="true"]',
      '[data-user-message-has-prompt="true"]',
      '[data-message-author-role="user"]',
    ],
    assistant: [
      '[data-dil-response]',
      '[data-dil-message-id]',
      '[data-message-author-role="assistant"]',
    ],
    generating: ['button[data-testid="stop-button"]'],
    sendButton: ['button[data-testid="send-button"]'],
    root: ['main'],
  };

  function firstMatch(selectors) {
    if (!Array.isArray(selectors) || typeof document === 'undefined') return null;
    for (const selector of selectors) {
      try {
        const el = document.querySelector(selector);
        if (el) return el;
      } catch (_err) {
        // Ignore invalid selector
      }
    }
    return null;
  }

  function lastMatch(selectors) {
    if (!Array.isArray(selectors) || typeof document === 'undefined') return null;
    for (const selector of selectors) {
      try {
        const list = document.querySelectorAll(selector);
        if (list && list.length > 0) return list[list.length - 1];
      } catch (_err) {
        // Ignore invalid selector
      }
    }
    return null;
  }

  function cleanText(raw) {
    if (typeof raw !== 'string') return '';
    const noiseList = (SMAI.constants && SMAI.constants.UI_NOISE) || [];
    const noise = new Set(noiseList.map((item) => String(item).toLowerCase()));
    const stripped = raw
      .replace(/[\uE000-\uF8FF\u200B]|[\uDB80-\uDBFF][\uDC00-\uDFFF]/g, '')
      .replace(/\r\n?/g, '\n');
    const iconLine = /^[\^v\u2039\u203A\u2303\u2304\u25B2\u25BC\u25B4\u25BE\u2191\u2193]+$/;
    const kept = stripped.split('\n').filter((line) => {
      const trimmed = line.trim();
      if (!trimmed) return true;
      return !noise.has(trimmed.toLowerCase()) && !iconLine.test(trimmed);
    });
    return kept.join('\n').trim();
  }

  function getInput() {
    try {
      return firstMatch(SELECTORS.input);
    } catch (_err) {
      return null;
    }
  }

  function readInput() {
    try {
      const el = getInput();
      if (!el) return '';
      if (typeof el.value === 'string') return el.value;
      const text = (el.innerText || el.textContent || '').replace(/\u200B/g, '');
      return text.trim() === '' ? '' : text;
    } catch (_err) {
      return '';
    }
  }

  function getRoot() {
    try {
      return firstMatch(SELECTORS.root) || (typeof document !== 'undefined' ? document.body : null);
    } catch (_err) {
      return null;
    }
  }

  function getLastUserText() {
    try {
      const el = lastMatch(SELECTORS.user);
      if (!el) return null;
      const cleaned = cleanText(el.innerText || el.textContent || '');
      return cleaned || null;
    } catch (_err) {
      return null;
    }
  }

  function getLastAssistantText() {
    try {
      const el = lastMatch(SELECTORS.assistant);
      if (!el) return null;
      const cleaned = cleanText(el.innerText || el.textContent || '');
      return cleaned || null;
    } catch (_err) {
      return null;
    }
  }

  function isGenerating() {
    try {
      return Boolean(firstMatch(SELECTORS.generating));
    } catch (_err) {
      return false;
    }
  }

  function isSendButton(el) {
    try {
      if (!el || typeof el.matches !== 'function') return false;
      return SELECTORS.sendButton.some((sel) => {
        try {
          return el.matches(sel);
        } catch (_err) {
          return false;
        }
      });
    } catch (_err) {
      return false;
    }
  }

  SMAI.adapters = SMAI.adapters || {};
  SMAI.adapters.chatgpt = {
    id: 'chatgpt',
    name: 'ChatGPT',
    selectors: SELECTORS,
    firstMatch,
    lastMatch,
    cleanText,
    getInput,
    readInput,
    getRoot,
    getLastUserText,
    getLastAssistantText,
    isGenerating,
    isSendButton,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = SMAI.adapters.chatgpt;
})();
