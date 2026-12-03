(function () {
  const SMAI = (globalThis.SMAI = globalThis.SMAI || {});

  const test = require('node:test');
  const assert = require('node:assert/strict');

  const constants = require('../src/shared/constants.js');
  const log = require('../src/background/log.js');

  function makeStore(overrides) {
    return Object.assign(
      {
        log: [],
        meta: { nextIndex: 1 },
        bookmarks: Object.assign({}, constants.DEFAULT_BOOKMARKS),
        pending: {},
      },
      overrides || {}
    );
  }

  test('appendEntry starts index at 1 and increments', () => {
    const now = 1_700_000_000_000;
    let store = makeStore();
    store = log.appendEntry(store, { llm: 'claude', role: 'user', text: 'hi' }, now);
    assert.equal(store.index, 1);
    assert.equal(store.log[0].i, 1);
    assert.equal(store.meta.nextIndex, 2);

    store = log.appendEntry(store, { llm: 'claude', role: 'assistant', text: 'hello' }, now + 10);
    assert.equal(store.index, 2);
    assert.equal(store.log[1].i, 2);
    assert.equal(store.meta.nextIndex, 3);
  });

  test('appendEntry caps log at MAX_LOG_ENTRIES (100)', () => {
    const now = 1_700_000_000_000;
    let store = makeStore();
    for (let k = 0; k < 105; k += 1) {
      store = log.appendEntry(
        store,
        { llm: 'chatgpt', role: 'user', text: `msg ${k}` },
        now + k
      );
    }
    assert.equal(store.log.length, constants.MAX_LOG_ENTRIES);
    assert.equal(store.log[0].i, 6);
    assert.equal(store.log[store.log.length - 1].i, 105);
  });

  test('applyTtl and appendEntry drop entries older than LOG_TTL_MS', () => {
    const now = 1_700_000_000_000;
    const staleTs = now - constants.LOG_TTL_MS - 1;
    const freshTs = now - constants.LOG_TTL_MS;

    const filtered = log.applyTtl(
      [
        { i: 1, llm: 'claude', role: 'user', text: 'old', ts: staleTs },
        { i: 2, llm: 'claude', role: 'user', text: 'edge', ts: freshTs },
      ],
      now
    );
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0].i, 2);

    const store = makeStore({
      log: [{ i: 1, llm: 'claude', role: 'user', text: 'expired', ts: staleTs }],
      meta: { nextIndex: 2 },
    });
    const next = log.appendEntry(store, { llm: 'gemini', role: 'user', text: 'new' }, now);
    assert.equal(next.log.length, 1);
    assert.equal(next.log[0].text, 'new');
    assert.equal(next.log[0].i, 2);
  });

  test('truncateEntry caps text at MAX_ENTRY_CHARS (30000)', () => {
    const oversized = 'a'.repeat(constants.MAX_ENTRY_CHARS + 500);
    const truncated = log.truncateEntry(oversized);
    assert.equal(truncated.length, constants.MAX_ENTRY_CHARS);

    const store = log.appendEntry(
      makeStore(),
      { llm: 'claude', role: 'assistant', text: oversized },
      1_700_000_000_000
    );
    assert.equal(store.log[0].text.length, constants.MAX_ENTRY_CHARS);
  });

  test('getUnseen excludes target own entries and entries <= bookmark', () => {
    const entries = [
      { i: 1, llm: 'gemini', role: 'user', text: 'q1', ts: 10 },
      { i: 2, llm: 'gemini', role: 'assistant', text: 'a1', ts: 20 },
      { i: 3, llm: 'claude', role: 'user', text: 'q2', ts: 30 },
      { i: 4, llm: 'claude', role: 'assistant', text: 'a2', ts: 40 },
      { i: 5, llm: 'chatgpt', role: 'user', text: 'q3', ts: 50 },
    ];

    const unseenForClaude = log.getUnseen(entries, 'claude', 0);
    assert.deepEqual(
      unseenForClaude.map((e) => e.i),
      [1, 2, 5]
    );

    const unseenAfterBookmark = log.getUnseen(entries, 'claude', 2);
    assert.deepEqual(
      unseenAfterBookmark.map((e) => e.i),
      [5]
    );
  });

  test('bookmark advances and pending clears only when user sends with noteUsed=true', () => {
    const now = 1_700_000_000_000;
    const baseStore = makeStore({
      bookmarks: { claude: 0, chatgpt: 0, gemini: 0, perplexity: 0 },
      pending: { claude: 4 },
    });

    // User deletes note -> noteUsed: false -> bookmark stays 0
    const withoutNote = log.appendEntry(
      baseStore,
      { llm: 'claude', role: 'user', text: 'solo question', noteUsed: false },
      now
    );
    assert.equal(withoutNote.bookmarks.claude, 0);
    assert.equal(withoutNote.pending.claude, 4);

    // Assistant reply -> bookmark stays 0
    const assistantMsg = log.appendEntry(
      baseStore,
      { llm: 'claude', role: 'assistant', text: 'reply', noteUsed: true },
      now
    );
    assert.equal(assistantMsg.bookmarks.claude, 0);
    assert.equal(assistantMsg.pending.claude, 4);

    // User sends with noteUsed: true -> bookmark becomes 4 and pending cleared
    const withNote = log.appendEntry(
      baseStore,
      { llm: 'claude', role: 'user', text: 'follow up', noteUsed: true },
      now
    );
    assert.equal(withNote.bookmarks.claude, 4);
    assert.equal(withNote.pending.claude, undefined);
  });

  test('dropOldestHalf drops oldest half and append retries once on quota error', async () => {
    assert.deepEqual(log.dropOldestHalf([1, 2, 3, 4]), [3, 4]);
    assert.deepEqual(log.dropOldestHalf([1, 2, 3]), [2, 3]);
    assert.deepEqual(log.dropOldestHalf([1]), [1]);
    assert.equal(log.isQuotaError(new Error('QUOTA_BYTES quota exceeded')), true);
    assert.equal(log.isQuotaError(new Error('network error')), false);

    const prevStorage = SMAI.storage;
    const stored = {
      [constants.STORAGE_KEYS.LOG]: [
        { i: 1, llm: 'claude', role: 'user', text: 'a', ts: Date.now() },
        { i: 2, llm: 'claude', role: 'assistant', text: 'b', ts: Date.now() },
        { i: 3, llm: 'gemini', role: 'user', text: 'c', ts: Date.now() },
      ],
      [constants.STORAGE_KEYS.META]: { nextIndex: 4 },
      [constants.STORAGE_KEYS.BOOKMARKS]: Object.assign({}, constants.DEFAULT_BOOKMARKS),
      [constants.STORAGE_KEYS.PENDING]: {},
    };
    let setCalls = 0;

    SMAI.storage = {
      withLock: (fn) => fn(),
      get: async () => Object.assign({}, stored),
      set: async (items) => {
        setCalls += 1;
        if (setCalls === 1) {
          throw new Error('QuotaExceededError: QUOTA_BYTES exceeded');
        }
        Object.assign(stored, items);
      },
    };

    try {
      const res = await log.append({ llm: 'gemini', role: 'assistant', text: 'd' });
      assert.equal(res.index, 4);
      assert.equal(setCalls, 2);
      assert.deepEqual(
        stored[constants.STORAGE_KEYS.LOG].map((e) => e.i),
        [3, 4]
      );
    } finally {
      SMAI.storage = prevStorage;
    }
  });

  test('commitPending advances bookmark and clears pending without appending empty log entry', async () => {
    const prevStorage = SMAI.storage;
    const stored = {
      [constants.STORAGE_KEYS.LOG]: [
        { i: 1, llm: 'claude', role: 'user', text: 'q', ts: Date.now() },
      ],
      [constants.STORAGE_KEYS.META]: { nextIndex: 2 },
      [constants.STORAGE_KEYS.BOOKMARKS]: Object.assign({}, constants.DEFAULT_BOOKMARKS),
      [constants.STORAGE_KEYS.PENDING]: { gemini: 1 },
    };

    SMAI.storage = {
      withLock: (fn) => fn(),
      get: async () => Object.assign({}, stored),
      set: async (items) => {
        Object.assign(stored, items);
      },
    };

    try {
      const nextBookmark = await log.commitPending('gemini');
      assert.equal(nextBookmark, 1);
      assert.equal(stored[constants.STORAGE_KEYS.BOOKMARKS].gemini, 1);
      assert.equal(stored[constants.STORAGE_KEYS.PENDING].gemini, undefined);
      assert.equal(stored[constants.STORAGE_KEYS.LOG].length, 1);
    } finally {
      SMAI.storage = prevStorage;
    }
  });

  SMAI.logTest = {};
  if (typeof module !== 'undefined' && module.exports) module.exports = SMAI.logTest;
})();
