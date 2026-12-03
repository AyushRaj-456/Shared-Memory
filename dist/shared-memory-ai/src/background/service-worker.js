(function () {
  const SMAI = (globalThis.SMAI = globalThis.SMAI || {});

  if (typeof importScripts === 'function') {
    importScripts(
      '../shared/constants.js',
      '../shared/compact.js',
      'storage.js',
      'log.js',
      'group.js'
    );
  }

  async function handleInstalled() {
    try {
      const { STORAGE_KEYS, SCHEMA_VERSION, DEFAULT_SETTINGS } = SMAI.constants;
      const existing = await SMAI.storage.get([STORAGE_KEYS.SETTINGS]);
      const updates = {
        [STORAGE_KEYS.SCHEMA]: SCHEMA_VERSION,
      };
      if (!existing || existing[STORAGE_KEYS.SETTINGS] === undefined) {
        updates[STORAGE_KEYS.SETTINGS] = Object.assign({}, DEFAULT_SETTINGS);
      }
      await SMAI.storage.set(updates);
    } catch (err) {
      console.error('onInstalled failed:', err && err.message ? err.message : err);
    }
  }

  async function readSettings() {
    const { STORAGE_KEYS, DEFAULT_SETTINGS } = SMAI.constants;
    const data = await SMAI.storage.get([STORAGE_KEYS.SETTINGS]);
    return Object.assign({}, DEFAULT_SETTINGS, data[STORAGE_KEYS.SETTINGS] || {});
  }

  async function updateSettings(partial) {
    const { STORAGE_KEYS, DEFAULT_SETTINGS } = SMAI.constants;
    return SMAI.storage.withLock(async () => {
      const current = await readSettings();
      const next = Object.assign({}, DEFAULT_SETTINGS, current);
      if (typeof partial.fullReply === 'boolean') next.fullReply = partial.fullReply;
      if (typeof partial.toasts === 'boolean') next.toasts = partial.toasts;
      await SMAI.storage.set({ [STORAGE_KEYS.SETTINGS]: next });
      return next;
    });
  }

  async function routeMessage(msg, sender) {
    if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') {
      return { ok: false, error: 'Invalid message' };
    }

    const tabId = sender && sender.tab && typeof sender.tab.id === 'number'
      ? sender.tab.id
      : null;

    switch (msg.type) {
      case 'GROUP_STATUS': {
        if (tabId === null) return { ok: false, error: 'Missing tab' };
        const [member, settings] = await Promise.all([
          SMAI.group.isMember(tabId),
          readSettings(),
        ]);
        return { ok: true, inGroup: member.inGroup, llm: member.llm, settings };
      }

      case 'LOG_EVENT': {
        if (tabId === null) return { ok: false, error: 'Missing tab' };
        if (msg.role !== 'user' && msg.role !== 'assistant') {
          return { ok: false, error: 'Invalid role' };
        }
        if (typeof msg.text !== 'string') {
          return { ok: false, error: 'Invalid text' };
        }
        const member = await SMAI.group.isMember(tabId);
        if (!member.inGroup) return { ok: false, error: 'Not in group' };
        const noteUsed = Boolean(msg.noteUsed);
        const cleanText =
          msg.role === 'user' ? SMAI.compact.stripNote(msg.text) : msg.text;
        if (!cleanText.trim()) {
          if (msg.role === 'user' && noteUsed) {
            await SMAI.log.commitPending(member.llm);
            return { ok: true, index: null, bookmarkAdvanced: true };
          }
          return { ok: false, error: 'Empty message' };
        }
        const result = await SMAI.log.append({
          llm: member.llm,
          role: msg.role,
          text: cleanText,
          noteUsed,
        });
        return { ok: true, index: result.index };
      }

      case 'GET_CATCHUP': {
        if (tabId === null) return { ok: false, error: 'Missing tab' };
        const member = await SMAI.group.isMember(tabId);
        if (!member.inGroup) return { ok: false, error: 'Not in group' };
        const settings = await readSettings();
        const built = await SMAI.log.getCatchup(
          member.llm,
          Boolean(settings.fullReply),
          true
        );
        if (!built) {
          return { ok: true, note: null, tokens: 0, from: [], lastIndex: 0 };
        }
        return {
          ok: true,
          note: built.note,
          tokens: built.tokens,
          from: built.from,
          lastIndex: built.lastIndex,
        };
      }

      case 'GET_STATE': {
        return SMAI.group.getState();
      }

      case 'START_GROUP': {
        if (!Array.isArray(msg.llms) || msg.llms.some((id) => typeof id !== 'string')) {
          return { ok: false, error: 'Invalid llms list' };
        }
        return SMAI.group.startGroup(msg.llms);
      }

      case 'ADD_TO_GROUP': {
        if (typeof msg.llm !== 'string' || !SMAI.constants.LLMS[msg.llm]) {
          return { ok: false, error: 'Invalid llm' };
        }
        return SMAI.group.addToGroup(msg.llm, msg.shareExisting !== false);
      }

      case 'STOP_GROUP': {
        return SMAI.group.stopGroup();
      }

      case 'CLEAR_LOG': {
        await SMAI.log.clear();
        return { ok: true };
      }

      case 'SET_SETTINGS': {
        if (!msg.settings || typeof msg.settings !== 'object') {
          return { ok: false, error: 'Invalid settings' };
        }
        const settings = await updateSettings(msg.settings);
        return { ok: true, settings };
      }

      case 'PREVIEW_CATCHUP': {
        let targetLlm = typeof msg.llm === 'string' ? msg.llm : null;
        if (!targetLlm && tabId !== null) {
          const member = await SMAI.group.isMember(tabId);
          if (!member.inGroup) return { ok: false, error: 'Not in group' };
          targetLlm = member.llm;
        }
        if (!targetLlm || !SMAI.constants.LLMS[targetLlm]) {
          return { ok: false, error: 'Invalid llm' };
        }
        const settings = await readSettings();
        const built = await SMAI.log.getCatchup(
          targetLlm,
          Boolean(settings.fullReply),
          false
        );
        if (!built) {
          return { ok: true, note: null, tokens: 0, from: [], lastIndex: 0 };
        }
        return {
          ok: true,
          note: built.note,
          tokens: built.tokens,
          from: built.from,
          lastIndex: built.lastIndex,
        };
      }

      case 'RUN_DOCTOR_ON_ACTIVE': {
        const { STRINGS } = SMAI.constants;
        const [activeTab] = await chrome.tabs.query({
          active: true,
          currentWindow: true,
        });
        if (!activeTab || typeof activeTab.id !== 'number') {
          return { ok: false, error: STRINGS.err.noActiveTab };
        }
        if (!SMAI.group.detectLlmFromUrl(activeTab.url)) {
          return { ok: false, error: STRINGS.err.unsupportedTab };
        }
        const ready = await SMAI.group.ensureContentScripts(activeTab.id);
        if (!ready) {
          return { ok: false, error: STRINGS.popup.notConnected };
        }
        const res = await chrome.tabs.sendMessage(activeTab.id, { type: 'RUN_DOCTOR' });
        if (!res || !res.ok) {
          return { ok: false, error: (res && res.error) || STRINGS.err.doctorFailed };
        }
        return { ok: true, report: res.report };
      }

      default:
        return { ok: false, error: 'Unknown message type' };
    }
  }

  function handleMessage(msg, sender, sendResponse) {
    if (!sender || sender.id !== chrome.runtime.id) {
      sendResponse({ ok: false, error: 'Unauthorized sender' });
      return false;
    }

    routeMessage(msg, sender)
      .then((res) => sendResponse(res))
      .catch((err) => {
        sendResponse({
          ok: false,
          error: err && err.message ? err.message : 'Worker error',
        });
      });

    return true;
  }

  if (typeof chrome !== 'undefined' && chrome.runtime) {
    if (chrome.runtime.onInstalled) {
      chrome.runtime.onInstalled.addListener(handleInstalled);
    }
    if (chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener(handleMessage);
    }
    if (chrome.tabs && chrome.tabs.onRemoved) {
      chrome.tabs.onRemoved.addListener((tabId) => {
        SMAI.group.handleTabRemoved(tabId).catch((err) => {
          console.error('onRemoved failed:', err && err.message ? err.message : err);
        });
      });
    }
    SMAI.log.cleanupTtl().catch((err) => {
      console.error('TTL cleanup failed:', err && err.message ? err.message : err);
    });
    console.log('Shared Memory AI ready');
  }

  SMAI.serviceWorker = { handleInstalled, routeMessage, handleMessage };
  if (typeof module !== 'undefined' && module.exports) module.exports = SMAI.serviceWorker;
})();
