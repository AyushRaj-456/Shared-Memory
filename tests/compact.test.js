(function () {
  const SMAI = (globalThis.SMAI = globalThis.SMAI || {});

  const test = require('node:test');
  const assert = require('node:assert/strict');

  const constants = require('../src/shared/constants.js');
  const compact = require('../src/shared/compact.js');

  const START = constants.MARKER_START;
  const END = constants.MARKER_END;

  test('stripNote removes catch-up note at the start of text', () => {
    const input = `${START}\n${constants.NOTE_INSTRUCTION}\nGemini: Ocean info\n${END}\n\nMake it shorter`;
    assert.equal(compact.stripNote(input), 'Make it shorter');
  });

  test('stripNote removes catch-up note in the middle of text', () => {
    const input = `Before note\n${START}\nContext body\n${END}\nAfter note`;
    assert.equal(compact.stripNote(input), 'Before note\n\nAfter note');
  });

  test('stripNote leaves text unchanged when only one marker is present', () => {
    const onlyStart = `${START}\nIncomplete note without end\nMy message`;
    assert.equal(compact.stripNote(onlyStart), onlyStart);

    const onlyEnd = `Some text\n${END}\nMy message`;
    assert.equal(compact.stripNote(onlyEnd), onlyEnd);
  });

  test('stripNote leaves text unchanged when no markers are present', () => {
    const plain = 'Just a normal user question';
    assert.equal(compact.stripNote(plain), plain);
  });

  test('estimateTokens returns Math.ceil(length / 4)', () => {
    assert.equal(compact.estimateTokens(''), 0);
    assert.equal(compact.estimateTokens('a'), 1);
    assert.equal(compact.estimateTokens('abcd'), 1);
    assert.equal(compact.estimateTokens('abcde'), 2);
    assert.equal(compact.estimateTokens('a'.repeat(100)), 25);
  });

  test('buildNote returns null when entries is empty', () => {
    assert.equal(
      compact.buildNote({ entries: [], targetLlm: 'claude', fullReply: false }),
      null
    );
  });

  test('buildNote wraps with exact markers and uses Me to X: and X: labels', () => {
    const res = compact.buildNote({
      entries: [
        { i: 1, llm: 'gemini', role: 'user', text: 'write an essay', ts: 1 },
        { i: 2, llm: 'gemini', role: 'assistant', text: 'The ocean is vast.', ts: 2 },
      ],
      targetLlm: 'claude',
      fullReply: false,
    });

    assert.ok(res);
    assert.ok(res.note.startsWith(`${START}\n${constants.NOTE_INSTRUCTION}\n`));
    assert.ok(res.note.endsWith(`${END}\n\n`));
    assert.ok(res.note.includes('\nMe to Gemini: write an essay\n'));
    assert.ok(res.note.includes('\nGemini: The ocean is vast.\n'));
    assert.deepEqual(res.from, ['gemini']);
    assert.equal(res.lastIndex, 2);
    assert.equal(res.tokens, Math.ceil(res.note.length / 4));
  });

  test('cleanEntryText removes leading filler and trailing closing lines', () => {
    const fillers = [
      'Sure! Here is the answer.',
      'Certainly. The result is 42.',
      'Of course, we can do that.',
      'Absolutely! Let us look.',
      'Great question! Here are details.',
    ];
    for (const sample of fillers) {
      const cleaned = compact.cleanEntryText(sample);
      assert.ok(!/^(sure|certainly|of course|absolutely|great question)/i.test(cleaned));
    }

    const withClosing =
      'Here is the summary.\n\nLet me know if you need more help.\nWould you like me to expand?\nI hope this helps!\nFeel free to ask anytime.';
    assert.equal(compact.cleanEntryText(withClosing), 'Here is the summary.');
  });

  test('short mode caps user entry at 1500 chars at a word boundary', () => {
    const words = Array.from({ length: 400 }, (_, i) => `word${i}`).join(' ');
    const res = compact.buildNote({
      entries: [{ i: 1, llm: 'chatgpt', role: 'user', text: words, ts: 1 }],
      targetLlm: 'claude',
      fullReply: false,
      budgetChars: 10000,
    });

    const line = res.note
      .split('\n')
      .find((l) => l.startsWith('Me to ChatGPT: '));
    const body = line.slice('Me to ChatGPT: '.length);
    assert.ok(body.length <= 1501);
    assert.ok(body.endsWith('\u2026'));
  });

  test('short mode keeps 600-char preview, up to 10 headings, and only last code block capped at 1200', () => {
    const intro = 'The ocean covers over 70 percent of Earth. '.repeat(20); // > 800 chars
    const headings = Array.from({ length: 12 }, (_, idx) =>
      idx % 2 === 0 ? `## Section ${idx + 1}` : `**Bold Heading ${idx + 1}**`
    ).join('\n');
    const code1 = '```js\nconst firstBlock = 1;\n```';
    const bigLine = 'x'.repeat(1400);
    const code2 = '```js\n' + bigLine + '\n```';
    const text = `${intro}\n${headings}\n${code1}\n${code2}`;

    const res = compact.buildNote({
      entries: [{ i: 1, llm: 'gemini', role: 'assistant', text, ts: 1 }],
      targetLlm: 'claude',
      fullReply: false,
      budgetChars: 10000,
    });

    assert.ok(!res.note.includes('firstBlock'));
    assert.ok(res.note.includes('## Section 1'));
    assert.ok(res.note.includes('**Bold Heading 10**'));
    assert.ok(!res.note.includes('## Section 11'));
    assert.ok(res.note.includes('```js\n'));
    const codeStart = res.note.indexOf('```js\n');
    const codeSlice = res.note.slice(codeStart, res.note.indexOf(`\n${END}`));
    assert.ok(codeSlice.length <= 1200);
  });

  test('full mode keeps long assistant replies intact (up to 30000 chars)', () => {
    const longReply = 'Detailed point. '.repeat(100); // ~1600 chars
    const res = compact.buildNote({
      entries: [
        { i: 1, llm: 'gemini', role: 'assistant', text: longReply, ts: 1 },
      ],
      targetLlm: 'claude',
      fullReply: true,
    });

    assert.ok(res.note.includes(longReply.trim()));
  });

  test('budget trimming drops oldest entries and puts omission line after instruction', () => {
    const entries = [
      { i: 1, llm: 'gemini', role: 'user', text: 'First '.repeat(50), ts: 1 },
      { i: 2, llm: 'gemini', role: 'assistant', text: 'Second '.repeat(50), ts: 2 },
      { i: 3, llm: 'chatgpt', role: 'user', text: 'Third message newest', ts: 3 },
    ];

    const res = compact.buildNote({
      entries,
      targetLlm: 'claude',
      fullReply: false,
      budgetChars: 350,
    });

    const lines = res.note.split('\n');
    assert.equal(lines[0], START);
    assert.equal(lines[1], constants.NOTE_INSTRUCTION);
    assert.equal(lines[2], '(2 earlier messages omitted)');
    assert.ok(res.note.includes('Me to ChatGPT: Third message newest'));
    assert.ok(!res.note.includes('First'));
    assert.ok(!res.note.includes('Second'));
    assert.equal(res.lastIndex, 3);
    assert.deepEqual(res.from, ['chatgpt']);
  });

  test('newest entry is always kept and hard-truncated if it alone exceeds budget', () => {
    const huge = 'Z'.repeat(800);
    const res = compact.buildNote({
      entries: [{ i: 5, llm: 'perplexity', role: 'assistant', text: huge, ts: 5 }],
      targetLlm: 'claude',
      fullReply: false,
      budgetChars: 280,
    });

    assert.ok(res);
    assert.ok(res.note.length <= 280);
    assert.ok(res.note.includes('Perplexity: Z'));
    assert.ok(res.note.includes('\u2026'));
    assert.equal(res.lastIndex, 5);
  });

  test('cleanEntryText strips Private Use Area icon glyphs, chevron-only lines, and just now noise', () => {
    const dirty = 'Here is the answer.\n\uE001\n^\n\uF123\njust now';
    assert.equal(compact.cleanEntryText(dirty), 'Here is the answer.');
  });

  SMAI.compactTest = {};
  if (typeof module !== 'undefined' && module.exports) module.exports = SMAI.compactTest;
})();
