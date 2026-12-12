/*
 * "Go deeper": enrich each row with data from the page its link points to
 * (nested directories, profile pages, product detail pages …).
 *
 * Quick mode fetches the HTML from inside the page (same origin, your own session,
 * nothing leaves your browser) and parses it with DOMParser – no JavaScript runs.
 * Render mode (driven by the background) opens the link in a background tab and
 * calls SN.deep.extractFrom(document) there.
 */
(function (root) {
  'use strict';
  const SN = (root.ScrapeNest = root.ScrapeNest || {});
  if (SN.deep) return;
  const { cleanText } = SN.core;
  const dom = SN.dom;
  const Deep = {};

  const MAX_AUTO_PAIRS = 25;

  function put(out, key, value) {
    const k = cleanText(key).replace(/[:：]\s*$/, '');
    const v = cleanText(value);
    if (!k || !v || k.length > 50 || v.length > 2000) return;
    if (Object.keys(out).length >= MAX_AUTO_PAIRS) return;
    if (!(k in out)) out[k] = v;
  }

  /** Auto-extract obvious facts: title, description, label/value pairs, contact links. */
  Deep.autoExtract = function autoExtract(doc) {
    const out = {};
    const h1 = doc.querySelector('h1');
    out['Page title'] = cleanText(h1 ? h1.textContent : doc.title);
    const desc = doc.querySelector('meta[name="description"], meta[property="og:description"]');
    if (desc) out['Description'] = cleanText(desc.getAttribute('content'));

    // <dl><dt>Label</dt><dd>Value</dd></dl>
    for (const dt of doc.querySelectorAll('dl > dt, dl > div > dt')) {
      const dd = dt.nextElementSibling;
      if (dd && dd.tagName === 'DD') put(out, dt.textContent, dd.textContent);
    }
    // Two column "spec" tables: <tr><th>Label</th><td>Value</td></tr>
    for (const tr of doc.querySelectorAll('tr')) {
      const cells = tr.children;
      if (cells.length === 2 && cleanText(cells[0].textContent).length <= 40) put(out, cells[0].textContent, cells[1].textContent);
    }
    // itemprop microdata
    for (const el of doc.querySelectorAll('[itemprop]')) {
      if (el.children.length === 0) put(out, el.getAttribute('itemprop'), el.getAttribute('content') || el.textContent);
    }
    const mail = doc.querySelector('a[href^="mailto:"]');
    if (mail) out['Email'] = mail.getAttribute('href').replace(/^mailto:/i, '').split('?')[0];
    const tel = doc.querySelector('a[href^="tel:"]');
    if (tel) out['Phone'] = tel.getAttribute('href').replace(/^tel:/i, '');
    return out;
  };

  /** Extract user defined fields ({name, selector, attr}) plus optional auto fields from a document. */
  Deep.extractFrom = function extractFrom(doc, fields, auto) {
    const out = auto ? Deep.autoExtract(doc) : {};
    for (const f of fields || []) {
      const el = dom.safeQuery(doc, f.selector);
      out[f.name] = el ? dom.readValue(el, f.attr || 'text') : '';
    }
    return out;
  };

  /** Fetch + parse a same-origin URL. Returns { data } or { error }. */
  Deep.fetchAndExtract = async function fetchAndExtract(url, fields, auto) {
    let u;
    try {
      u = new URL(url, location.href);
    } catch (_) {
      return { error: 'Invalid URL' };
    }
    if (u.origin !== location.origin) {
      return { error: 'Cross-origin link – enable "Render pages" mode to follow it' };
    }
    const res = await fetch(u.href, { credentials: 'include', redirect: 'follow' });
    if (!res.ok) return { error: `HTTP ${res.status}` };
    const type = res.headers.get('content-type') || '';
    if (type && !/html|xml/.test(type)) return { error: `Not an HTML page (${type.split(';')[0]})` };
    const html = await res.text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const base = doc.createElement('base');
    base.href = res.url || u.href;
    doc.head.prepend(base);
    return { data: Deep.extractFrom(doc, fields, auto) };
  };

  SN.deep = Deep;
})(typeof globalThis !== 'undefined' ? globalThis : self);
