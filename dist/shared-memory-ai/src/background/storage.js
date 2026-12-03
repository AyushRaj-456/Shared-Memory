(function () {
  const SMAI = (globalThis.SMAI = globalThis.SMAI || {});

  let lockQueue = Promise.resolve();

  function get(keys) {
    return chrome.storage.local.get(keys);
  }

  function set(items) {
    return chrome.storage.local.set(items);
  }

  function remove(keys) {
    return chrome.storage.local.remove(keys);
  }

  function withLock(fn) {
    // Run fn only after the prior queued task settles; keep queue alive on errors.
    const next = lockQueue.then(
      () => fn(),
      () => fn()
    );
    lockQueue = next.catch(() => {});
    return next;
  }

  SMAI.storage = { get, set, remove, withLock };
  if (typeof module !== 'undefined' && module.exports) module.exports = SMAI.storage;
})();
