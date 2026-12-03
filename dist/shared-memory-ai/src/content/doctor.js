(function () {
  const SMAI = (globalThis.SMAI = globalThis.SMAI || {});

  function findFirstWithSelector(selectors) {
    if (!Array.isArray(selectors) || typeof document === 'undefined') {
      return { el: null, selector: null };
    }
    for (const selector of selectors) {
      try {
        const el = document.querySelector(selector);
        if (el) return { el, selector };
      } catch (_err) {
        // Ignore invalid selector
      }
    }
    return { el: null, selector: null };
  }

  function findLastWithSelector(selectors) {
    if (!Array.isArray(selectors) || typeof document === 'undefined') {
      return { el: null, selector: null };
    }
    for (const selector of selectors) {
      try {
        const list = document.querySelectorAll(selector);
        if (list && list.length > 0) {
          return { el: list[list.length - 1], selector };
        }
      } catch (_err) {
        // Ignore invalid selector
      }
    }
    return { el: null, selector: null };
  }

  function extractSample(el, adapter) {
    if (!el) return '';
    const raw = el.innerText || el.textContent || '';
    const cleaned =
      adapter && typeof adapter.cleanText === 'function'
        ? adapter.cleanText(raw)
        : raw.trim();
    return cleaned.slice(0, 60);
  }

  function runDoctor(adapter) {
    const selectors = (adapter && adapter.selectors) || {};
    const inputMatch = findFirstWithSelector(selectors.input);
    const rootMatch = findFirstWithSelector(selectors.root);
    const userMatch = findLastWithSelector(selectors.user);
    const assistantMatch = findLastWithSelector(selectors.assistant);
    const generatingMatch = findFirstWithSelector(selectors.generating);
    const sendButtonMatch = findFirstWithSelector(selectors.sendButton);

    const userSample = extractSample(userMatch.el, adapter);
    const assistantSample = extractSample(assistantMatch.el, adapter);

    return {
      llm: adapter ? adapter.id : null,
      url: typeof location !== 'undefined' ? location.href : '',
      time: new Date().toISOString(),
      checks: {
        input: {
          ok: Boolean(inputMatch.el),
          selector: inputMatch.selector,
        },
        root: {
          ok: Boolean(rootMatch.el),
          selector: rootMatch.selector,
        },
        lastUser: {
          ok: Boolean(userMatch.el && userSample.length > 0),
          selector: userMatch.selector,
          sample: userSample,
        },
        lastAssistant: {
          ok: Boolean(assistantMatch.el && assistantSample.length > 0),
          selector: assistantMatch.selector,
          sample: assistantSample,
        },
        generating: {
          ok: generatingMatch.el ? true : 'n/a',
          selector: generatingMatch.selector,
        },
        sendButton: {
          ok: sendButtonMatch.el ? true : 'n/a',
          selector: sendButtonMatch.selector,
        },
      },
    };
  }

  SMAI.doctor = { runDoctor };
  if (typeof module !== 'undefined' && module.exports) module.exports = SMAI.doctor;
})();
