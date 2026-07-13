/* =====================================================================
 * HeaderBypass — shared constants, schema & factories  (THE CONTRACT)
 * ---------------------------------------------------------------------
 * Loaded as a CLASSIC script everywhere (service worker via importScripts,
 * pages via <script src>). It attaches a single global namespace `HF`.
 *
 * Everything else in the extension codes against the symbols defined here.
 * Do not rename keys without updating every consumer.
 * ===================================================================== */
(function (root) {
  'use strict';
  const HF = (root.HF = root.HF || {});

  HF.VERSION = '1.0.0';

  /* ---- chrome.storage.local keys ----------------------------------- */
  HF.STORAGE_KEYS = {
    RULES: 'hf_rules',               // Rule[]  — array of rule objects
    GLOBAL_ENABLED: 'hf_global_enabled', // boolean — master switch
    ID_SEQ: 'hf_id_seq',             // number  — monotonic DNR rule id source
  };

  /* ---- Header operation enums -------------------------------------- */
  HF.OPERATIONS = { SET: 'set', REMOVE: 'remove', APPEND: 'append' };
  HF.OP_LIST = ['set', 'remove', 'append'];

  /* ---- URL match modes --------------------------------------------- */
  HF.MATCH_TYPES = { URL_FILTER: 'urlFilter', REGEX: 'regex' };

  /* ---- DNR resource types usable in a rule condition ---------------- */
  HF.RESOURCE_TYPES = [
    'main_frame', 'sub_frame', 'stylesheet', 'script', 'image',
    'font', 'object', 'xmlhttprequest', 'ping', 'media',
    'websocket', 'other',
  ];

  /* ---- Headers Chrome restricts / that are risky to rewrite ---------
   * Used by the UI to WARN (not hard-block). substring match, lowercase. */
  HF.PROTECTED_HEADERS = [
    'host', 'cookie', 'set-cookie', 'authorization', 'proxy-authorization',
    'content-length', 'connection', 'keep-alive', 'upgrade', 'te',
    'trailer', 'transfer-encoding', 'sec-', 'origin',
  ];

  /* ===================================================================
   * DATA MODEL
   * -------------------------------------------------------------------
   * HeaderOp: { header:string, operation:'set'|'remove'|'append', value:string }
   *           value is ignored (and omitted on the wire) when operation==='remove'.
   *
   * Rule: {
   *   id:            number   // positive int, assigned by HF.Store.nextId()
   *   enabled:       boolean  // per-rule switch
   *   name:          string
   *   priority:      number   // DNR priority, default 1
   *   matchType:     'urlFilter' | 'regex'
   *   urlFilter:     string   // DNR urlFilter syntax (e.g. '||example.com^')
   *                           //   OR a regex when matchType==='regex'.
   *                           //   EMPTY  => matches all URLs (of the selected types)
   *   resourceTypes: string[] // subset of HF.RESOURCE_TYPES; EMPTY => all types
   *   requestHeaders:  HeaderOp[]
   *   responseHeaders: HeaderOp[]
   * }
   * =================================================================== */

  /** Build a HeaderOp with defaults. */
  HF.createHeaderOp = function (partial) {
    return Object.assign(
      { header: '', operation: HF.OPERATIONS.SET, value: '' },
      partial || {}
    );
  };

  /** Build a full Rule with sane defaults (id still 0 — assign via Store.nextId). */
  HF.createRule = function (partial) {
    return Object.assign(
      {
        id: 0,
        enabled: true,
        name: 'New Rule',
        priority: 1,
        matchType: HF.MATCH_TYPES.URL_FILTER,
        urlFilter: '',
        resourceTypes: [],
        requestHeaders: [],
        responseHeaders: [],
      },
      partial || {}
    );
  };

  /** True if a header name looks protected/risky (UI warning helper). */
  HF.isProtectedHeader = function (name) {
    const n = String(name || '').toLowerCase();
    if (!n) return false;
    return HF.PROTECTED_HEADERS.some((p) => n === p || n.indexOf(p) === 0);
  };
})(typeof self !== 'undefined' ? self : this);
