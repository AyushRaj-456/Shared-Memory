(function () {
  const SMAI = (globalThis.SMAI = globalThis.SMAI || {});

  const test = require('node:test');
  const assert = require('node:assert/strict');
  const fs = require('fs');
  const os = require('os');
  const path = require('path');

  const constants = require('../src/shared/constants.js');
  const claudeAdapter = require('../src/content/adapters/claude.js');
  const chatgptAdapter = require('../src/content/adapters/chatgpt.js');
  const geminiAdapter = require('../src/content/adapters/gemini.js');
  const perplexityAdapter = require('../src/content/adapters/perplexity.js');
  const capture = require('../src/content/capture.js');
  const group = require('../src/background/group.js');
  const { validateProject } = require('../scripts/validate.js');

  test('constants exports required Phase 1 keys', () => {
    assert.equal(constants.SCHEMA_VERSION, 1);
    assert.equal(constants.MAX_LOG_ENTRIES, 100);
    assert.equal(constants.QUIET_MS, 2500);
    assert.equal(constants.MAX_WAIT_MS, 180000);
    assert.equal(constants.BUDGET_SHORT, 6000);
    assert.equal(constants.BUDGET_FULL, 40000);
    assert.equal(constants.MARKER_END, '[End of context.]');
    assert.deepEqual(constants.LLM_IDS, ['claude', 'chatgpt', 'gemini', 'perplexity']);
  });

  test('adapter cleanText removes UI_NOISE lines, PUA icon glyphs, chevron lines, and trims', () => {
    const raw =
      '\r\n  Copy  \r\nHello world\r\nCopy that, here is more.\r\n\uE001\r\n^\r\n\uE123\r\njust now\r\nRetry\r\nEdit\r\nShare\r\nGood response\r\nBad response\r\nLike\r\nDislike\r\n  ';
    const expected = 'Hello world\nCopy that, here is more.';

    for (const adapter of [claudeAdapter, chatgptAdapter, geminiAdapter, perplexityAdapter]) {
      assert.equal(adapter.cleanText(raw), expected);
      assert.equal(adapter.cleanText(null), '');
      assert.equal(adapter.getLastUserText(), null);
      assert.equal(adapter.getLastAssistantText(), null);
      assert.equal(adapter.readInput(), '');
      assert.equal(adapter.isGenerating(), false);
    }
  });

  test('group.computeInitialBookmark returns 0 when sharing existing context and latest index when starting fresh', () => {
    assert.equal(group.computeInitialBookmark({ nextIndex: 6 }, true), 0);
    assert.equal(group.computeInitialBookmark({ nextIndex: 6 }, false), 5);
    assert.equal(group.computeInitialBookmark({ nextIndex: 1 }, false), 0);
  });

  test('capture.firstSixWords omits ellipsis for <= 6 words and adds it for > 6', () => {
    assert.equal(capture.firstSixWords('write an essay about the ocean'), 'write an essay about the ocean');
    assert.equal(capture.firstSixWords('one two three four five six seven'), 'one two three four five six\u2026');
    assert.equal(capture.firstSixWords('   '), '');
  });

  test('validateProject passes on project root', () => {
    const rootDir = path.resolve(__dirname, '..');
    const result = validateProject(rootDir);
    assert.equal(result.ok, true);
  });

  test('validateProject catches name > 45, description > 132, missing files, and bad JSON', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'smai-val-'));
    try {
      fs.mkdirSync(path.join(tmpDir, 'src'), { recursive: true });
      fs.writeFileSync(path.join(tmpDir, 'src', 'ok.js'), '(function () {})();\n');

      // 1. Bad JSON
      fs.writeFileSync(path.join(tmpDir, 'manifest.json'), '{ bad json');
      let res = validateProject(tmpDir);
      assert.equal(res.ok, false);
      assert.equal(res.checks.find((c) => c.name === 'manifest parses').ok, false);

      // 2. name > 45, description > 132, missing referenced file
      fs.writeFileSync(
        path.join(tmpDir, 'manifest.json'),
        JSON.stringify({
          manifest_version: 3,
          name: 'A'.repeat(46),
          description: 'B'.repeat(133),
          background: { service_worker: 'src/missing-worker.js' },
        })
      );
      res = validateProject(tmpDir);
      assert.equal(res.ok, false);
      assert.equal(res.checks.find((c) => c.name === 'manifest name <= 45').ok, false);
      assert.equal(res.checks.find((c) => c.name === 'manifest description <= 132').ok, false);
      assert.equal(
        res.checks.find((c) => c.name === 'manifest referenced files exist').ok,
        false
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test('capture.start keeps exactly one listener pair, observer, and interval across restarts', () => {
    const prevDoc = globalThis.document;
    const prevObserver = globalThis.MutationObserver;
    const prevLocation = globalThis.location;

    const listeners = { keydown: new Set(), click: new Set() };
    const fakeRoot = {};
    let observerCount = 0;

    globalThis.document = {
      addEventListener(type, fn) {
        if (listeners[type]) listeners[type].add(fn);
      },
      removeEventListener(type, fn) {
        if (listeners[type]) listeners[type].delete(fn);
      },
      contains(node) {
        return node === fakeRoot;
      },
    };
    globalThis.MutationObserver = class {
      constructor() {
        observerCount += 1;
      }
      observe() {}
      disconnect() {
        observerCount -= 1;
      }
    };
    globalThis.location = { pathname: '/chat/1' };

    const adapter = {
      getRoot: () => fakeRoot,
      getInput: () => null,
      readInput: () => '',
      getLastAssistantText: () => null,
      isGenerating: () => false,
    };

    try {
      capture.start({ adapter });
      capture.start({ adapter });
      capture.start({ adapter });

      assert.equal(listeners.keydown.size, 1);
      assert.equal(listeners.click.size, 1);
      assert.equal(observerCount, 1);
      assert.deepEqual(capture.getCounts(), {
        activeListeners: 2,
        activeObservers: 1,
        activeIntervals: 1,
      });

      capture.stop();
      assert.equal(listeners.keydown.size, 0);
      assert.equal(listeners.click.size, 0);
      assert.equal(observerCount, 0);
      assert.deepEqual(capture.getCounts(), {
        activeListeners: 0,
        activeObservers: 0,
        activeIntervals: 0,
      });
    } finally {
      capture.stop();
      globalThis.document = prevDoc;
      globalThis.MutationObserver = prevObserver;
      globalThis.location = prevLocation;
    }
  });

  SMAI.validateTest = {};
  if (typeof module !== 'undefined' && module.exports) module.exports = SMAI.validateTest;
})();
