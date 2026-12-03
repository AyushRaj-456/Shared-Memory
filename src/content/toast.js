(function () {
  const SMAI = (globalThis.SMAI = globalThis.SMAI || {});

  let toastsEnabled = true;
  let activeEl = null;
  let activePromptEl = null;
  let fadeOutTimer = null;
  let removeTimer = null;
  let rafId = null;

  function setEnabled(enabled) {
    toastsEnabled = enabled !== false;
  }

  function hideFillPrompt() {
    if (activePromptEl && activePromptEl.parentNode) {
      activePromptEl.parentNode.removeChild(activePromptEl);
    }
    activePromptEl = null;
  }

  function showFillPrompt(options) {
    if (typeof document === 'undefined' || !options || !options.text) return;
    const mountTarget = document.body || document.documentElement;
    if (!mountTarget) return;

    hideFillPrompt();

    const box = document.createElement('div');
    box.setAttribute('role', 'region');
    box.setAttribute('aria-label', String(options.text));

    box.style.position = 'fixed';
    box.style.top = '16px';
    box.style.right = '16px';
    box.style.zIndex = '2147483647';
    box.style.pointerEvents = 'auto';
    box.style.display = 'flex';
    box.style.alignItems = 'center';
    box.style.gap = '8px';
    box.style.padding = '8px 12px';
    box.style.borderRadius = '10px';
    box.style.backgroundColor = 'rgba(24, 24, 27, 0.94)';
    box.style.color = '#f4f4f5';
    box.style.border = '1px solid rgba(255, 255, 255, 0.16)';
    box.style.boxShadow = '0 6px 20px rgba(0, 0, 0, 0.35)';
    box.style.fontFamily =
      'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    box.style.fontSize = '13px';
    box.style.lineHeight = '1.3';

    const label = document.createElement('span');
    label.textContent = String(options.text);

    const yesBtn = document.createElement('button');
    yesBtn.type = 'button';
    yesBtn.textContent = String(options.yesLabel || 'Yes');
    yesBtn.style.backgroundColor = '#7c3aed';
    yesBtn.style.color = '#ffffff';
    yesBtn.style.border = 'none';
    yesBtn.style.borderRadius = '6px';
    yesBtn.style.padding = '5px 10px';
    yesBtn.style.fontSize = '12px';
    yesBtn.style.fontWeight = '600';
    yesBtn.style.cursor = 'pointer';

    const noBtn = document.createElement('button');
    noBtn.type = 'button';
    noBtn.textContent = String(options.noLabel || 'No');
    noBtn.style.backgroundColor = 'transparent';
    noBtn.style.color = '#d4d4d8';
    noBtn.style.border = '1px solid rgba(255, 255, 255, 0.22)';
    noBtn.style.borderRadius = '6px';
    noBtn.style.padding = '5px 9px';
    noBtn.style.fontSize = '12px';
    noBtn.style.fontWeight = '500';
    noBtn.style.cursor = 'pointer';

    yesBtn.addEventListener('click', () => {
      try {
        if (typeof options.onYes === 'function') options.onYes();
      } catch (_err) {
        // Keep click handler safe
      }
    });

    noBtn.addEventListener('click', () => {
      try {
        if (typeof options.onNo === 'function') options.onNo();
      } catch (_err) {
        // Keep click handler safe
      }
    });

    box.appendChild(label);
    box.appendChild(yesBtn);
    box.appendChild(noBtn);
    mountTarget.appendChild(box);
    activePromptEl = box;
  }

  function clearActiveToast() {
    if (rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (fadeOutTimer !== null) {
      clearTimeout(fadeOutTimer);
      fadeOutTimer = null;
    }
    if (removeTimer !== null) {
      clearTimeout(removeTimer);
      removeTimer = null;
    }
    if (activeEl && activeEl.parentNode) {
      activeEl.parentNode.removeChild(activeEl);
    }
    activeEl = null;
  }

  function showToast(text, options) {
    if (typeof document === 'undefined' || !text) return;
    if (options === false || (options && options.toasts === false)) return;
    if (!toastsEnabled && !(options && options.toasts === true)) return;

    const timings = (SMAI.constants && SMAI.constants.TOAST_TIMINGS) || {
      fadeInMs: 250,
      holdMs: 1500,
      fadeOutMs: 400,
    };

    clearActiveToast();

    const el = document.createElement('div');
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.textContent = String(text);

    el.style.position = 'fixed';
    el.style.right = '20px';
    el.style.top = '50%';
    el.style.transform = 'translateY(-50%)';
    el.style.zIndex = '2147483647';
    el.style.pointerEvents = 'none';
    el.style.border = 'none';
    el.style.background = 'transparent';
    el.style.padding = '0';
    el.style.margin = '0';
    el.style.maxWidth = '280px';
    el.style.textAlign = 'right';
    el.style.fontFamily =
      'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    el.style.fontSize = '14px';
    el.style.fontWeight = '500';
    el.style.lineHeight = '1.35';
    el.style.color = '#ffffff';
    el.style.textShadow =
      '0 1px 3px rgba(0, 0, 0, 0.9), 0 0 8px rgba(0, 0, 0, 0.7)';
    el.style.opacity = '0';
    el.style.transition = `opacity ${timings.fadeInMs}ms ease-in-out`;

    const mountTarget = document.body || document.documentElement;
    if (!mountTarget) return;
    mountTarget.appendChild(el);
    activeEl = el;

    const fadeIn = () => {
      try {
        rafId = null;
        if (activeEl !== el) return;
        el.style.opacity = '1';
      } catch (_err) {
        // Ignore DOM errors if detached
      }
    };

    if (typeof requestAnimationFrame === 'function') {
      rafId = requestAnimationFrame(fadeIn);
    } else {
      fadeIn();
    }

    fadeOutTimer = setTimeout(() => {
      try {
        fadeOutTimer = null;
        if (activeEl !== el) return;
        el.style.transition = `opacity ${timings.fadeOutMs}ms ease-in-out`;
        el.style.opacity = '0';

        removeTimer = setTimeout(() => {
          try {
            removeTimer = null;
            if (activeEl === el) {
              clearActiveToast();
            }
          } catch (_err) {
            // Ignore cleanup errors
          }
        }, timings.fadeOutMs);
      } catch (_err) {
        // Ignore timer errors
      }
    }, timings.fadeInMs + timings.holdMs);
  }

  SMAI.toast = {
    setEnabled,
    showToast,
    clearActiveToast,
    showFillPrompt,
    hideFillPrompt,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = SMAI.toast;
})();
