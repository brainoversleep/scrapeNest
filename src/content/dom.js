/*
 * DOM helpers: robust CSS selector generation, value reading, visibility.
 * Pure DOM – no chrome.* APIs – so it can be unit tested in a normal page.
 */
(function (root) {
  'use strict';
  const SN = (root.ScrapeNest = root.ScrapeNest || {});
  if (SN.dom) return;
  const { cleanText } = SN.core;
  const dom = {};

  const STATE_CLASSES = new Set([
    'active', 'selected', 'current', 'open', 'opened', 'closed', 'hover', 'focus', 'focused',
    'visible', 'hidden', 'show', 'shown', 'first', 'last', 'odd', 'even', 'disabled', 'loaded',
    'loading', 'lazyloaded', 'lazyload', 'collapsed', 'expanded', 'checked', 'in', 'fade'
  ]);

  /** Heuristic: is this class name stable (hand written) rather than generated/hashed or stateful? */
  dom.isStableClass = function isStableClass(c) {
    if (!c || c.length > 40) return false;
    if (STATE_CLASSES.has(c.toLowerCase())) return false;
    if (/^(sn-|css-|sc-|jsx-|emotion-|svelte-|ng-|is-|has-|js-|_)/.test(c)) return false;
    if (/\d{3,}/.test(c)) return false; // ids baked into classes
    if (/__[A-Za-z0-9_-]{5,}$/.test(c)) return false; // CSS modules: title__a8f3k
    if (/[0-9]/.test(c) && /[a-z]/i.test(c) && c.length >= 6 && !/[-_]/.test(c)) return false; // a1B2c3
    if (/[A-Z]/.test(c) && /[a-z]/.test(c) && /[0-9]/.test(c)) return false;
    return /^[A-Za-z_-][\w-]*$/.test(c);
  };

  dom.isStableId = function isStableId(id) {
    if (!id || id.length > 50) return false;
    if (/\d{3,}/.test(id)) return false;
    if (/^(ember|react|ext-gen|yui|ui-id|j_id|radix|headlessui|mui|:r)/i.test(id)) return false;
    if (/[:.]/.test(id)) return false;
    return /^[A-Za-z][\w-]*$/.test(id);
  };

  dom.stableClasses = function stableClasses(el, max) {
    const out = [];
    for (const c of el.classList || []) {
      if (dom.isStableClass(c)) out.push(c);
    }
    out.sort();
    return out.slice(0, max || 3);
  };

  /** Tag + stable classes, e.g. "div.card.product". Used to group "similar" siblings. */
  dom.signature = function signature(el) {
    const tag = el.tagName.toLowerCase();
    return tag + dom.stableClasses(el).map((c) => '.' + CSS.escape(c)).join('');
  };

  dom.nthOfType = function nthOfType(el) {
    let i = 1;
    for (let s = el.previousElementSibling; s; s = s.previousElementSibling) {
      if (s.tagName === el.tagName) i++;
    }
    return i;
  };

  function safeAll(scope, sel) {
    try {
      return scope.querySelectorAll(sel);
    } catch (_) {
      return [];
    }
  }

  dom.safeQuery = function safeQuery(scope, sel) {
    if (!sel) return scope;
    try {
      return scope.querySelector(sel);
    } catch (_) {
      return null;
    }
  };
  dom.safeQueryAll = (scope, sel) => Array.from(safeAll(scope, sel));

  /** Segment for one element relative to its parent, adding :nth-of-type only when ambiguous. */
  function segment(el) {
    let part = dom.signature(el);
    const parent = el.parentElement;
    if (parent) {
      let same = 0;
      for (const s of parent.children) {
        if (s.matches(part)) same++;
        if (same > 1) break;
      }
      if (same > 1) part += `:nth-of-type(${dom.nthOfType(el)})`;
    }
    return part;
  }

  /** A selector that uniquely identifies `el` in its document. */
  dom.uniqueSelector = function uniqueSelector(el) {
    const doc = el.ownerDocument;
    if (el.id && dom.isStableId(el.id) && safeAll(doc, '#' + CSS.escape(el.id)).length === 1) {
      return '#' + CSS.escape(el.id);
    }
    const parts = [];
    let cur = el;
    while (cur && cur.nodeType === 1 && cur !== doc.documentElement) {
      if (cur !== el && cur.id && dom.isStableId(cur.id) && safeAll(doc, '#' + CSS.escape(cur.id)).length === 1) {
        parts.unshift('#' + CSS.escape(cur.id));
        const sel = parts.join(' > ');
        if (safeAll(doc, sel).length === 1) return sel;
      } else {
        parts.unshift(cur === doc.body ? 'body' : segment(cur));
        const sel = parts.join(' > ');
        if (safeAll(doc, sel).length === 1) return sel;
      }
      cur = cur.parentElement;
    }
    return parts.join(' > ');
  };

  /** Selector for `el` relative to ancestor `rootEl` (":scope > a > b"); "" when el === rootEl. */
  dom.relativeSelector = function relativeSelector(rootEl, el) {
    if (el === rootEl) return '';
    const parts = [];
    let cur = el;
    while (cur && cur !== rootEl) {
      parts.unshift(segment(cur));
      cur = cur.parentElement;
    }
    if (cur !== rootEl) return null; // not a descendant
    return ':scope > ' + parts.join(' > ');
  };

  dom.isVisible = function isVisible(el) {
    if (!el || !el.getClientRects) return false;
    if (!el.ownerDocument || !el.ownerDocument.defaultView) return true; // detached / parsed docs
    if (!el.getClientRects().length) return false;
    const st = el.ownerDocument.defaultView.getComputedStyle(el);
    return st.visibility !== 'hidden' && st.display !== 'none' && Number(st.opacity) !== 0;
  };

  function textOf(el) {
    // innerText respects layout (adds spaces between blocks) but is unavailable in parsed docs.
    const live = el.ownerDocument && el.ownerDocument.defaultView;
    return cleanText(live ? el.innerText : el.textContent);
  }

  function absUrl(el, attr) {
    const raw = el.getAttribute(attr);
    if (!raw) return '';
    try {
      return new URL(raw, el.baseURI).href;
    } catch (_) {
      return raw;
    }
  }

  /**
   * Read a value from an element.
   * attr: "text" | "href" | "src" | "html" | any attribute name.
   */
  dom.readValue = function readValue(el, attr) {
    if (!el) return '';
    switch (attr || 'text') {
      case 'text':
        if (el.tagName === 'IMG') return cleanText(el.getAttribute('alt'));
        if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return cleanText(el.value);
        return textOf(el);
      case 'href': {
        const a = el.closest('a[href]') || el.querySelector('a[href]');
        return a ? absUrl(a, 'href') : '';
      }
      case 'src': {
        const img = el.tagName === 'IMG' ? el : el.querySelector('img');
        if (!img) {
          const bg = el.ownerDocument.defaultView && getComputedStyle(el).backgroundImage;
          const m = bg && /url\(["']?(.*?)["']?\)/.exec(bg);
          return m ? m[1] : '';
        }
        for (const a of ['data-src', 'data-lazy-src', 'data-original']) {
          if (img.getAttribute(a) && !img.getAttribute('src')) return absUrl(img, a);
        }
        return img.currentSrc || absUrl(img, 'src');
      }
      case 'html':
        return el.innerHTML.trim();
      default:
        return cleanText(el.getAttribute(attr));
    }
  };

  /** Nearest scrollable ancestor (for infinite-scroll lists inside a panel), else the page scroller. */
  dom.scrollParent = function scrollParent(el) {
    const doc = el ? el.ownerDocument : document;
    for (let p = el && el.parentElement; p && p !== doc.body; p = p.parentElement) {
      const st = getComputedStyle(p);
      if (/(auto|scroll)/.test(st.overflowY) && p.scrollHeight > p.clientHeight + 20) return p;
    }
    return doc.scrollingElement || doc.documentElement;
  };

  dom.sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  /** Poll `predicate` until true or timeout. Resolves to true/false. */
  dom.waitFor = async function waitFor(predicate, timeoutMs, intervalMs) {
    const end = Date.now() + (timeoutMs || 8000);
    while (Date.now() < end) {
      try {
        if (await predicate()) return true;
      } catch (_) {
        /* keep polling */
      }
      await dom.sleep(intervalMs || 250);
    }
    return false;
  };

  SN.dom = dom;
})(typeof globalThis !== 'undefined' ? globalThis : self);
