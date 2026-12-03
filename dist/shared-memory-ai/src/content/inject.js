(function () {
  const SMAI = (globalThis.SMAI = globalThis.SMAI || {});

  function readBack(input, readFn) {
    if (typeof readFn === 'function') {
      try {
        return String(readFn() || '');
      } catch (_err) {
        return '';
      }
    }
    if (!input) return '';
    if (typeof input.value === 'string') return input.value;
    return String(input.innerText || input.textContent || '');
  }

  function placeCaretAtEnd(input) {
    try {
      if (typeof input.value === 'string') {
        if (typeof input.setSelectionRange === 'function') {
          const len = input.value.length;
          input.setSelectionRange(len, len);
        }
        return;
      }
      if (typeof window !== 'undefined' && typeof window.getSelection === 'function') {
        const sel = window.getSelection();
        if (sel && typeof document !== 'undefined' && typeof document.createRange === 'function') {
          const range = document.createRange();
          range.selectNodeContents(input);
          range.collapse(false);
          sel.removeAllRanges();
          sel.addRange(range);
        }
      }
    } catch (_err) {
      // Best-effort caret placement
    }
  }

  function setNativeValue(input, text) {
    const proto =
      input.tagName === 'INPUT' && typeof HTMLInputElement !== 'undefined'
        ? HTMLInputElement.prototype
        : typeof HTMLTextAreaElement !== 'undefined'
          ? HTMLTextAreaElement.prototype
          : null;
    const descriptor = proto ? Object.getOwnPropertyDescriptor(proto, 'value') : null;
    if (descriptor && typeof descriptor.set === 'function') {
      descriptor.set.call(input, text);
    } else {
      input.value = text;
    }
    input.focus();
    input.dispatchEvent(new Event('input', { bubbles: true }));
    placeCaretAtEnd(input);
  }

  function insertIntoContentEditable(input, text, readFn) {
    input.focus();
    try {
      document.execCommand('selectAll', false, null);
      document.execCommand('insertText', false, text);
    } catch (_err) {
      // Fall through to paste fallback
    }

    const prefix = text.slice(0, 20);
    if (readBack(input, readFn).includes(prefix)) {
      placeCaretAtEnd(input);
      return true;
    }

    // Paste-event fallback for editors that ignore execCommand insertText
    try {
      document.execCommand('selectAll', false, null);
      const dt = new DataTransfer();
      dt.setData('text/plain', text);
      const pasteEvent = new ClipboardEvent('paste', {
        bubbles: true,
        cancelable: true,
        clipboardData: dt,
      });
      input.dispatchEvent(pasteEvent);
    } catch (_err) {
      return false;
    }

    placeCaretAtEnd(input);
    return readBack(input, readFn).includes(prefix);
  }

  function insertText(input, text, readFn) {
    if (!input || typeof text !== 'string' || typeof document === 'undefined') {
      return false;
    }
    try {
      if (input.tagName === 'TEXTAREA' || input.tagName === 'INPUT') {
        setNativeValue(input, text);
      } else {
        insertIntoContentEditable(input, text, readFn);
      }
      const actual = readBack(input, readFn);
      const prefix = text.slice(0, 20);
      return prefix ? actual.includes(prefix) : actual.length > 0;
    } catch (_err) {
      return false;
    }
  }

  SMAI.inject = { insertText };
  if (typeof module !== 'undefined' && module.exports) module.exports = SMAI.inject;
})();
