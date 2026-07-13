/* =====================================================================
 * HeaderBypass — background service worker (classic MV3 script)
 * ---------------------------------------------------------------------
 * Single responsibility: keep chrome.declarativeNetRequest dynamic rules
 * in sync with the Rule[] persisted in chrome.storage.local.
 *
 * The worker is ephemeral — every entry point simply re-runs syncRules(),
 * which does a full remove-then-add. Rule counts are small, so this is fine.
 *
 * Depends on the global `HF` namespace (loaded via importScripts below):
 *   HF.Store.getRules()        -> Promise<Rule[]>
 *   HF.Store.getGlobalEnabled()-> Promise<boolean>
 *   HF.Engine.rulesToDnr(rules, globalEnabled) -> DnrRule[]
 *   HF.STORAGE_KEYS.{RULES,GLOBAL_ENABLED}
 * ===================================================================== */
'use strict';

importScripts(
  'shared/constants.js',
  'shared/storage.js',
  'shared/rules-engine.js'
);

/**
 * Rebuild all DNR dynamic rules from storage.
 * Never throws: any rejection is caught and logged so the worker survives.
 */
async function syncRules() {
  try {
    const rules = await HF.Store.getRules();
    const global = await HF.Store.getGlobalEnabled();
    const addRules = HF.Engine.rulesToDnr(rules, global);

    const existing = await chrome.declarativeNetRequest.getDynamicRules();
    const removeRuleIds = existing.map((r) => r.id);

    await chrome.declarativeNetRequest.updateDynamicRules({
      removeRuleIds,
      addRules,
    });

    console.log('[HeaderForge] synced ' + addRules.length + ' rules');
  } catch (e) {
    console.error('[HeaderForge] sync failed', e);
  }
}

/* ---- Entry points -----------------------------------------------------
 * Each one just re-syncs. Listeners must be registered synchronously at the
 * top level so Chrome can wake the worker for the event. */

chrome.runtime.onInstalled.addListener(() => {
  syncRules();
});

chrome.runtime.onStartup.addListener(() => {
  syncRules();
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local') return;
  if (
    Object.prototype.hasOwnProperty.call(changes, HF.STORAGE_KEYS.RULES) ||
    Object.prototype.hasOwnProperty.call(changes, HF.STORAGE_KEYS.GLOBAL_ENABLED)
  ) {
    syncRules();
  }
});
