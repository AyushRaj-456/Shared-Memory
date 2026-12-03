(function () {
  const SMAI = (globalThis.SMAI = globalThis.SMAI || {});

  let session = null;
  const counts = {
    activeListeners: 0,
    activeObservers: 0,
    activeIntervals: 0,
  };

  function firstSixWords(text) {
    const cleaned = typeof text === 'string' ? text.trim().replace(/\s+/g, ' ') : '';
    if (!cleaned) return '';
    const words = cleaned.split(' ');
    if (words.length <= 6) return words.join(' ');
    return words.slice(0, 6).join(' ') + '\u2026';
  }

  function isTargetInInput(target, input) {
    if (!target || !input) return false;
    if (target === input) return true;
    return typeof input.contains === 'function' && input.contains(target);
  }

  function isSendClick(target, adapter) {
    if (!target || typeof target.closest !== 'function') return false;
    const btn = target.closest('button');
    if (!btn) return false;
    if (adapter && typeof adapter.isSendButton === 'function' && adapter.isSendButton(btn)) {
      return true;
    }
    const label = btn.getAttribute('aria-label') || '';
    const testId = btn.getAttribute('data-testid') || '';
    return /(send|submit)/i.test(label) || /(send|submit)/i.test(testId);
  }

  function disconnectObserver(current) {
    if (current.observer) {
      try {
        current.observer.disconnect();
      } catch (_err) {
        // Ignore observer cleanup error
      }
      current.observer = null;
      counts.activeObservers = Math.max(0, counts.activeObservers - 1);
    }
    current.observedRoot = null;
  }

  function stop() {
    if (!session) return;
    const current = session;
    session = null;

    if (typeof document !== 'undefined' && current.listenersAttached) {
      document.removeEventListener('keydown', current.onKeyDown, true);
      document.removeEventListener('click', current.onClick, true);
      current.listenersAttached = false;
      counts.activeListeners = Math.max(0, counts.activeListeners - 2);
    }
    if (current.confirmTimer !== null) {
      clearTimeout(current.confirmTimer);
      current.confirmTimer = null;
    }
    if (current.intervalId !== null) {
      clearInterval(current.intervalId);
      current.intervalId = null;
      counts.activeIntervals = Math.max(0, counts.activeIntervals - 1);
    }
    disconnectObserver(current);
  }

  function start(options) {
    stop();
    if (!options || !options.adapter || typeof document === 'undefined') return;

    const constants = SMAI.constants;
    const adapter = options.adapter;
    const onUserSend = options.onUserSend;
    const onAssistantReply = options.onAssistantReply;

    const currentSession = {
      adapter,
      state: 'idle',
      before: null,
      awaitingSince: 0,
      lastMutationAt: Date.now(),
      currentPath: typeof location !== 'undefined' ? location.pathname : '',
      observedRoot: null,
      observer: null,
      listenersAttached: false,
      confirmTimer: null,
      intervalId: null,
      onKeyDown: null,
      onClick: null,
    };

    function attachObserver() {
      disconnectObserver(currentSession);
      const root = adapter.getRoot();
      if (!root || typeof MutationObserver === 'undefined') return;

      currentSession.observedRoot = root;
      currentSession.observer = new MutationObserver(() => {
        try {
          currentSession.lastMutationAt = Date.now();
        } catch (_err) {
          // Keep observer callback safe
        }
      });
      currentSession.observer.observe(root, {
        subtree: true,
        childList: true,
        characterData: true,
      });
      counts.activeObservers += 1;
    }

    function scheduleSendCheck() {
      const text = adapter.readInput();
      if (!text || !text.trim()) return;

      // Capture the previous assistant reply before the 800ms window in case streaming starts fast.
      const beforeSnapshot = adapter.getLastAssistantText();
      if (currentSession.confirmTimer !== null) {
        clearTimeout(currentSession.confirmTimer);
      }

      currentSession.confirmTimer = setTimeout(() => {
        try {
          currentSession.confirmTimer = null;
          if (session !== currentSession) return;

          const nowText = adapter.readInput();
          const wasSent = nowText.trim() === '' || nowText.trim() !== text.trim();
          if (!wasSent) return;

          const noteUsed = text.includes(constants.MARKER_START);
          currentSession.before = beforeSnapshot;
          currentSession.state = 'awaiting';
          currentSession.awaitingSince = Date.now();
          currentSession.lastMutationAt = Date.now();

          if (typeof onUserSend === 'function') {
            onUserSend({ text, noteUsed });
          }
        } catch (_err) {
          // Never throw out of timer callback
        }
      }, constants.SEND_CONFIRM_MS);
    }

    currentSession.onKeyDown = (event) => {
      try {
        if (!event || event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
        const input = adapter.getInput();
        if (!isTargetInInput(event.target, input)) return;
        scheduleSendCheck();
      } catch (_err) {
        // Never throw out of DOM listener
      }
    };

    currentSession.onClick = (event) => {
      try {
        if (!event || !isSendClick(event.target, adapter)) return;
        scheduleSendCheck();
      } catch (_err) {
        // Never throw out of DOM listener
      }
    };

    attachObserver();
    document.addEventListener('keydown', currentSession.onKeyDown, true);
    document.addEventListener('click', currentSession.onClick, true);
    currentSession.listenersAttached = true;
    counts.activeListeners += 2;

    currentSession.intervalId = setInterval(() => {
      try {
        if (session !== currentSession) return;

        const pathNow = typeof location !== 'undefined' ? location.pathname : '';
        if (pathNow !== currentSession.currentPath) {
          currentSession.currentPath = pathNow;
          currentSession.state = 'idle';
          currentSession.before = null;
          currentSession.awaitingSince = 0;
          attachObserver();
          return;
        }

        if (
          !currentSession.observedRoot ||
          (typeof document.contains === 'function' &&
            !document.contains(currentSession.observedRoot))
        ) {
          attachObserver();
        }

        if (currentSession.state !== 'awaiting') return;

        const now = Date.now();
        if (now - currentSession.awaitingSince >= constants.MAX_WAIT_MS) {
          currentSession.state = 'idle';
          currentSession.before = null;
          currentSession.awaitingSince = 0;
          return;
        }

        if (now - currentSession.lastMutationAt < constants.QUIET_MS) return;
        if (typeof adapter.isGenerating === 'function' && adapter.isGenerating()) return;

        const latest = adapter.getLastAssistantText();
        if (!latest || latest === currentSession.before) return;

        currentSession.state = 'idle';
        currentSession.before = null;
        currentSession.awaitingSince = 0;

        if (typeof onAssistantReply === 'function') {
          onAssistantReply(latest);
        }
      } catch (_err) {
        // Never throw out of interval callback
      }
    }, constants.CHECK_INTERVAL_MS);
    counts.activeIntervals += 1;

    session = currentSession;
  }

  function isActive() {
    return session !== null;
  }

  function getCounts() {
    return Object.assign({}, counts);
  }

  SMAI.capture = {
    firstSixWords,
    start,
    stop,
    isActive,
    getCounts,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = SMAI.capture;
})();
