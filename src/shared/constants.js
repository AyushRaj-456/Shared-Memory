(function () {
  const SMAI = (globalThis.SMAI = globalThis.SMAI || {});

  const LLMS = {
    claude: {
      id: 'claude',
      name: 'Claude',
      hosts: ['claude.ai'],
      url: 'https://claude.ai/',
    },
    chatgpt: {
      id: 'chatgpt',
      name: 'ChatGPT',
      hosts: ['chatgpt.com', 'chat.openai.com'],
      url: 'https://chatgpt.com/',
    },
    gemini: {
      id: 'gemini',
      name: 'Gemini',
      hosts: ['gemini.google.com'],
      url: 'https://gemini.google.com/',
    },
    perplexity: {
      id: 'perplexity',
      name: 'Perplexity',
      hosts: ['www.perplexity.ai'],
      url: 'https://www.perplexity.ai/',
    },
  };

  const LLM_IDS = ['claude', 'chatgpt', 'gemini', 'perplexity'];

  const MARKER_START = '[Shared Memory AI | context from my other AI chats]';
  const MARKER_END = '[End of context.]';
  const NOTE_INSTRUCTION =
    'Use this as background only. Do not reply to it separately; answer my message below.';

  const MAX_LOG_ENTRIES = 100;
  const MAX_ENTRY_CHARS = 30000;
  const LOG_TTL_MS = 7 * 24 * 60 * 60 * 1000;
  const QUIET_MS = 2500;
  const MAX_WAIT_MS = 180000;
  const SEND_CONFIRM_MS = 800;
  const CHECK_INTERVAL_MS = 500;

  const TOAST_TIMINGS = {
    fadeInMs: 250,
    holdMs: 1500,
    fadeOutMs: 400,
  };

  const BUDGET_SHORT = 6000;
  const BUDGET_FULL = 40000;

  const UI_NOISE = [
    'Copy',
    'Retry',
    'Edit',
    'Share',
    'Good response',
    'Bad response',
    'Like',
    'Dislike',
    'just now',
  ];

  const SCHEMA_VERSION = 1;

  const STORAGE_KEYS = {
    SCHEMA: 'smai_schema',
    STATE: 'smai_state',
    LOG: 'smai_log',
    META: 'smai_meta',
    BOOKMARKS: 'smai_bookmarks',
    PENDING: 'smai_pending',
    SETTINGS: 'smai_settings',
  };

  const DEFAULT_SETTINGS = {
    fullReply: false,
    toasts: true,
  };

  const DEFAULT_BOOKMARKS = {
    claude: 0,
    chatgpt: 0,
    gemini: 0,
    perplexity: 0,
  };

  const STRINGS = {
    toast: {
      saved: 'Saved: "{preview}" \u00b7 {llm}',
      replied: '{llm} replied \u00b7 saved',
      catchup: 'Catch-up added from {llms} (~{tokens} tokens)',
      insertFailed: 'Couldn\'t add catch-up. Use "Copy catch-up" in the extension.',
      fillPrompt: 'Fill context message? (~{tokens} tokens)',
      fillYes: 'Yes',
      fillNo: 'No',
    },
    popup: {
      title: 'Shared Memory AI',
      tagline: 'Work with 3 AIs at once',
      notSetUp: 'Not set up yet',
      start: 'Start a group',
      labelMain: 'Main AI',
      labelSecond: 'Second AI',
      labelThird: 'Third AI (optional)',
      noneOption: 'None',
      startBtn: 'Start group',
      connected: 'Connected',
      notConnected: 'Not connected - reload this tab',
      full: 'Include full replies (uses more tokens)',
      toasts: 'Show notifications',
      count: '{n} messages in shared memory',
      copy: 'Copy catch-up',
      copied: 'Copied',
      copyFailed: 'Copy failed',
      noCatchup: 'No catch-up yet',
      clear: 'Clear shared memory',
      stop: 'Stop group',
      footer: 'Nothing is sent to other AIs until you switch to them and press Enter.',
      trouble: 'Troubleshoot this page',
      copyReport: 'Copy report',
      notFound: 'not found',
      notApplicable: 'n/a',
      slotFree: 'Slot free \u2014 add one more AI',
      shareFromStart: 'Share existing context from start',
      addAiBtn: 'Add AI',
    },
    err: {
      min2: 'Pick at least 2 different AIs.',
      loadState: 'Unable to load state',
      startGroup: 'Could not start group',
      troubleshoot: 'Could not run troubleshoot',
      noActiveTab: 'No active tab found.',
      unsupportedTab: 'Open a supported AI tab first.',
      doctorFailed: 'Doctor failed',
      connFailed: 'Connection failed',
      groupFull: 'Group already has 3 AIs.',
      alreadyInGroup: 'That AI is already in the group.',
      noActiveGroup: 'No active group found.',
      groupMissing: 'Tab group no longer exists.',
    },
    group: {
      title: 'Shared Memory',
      color: 'purple',
    },
  };

  SMAI.constants = {
    LLMS,
    LLM_IDS,
    MARKER_START,
    MARKER_END,
    NOTE_INSTRUCTION,
    MAX_LOG_ENTRIES,
    MAX_ENTRY_CHARS,
    LOG_TTL_MS,
    QUIET_MS,
    MAX_WAIT_MS,
    SEND_CONFIRM_MS,
    CHECK_INTERVAL_MS,
    TOAST_TIMINGS,
    BUDGET_SHORT,
    BUDGET_FULL,
    UI_NOISE,
    SCHEMA_VERSION,
    STORAGE_KEYS,
    DEFAULT_SETTINGS,
    DEFAULT_BOOKMARKS,
    STRINGS,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = SMAI.constants;
})();
