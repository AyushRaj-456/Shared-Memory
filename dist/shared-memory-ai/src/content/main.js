(function () {
  if (globalThis.__SMAI_LOADED__) return;
  globalThis.__SMAI_LOADED__ = true;

  const SMAI = (globalThis.SMAI = globalThis.SMAI || {});

  const CATCHUP_DEBOUNCE_MS = 400;
  const CATCHUP_COOLDOWN_MS = 3000;

  let invalidated = false;
  let inGroupState = false;
  let currentSettings = null;
  let syncInFlight = false;
  let catchupTimer = null;
  let catchupInFlight = false;
  let lastCatchupAt = 0;
  let dismissedLastIndex = 0;
  let activePromptLastIndex = 0;

  function pickAdapter(hostname) {
    const host =
      hostname || (typeof location !== 'undefined' ? location.hostname : '');
    const constants = SMAI.constants || {};
    const adapters = SMAI.adapters || {};
    const { LLMS, LLM_IDS } = constants;
    if (!LLMS || !Array.isArray(LLM_IDS)) return null;
    for (const id of LLM_IDS) {
      if (LLMS[id] && Array.isArray(LLMS[id].hosts) && LLMS[id].hosts.includes(host)) {
        return adapters[id] || null;
      }
    }
    return null;
  }

  function hidePrompt() {
    activePromptLastIndex = 0;
    if (SMAI.toast && typeof SMAI.toast.hideFillPrompt === 'function') {
      SMAI.toast.hideFillPrompt();
    }
  }

  function stopAll() {
    invalidated = true;
    inGroupState = false;
    dismissedLastIndex = 0;
    if (catchupTimer !== null) {
      clearTimeout(catchupTimer);
      catchupTimer = null;
    }
    if (SMAI.capture && typeof SMAI.capture.stop === 'function') {
      SMAI.capture.stop();
    }
    if (SMAI.toast && typeof SMAI.toast.clearActiveToast === 'function') {
      SMAI.toast.clearActiveToast();
    }
    hidePrompt();
  }

  async function safeSendMessage(msg) {
    if (invalidated) return null;
    try {
      return await chrome.runtime.sendMessage(msg);
    } catch (err) {
      const text = err && err.message ? err.message : '';
      if (text.includes('Extension context invalidated')) {
        stopAll();
      }
      return null;
    }
  }

  function formatSavedToast(text, llmName) {
    const { STRINGS } = SMAI.constants;
    const stripped =
      SMAI.compact && typeof SMAI.compact.stripNote === 'function'
        ? SMAI.compact.stripNote(text)
        : text;
    const preview =
      SMAI.capture && typeof SMAI.capture.firstSixWords === 'function'
        ? SMAI.capture.firstSixWords(stripped)
        : stripped;
    return STRINGS.toast.saved
      .replace('{preview}', preview)
      .replace('{llm}', llmName);
  }

  function formatRepliedToast(llmName) {
    return SMAI.constants.STRINGS.toast.replied.replace('{llm}', llmName);
  }

  function formatCatchupToast(fromIds, tokens) {
    const { LLMS, STRINGS } = SMAI.constants;
    const names = (Array.isArray(fromIds) ? fromIds : [])
      .map((id) => (LLMS[id] && LLMS[id].name ? LLMS[id].name : id))
      .join(', ');
    return STRINGS.toast.catchup
      .replace('{llms}', names)
      .replace('{tokens}', String(tokens));
  }

  function showToastIfEnabled(message) {
    const enabled = !currentSettings || currentSettings.toasts !== false;
    if (!enabled) return;
    if (SMAI.toast && typeof SMAI.toast.showToast === 'function') {
      SMAI.toast.showToast(message, currentSettings);
    }
  }

  function normalizeForCompare(text) {
    return typeof text === 'string' ? text.replace(/\s+/g, ' ').trim() : '';
  }

  function canInsertIntoBox(boxText) {
    const trimmed = typeof boxText === 'string' ? boxText.trim() : '';
    if (trimmed === '') return true;
    const { MARKER_START, MARKER_END } = SMAI.constants;
    if (
      trimmed.includes(MARKER_START) &&
      trimmed.includes(MARKER_END) &&
      SMAI.compact &&
      typeof SMAI.compact.stripNote === 'function'
    ) {
      return SMAI.compact.stripNote(trimmed) === '';
    }
    return false;
  }

  async function fillCatchupNow(adapter) {
    hidePrompt();
    const res = await safeSendMessage({ type: 'GET_CATCHUP' });
    if (!res || !res.ok || !res.note) return;

    const boxNow = adapter.readInput();
    if (normalizeForCompare(boxNow) === normalizeForCompare(res.note)) return;

    const textToInsert = canInsertIntoBox(boxNow) ? res.note : res.note + boxNow;
    const input = adapter.getInput();
    const inserted =
      input &&
      SMAI.inject &&
      SMAI.inject.insertText(input, textToInsert, () => adapter.readInput());

    if (inserted) {
      showToastIfEnabled(formatCatchupToast(res.from, res.tokens));
    } else {
      showToastIfEnabled(SMAI.constants.STRINGS.toast.insertFailed);
    }
  }

  async function tryCatchup(adapter) {
    if (invalidated || !inGroupState || catchupInFlight) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;

    const now = Date.now();
    if (now - lastCatchupAt < CATCHUP_COOLDOWN_MS) return;

    catchupInFlight = true;
    lastCatchupAt = now;
    try {
      const res = await safeSendMessage({ type: 'PREVIEW_CATCHUP' });
      if (!res || !res.ok || !res.note || !res.lastIndex) {
        hidePrompt();
        return;
      }

      if (res.lastIndex <= dismissedLastIndex) return;

      const boxNow = adapter.readInput();
      if (normalizeForCompare(boxNow) === normalizeForCompare(res.note)) {
        hidePrompt();
        return;
      }

      if (activePromptLastIndex === res.lastIndex) return;
      activePromptLastIndex = res.lastIndex;

      const { STRINGS } = SMAI.constants;
      if (SMAI.toast && typeof SMAI.toast.showFillPrompt === 'function') {
        SMAI.toast.showFillPrompt({
          text: STRINGS.toast.fillPrompt.replace('{tokens}', String(res.tokens)),
          yesLabel: STRINGS.toast.fillYes,
          noLabel: STRINGS.toast.fillNo,
          onYes: () => {
            fillCatchupNow(adapter).catch(() => {});
          },
          onNo: () => {
            dismissedLastIndex = res.lastIndex;
            hidePrompt();
          },
        });
      }
    } finally {
      catchupInFlight = false;
    }
  }

  function scheduleCatchup(adapter) {
    if (invalidated || !inGroupState || !adapter) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    if (catchupTimer !== null) {
      clearTimeout(catchupTimer);
    }
    catchupTimer = setTimeout(() => {
      try {
        catchupTimer = null;
        tryCatchup(adapter);
      } catch (_err) {
        // Keep timer callback safe
      }
    }, CATCHUP_DEBOUNCE_MS);
  }

  async function handleUserSend(adapter, payload) {
    try {
      const res = await safeSendMessage({
        type: 'LOG_EVENT',
        role: 'user',
        text: payload.text,
        noteUsed: Boolean(payload.noteUsed),
      });
      if (!res || !res.ok) {
        if (res && res.error === 'Not in group' && SMAI.capture) {
          inGroupState = false;
          SMAI.capture.stop();
          hidePrompt();
        }
        return;
      }
      if (payload.noteUsed) {
        dismissedLastIndex = 0;
        hidePrompt();
      }
      if (typeof res.index === 'number') {
        showToastIfEnabled(formatSavedToast(payload.text, adapter.name));
      }
    } catch (_err) {
      // Keep send handler safe
    }
  }

  async function handleAssistantReply(adapter, text) {
    try {
      const res = await safeSendMessage({
        type: 'LOG_EVENT',
        role: 'assistant',
        text,
        noteUsed: false,
      });
      if (!res || !res.ok) {
        if (res && res.error === 'Not in group' && SMAI.capture) {
          inGroupState = false;
          SMAI.capture.stop();
        }
        return;
      }
      showToastIfEnabled(formatRepliedToast(adapter.name));
    } catch (_err) {
      // Keep reply handler safe
    }
  }

  async function syncGroupStatus(triggerCatchup) {
    if (invalidated || syncInFlight) return;
    const adapter = pickAdapter();
    if (!adapter) return;

    syncInFlight = true;
    try {
      const res = await safeSendMessage({ type: 'GROUP_STATUS' });
      if (!res || !res.ok) return;

      inGroupState = Boolean(res.inGroup);
      currentSettings =
        res.settings || Object.assign({}, SMAI.constants.DEFAULT_SETTINGS);
      if (SMAI.toast && typeof SMAI.toast.setEnabled === 'function') {
        SMAI.toast.setEnabled(currentSettings.toasts !== false);
      }

      if (inGroupState) {
        if (SMAI.capture && !SMAI.capture.isActive()) {
          SMAI.capture.start({
            adapter,
            onUserSend: (payload) => {
              handleUserSend(adapter, payload);
            },
            onAssistantReply: (text) => {
              handleAssistantReply(adapter, text);
            },
          });
        }
        if (triggerCatchup) {
          scheduleCatchup(adapter);
        }
      } else {
        if (SMAI.capture && SMAI.capture.isActive()) {
          SMAI.capture.stop();
        }
        dismissedLastIndex = 0;
        hidePrompt();
      }
    } finally {
      syncInFlight = false;
    }
  }

  function handleMessage(msg, sender, sendResponse) {
    try {
      if (!sender || sender.id !== chrome.runtime.id) {
        sendResponse({ ok: false, error: 'Unauthorized sender' });
        return false;
      }
      if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') {
        sendResponse({ ok: false, error: 'Invalid message' });
        return false;
      }

      const adapter = pickAdapter();

      if (msg.type === 'PING') {
        sendResponse({ ok: true, llm: adapter ? adapter.id : null });
        syncGroupStatus(true);
        return false;
      }

      if (msg.type === 'RUN_DOCTOR') {
        if (!adapter) {
          sendResponse({ ok: false, error: 'Unsupported site' });
          return false;
        }
        const report = SMAI.doctor.runDoctor(adapter);
        sendResponse({ ok: true, report });
        return false;
      }

      sendResponse({ ok: false, error: 'Unknown message type' });
      return false;
    } catch (err) {
      try {
        sendResponse({
          ok: false,
          error: err && err.message ? err.message : 'Content error',
        });
      } catch (_replyErr) {
        // Ignore closed message channel
      }
      return false;
    }
  }

  if (
    typeof chrome !== 'undefined' &&
    chrome.runtime &&
    chrome.runtime.onMessage
  ) {
    chrome.runtime.onMessage.addListener(handleMessage);
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      try {
        if (document.visibilityState === 'visible') {
          syncGroupStatus(true);
        }
      } catch (_err) {
        // Keep listener safe
      }
    });
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('focus', () => {
      try {
        syncGroupStatus(true);
      } catch (_err) {
        // Keep listener safe
      }
    });
  }

  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id) {
    syncGroupStatus(true).catch(() => {});
  }

  SMAI.main = {
    pickAdapter,
    handleMessage,
    syncGroupStatus,
    canInsertIntoBox,
    stopAll,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = SMAI.main;
})();
