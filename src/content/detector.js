/*
 * Auto-detection of scrapeable data on a page:
 *  1. HTML <table>s and ARIA grids
 *  2. Repeated sibling structures (cards, search results, directory listings …)
 * Each candidate is returned as a ready-to-run recipe plus a small preview.
 */
(function (root) {
  'use strict';
  const SN = (root.ScrapeNest = root.ScrapeNest || {});
  if (SN.detector) return;
  const { cleanText, uniqueNames } = SN.core;
  const dom = SN.dom;
  const X = SN.extractor;
  const D = {};

  const SKIP_TAGS = new Set([
    'SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'PATH', 'SELECT', 'OPTION', 'HEAD',
    'TABLE', 'TBODY', 'THEAD', 'TFOOT', 'TR', 'COLGROUP', 'IFRAME', 'CANVAS', 'PICTURE'
  ]);

  const NAME_HINTS = [
    'title', 'name', 'price', 'cost', 'salary', 'date', 'time', 'author', 'rating', 'score',
    'description', 'desc', 'summary', 'location', 'address', 'city', 'country', 'company',
    'email', 'phone', 'category', 'tag', 'status', 'type', 'brand', 'sku', 'review', 'reviews',
    'count', 'votes', 'comments', 'points', 'level', 'role', 'department', 'username', 'user',
    'subtitle', 'snippet', 'url', 'link', 'image', 'thumbnail', 'stock', 'discount', 'id'
  ];

  /** Guess a human friendly column name for a field element. */
  D.guessName = function guessName(el, attr) {
    const suffix = attr === 'href' ? ' URL' : attr === 'src' ? ' Image' : '';
    const ip = el.getAttribute('itemprop') || el.getAttribute('data-field') || el.getAttribute('data-testid');
    if (ip && ip.length < 30) return pretty(ip) + suffix;
    const hay = (String(el.className && el.className.baseVal != null ? el.className.baseVal : el.className) + ' ' + (el.getAttribute('aria-label') || '')).toLowerCase();
    for (const h of NAME_HINTS) {
      if (new RegExp('(^|[^a-z])' + h + '([^a-z]|$)').test(hay)) return pretty(h) + suffix;
    }
    const tag = el.tagName;
    if (/^H[1-6]$/.test(tag)) return 'Title' + suffix;
    if (tag === 'TIME') return 'Date';
    if (tag === 'IMG') return 'Image';
    if (tag === 'A') return attr === 'href' ? 'Link URL' : 'Link';
    return '';
  };

  function pretty(s) {
    const t = String(s).replace(/[-_]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim();
    return t.charAt(0).toUpperCase() + t.slice(1);
  }

  function hasOwnText(el) {
    for (const n of el.childNodes) {
      if (n.nodeType === 3 && n.nodeValue.trim()) return true;
    }
    return false;
  }

  /**
   * Infer columns for a list of similar record elements: text leaves, links and images
   * that appear in a good share of the records.
   */
  D.inferColumns = function inferColumns(records, maxColumns) {
    const sample = records.slice(0, 30);
    const fields = new Map();
    const order = [];
    const add = (rec, el, attr) => {
      const sel = dom.relativeSelector(rec, el);
      if (sel == null) return;
      const key = sel + '|' + attr;
      let f = fields.get(key);
      if (!f) {
        f = { selector: sel, attr, hits: new Set(), el };
        fields.set(key, f);
        order.push(key);
      }
      f.hits.add(rec);
    };

    for (const rec of sample) {
      const all = [rec, ...rec.querySelectorAll('*')];
      for (const el of all) {
        if (SKIP_TAGS.has(el.tagName) || el.closest('svg')) continue;
        if (hasOwnText(el) && el.tagName !== 'A') add(rec, el, 'text');
        if (el.tagName === 'A' && el.getAttribute('href') && !/^(javascript:|#)/i.test(el.getAttribute('href'))) {
          if (cleanText(el.textContent)) add(rec, el, 'text');
          add(rec, el, 'href');
        }
        if (el.tagName === 'IMG') add(rec, el, 'src');
        if (el.tagName === 'TIME' && el.getAttribute('datetime')) add(rec, el, 'datetime');
      }
    }

    const minHits = Math.max(2, Math.ceil(sample.length * 0.4));
    let picked = order.map((k) => fields.get(k)).filter((f) => f.hits.size >= minHits || sample.length < 3);

    // Drop text fields whose values are identical in every record (labels like "Price:").
    picked = picked.filter((f) => {
      if (f.attr !== 'text') return true;
      const vals = new Set();
      for (const rec of sample) vals.add(dom.readValue(dom.safeQuery(rec, f.selector), 'text'));
      return vals.size > 1 || sample.length < 3;
    });

    picked = picked.slice(0, maxColumns || 15);
    const names = uniqueNames(
      picked.map((f, i) => D.guessName(f.el, f.attr) || (f.attr === 'href' ? `Link ${i + 1}` : f.attr === 'src' ? `Image ${i + 1}` : `Field ${i + 1}`))
    );
    const cols = picked.map((f, i) => ({ name: names[i], selector: f.selector, attr: f.attr }));
    if (!cols.length) cols.push({ name: 'Text', selector: '', attr: 'text' });
    return cols;
  };

  /** Find the best group of similar children under `parent`. */
  function bestGroup(parent) {
    const groups = new Map();
    for (const c of parent.children) {
      if (SKIP_TAGS.has(c.tagName)) continue;
      const sig = dom.signature(c);
      if (!groups.has(sig)) groups.set(sig, []);
      groups.get(sig).push(c);
    }
    let best = null;
    for (const [sig, els] of groups) {
      if (els.length >= 3 && (!best || els.length > best.els.length)) best = { sig, els };
    }
    return best;
  }

  function median(nums) {
    const s = nums.slice().sort((a, b) => a - b);
    return s.length ? s[Math.floor(s.length / 2)] : 0;
  }

  function scoreList(parent, group) {
    const els = group.els.filter(dom.isVisible);
    if (els.length < 3) return 0;
    if (parent.closest('nav,header,footer,[role=navigation],[role=menu],[role=menubar],[role=tablist]')) return 0;
    const lens = els.slice(0, 30).map((e) => cleanText(e.textContent).length);
    const med = median(lens);
    if (med < 3) return 0;
    const depth = median(els.slice(0, 30).map((e) => e.querySelectorAll('*').length));
    let score = els.length * Math.log2(2 + Math.min(med, 400)) * Math.log2(2 + Math.min(depth, 40));
    if (depth < 2) score *= 0.35; // flat link lists (menus, tags)
    if (med < 15) score *= 0.5;
    if (group.sig.includes('.')) score *= 1.2; // classed records are usually real data
    const coverage = group.els.length / parent.children.length;
    score *= 0.6 + 0.4 * coverage;
    return score;
  }

  function describeList(parent, group) {
    const cls = dom.stableClasses(group.els[0], 2).join('.');
    return cls ? `${group.els[0].tagName.toLowerCase()}.${cls}` : group.els[0].tagName.toLowerCase();
  }

  /** Detect candidates. Returns array of { id, kind, label, score, count, recipe, preview, element }. */
  D.detect = function detect() {
    const out = [];

    // 1. Tables
    const tables = Array.from(document.querySelectorAll('table,[role=table],[role=grid],[role=treegrid]'));
    for (const t of tables) {
      if (!dom.isVisible(t)) continue;
      const { headers, headerRows } = X.tableHeaders(t);
      const body = X.tableBodyRows(t, headerRows);
      if (body.length < 2 || headers.length < 1) continue;
      // Layout tables: very few columns and huge nested content
      if (headers.length < 2 && body.length < 5) continue;
      if (t.querySelector('table') && body.length < 4) continue;
      const recipe = { kind: 'table', container: dom.uniqueSelector(t), columns: X.tableColumns(t) };
      const score = body.length * Math.log2(2 + headers.length) * 3;
      const caption = (t.caption && cleanText(t.caption.textContent)) || t.getAttribute('aria-label') || '';
      out.push({
        kind: 'table',
        label: caption || `Table · ${headers.slice(0, 3).join(', ')}`,
        score,
        count: body.length,
        recipe,
        element: t
      });
    }

    // 2. Repeated structures
    const lists = [];
    const all = document.body ? document.body.querySelectorAll('*') : [];
    const limit = Math.min(all.length, 15000);
    for (let i = 0; i < limit; i++) {
      const p = all[i];
      if (p.children.length < 3 || SKIP_TAGS.has(p.tagName)) continue;
      if (p.closest('table')) continue;
      const g = bestGroup(p);
      if (!g) continue;
      const score = scoreList(p, g);
      if (score > 0) lists.push({ parent: p, group: g, score });
    }
    lists.sort((a, b) => b.score - a.score);

    const keptLists = [];
    for (const l of lists) {
      // Avoid near-duplicates: same records seen from a nested wrapper or its parent
      const dup = keptLists.some(
        (k) =>
          (k.parent.contains(l.parent) || l.parent.contains(k.parent)) &&
          Math.abs(k.group.els.length - l.group.els.length) <= Math.max(2, k.group.els.length * 0.2)
      );
      if (dup) continue;
      keptLists.push(l);
      if (keptLists.length >= 8) break;
    }

    for (const l of keptLists) {
      const recipe = {
        kind: 'list',
        container: dom.uniqueSelector(l.parent),
        item: l.group.sig,
        columns: D.inferColumns(l.group.els)
      };
      out.push({
        kind: 'list',
        label: `List · ${describeList(l.parent, l.group)}`,
        score: l.score,
        count: l.group.els.length,
        recipe,
        element: l.parent
      });
    }

    out.sort((a, b) => b.score - a.score);
    return out.slice(0, 12).map((c, i) => {
      const preview = X.extract(c.recipe, { limit: 5 });
      return Object.assign(c, { id: 'c' + i, preview: preview.rows, columns: preview.columns });
    });
  };

  SN.detector = D;
})(typeof globalThis !== 'undefined' ? globalThis : self);
