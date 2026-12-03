(function () {
  const SMAI = (globalThis.SMAI = globalThis.SMAI || {});

  let lastDoctorReport = null;
  let activeTabLlm = null;

  function byId(id) {
    return document.getElementById(id);
  }

  async function sendMessage(msg) {
    try {
      return await chrome.runtime.sendMessage(msg);
    } catch (err) {
      const { STRINGS } = SMAI.constants;
      return {
        ok: false,
        error: err && err.message ? err.message : STRINGS.err.connFailed,
      };
    }
  }

  function populateSelect(selectEl, includeNone, defaultValue) {
    const { LLMS, LLM_IDS, STRINGS } = SMAI.constants;
    const options = [];

    if (includeNone) {
      const noneOpt = document.createElement('option');
      noneOpt.value = '';
      noneOpt.textContent = STRINGS.popup.noneOption;
      options.push(noneOpt);
    }

    for (const id of LLM_IDS) {
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = LLMS[id].name;
      options.push(opt);
    }

    selectEl.replaceChildren(...options);
    if (defaultValue !== undefined) {
      selectEl.value = defaultValue;
    }
  }

  function applyStaticStrings() {
    const { STRINGS } = SMAI.constants;
    byId('title').textContent = STRINGS.popup.title;
    byId('tagline').textContent = STRINGS.popup.tagline;
    byId('start-heading').textContent = STRINGS.popup.start;
    byId('label-main').textContent = STRINGS.popup.labelMain;
    byId('label-second').textContent = STRINGS.popup.labelSecond;
    byId('label-third').textContent = STRINGS.popup.labelThird;
    byId('btn-start').textContent = STRINGS.popup.startBtn;
    byId('label-add-ai').textContent = STRINGS.popup.slotFree;
    byId('btn-add-ai').textContent = STRINGS.popup.addAiBtn;
    byId('label-share-start').textContent = STRINGS.popup.shareFromStart;
    byId('label-full-reply').textContent = STRINGS.popup.full;
    byId('label-toasts').textContent = STRINGS.popup.toasts;
    byId('btn-copy-catchup').textContent = STRINGS.popup.copy;
    byId('btn-clear').textContent = STRINGS.popup.clear;
    byId('btn-stop').textContent = STRINGS.popup.stop;
    byId('btn-trouble').textContent = STRINGS.popup.trouble;
    byId('btn-copy-report').textContent = STRINGS.popup.copyReport;
    byId('footer-note').textContent = STRINGS.popup.footer;
  }

  function showError(text) {
    const el = byId('start-error');
    if (!text) {
      el.textContent = '';
      el.hidden = true;
      return;
    }
    el.textContent = text;
    el.hidden = false;
  }

  function renderStartView(currentTabLlm) {
    const { LLM_IDS } = SMAI.constants;
    const mainDefault =
      currentTabLlm && LLM_IDS.includes(currentTabLlm) ? currentTabLlm : LLM_IDS[0];
    const secondDefault = LLM_IDS.find((id) => id !== mainDefault) || LLM_IDS[1];

    populateSelect(byId('select-main'), false, mainDefault);
    populateSelect(byId('select-second'), false, secondDefault);
    populateSelect(byId('select-third'), true, '');
    showError('');

    byId('start-view').hidden = false;
    byId('active-view').hidden = true;
  }

  function renderActiveView(state) {
    const { LLMS, STRINGS, DEFAULT_SETTINGS } = SMAI.constants;
    const listEl = byId('member-list');
    const rows = (state.members || []).map((member) => {
      const li = document.createElement('li');
      li.className = 'member-row';

      const nameSpan = document.createElement('span');
      nameSpan.className = 'member-name';
      nameSpan.textContent = LLMS[member.llm] ? LLMS[member.llm].name : member.llm;

      const statusSpan = document.createElement('span');
      statusSpan.className = member.connected
        ? 'member-status member-status--ok'
        : 'member-status member-status--warn';
      statusSpan.textContent = member.connected
        ? STRINGS.popup.connected
        : STRINGS.popup.notConnected;

      li.appendChild(nameSpan);
      li.appendChild(statusSpan);
      return li;
    });
    listEl.replaceChildren(...rows);

    const { LLM_IDS } = SMAI.constants;
    const currentIds = new Set((state.members || []).map((m) => m.llm));
    const available = LLM_IDS.filter((id) => !currentIds.has(id));
    const addBox = byId('add-member-box');
    const addErr = byId('add-error');
    addErr.textContent = '';
    addErr.hidden = true;

    if ((state.members || []).length < 3 && available.length > 0) {
      const addOptions = available.map((id) => {
        const opt = document.createElement('option');
        opt.value = id;
        opt.textContent = LLMS[id].name;
        return opt;
      });
      byId('select-add-ai').replaceChildren(...addOptions);
      byId('chk-share-start').checked = true;
      addBox.hidden = false;
    } else {
      addBox.hidden = true;
    }

    const count = typeof state.count === 'number' ? state.count : 0;
    byId('message-count').textContent = STRINGS.popup.count.replace('{n}', String(count));

    const settings = Object.assign({}, DEFAULT_SETTINGS, state.settings || {});
    byId('chk-full-reply').checked = Boolean(settings.fullReply);
    byId('chk-toasts').checked = settings.toasts !== false;

    activeTabLlm = state.currentTabLlm || null;
    const copyCatchupBtn = byId('btn-copy-catchup');
    copyCatchupBtn.textContent = STRINGS.popup.copy;
    copyCatchupBtn.disabled = !activeTabLlm;

    byId('start-view').hidden = true;
    byId('active-view').hidden = false;
  }

  function renderDoctorReport(report, errorText) {
    const { STRINGS } = SMAI.constants;
    const panel = byId('doctor-panel');
    const errorEl = byId('doctor-error');
    const listEl = byId('doctor-list');
    const copyBtn = byId('btn-copy-report');

    panel.hidden = false;
    if (errorText) {
      errorEl.textContent = errorText;
      errorEl.hidden = false;
      listEl.replaceChildren();
      copyBtn.hidden = true;
      lastDoctorReport = null;
      return;
    }

    errorEl.textContent = '';
    errorEl.hidden = true;
    lastDoctorReport = report;

    const checks = (report && report.checks) || {};
    const order = ['input', 'root', 'lastUser', 'lastAssistant', 'generating', 'sendButton'];
    const rows = order.map((key) => {
      const check = checks[key] || { ok: false, selector: null };
      const li = document.createElement('li');
      li.className = 'doctor-row';

      const left = document.createElement('span');
      if (check.ok === true) {
        left.className = 'doctor-check--ok';
        left.textContent = `\u2713 ${key}`;
      } else if (check.ok === 'n/a') {
        left.className = 'doctor-check--na';
        left.textContent = `\u2022 ${key}`;
      } else {
        left.className = 'doctor-check--fail';
        left.textContent = `\u2717 ${key}`;
      }

      const right = document.createElement('span');
      right.textContent = check.selector
        ? check.selector
        : check.ok === 'n/a'
          ? STRINGS.popup.notApplicable
          : STRINGS.popup.notFound;

      li.appendChild(left);
      li.appendChild(right);
      return li;
    });

    listEl.replaceChildren(...rows);
    copyBtn.textContent = STRINGS.popup.copyReport;
    copyBtn.hidden = false;
  }

  async function refreshState() {
    const { STRINGS } = SMAI.constants;
    const res = await sendMessage({ type: 'GET_STATE' });
    if (!res || !res.ok) {
      activeTabLlm = null;
      renderStartView(null);
      showError(res && res.error ? res.error : STRINGS.err.loadState);
      return;
    }
    if (res.active) {
      renderActiveView(res);
    } else {
      activeTabLlm = res.currentTabLlm || null;
      renderStartView(activeTabLlm);
    }
  }

  async function handleStartClick() {
    const { STRINGS } = SMAI.constants;
    const picked = [
      byId('select-main').value,
      byId('select-second').value,
      byId('select-third').value,
    ].filter(Boolean);

    const unique = [];
    for (const id of picked) {
      if (!unique.includes(id)) unique.push(id);
    }

    if (unique.length < 2) {
      showError(STRINGS.err.min2);
      return;
    }

    const startBtn = byId('btn-start');
    startBtn.disabled = true;
    showError('');
    try {
      const res = await sendMessage({ type: 'START_GROUP', llms: unique });
      if (!res || !res.ok) {
        showError(res && res.error ? res.error : STRINGS.err.startGroup);
        return;
      }
      await refreshState();
    } finally {
      startBtn.disabled = false;
    }
  }

  async function handleSettingsChange() {
    await sendMessage({
      type: 'SET_SETTINGS',
      settings: {
        fullReply: byId('chk-full-reply').checked,
        toasts: byId('chk-toasts').checked,
      },
    });
  }

  async function handleCopyCatchupClick() {
    if (!activeTabLlm) return;
    const { STRINGS } = SMAI.constants;
    const btn = byId('btn-copy-catchup');
    const res = await sendMessage({ type: 'PREVIEW_CATCHUP', llm: activeTabLlm });
    if (res && res.ok && res.note) {
      try {
        await navigator.clipboard.writeText(res.note);
        btn.textContent = STRINGS.popup.copied;
      } catch (_err) {
        btn.textContent = STRINGS.popup.copyFailed;
      }
    } else {
      btn.textContent = STRINGS.popup.noCatchup;
    }
    setTimeout(() => {
      btn.textContent = STRINGS.popup.copy;
    }, 1200);
  }

  async function handleClearClick() {
    const clearBtn = byId('btn-clear');
    clearBtn.disabled = true;
    try {
      await sendMessage({ type: 'CLEAR_LOG' });
      await refreshState();
    } finally {
      clearBtn.disabled = false;
    }
  }

  async function handleStopClick() {
    const stopBtn = byId('btn-stop');
    stopBtn.disabled = true;
    try {
      await sendMessage({ type: 'STOP_GROUP' });
      await refreshState();
    } finally {
      stopBtn.disabled = false;
    }
  }

  async function handleAddAiClick() {
    const { STRINGS } = SMAI.constants;
    const llm = byId('select-add-ai').value;
    if (!llm) return;
    const shareExisting = byId('chk-share-start').checked;
    const addBtn = byId('btn-add-ai');
    const addErr = byId('add-error');
    addBtn.disabled = true;
    addErr.textContent = '';
    addErr.hidden = true;
    try {
      const res = await sendMessage({
        type: 'ADD_TO_GROUP',
        llm,
        shareExisting,
      });
      if (!res || !res.ok) {
        addErr.textContent = (res && res.error) || STRINGS.err.startGroup;
        addErr.hidden = false;
        return;
      }
      await refreshState();
    } finally {
      addBtn.disabled = false;
    }
  }

  async function handleTroubleClick() {
    const { STRINGS } = SMAI.constants;
    const troubleBtn = byId('btn-trouble');
    troubleBtn.disabled = true;
    try {
      const res = await sendMessage({ type: 'RUN_DOCTOR_ON_ACTIVE' });
      if (!res || !res.ok) {
        renderDoctorReport(null, (res && res.error) || STRINGS.err.troubleshoot);
        return;
      }
      renderDoctorReport(res.report, '');
    } finally {
      troubleBtn.disabled = false;
    }
  }

  async function handleCopyReportClick() {
    if (!lastDoctorReport) return;
    const { STRINGS } = SMAI.constants;
    try {
      await navigator.clipboard.writeText(JSON.stringify(lastDoctorReport, null, 2));
      const copyBtn = byId('btn-copy-report');
      copyBtn.textContent = STRINGS.popup.copied;
      setTimeout(() => {
        copyBtn.textContent = STRINGS.popup.copyReport;
      }, 1200);
    } catch (_err) {
      // Ignore clipboard permission errors
    }
  }

  function init() {
    applyStaticStrings();
    byId('btn-start').addEventListener('click', handleStartClick);
    byId('btn-add-ai').addEventListener('click', handleAddAiClick);
    byId('chk-full-reply').addEventListener('change', handleSettingsChange);
    byId('chk-toasts').addEventListener('change', handleSettingsChange);
    byId('btn-copy-catchup').addEventListener('click', handleCopyCatchupClick);
    byId('btn-clear').addEventListener('click', handleClearClick);
    byId('btn-stop').addEventListener('click', handleStopClick);
    byId('btn-trouble').addEventListener('click', handleTroubleClick);
    byId('btn-copy-report').addEventListener('click', handleCopyReportClick);
    refreshState();
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', init);
  }

  SMAI.popup = {
    init,
    refreshState,
    renderStartView,
    renderActiveView,
    renderDoctorReport,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = SMAI.popup;
})();
