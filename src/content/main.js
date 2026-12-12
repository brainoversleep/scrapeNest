/*
 * Content-script message router. Injected on demand (never on page load),
 * so ScrapeNest has zero footprint on sites you are not actively scraping.
 */
(function (root) {
  'use strict';
  const SN = root.ScrapeNest;
  if (SN.routerInstalled) return;
  SN.routerInstalled = true;

  const handlers = {
    ping: () => ({ pong: true, url: location.href, title: document.title }),

    detect: () => ({
      candidates: SN.detector.detect().map((c) => ({
        id: c.id,
        kind: c.kind,
        label: c.label,
        count: c.count,
        recipe: c.recipe,
        columns: c.columns,
        preview: c.preview
      }))
    }),

    highlight: (m) => SN.picker.highlight(m.selector),
    unhighlight: () => SN.picker.unhighlight(),

    extract: (m) => Object.assign(SN.extractor.extract(m.recipe, { limit: m.limit }), { url: location.href }),
    fingerprint: (m) => ({ fingerprint: SN.extractor.fingerprint(m.recipe), url: location.href }),

    describePagination: (m) => SN.paginator.describe(m.kind),
    next: (m) => SN.paginator.next(m.selector),
    scroll: (m) => SN.paginator.scroll(m.recipe, m.waitMs),
    loadMore: (m) => SN.paginator.loadMore(m.recipe, m.selector, m.waitMs),

    pickStart: (m) => SN.picker.start(m.mode, m.purpose, m.recipe),
    pickStop: () => SN.picker.stop(),
    pickLevel: (m) => SN.picker.setLevel(m.delta),
    pickSync: (m) => SN.picker.sync(m.columns),

    deepFetch: (m) => SN.deep.fetchAndExtract(m.url, m.fields, m.auto),
    deepHere: (m) => ({ data: SN.deep.extractFrom(document, m.fields, m.auto) })
  };

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || msg.target !== 'content') return false;
    const fn = handlers[msg.type];
    if (!fn) {
      sendResponse({ ok: false, error: 'Unknown command ' + msg.type });
      return false;
    }
    Promise.resolve()
      .then(() => fn(msg))
      .then((res) => sendResponse(Object.assign({ ok: true }, res)))
      .catch((err) => sendResponse({ ok: false, error: String((err && err.message) || err) }));
    return true; // async response
  });
})(typeof globalThis !== 'undefined' ? globalThis : self);
