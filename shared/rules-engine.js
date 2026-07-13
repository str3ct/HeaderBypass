/* =====================================================================
 * HeaderBypass — shared/rules-engine.js
 * ---------------------------------------------------------------------
 * HF.Engine — PURE functions: rule validation + Rule → DNR conversion.
 * No DOM, no chrome.storage, no `this`. Every function is standalone and
 * refers to its siblings by local name only.
 *
 * Loaded as a CLASSIC script after shared/constants.js.
 * ===================================================================== */
(function (root) {
  'use strict';
  const HF = (root.HF = root.HF || {});
  const OPS = HF.OPERATIONS;
  const OP_LIST = HF.OP_LIST;
  const MATCH = HF.MATCH_TYPES;
  const ALL_TYPES = HF.RESOURCE_TYPES;

  /* ---- helpers ------------------------------------------------------- */

  function asArray(v) {
    return Array.isArray(v) ? v : [];
  }

  function isNonEmptyString(v) {
    return typeof v === 'string' && v.trim() !== '';
  }

  /** True when a HeaderOp carries a usable value (required for set/append). */
  function hasValue(op) {
    return (
      op.value !== undefined &&
      op.value !== null &&
      String(op.value).length > 0
    );
  }

  /** Validate one HeaderOp, pushing human-readable problems into `errors`. */
  function validateOp(op, where, errors) {
    const o = op || {};
    if (!isNonEmptyString(o.header)) {
      errors.push(where + ': header operation is missing a non-empty "header"');
    }
    if (OP_LIST.indexOf(o.operation) === -1) {
      errors.push(
        where + ': invalid operation "' + o.operation +
        '" (must be one of: ' + OP_LIST.join(', ') + ')'
      );
    }
    if (o.operation !== OPS.REMOVE && !hasValue(o)) {
      errors.push(
        where + ': operation "' + o.operation + '" on header "' +
        (o.header || '') + '" requires a value'
      );
    }
  }

  /* ---- public: validateRule ----------------------------------------- */

  function validateRule(rule) {
    const errors = [];
    const r = rule || {};

    if (!Number.isInteger(r.id) || r.id <= 0) {
      errors.push('id must be a positive integer');
    }
    if (!isNonEmptyString(r.name)) {
      errors.push('name must be a non-empty string');
    }

    const reqOps = asArray(r.requestHeaders);
    const resOps = asArray(r.responseHeaders);
    if (reqOps.length + resOps.length === 0) {
      errors.push('rule must define at least one request or response header operation');
    }

    reqOps.forEach((op) => validateOp(op, 'requestHeaders', errors));
    resOps.forEach((op) => validateOp(op, 'responseHeaders', errors));

    if (r.matchType === MATCH.REGEX && isNonEmptyString(r.urlFilter)) {
      try {
        // eslint-disable-next-line no-new
        new RegExp(r.urlFilter);
      } catch (e) {
        errors.push(
          'urlFilter is not a valid regular expression: ' +
          (e && e.message ? e.message : String(e))
        );
      }
    }

    return { ok: errors.length === 0, errors: errors };
  }

  /* ---- public: ruleToDnr -------------------------------------------- */

  /** Map HeaderOp[] → DNR header-op objects. `remove` carries no value. */
  function mapOps(ops) {
    const out = [];
    asArray(ops).forEach((op) => {
      const o = op || {};
      const header = String(o.header == null ? '' : o.header).trim();
      if (!header) return; // validateRule would have flagged this; stay defensive
      const mapped = { header: header, operation: o.operation };
      if (o.operation !== OPS.REMOVE) {
        mapped.value = String(o.value);
      }
      out.push(mapped);
    });
    return out;
  }

  function ruleToDnr(rule) {
    const r = rule || {};
    if (r.enabled === false) return null;
    if (!validateRule(r).ok) return null;

    const action = { type: 'modifyHeaders' };
    const reqOps = mapOps(r.requestHeaders);
    const resOps = mapOps(r.responseHeaders);
    if (reqOps.length) action.requestHeaders = reqOps;
    if (resOps.length) action.responseHeaders = resOps;

    const types = (Array.isArray(r.resourceTypes) && r.resourceTypes.length)
      ? r.resourceTypes
      : ALL_TYPES;
    const condition = { resourceTypes: types };

    const urlFilter = typeof r.urlFilter === 'string' ? r.urlFilter : '';
    if (r.matchType === MATCH.REGEX && urlFilter) {
      condition.regexFilter = urlFilter;
    } else if (urlFilter.trim() !== '') {
      condition.urlFilter = urlFilter.trim();
    }

    return {
      id: r.id,
      priority: r.priority || 1,
      action: action,
      condition: condition,
    };
  }

  /* ---- public: rulesToDnr ------------------------------------------- */

  function rulesToDnr(rules, globalEnabled) {
    if (globalEnabled === false) return [];
    if (!Array.isArray(rules)) return [];
    const out = [];
    rules.forEach((rule) => {
      const dnr = ruleToDnr(rule);
      if (dnr) out.push(dnr);
    });
    return out;
  }

  /* ---- attach -------------------------------------------------------- */

  HF.Engine = {
    validateRule: validateRule,
    ruleToDnr: ruleToDnr,
    rulesToDnr: rulesToDnr,
  };
})(typeof self !== 'undefined' ? self : this);
