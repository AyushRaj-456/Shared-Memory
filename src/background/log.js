(function () {
  const SMAI = (globalThis.SMAI = globalThis.SMAI || {});

  function getConstants() {
    return SMAI.constants;
  }

  function truncateEntry(text, maxChars) {
    const limit =
      typeof maxChars === 'number' ? maxChars : getConstants().MAX_ENTRY_CHARS;
    const str = typeof text === 'string' ? text : String(text == null ? '' : text);
    if (str.length <= limit) return str;
    return str.slice(0, limit);
  }

  function applyTtl(entries, now, ttlMs) {
    const list = Array.isArray(entries) ? entries : [];
    const currentNow = typeof now === 'number' ? now : Date.now();
    const maxAge = typeof ttlMs === 'number' ? ttlMs : getConstants().LOG_TTL_MS;
    return list.filter(
      (entry) => entry && typeof entry.ts === 'number' && currentNow - entry.ts <= maxAge
    );
  }

  function trimToMax(entries, maxEntries) {
    const list = Array.isArray(entries) ? entries : [];
    const cap =
      typeof maxEntries === 'number' ? maxEntries : getConstants().MAX_LOG_ENTRIES;
    if (list.length <= cap) return list.slice();
    return list.slice(list.length - cap);
  }

  function advanceBookmark(bookmarks, pending, llm, noteUsed) {
    const { DEFAULT_BOOKMARKS } = getConstants();
    const nextBookmarks = Object.assign({}, DEFAULT_BOOKMARKS, bookmarks || {});
    const nextPending = Object.assign({}, pending || {});
    if (noteUsed && typeof nextPending[llm] === 'number') {
      if (nextPending[llm] > (nextBookmarks[llm] || 0)) {
        nextBookmarks[llm] = nextPending[llm];
      }
      delete nextPending[llm];
    }
    return { bookmarks: nextBookmarks, pending: nextPending };
  }

  function appendEntry(store, entry, now) {
    const { DEFAULT_BOOKMARKS } = getConstants();
    const currentNow = typeof now === 'number' ? now : Date.now();
    const safeStore = store || {};
    const prevMeta = safeStore.meta || {};
    const nextIndex =
      typeof prevMeta.nextIndex === 'number' && prevMeta.nextIndex >= 1
        ? prevMeta.nextIndex
        : 1;

    const freshLog = applyTtl(safeStore.log, currentNow);
    const newEntry = {
      i: nextIndex,
      llm: entry.llm,
      role: entry.role,
      text: truncateEntry(entry.text),
      ts: typeof entry.ts === 'number' ? entry.ts : currentNow,
    };
    const log = trimToMax(freshLog.concat([newEntry]));
    const meta = { nextIndex: nextIndex + 1 };

    let bookmarks = Object.assign({}, DEFAULT_BOOKMARKS, safeStore.bookmarks || {});
    let pending = Object.assign({}, safeStore.pending || {});
    if (entry.role === 'user') {
      const updated = advanceBookmark(bookmarks, pending, entry.llm, Boolean(entry.noteUsed));
      bookmarks = updated.bookmarks;
      pending = updated.pending;
    }

    return { log, meta, bookmarks, pending, index: nextIndex };
  }

  function getUnseen(entries, targetLlm, bookmark) {
    const list = Array.isArray(entries) ? entries : [];
    const seenUpTo = typeof bookmark === 'number' ? bookmark : 0;
    return list.filter(
      (entry) => entry && entry.llm !== targetLlm && entry.i > seenUpTo
    );
  }

  async function loadStore() {
    const { STORAGE_KEYS, DEFAULT_BOOKMARKS } = getConstants();
    const data = await SMAI.storage.get([
      STORAGE_KEYS.LOG,
      STORAGE_KEYS.META,
      STORAGE_KEYS.BOOKMARKS,
      STORAGE_KEYS.PENDING,
    ]);
    return {
      log: Array.isArray(data[STORAGE_KEYS.LOG]) ? data[STORAGE_KEYS.LOG] : [],
      meta:
        data[STORAGE_KEYS.META] && typeof data[STORAGE_KEYS.META].nextIndex === 'number'
          ? data[STORAGE_KEYS.META]
          : { nextIndex: 1 },
      bookmarks: Object.assign({}, DEFAULT_BOOKMARKS, data[STORAGE_KEYS.BOOKMARKS] || {}),
      pending: Object.assign({}, data[STORAGE_KEYS.PENDING] || {}),
    };
  }

  function isQuotaError(err) {
    const msg = err && err.message ? String(err.message) : '';
    const name = err && err.name ? String(err.name) : '';
    return /quota/i.test(msg) || /quota/i.test(name);
  }

  function dropOldestHalf(entries) {
    const list = Array.isArray(entries) ? entries : [];
    if (list.length <= 1) return list.slice();
    const dropCount = Math.floor(list.length / 2);
    return list.slice(dropCount);
  }

  function append(entry) {
    const { STORAGE_KEYS } = getConstants();
    return SMAI.storage.withLock(async () => {
      const store = await loadStore();
      const next = appendEntry(store, entry, Date.now());
      const payload = {
        [STORAGE_KEYS.LOG]: next.log,
        [STORAGE_KEYS.META]: next.meta,
        [STORAGE_KEYS.BOOKMARKS]: next.bookmarks,
        [STORAGE_KEYS.PENDING]: next.pending,
      };
      try {
        await SMAI.storage.set(payload);
      } catch (err) {
        if (!isQuotaError(err) || next.log.length <= 1) throw err;
        payload[STORAGE_KEYS.LOG] = dropOldestHalf(next.log);
        await SMAI.storage.set(payload);
      }
      return { index: next.index };
    });
  }

  function commitPending(llm) {
    const { STORAGE_KEYS } = getConstants();
    return SMAI.storage.withLock(async () => {
      const store = await loadStore();
      const updated = advanceBookmark(store.bookmarks, store.pending, llm, true);
      await SMAI.storage.set({
        [STORAGE_KEYS.BOOKMARKS]: updated.bookmarks,
        [STORAGE_KEYS.PENDING]: updated.pending,
      });
      return updated.bookmarks[llm];
    });
  }

  function clear() {
    const { STORAGE_KEYS, DEFAULT_BOOKMARKS } = getConstants();
    return SMAI.storage.withLock(() =>
      SMAI.storage.set({
        [STORAGE_KEYS.LOG]: [],
        [STORAGE_KEYS.META]: { nextIndex: 1 },
        [STORAGE_KEYS.BOOKMARKS]: Object.assign({}, DEFAULT_BOOKMARKS),
        [STORAGE_KEYS.PENDING]: {},
      })
    );
  }

  function cleanupTtl() {
    const { STORAGE_KEYS } = getConstants();
    return SMAI.storage.withLock(async () => {
      const data = await SMAI.storage.get([STORAGE_KEYS.LOG]);
      const current = Array.isArray(data[STORAGE_KEYS.LOG]) ? data[STORAGE_KEYS.LOG] : [];
      const filtered = applyTtl(current, Date.now());
      if (filtered.length !== current.length) {
        await SMAI.storage.set({ [STORAGE_KEYS.LOG]: filtered });
      }
      return filtered.length;
    });
  }

  async function getCount() {
    const { STORAGE_KEYS } = getConstants();
    const data = await SMAI.storage.get([STORAGE_KEYS.LOG]);
    const current = Array.isArray(data[STORAGE_KEYS.LOG]) ? data[STORAGE_KEYS.LOG] : [];
    return applyTtl(current, Date.now()).length;
  }

  function buildCatchupFromStore(store, targetLlm, fullReply) {
    const { BUDGET_SHORT, BUDGET_FULL } = getConstants();
    const freshLog = applyTtl(store.log, Date.now());
    const bookmark =
      store.bookmarks && typeof store.bookmarks[targetLlm] === 'number'
        ? store.bookmarks[targetLlm]
        : 0;
    const unseen = getUnseen(freshLog, targetLlm, bookmark);
    const budgetChars = fullReply ? BUDGET_FULL : BUDGET_SHORT;
    return SMAI.compact.buildNote({
      entries: unseen,
      targetLlm,
      fullReply: Boolean(fullReply),
      budgetChars,
    });
  }

  function getCatchup(targetLlm, fullReply, recordPending) {
    const { STORAGE_KEYS } = getConstants();
    if (!recordPending) {
      return loadStore().then((store) =>
        buildCatchupFromStore(store, targetLlm, fullReply)
      );
    }
    return SMAI.storage.withLock(async () => {
      const store = await loadStore();
      const built = buildCatchupFromStore(store, targetLlm, fullReply);
      if (!built) return null;
      const pending = Object.assign({}, store.pending || {});
      pending[targetLlm] = built.lastIndex;
      await SMAI.storage.set({ [STORAGE_KEYS.PENDING]: pending });
      return built;
    });
  }

  SMAI.log = {
    truncateEntry,
    applyTtl,
    trimToMax,
    advanceBookmark,
    appendEntry,
    getUnseen,
    isQuotaError,
    dropOldestHalf,
    loadStore,
    append,
    commitPending,
    clear,
    cleanupTtl,
    getCount,
    getCatchup,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = SMAI.log;
})();
