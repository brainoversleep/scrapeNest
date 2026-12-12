/*
 * Pagination helpers: find & click "Next", infinite scroll, "Load more".
 * The background job runner drives these step by step so jobs survive full page loads.
 */
(function (root) {
  'use strict';
  const SN = (root.ScrapeNest = root.ScrapeNest || {});
  if (SN.paginator) return;
  const { cleanText } = SN.core;
  const dom = SN.dom;
  const X = SN.extractor;
  const P = {};

  const NEXT_TEXT = /^(next|next page|next ›|next »|next →|older|older posts|more results|›|»|→|>|>>|siguiente|suivant|weiter|próxima|avanti|volgende|下一页|次へ|다음|далее|التالي|अगला)$/i;
  const MORE_TEXT = /^(load more|show more|see more|view more|more|load more results|show more results|mehr laden|cargar más|voir plus|もっと見る|更多|और देखें)$/i;

  function isDisabled(el) {
    return (
      el.disabled ||
      el.getAttribute('aria-disabled') === 'true' ||
      /(^|\s)(disabled|is-disabled)(\s|$)/.test(el.className || '') ||
      (el.parentElement && /(^|\s)disabled(\s|$)/.test(el.parentElement.className || ''))
    );
  }

  function label(el) {
    return cleanText(el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent || el.value || '');
  }

  function clickable(scope) {
    return dom.safeQueryAll(scope || document, 'a[href],button,[role=button],input[type=button],input[type=submit]').filter(
      (e) => dom.isVisible(e) && !isDisabled(e)
    );
  }

  /** Best guess for the "next page" control. Returns element or null. */
  P.findNext = function findNext() {
    // 1. Explicit semantics
    const rel = dom.safeQuery(document, 'a[rel~="next"]:not([aria-disabled="true"])');
    if (rel && dom.isVisible(rel) && !isDisabled(rel)) return rel;

    const els = clickable();
    // 2. aria-label / text match
    for (const e of els) {
      const l = label(e).toLowerCase();
      if (NEXT_TEXT.test(l) || /^(go to )?next( page)?$/i.test(l)) return e;
    }
    for (const e of els) {
      const cls = String(e.className || '').toLowerCase();
      if (/(^|[\s_-])(next|pagination-next|pager-next)([\s_-]|$)/.test(cls)) return e;
    }
    // 3. Numbered pagination: the link after the current page
    const cur = dom.safeQuery(document, '[aria-current="page"], .pagination .active, .pager .active, .page-item.active');
    if (cur) {
      const li = cur.closest('li') || cur;
      const sib = li.nextElementSibling;
      const link = sib && (sib.matches('a,button') ? sib : sib.querySelector('a,button'));
      if (link && dom.isVisible(link) && !isDisabled(link)) return link;
    }
    // 4. <link rel=next> in head (no visible control)
    return null;
  };

  P.findLoadMore = function findLoadMore() {
    for (const e of clickable()) {
      if (MORE_TEXT.test(label(e))) return e;
    }
    return null;
  };

  function resolve(selector, finder) {
    if (selector) {
      const el = dom.safeQuery(document, selector);
      if (el && dom.isVisible(el) && !isDisabled(el)) return el;
      return null;
    }
    return finder();
  }

  /** Describe the auto-detected control for the UI. */
  P.describe = function describe(kind) {
    const el = kind === 'loadmore' ? P.findLoadMore() : P.findNext();
    if (!el) {
      const head = kind === 'next' && dom.safeQuery(document, 'link[rel="next"][href]');
      if (head) return { found: true, selector: '', text: 'link rel=next', href: head.href };
      return { found: false };
    }
    return { found: true, selector: dom.uniqueSelector(el), text: label(el).slice(0, 60) };
  };

  /** Click "next". Returns { clicked, text }. Full page loads are handled by the background. */
  P.next = function next(selector) {
    const el = resolve(selector, P.findNext);
    if (!el) {
      const head = !selector && dom.safeQuery(document, 'link[rel="next"][href]');
      if (head) {
        setTimeout(() => location.assign(head.href), 50);
        return { clicked: true, text: 'link rel=next' };
      }
      return { clicked: false };
    }
    el.scrollIntoView({ block: 'center' });
    const text = label(el).slice(0, 60);
    // Defer so we can answer the message before a possible navigation kills this script.
    setTimeout(() => el.click(), 50);
    return { clicked: true, text };
  };

  /** Scroll to the end of the list and wait for new records. Returns { changed }. */
  P.scroll = async function scroll(recipe, waitMs) {
    const before = X.fingerprint(recipe);
    const recs = X.records(recipe);
    const last = recs[recs.length - 1];
    const scroller = dom.scrollParent(last || document.body);
    if (last) last.scrollIntoView({ block: 'end' });
    scroller.scrollTop = scroller.scrollHeight;
    if (scroller === document.scrollingElement) window.scrollTo(0, document.body.scrollHeight);
    // Nudge: some sites only react to scroll events
    scroller.dispatchEvent(new Event('scroll', { bubbles: true }));
    const changed = await dom.waitFor(() => X.fingerprint(recipe) !== before, waitMs || 4000);
    if (changed) await dom.sleep(300);
    return { changed };
  };

  /** Click "load more" and wait for new records. Returns { clicked, changed }. */
  P.loadMore = async function loadMore(recipe, selector, waitMs) {
    const el = resolve(selector, P.findLoadMore);
    if (!el) return { clicked: false, changed: false };
    const before = X.fingerprint(recipe);
    el.scrollIntoView({ block: 'center' });
    el.click();
    const changed = await dom.waitFor(() => X.fingerprint(recipe) !== before, waitMs || 6000);
    if (changed) await dom.sleep(300);
    return { clicked: true, changed };
  };

  SN.paginator = P;
})(typeof globalThis !== 'undefined' ? globalThis : self);
