/* =====================================================================
 * HeaderBypass — shared/storage.js
 * ---------------------------------------------------------------------
 * HF.Store — async access layer over `chrome.storage.local`.
 * Every method returns a Promise. Codes against the keys defined in
 * HF.STORAGE_KEYS (shared/constants.js — THE CONTRACT).
 *
 * Loaded as a CLASSIC script (SW via importScripts, pages via <script>).
 * No DOM access here; storage only.
 * ===================================================================== */
(function (root) {
  'use strict';
  const HF = (root.HF = root.HF || {});
  const KEYS = HF.STORAGE_KEYS;

  /* ---- low-level Promise wrappers around chrome.storage.local ------- */

  function storageGet(keys) {
    return new Promise((resolve) => {
      chrome.storage.local.get(keys, (result) => {
        // Swallow lastError: callers apply their own defaults, so a failed
        // read degrades to "nothing stored" rather than throwing.
        void chrome.runtime.lastError;
        resolve(result || {});
      });
    });
  }

  function storageSet(items) {
    return new Promise((resolve) => {
      chrome.storage.local.set(items, () => {
        void chrome.runtime.lastError;
        resolve();
      });
    });
  }

  /* ---- public API ---------------------------------------------------- */

  HF.Store = {
    /** All persisted rules. Defaults to an empty array. */
    getRules: async function () {
      const res = await storageGet(KEYS.RULES);
      const rules = res[KEYS.RULES];
      return Array.isArray(rules) ? rules : [];
    },

    /** Persist the full rule list; resolves with the list that was saved. */
    saveRules: async function (rules) {
      const list = Array.isArray(rules) ? rules : [];
      await storageSet({ [KEYS.RULES]: list });
      return list;
    },

    /** Master switch. Defaults to true; false ONLY when explicitly stored. */
    getGlobalEnabled: async function () {
      const res = await storageGet(KEYS.GLOBAL_ENABLED);
      return res[KEYS.GLOBAL_ENABLED] === false ? false : true;
    },

    /** Set the master switch; resolves with the normalized boolean. */
    setGlobalEnabled: async function (v) {
      const enabled = Boolean(v);
      await storageSet({ [KEYS.GLOBAL_ENABLED]: enabled });
      return enabled;
    },

    /**
     * Monotonic id source, used as the DNR ruleId. Reads ID_SEQ (default 1),
     * persists ID_SEQ+1, and returns the id that was handed out.
     */
    nextId: async function () {
      const res = await storageGet(KEYS.ID_SEQ);
      let id = res[KEYS.ID_SEQ];
      if (typeof id !== 'number' || !isFinite(id) || id < 1) {
        id = 1;
      }
      id = Math.floor(id);
      await storageSet({ [KEYS.ID_SEQ]: id + 1 });
      return id;
    },
  };
})(typeof self !== 'undefined' ? self : this);
