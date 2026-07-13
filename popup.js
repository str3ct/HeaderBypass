/* =====================================================================
 * HeaderBypass — popup (quick-toggle panel)
 * ---------------------------------------------------------------------
 * Compact master switch + per-rule enable toggles. Talks ONLY to
 * HF.Store (chrome.storage.local). The background worker observes
 * storage.onChanged and re-syncs declarativeNetRequest — the popup never
 * touches DNR directly.
 *
 * Depends on globals loaded by popup.html (in order):
 *   shared/constants.js  -> HF, HF.STORAGE_KEYS
 *   shared/storage.js    -> HF.Store
 * ===================================================================== */
'use strict';

(function () {
  /* ---- Local view state ------------------------------------------- */
  var state = {
    rules: [],          // Rule[] — mutated optimistically, then persisted
    global: true,       // master switch
  };

  /* ---- Cached element refs (filled in init) ----------------------- */
  var el = {};

  function byId(id) {
    return document.getElementById(id);
  }

  /** Small DOM helper — build elements with textContent (no HTML injection). */
  function makeEl(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  /* ---- Rendering -------------------------------------------------- */

  function renderGlobal() {
    el.globalToggle.checked = !!state.global;
    el.globalHint.hidden = !!state.global;
    el.listWrap.classList.toggle('is-global-off', !state.global);
  }

  function renderStatus() {
    var n = 0;
    if (state.global) {
      n = state.rules.filter(function (r) {
        return r.enabled === true;
      }).length;
    }
    el.statusLine.textContent = n + ' 条规则生效中';
  }

  function buildRow(rule) {
    var req = (rule.requestHeaders || []).length;
    var res = (rule.responseHeaders || []).length;

    var li = makeEl('li', 'hf-row');
    li.dataset.id = String(rule.id);

    var main = makeEl('div', 'hf-row-main');
    main.appendChild(makeEl('span', 'hf-row-name', rule.name || '(未命名规则)'));

    var badge = makeEl('span', 'hf-badge');
    badge.title = '请求头操作 ' + req + ' 项 · 响应头操作 ' + res + ' 项';
    badge.appendChild(makeEl('span', 'hf-badge-req', '↑' + req));
    badge.appendChild(makeEl('span', 'hf-badge-res', '↓' + res));
    main.appendChild(badge);

    var label = makeEl('label', 'switch switch-sm');
    label.title = '启用 / 停用此规则';
    var input = makeEl('input', 'rule-toggle');
    input.type = 'checkbox';
    input.checked = !!rule.enabled;
    input.dataset.id = String(rule.id);
    input.setAttribute('aria-label', '启用规则 ' + (rule.name || ''));
    label.appendChild(input);
    label.appendChild(makeEl('span', 'slider'));

    li.appendChild(main);
    li.appendChild(label);
    return li;
  }

  function renderList() {
    el.ruleList.innerHTML = '';
    if (!state.rules.length) {
      el.ruleList.hidden = true;
      el.emptyState.hidden = false;
      return;
    }
    el.ruleList.hidden = false;
    el.emptyState.hidden = true;
    state.rules.forEach(function (rule) {
      el.ruleList.appendChild(buildRow(rule));
    });
  }

  function render() {
    renderGlobal();
    renderList();
    renderStatus();
  }

  /* ---- Event handlers (every await is guarded) -------------------- */

  async function onGlobalChange(e) {
    var next = !!e.target.checked;
    var prev = state.global;
    state.global = next; // optimistic
    render();
    el.globalToggle.disabled = true;
    try {
      var saved = await HF.Store.setGlobalEnabled(next);
      state.global = typeof saved === 'boolean' ? saved : next;
    } catch (err) {
      console.error('[HeaderForge] setGlobalEnabled failed', err);
      state.global = prev; // revert
    } finally {
      el.globalToggle.disabled = false;
      render();
    }
  }

  async function onListChange(e) {
    var target = e.target;
    if (!target.classList || !target.classList.contains('rule-toggle')) return;

    var id = String(target.dataset.id);
    var rule = null;
    for (var i = 0; i < state.rules.length; i++) {
      if (String(state.rules[i].id) === id) {
        rule = state.rules[i];
        break;
      }
    }
    if (!rule) return;

    var prev = rule.enabled;
    rule.enabled = !!target.checked; // optimistic model update
    renderStatus();                  // reflect immediately

    target.disabled = true;
    try {
      await HF.Store.saveRules(state.rules);
    } catch (err) {
      console.error('[HeaderForge] saveRules failed', err);
      rule.enabled = prev;  // revert model
      target.checked = prev; // revert UI
    } finally {
      target.disabled = false;
      renderStatus();
    }
  }

  function onOpenOptions() {
    try {
      chrome.runtime.openOptionsPage();
    } catch (err) {
      console.error('[HeaderForge] openOptionsPage failed', err);
    }
  }

  /* ---- Init ------------------------------------------------------- */

  async function init() {
    el.globalToggle = byId('globalToggle');
    el.globalHint = byId('globalHint');
    el.statusLine = byId('statusLine');
    el.ruleList = byId('ruleList');
    el.listWrap = byId('listWrap');
    el.emptyState = byId('emptyState');
    el.openOptions = byId('openOptions');

    el.globalToggle.addEventListener('change', onGlobalChange);
    el.ruleList.addEventListener('change', onListChange);
    el.openOptions.addEventListener('click', onOpenOptions);

    render(); // paint skeleton from defaults before storage resolves

    try {
      if (!window.HF || !HF.Store) {
        throw new Error('HF.Store 未加载（shared/storage.js 缺失？）');
      }
      var results = await Promise.all([
        HF.Store.getRules(),
        HF.Store.getGlobalEnabled(),
      ]);
      state.rules = Array.isArray(results[0]) ? results[0] : [];
      state.global = typeof results[1] === 'boolean' ? results[1] : true;
      render();
    } catch (err) {
      console.error('[HeaderForge] init failed', err);
      el.statusLine.textContent =
        '加载失败：' + (err && err.message ? err.message : String(err));
    }
  }

  // popup.js is the last <script> in <body>, so the DOM is already parsed;
  // guard anyway in case it is ever moved into <head>.
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
