(function () {
  const SMAI = (globalThis.SMAI = globalThis.SMAI || {});

  function getConstants() {
    return SMAI.constants;
  }

  function detectLlmFromUrl(url) {
    if (typeof url !== 'string' || !url) return null;
    try {
      const hostname = new URL(url).hostname;
      const { LLMS, LLM_IDS } = getConstants();
      for (const id of LLM_IDS) {
        if (LLMS[id].hosts.includes(hostname)) return id;
      }
      return null;
    } catch (_err) {
      return null;
    }
  }

  function findReusableTab(tabs, llmId, usedTabIds) {
    const matches = tabs.filter(
      (tab) =>
        tab &&
        typeof tab.id === 'number' &&
        !tab.pinned &&
        !usedTabIds.has(tab.id) &&
        detectLlmFromUrl(tab.url) === llmId
    );
    if (matches.length === 0) return null;
    return matches.find((tab) => tab.active) || matches[0];
  }

  async function pingTab(tabId) {
    try {
      const res = await chrome.tabs.sendMessage(tabId, { type: 'PING' });
      return Boolean(res && res.ok);
    } catch (_err) {
      return false;
    }
  }

  async function ensureContentScripts(tabId) {
    if (await pingTab(tabId)) return true;
    try {
      const manifest = chrome.runtime.getManifest();
      const cs = manifest && manifest.content_scripts && manifest.content_scripts[0];
      const files = cs && Array.isArray(cs.js) ? cs.js : [];
      if (files.length === 0) return false;
      await chrome.scripting.executeScript({ target: { tabId }, files });
    } catch (_err) {
      return false;
    }
    return pingTab(tabId);
  }

  async function startGroup(llms) {
    const { LLMS, STORAGE_KEYS, DEFAULT_BOOKMARKS, STRINGS } = getConstants();
    if (!Array.isArray(llms)) {
      return { ok: false, error: STRINGS.err.min2 };
    }

    const unique = [];
    for (const id of llms) {
      if (typeof id === 'string' && LLMS[id] && !unique.includes(id)) {
        unique.push(id);
      }
    }
    const selected = unique.slice(0, 3);
    if (selected.length < 2) {
      return { ok: false, error: STRINGS.err.min2 };
    }

    const currentTabs = await chrome.tabs.query({ currentWindow: true });
    let windowId = currentTabs.length > 0 ? currentTabs[0].windowId : undefined;
    if (typeof windowId !== 'number') {
      const win = await chrome.windows.getCurrent();
      windowId = win.id;
    }

    const members = {};
    const tabIds = [];
    const usedTabIds = new Set();

    for (const llmId of selected) {
      let tab = findReusableTab(currentTabs, llmId, usedTabIds);
      if (!tab) {
        tab = await chrome.tabs.create({
          url: LLMS[llmId].url,
          windowId,
          active: false,
        });
      }
      members[llmId] = tab.id;
      tabIds.push(tab.id);
      usedTabIds.add(tab.id);
    }

    const groupId = await chrome.tabs.group({
      tabIds,
      createProperties: { windowId },
    });
    await chrome.tabGroups.update(groupId, {
      title: STRINGS.group.title,
      color: STRINGS.group.color,
    });
    await chrome.tabs.update(members[selected[0]], { active: true });

    const state = {
      active: true,
      groupId,
      windowId,
      members,
      startedAt: Date.now(),
    };

    await SMAI.storage.withLock(() =>
      SMAI.storage.set({
        [STORAGE_KEYS.STATE]: state,
        [STORAGE_KEYS.LOG]: [],
        [STORAGE_KEYS.META]: { nextIndex: 1 },
        [STORAGE_KEYS.BOOKMARKS]: Object.assign({}, DEFAULT_BOOKMARKS),
        [STORAGE_KEYS.PENDING]: {},
      })
    );

    await Promise.all(tabIds.map((id) => ensureContentScripts(id)));
    return { ok: true };
  }

  function computeInitialBookmark(meta, shareExisting) {
    if (shareExisting) return 0;
    const nextIndex = meta && typeof meta.nextIndex === 'number' ? meta.nextIndex : 1;
    return Math.max(0, nextIndex - 1);
  }

  async function addToGroup(llmId, shareExisting) {
    const { LLMS, STORAGE_KEYS, DEFAULT_BOOKMARKS, STRINGS } = getConstants();
    if (typeof llmId !== 'string' || !LLMS[llmId]) {
      return { ok: false, error: 'Invalid llm' };
    }

    const initial = await SMAI.storage.get([STORAGE_KEYS.STATE]);
    const currentState = initial[STORAGE_KEYS.STATE];
    if (!currentState || !currentState.active || !currentState.members) {
      return { ok: false, error: STRINGS.err.noActiveGroup };
    }
    if (currentState.members[llmId]) {
      return { ok: false, error: STRINGS.err.alreadyInGroup };
    }
    if (Object.keys(currentState.members).length >= 3) {
      return { ok: false, error: STRINGS.err.groupFull };
    }

    const windowTabs = await chrome.tabs.query({ windowId: currentState.windowId });
    const usedTabIds = new Set(Object.values(currentState.members));
    let tab = findReusableTab(windowTabs, llmId, usedTabIds);
    if (!tab) {
      tab = await chrome.tabs.create({
        url: LLMS[llmId].url,
        windowId: currentState.windowId,
        active: false,
      });
    }

    try {
      await chrome.tabs.group({
        tabIds: [tab.id],
        groupId: currentState.groupId,
      });
    } catch (_err) {
      return { ok: false, error: STRINGS.err.groupMissing };
    }

    const lockedResult = await SMAI.storage.withLock(async () => {
      const storeData = await SMAI.storage.get([
        STORAGE_KEYS.STATE,
        STORAGE_KEYS.META,
        STORAGE_KEYS.BOOKMARKS,
        STORAGE_KEYS.PENDING,
      ]);
      const state = storeData[STORAGE_KEYS.STATE];
      if (!state || !state.active || !state.members) {
        return { ok: false, error: STRINGS.err.noActiveGroup };
      }
      if (state.members[llmId]) {
        return { ok: false, error: STRINGS.err.alreadyInGroup };
      }
      if (Object.keys(state.members).length >= 3) {
        return { ok: false, error: STRINGS.err.groupFull };
      }

      state.members[llmId] = tab.id;
      const bookmarks = Object.assign(
        {},
        DEFAULT_BOOKMARKS,
        storeData[STORAGE_KEYS.BOOKMARKS] || {}
      );
      bookmarks[llmId] = computeInitialBookmark(
        storeData[STORAGE_KEYS.META],
        Boolean(shareExisting)
      );
      const pending = Object.assign({}, storeData[STORAGE_KEYS.PENDING] || {});
      delete pending[llmId];

      await SMAI.storage.set({
        [STORAGE_KEYS.STATE]: state,
        [STORAGE_KEYS.BOOKMARKS]: bookmarks,
        [STORAGE_KEYS.PENDING]: pending,
      });
      return { ok: true };
    });

    if (!lockedResult.ok) return lockedResult;

    await ensureContentScripts(tab.id);
    await chrome.tabs.update(tab.id, { active: true });
    return { ok: true };
  }

  async function stopGroup() {
    const { STORAGE_KEYS } = getConstants();
    await SMAI.storage.withLock(() =>
      SMAI.storage.remove([
        STORAGE_KEYS.STATE,
        STORAGE_KEYS.LOG,
        STORAGE_KEYS.META,
        STORAGE_KEYS.BOOKMARKS,
        STORAGE_KEYS.PENDING,
      ])
    );
    return { ok: true };
  }

  async function isMember(tabId) {
    if (typeof tabId !== 'number') return { inGroup: false, llm: null };
    const { STORAGE_KEYS } = getConstants();
    const data = await SMAI.storage.get([STORAGE_KEYS.STATE]);
    const state = data[STORAGE_KEYS.STATE];
    if (!state || !state.active || !state.members) {
      return { inGroup: false, llm: null };
    }

    let matchedLlm = null;
    for (const [llm, id] of Object.entries(state.members)) {
      if (id === tabId) {
        matchedLlm = llm;
        break;
      }
    }
    if (!matchedLlm) return { inGroup: false, llm: null };

    try {
      const tab = await chrome.tabs.get(tabId);
      if (!tab || tab.groupId !== state.groupId) {
        return { inGroup: false, llm: null };
      }
      return { inGroup: true, llm: matchedLlm };
    } catch (_err) {
      return { inGroup: false, llm: null };
    }
  }

  function handleTabRemoved(tabId) {
    const { STORAGE_KEYS } = getConstants();
    return SMAI.storage.withLock(async () => {
      const data = await SMAI.storage.get([STORAGE_KEYS.STATE]);
      const state = data[STORAGE_KEYS.STATE];
      if (!state || !state.active || !state.members) return;

      let removedLlm = null;
      for (const [llm, id] of Object.entries(state.members)) {
        if (id === tabId) {
          removedLlm = llm;
          break;
        }
      }
      if (!removedLlm) return;

      delete state.members[removedLlm];
      if (Object.keys(state.members).length < 2) {
        await SMAI.storage.remove([
          STORAGE_KEYS.STATE,
          STORAGE_KEYS.LOG,
          STORAGE_KEYS.META,
          STORAGE_KEYS.BOOKMARKS,
          STORAGE_KEYS.PENDING,
        ]);
      } else {
        await SMAI.storage.set({ [STORAGE_KEYS.STATE]: state });
      }
    });
  }

  async function getState() {
    const { STORAGE_KEYS, DEFAULT_SETTINGS } = getConstants();
    const data = await SMAI.storage.get([STORAGE_KEYS.STATE, STORAGE_KEYS.SETTINGS]);
    const state = data[STORAGE_KEYS.STATE];
    const settings = Object.assign({}, DEFAULT_SETTINGS, data[STORAGE_KEYS.SETTINGS] || {});

    let currentTabLlm = null;
    try {
      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
      currentTabLlm = activeTab ? detectLlmFromUrl(activeTab.url) : null;
    } catch (_err) {
      currentTabLlm = null;
    }

    if (!state || !state.active || !state.members) {
      return {
        ok: true,
        active: false,
        members: [],
        count: 0,
        settings,
        currentTabLlm,
      };
    }

    const entries = Object.entries(state.members);
    const members = await Promise.all(
      entries.map(async ([llm, tabId]) => {
        const check = await isMember(tabId);
        const connected = check.inGroup ? await pingTab(tabId) : false;
        return { llm, tabId, connected };
      })
    );
    const count = await SMAI.log.getCount();

    return {
      ok: true,
      active: true,
      members,
      count,
      settings,
      currentTabLlm,
    };
  }

  SMAI.group = {
    detectLlmFromUrl,
    findReusableTab,
    pingTab,
    ensureContentScripts,
    computeInitialBookmark,
    startGroup,
    addToGroup,
    stopGroup,
    isMember,
    handleTabRemoved,
    getState,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = SMAI.group;
})();
