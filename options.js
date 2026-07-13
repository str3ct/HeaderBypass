/* =====================================================================
 * HeaderBypass — options page controller
 * ---------------------------------------------------------------------
 * Renders the rule list + editor, persists via HF.Store, validates via
 * HF.Engine, seeds via HF.TEMPLATES. No inline handlers: every click is
 * delegated off a stable ancestor using data-action attributes.
 *
 * Depends on (loaded before this file, see options.html):
 *   shared/constants.js  -> HF (model + factories + enums)
 *   shared/storage.js    -> HF.Store   (getRules/saveRules/nextId ...)
 *   shared/rules-engine.js-> HF.Engine  (validateRule ...)
 *   shared/templates.js  -> HF.TEMPLATES
 * ===================================================================== */
(function () {
  'use strict';

  var OP_LABELS = { set: '设置', remove: '删除', append: '追加' };

  /* ---- app state --------------------------------------------------- */
  var state = {
    rules: [],          // persisted rules (from HF.Store)
    draft: null,        // rule currently open in the editor (a clone)
    selectedId: null,   // persisted id being edited (number), or null
    isNew: false,       // draft not yet persisted
    dirty: false,       // draft diverges from persisted version
  };

  /* ---- tiny DOM helpers ------------------------------------------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v == null) return;
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = v;
        else if (k === 'html') node.innerHTML = v;
        else if (k === 'dataset') Object.assign(node.dataset, v);
        else node.setAttribute(k, v);
      });
    }
    if (children != null) appendChildren(node, children);
    return node;
  }
  function appendChildren(node, children) {
    if (Array.isArray(children)) {
      children.forEach(function (c) { if (c != null) node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    } else if (children instanceof Node) {
      node.appendChild(children);
    } else {
      node.appendChild(document.createTextNode(String(children)));
    }
  }
  function clone(obj) { return JSON.parse(JSON.stringify(obj)); }

  /* ---- toast ------------------------------------------------------- */
  var toastTimer = null;
  function toast(msg, kind) {
    var t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.className = 'toast show' + (kind ? ' ' + kind : '');
    t.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      t.className = 'toast';
      t.hidden = true;
    }, 2600);
  }

  /* ===================================================================
   * Boot
   * =================================================================== */
  document.addEventListener('DOMContentLoaded', init);

  function init() {
    if (!window.HF) {
      toast('缺少共享脚本（HF 命名空间），请检查加载顺序。', 'error');
      return;
    }
    bindEvents();
    renderPresetSelect();
    refreshList();
  }

  /* ===================================================================
   * Rule list
   * =================================================================== */
  function refreshList() {
    if (!HF.Store) { toast('缺少 HF.Store，无法读取规则。', 'error'); return; }
    return Promise.resolve()
      .then(function () { return HF.Store.getRules(); })
      .then(function (rules) {
        state.rules = Array.isArray(rules) ? rules : [];
        renderList();
      })
      .catch(function (err) {
        console.error('[HeaderForge] getRules failed:', err);
        toast('读取规则失败：' + (err && err.message ? err.message : err), 'error');
      });
  }

  function renderList() {
    var list = $('#rule-list');
    var empty = $('#list-empty');
    var count = $('#rule-count');
    if (!list) return;
    list.innerHTML = '';
    count.textContent = String(state.rules.length);

    if (!state.rules.length) {
      if (empty) empty.hidden = false;
      return;
    }
    if (empty) empty.hidden = true;

    state.rules.forEach(function (rule) {
      list.appendChild(renderRuleCard(rule));
    });
  }

  function renderRuleCard(rule) {
    var reqCount = (rule.requestHeaders || []).length;
    var resCount = (rule.responseHeaders || []).length;
    var matchLabel = rule.matchType === HF.MATCH_TYPES.REGEX ? '正则' : 'urlFilter';
    var urlText = rule.urlFilter ? rule.urlFilter : '全部 URL';
    var typeCount = (rule.resourceTypes || []).length;
    var typeText = typeCount ? typeCount + ' 类资源' : '全部类型';

    var card = el('div', {
      class: 'rule-card' +
        (rule.id === state.selectedId ? ' active' : '') +
        (rule.enabled ? '' : ' disabled'),
      role: 'listitem',
      dataset: { action: 'select', id: String(rule.id) },
    });

    // top row: name + enable toggle
    var top = el('div', { class: 'rule-card-top' });
    top.appendChild(el('span', { class: 'rule-card-name', text: rule.name || '未命名规则' }));

    var mini = el('label', { class: 'mini-switch', title: rule.enabled ? '已启用' : '已停用' });
    var miniInput = el('input', { type: 'checkbox', dataset: { action: 'toggle', id: String(rule.id) } });
    miniInput.checked = !!rule.enabled;
    mini.appendChild(miniInput);
    mini.appendChild(el('span', { class: 'mini-track' }));
    top.appendChild(mini);
    card.appendChild(top);

    // meta row: match summary + op counts
    var meta = el('div', { class: 'rule-card-meta' });
    meta.appendChild(el('span', { class: 'rule-card-url', text: matchLabel + ' · ' + urlText }));
    meta.appendChild(el('span', { class: 'chip chip-all', text: typeText }));
    var ops = el('span', { class: 'rule-card-ops' });
    ops.appendChild(el('span', { class: 'chip chip-req', text: '请求 ' + reqCount }));
    ops.appendChild(el('span', { class: 'chip chip-res', text: '响应 ' + resCount }));
    meta.appendChild(ops);
    card.appendChild(meta);

    // action buttons
    var actions = el('div', { class: 'rule-card-actions' });
    actions.appendChild(el('button', { type: 'button', class: 'link-btn', text: '编辑', dataset: { action: 'edit', id: String(rule.id) } }));
    actions.appendChild(el('button', { type: 'button', class: 'link-btn', text: '复制', dataset: { action: 'duplicate', id: String(rule.id) } }));
    actions.appendChild(el('button', { type: 'button', class: 'link-btn danger', text: '删除', dataset: { action: 'delete', id: String(rule.id) } }));
    card.appendChild(actions);

    return card;
  }

  /* ===================================================================
   * Editor
   * =================================================================== */
  function openEditor(rule, opts) {
    opts = opts || {};
    state.draft = clone(rule);
    state.selectedId = opts.isNew ? null : rule.id;
    state.isNew = !!opts.isNew;
    state.dirty = false;

    $('#editor-empty').hidden = true;
    $('#editor').hidden = false;
    $('#editor-errors').hidden = true;

    renderEditor();
    renderList(); // refresh active highlight
  }

  function closeEditor() {
    state.draft = null;
    state.selectedId = null;
    state.isNew = false;
    state.dirty = false;
    $('#editor').hidden = true;
    $('#editor-empty').hidden = false;
    $('#editor-errors').hidden = true;
    renderList();
  }

  function renderEditor() {
    var d = state.draft;
    if (!d) return;

    $('#f-name').value = d.name || '';
    $('#f-enabled').checked = !!d.enabled;

    // match type radios
    var radios = document.querySelectorAll('input[name="matchType"]');
    Array.prototype.forEach.call(radios, function (r) {
      r.checked = (r.value === (d.matchType || HF.MATCH_TYPES.URL_FILTER));
    });
    syncMatchTypeUI();

    $('#f-urlfilter').value = d.urlFilter || '';

    renderResourceTypes(d.resourceTypes || []);
    renderOps('requestHeaders', d.requestHeaders || []);
    renderOps('responseHeaders', d.responseHeaders || []);

    $('#editor-foot-hint').textContent = state.isNew ? '新规则（尚未保存）' : ('规则 ID ' + d.id);
  }

  function syncMatchTypeUI() {
    var isRegex = (state.draft && state.draft.matchType) === HF.MATCH_TYPES.REGEX;
    var input = $('#f-urlfilter');
    var help = $('#urlfilter-help');
    if (!input || !help) return;
    if (isRegex) {
      input.placeholder = '^https?://api\\.example\\.com/';
      help.innerHTML = '留空 = 匹配全部 URL。正则示例：<code>^https?://api\\.example\\.com/</code>';
    } else {
      input.placeholder = '||example.com^';
      help.innerHTML = '留空 = 匹配全部 URL。urlFilter 语法示例：<code>||example.com^</code>';
    }
  }

  function renderResourceTypes(selected) {
    var grid = $('#f-resourcetypes');
    if (!grid) return;
    grid.innerHTML = '';
    HF.RESOURCE_TYPES.forEach(function (rt) {
      var on = selected.indexOf(rt) !== -1;
      var label = el('label', { class: 'check' + (on ? ' checked' : '') });
      var input = el('input', { type: 'checkbox', value: rt, dataset: { action: 'rtype', value: rt } });
      input.checked = on;
      label.appendChild(input);
      label.appendChild(document.createTextNode(rt));
      grid.appendChild(label);
    });
  }

  function renderOps(kind, ops) {
    var container = kind === 'requestHeaders' ? $('#ops-request') : $('#ops-response');
    if (!container) return;
    container.innerHTML = '';
    ops.forEach(function (op, idx) {
      container.appendChild(renderOpRow(kind, op, idx));
    });
    updateOpsEmpty(kind, ops.length);
  }

  function renderOpRow(kind, op, idx) {
    var isRemove = op.operation === HF.OPERATIONS.REMOVE;
    var isProtected = HF.isProtectedHeader(op.header);

    var row = el('div', {
      class: 'op-row' + (isProtected ? ' protected' : ''),
      dataset: { kind: kind, index: String(idx) },
    });

    // header name
    var nameInput = el('input', {
      class: 'input mono', type: 'text', placeholder: '头名称，如 X-Custom',
      value: op.header || '', autocomplete: 'off', spellcheck: 'false',
      dataset: { action: 'op-header', kind: kind, index: String(idx) },
    });
    row.appendChild(nameInput);

    // operation select
    var select = el('select', { class: 'input select', dataset: { action: 'op-operation', kind: kind, index: String(idx) } });
    HF.OP_LIST.forEach(function (o) {
      var opt = el('option', { value: o, text: OP_LABELS[o] || o });
      if (o === op.operation) opt.selected = true;
      select.appendChild(opt);
    });
    row.appendChild(select);

    // value input
    var valueInput = el('input', {
      class: 'input mono op-value', type: 'text', placeholder: isRemove ? '（删除操作无需值）' : '头值',
      value: op.value || '', autocomplete: 'off', spellcheck: 'false',
      dataset: { action: 'op-value', kind: kind, index: String(idx) },
    });
    valueInput.disabled = isRemove;
    row.appendChild(valueInput);

    // delete row button
    row.appendChild(el('button', {
      type: 'button', class: 'icon-btn', title: '删除该行', text: '✕',
      dataset: { action: 'remove-op', kind: kind, index: String(idx) },
    }));

    // protected warning (full-width under row)
    row.appendChild(el('div', { class: 'op-warn', html: '⚠ 该头可能受浏览器限制，改写可能无效' }));

    return row;
  }

  function updateOpsEmpty(kind, count) {
    var hint = document.querySelector('.ops-empty[data-empty="' + kind + '"]');
    if (hint) hint.hidden = count > 0;
  }

  /* ===================================================================
   * Draft mutations (called from input/change handlers)
   * =================================================================== */
  function addHeaderOp(kind) {
    if (!state.draft) return;
    var arr = state.draft[kind] || (state.draft[kind] = []);
    arr.push(HF.createHeaderOp());
    renderOps(kind, arr);
    state.dirty = true;
    // focus the new row's header input
    var container = kind === 'requestHeaders' ? $('#ops-request') : $('#ops-response');
    var rows = container.querySelectorAll('.op-row');
    var last = rows[rows.length - 1];
    if (last) { var inp = last.querySelector('[data-action="op-header"]'); if (inp) inp.focus(); }
  }

  function updateOp(kind, index, field, value) {
    if (!state.draft) return;
    var arr = state.draft[kind];
    if (!arr || !arr[index]) return;
    arr[index][field] = value;
    state.dirty = true;
    if (field === 'operation') {
      // re-render to toggle value disabled state (and label)
      renderOps(kind, arr);
    } else if (field === 'header') {
      // toggle protected styling without full re-render (keeps focus)
      refreshRowProtected(kind, index);
    }
  }

  function refreshRowProtected(kind, index) {
    var container = kind === 'requestHeaders' ? $('#ops-request') : $('#ops-response');
    if (!container) return;
    var row = container.querySelector('.op-row[data-index="' + index + '"]');
    if (!row) return;
    var op = state.draft[kind][index];
    row.classList.toggle('protected', HF.isProtectedHeader(op.header));
  }

  function removeOp(kind, index) {
    if (!state.draft) return;
    var arr = state.draft[kind];
    if (!arr) return;
    arr.splice(index, 1);
    renderOps(kind, arr);
    state.dirty = true;
  }

  function toggleResourceType(value, checked) {
    if (!state.draft) return;
    var set = state.draft.resourceTypes || (state.draft.resourceTypes = []);
    var i = set.indexOf(value);
    if (checked && i === -1) set.push(value);
    if (!checked && i !== -1) set.splice(i, 1);
    // reflect checked style on the wrapping label
    var box = document.querySelector('#f-resourcetypes input[value="' + value + '"]');
    if (box && box.parentElement) box.parentElement.classList.toggle('checked', checked);
    state.dirty = true;
  }

  /* ===================================================================
   * Preset picker (single compact <select>, grouped by category)
   * -------------------------------------------------------------------
   * 52 条预设平铺成筹码会让编辑器过高；改为一个按分类 optgroup 分组的
   * 下拉框，选中即经 insertPreset() 追加，随后复位到占位项以便重复添加。
   * ↑ = 注入请求头，↓ = 改写响应头。
   * =================================================================== */
  function renderPresetSelect() {
    var sel = $('#preset-select');
    if (!sel) return;
    sel.innerHTML = '';

    var templates = Array.isArray(HF.TEMPLATES) ? HF.TEMPLATES : [];

    // 占位项（禁用 + 默认选中）
    sel.appendChild(el('option', {
      value: '',
      disabled: 'disabled',
      selected: 'selected',
      text: templates.length
        ? ('＋ 选择预设插入…（共 ' + templates.length + ' 条）')
        : '（无可用预设）',
    }));
    if (!templates.length) return;

    // group by `group`, preserving first-seen order
    var groups = {};
    var order = [];
    templates.forEach(function (t, i) {
      var g = t.group || '其他';
      if (!groups[g]) { groups[g] = []; order.push(g); }
      groups[g].push({ t: t, i: i });
    });

    order.forEach(function (g) {
      var og = el('optgroup', { label: g });
      groups[g].forEach(function (entry) {
        var isRes = !!entry.t.responseHeaders;
        var isReq = !!entry.t.requestHeaders;
        var prefix = (isRes && !isReq) ? '↓ ' : '↑ ';
        og.appendChild(el('option', {
          value: String(entry.i),
          text: prefix + (entry.t.label || ('预设 ' + entry.i)),
        }));
      });
      sel.appendChild(og);
    });
  }

  function insertPreset(index) {
    if (!state.draft) { toast('请先新建或选择一条规则。', 'error'); return; }
    var templates = Array.isArray(HF.TEMPLATES) ? HF.TEMPLATES : [];
    var tpl = templates[index];
    if (!tpl) return;
    if (tpl.requestHeaders) {
      var req = state.draft.requestHeaders || (state.draft.requestHeaders = []);
      tpl.requestHeaders.forEach(function (op) { req.push(HF.createHeaderOp(clone(op))); });
    }
    if (tpl.responseHeaders) {
      var res = state.draft.responseHeaders || (state.draft.responseHeaders = []);
      tpl.responseHeaders.forEach(function (op) { res.push(HF.createHeaderOp(clone(op))); });
    }
    renderOps('requestHeaders', state.draft.requestHeaders);
    renderOps('responseHeaders', state.draft.responseHeaders);
    state.dirty = true;
    toast('已添加：' + tpl.label, 'success');
  }

  /* ===================================================================
   * Persist helpers
   * =================================================================== */
  function persist(rules, done) {
    return Promise.resolve()
      .then(function () { return HF.Store.saveRules(rules); })
      .then(function () {
        state.rules = rules;
        renderList();
        if (done) done();
      })
      .catch(function (err) {
        console.error('[HeaderForge] saveRules failed:', err);
        toast('保存失败：' + (err && err.message ? err.message : err), 'error');
      });
  }

  function saveDraft() {
    var d = state.draft;
    if (!d) return;

    var result = HF.Engine && HF.Engine.validateRule
      ? HF.Engine.validateRule(clone(d))
      : { ok: true, errors: [] };

    if (!result || result.ok === false) {
      showErrors(result && result.errors ? result.errors : ['规则校验未通过']);
      return;
    }
    clearErrors();

    var next = state.rules.slice();
    if (state.isNew) {
      next.push(d);
    } else {
      var idx = indexOfRule(d.id);
      if (idx === -1) { toast('找不到原规则，可能已被删除。', 'error'); return; }
      next[idx] = d;
    }

    persist(next, function () {
      var savedId = d.id;
      state.isNew = false;
      state.selectedId = savedId;
      state.draft = clone(d);
      state.dirty = false;
      $('#editor-foot-hint').textContent = '规则 ID ' + savedId;
      renderList();
      toast('已保存：' + (d.name || '未命名规则'), 'success');
    });
  }

  function indexOfRule(id) {
    for (var i = 0; i < state.rules.length; i++) {
      if (state.rules[i].id === id) return i;
    }
    return -1;
  }

  function showErrors(errors) {
    var box = $('#editor-errors');
    if (!box) return;
    box.innerHTML = '';
    box.appendChild(el('div', { class: 'errors-title', text: '无法保存，请修正以下问题：' }));
    var ul = el('ul');
    (errors && errors.length ? errors : ['未知校验错误']).forEach(function (e) {
      ul.appendChild(el('li', { text: e }));
    });
    box.appendChild(ul);
    box.hidden = false;
    box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function clearErrors() {
    var box = $('#editor-errors');
    if (box) { box.hidden = true; box.innerHTML = ''; }
  }

  /* ===================================================================
   * Rule CRUD actions (from list + toolbar)
   * =================================================================== */
  function addRule() {
    if (!ensureCanLeave()) return;
    if (!HF.Store) { toast('缺少 HF.Store，无法分配规则 ID。', 'error'); return; }
    return Promise.resolve()
      .then(function () { return HF.Store.nextId(); })
      .then(function (id) {
        var rule = HF.createRule({ id: id, name: '新建规则' });
        openEditor(rule, { isNew: true });
        $('#f-name').focus();
        $('#f-name').select();
      })
      .catch(function (err) {
        console.error('[HeaderForge] nextId failed:', err);
        toast('分配规则 ID 失败：' + (err && err.message ? err.message : err), 'error');
      });
  }

  function selectRule(id) {
    if (!ensureCanLeave()) return;
    var rule = findRule(id);
    if (!rule) { toast('规则不存在或已被删除。', 'error'); return; }
    openEditor(rule, { isNew: false });
  }

  function findRule(id) {
    var num = typeof id === 'string' ? parseInt(id, 10) : id;
    for (var i = 0; i < state.rules.length; i++) {
      if (state.rules[i].id === num) return state.rules[i];
    }
    return null;
  }

  function deleteRule(id) {
    var rule = findRule(id);
    if (!rule) { toast('规则不存在。', 'error'); return; }
    if (!window.confirm('确定删除规则「' + (rule.name || '未命名') + '」吗？此操作不可撤销。')) return;
    var num = typeof id === 'string' ? parseInt(id, 10) : id;
    var next = state.rules.filter(function (r) { return r.id !== num; });
    persist(next, function () {
      if (state.selectedId === num) closeEditor();
      toast('已删除规则', 'success');
    });
  }

  function duplicateRule(id) {
    var rule = findRule(id);
    if (!rule) { toast('规则不存在。', 'error'); return; }
    return Promise.resolve()
      .then(function () { return HF.Store.nextId(); })
      .then(function (newId) {
        var copy = clone(rule);
        copy.id = newId;
        copy.name = (copy.name || '未命名') + '（副本）';
        var next = state.rules.slice();
        var at = indexOfRule(typeof id === 'string' ? parseInt(id, 10) : id);
        next.splice(at + 1, 0, copy);
        persist(next, function () { toast('已复制为「' + copy.name + '」', 'success'); });
      })
      .catch(function (err) {
        console.error('[HeaderForge] duplicate failed:', err);
        toast('复制失败：' + (err && err.message ? err.message : err), 'error');
      });
  }

  function toggleRule(id, enabled) {
    var num = typeof id === 'string' ? parseInt(id, 10) : id;
    var next = state.rules.map(function (r) {
      if (r.id === num) { var c = clone(r); c.enabled = enabled; return c; }
      return r;
    });
    persist(next, function () {
      // keep editor in sync if it is the open rule
      if (state.draft && state.draft.id === num) {
        state.draft.enabled = enabled;
        $('#f-enabled').checked = enabled;
      }
    });
  }

  /* ===================================================================
   * Import / Export
   * =================================================================== */
  function exportRules() {
    try {
      var data = JSON.stringify(state.rules, null, 2);
      var blob = new Blob([data], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
      var a = el('a', { href: url, download: 'header-forge-rules-' + stamp + '.json' });
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      toast('已导出 ' + state.rules.length + ' 条规则', 'success');
    } catch (err) {
      console.error('[HeaderForge] export failed:', err);
      toast('导出失败：' + (err && err.message ? err.message : err), 'error');
    }
  }

  function triggerImport() {
    var input = $('#import-file');
    if (input) input.click();
  }

  function handleImportFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var parsed;
      try {
        parsed = JSON.parse(String(reader.result));
      } catch (err) {
        toast('导入失败：JSON 解析错误（' + err.message + '）', 'error');
        return;
      }
      if (!Array.isArray(parsed)) {
        toast('导入失败：文件内容不是规则数组。', 'error');
        return;
      }
      applyImport(parsed);
    };
    reader.onerror = function () { toast('导入失败：无法读取文件。', 'error'); };
    reader.readAsText(file);
  }

  // Sequentially allocate fresh ids, normalize each rule, then save once.
  function applyImport(items) {
    var normalized = [];
    return items.reduce(function (p, item) {
      return p.then(function () {
        return Promise.resolve(HF.Store.nextId()).then(function (id) {
          normalized.push(HF.createRule(Object.assign({}, item, { id: id })));
        });
      });
    }, Promise.resolve())
      .then(function () {
        var next = state.rules.concat(normalized);
        return persist(next, function () {
          toast('已导入 ' + normalized.length + ' 条规则', 'success');
        });
      })
      .catch(function (err) {
        console.error('[HeaderForge] import failed:', err);
        toast('导入失败：' + (err && err.message ? err.message : err), 'error');
      });
  }

  /* ===================================================================
   * Unsaved-changes guard
   * =================================================================== */
  function ensureCanLeave() {
    if (!state.draft || !state.dirty) return true;
    return window.confirm('当前编辑尚未保存，放弃修改并继续吗？');
  }

  /* ===================================================================
   * Event wiring (all delegated; no inline handlers)
   * =================================================================== */
  function bindEvents() {
    // ---- global click delegation for data-action elements ----
    document.addEventListener('click', function (e) {
      // Let the card enable-toggle be handled by its own change event;
      // never let a click on it fall through to the card's "select".
      if (e.target.closest('.mini-switch')) return;

      var target = e.target.closest('[data-action]');
      if (!target) return;
      var action = target.dataset.action;
      var id = target.dataset.id;

      switch (action) {
        case 'add-rule': addRule(); break;
        case 'import': triggerImport(); break;
        case 'export': exportRules(); break;
        case 'select': selectRule(id); break;
        case 'edit': e.stopPropagation(); selectRule(id); break;
        case 'duplicate': e.stopPropagation(); duplicateRule(id); break;
        case 'delete': e.stopPropagation(); deleteRule(id); break;
        case 'add-op': addHeaderOp(target.dataset.kind); break;
        case 'remove-op': removeOp(target.dataset.kind, parseInt(target.dataset.index, 10)); break;
        case 'save': saveDraft(); break;
        case 'cancel':
          if (ensureCanLeave()) closeEditor();
          break;
        default: break;
      }
    });

    // ---- change events (delegated) ----
    document.addEventListener('change', function (e) {
      var t = e.target;

      // enable toggle (both card mini-switch and editor switch share data-action? no—editor is #f-enabled)
      if (t.id === 'f-enabled') {
        if (state.draft) { state.draft.enabled = t.checked; state.dirty = true; }
        return;
      }

      // match type radios
      if (t.name === 'matchType') {
        if (state.draft) { state.draft.matchType = t.value; state.dirty = true; syncMatchTypeUI(); }
        return;
      }

      // resource type checkboxes
      if (t.dataset && t.dataset.action === 'rtype') {
        toggleResourceType(t.dataset.value, t.checked);
        return;
      }

      // op operation select
      if (t.dataset && t.dataset.action === 'op-operation') {
        updateOp(t.dataset.kind, parseInt(t.dataset.index, 10), 'operation', t.value);
        return;
      }

      // card mini enable toggle
      if (t.dataset && t.dataset.action === 'toggle') {
        toggleRule(t.dataset.id, t.checked);
        return;
      }
    });

    // ---- input events (delegated, text fields) ----
    document.addEventListener('input', function (e) {
      var t = e.target;
      if (!t.dataset) return;
      var action = t.dataset.action;
      if (action === 'op-header') {
        updateOp(t.dataset.kind, parseInt(t.dataset.index, 10), 'header', t.value);
      } else if (action === 'op-value') {
        updateOp(t.dataset.kind, parseInt(t.dataset.index, 10), 'value', t.value);
      }
    });

    // preset picker — 选中一条即追加其头操作，随后复位到占位项
    var presetSel = $('#preset-select');
    if (presetSel) {
      presetSel.addEventListener('change', function (e) {
        var v = e.target.value;
        if (v === '' || v == null) return;
        insertPreset(parseInt(v, 10));
        e.target.value = ''; // 复位，便于重复添加同一条
      });
    }

    // name field
    var nameInput = $('#f-name');
    if (nameInput) {
      nameInput.addEventListener('input', function (e) {
        if (state.draft) { state.draft.name = e.target.value; state.dirty = true; }
      });
    }

    // urlFilter field
    var urlInput = $('#f-urlfilter');
    if (urlInput) {
      urlInput.addEventListener('input', function (e) {
        if (state.draft) { state.draft.urlFilter = e.target.value; state.dirty = true; }
      });
    }

    // import file picker
    var fileInput = $('#import-file');
    if (fileInput) {
      fileInput.addEventListener('change', function (e) {
        var file = e.target.files && e.target.files[0];
        if (file) handleImportFile(file);
        e.target.value = ''; // allow re-importing same file
      });
    }
  }
})();
