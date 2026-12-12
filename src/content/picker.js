/*
 * Visual point-and-click picker.
 *
 * mode "records": click any field of any record → ScrapeNest finds all similar records,
 *                 then every further click inside a record adds a column.
 * mode "single":  click one element (Next button, Load-more button, detail-page field)
 *                 → its selector is sent back to the side panel.
 */
(function (root) {
  'use strict';
  const SN = (root.ScrapeNest = root.ScrapeNest || {});
  if (SN.picker) return;
  const { cleanText, uniqueNames } = SN.core;
  const dom = SN.dom;
  const X = SN.extractor;
  const D = SN.detector;

  const Z = '2147483646';
  const ACCENT = '#7c3aed';
  let state = null;
  let fidSeq = 1;

  function send(msg) {
    try {
      chrome.runtime.sendMessage(msg).catch(() => {});
    } catch (_) {
      /* side panel closed or extension reloaded */
    }
  }

  /* ---------------- overlay ---------------- */

  function ensureStyle() {
    if (document.getElementById('sn-picker-style')) return;
    const st = document.createElement('style');
    st.id = 'sn-picker-style';
    st.textContent = `
      [data-sn-record]{outline:2px dashed ${ACCENT}!important;outline-offset:2px!important}
      [data-sn-field]{background-color:rgba(20,184,166,.22)!important;box-shadow:inset 0 0 0 1px rgba(20,184,166,.9)!important}
      [data-sn-candidate]{outline:3px solid #14b8a6!important;outline-offset:3px!important;background-color:rgba(20,184,166,.06)!important}
      html.sn-picking, html.sn-picking *{cursor:crosshair!important}`;
    (document.head || document.documentElement).appendChild(st);
  }

  function buildOverlay(text) {
    const host = document.createElement('div');
    host.id = 'sn-picker-host';
    host.style.cssText = `position:fixed;inset:0;pointer-events:none;z-index:${Z}`;
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        .box{position:fixed;pointer-events:none;border:2px solid ${ACCENT};background:rgba(124,58,237,.12);border-radius:4px;transition:all .06s ease-out;display:none}
        .tag{position:fixed;pointer-events:none;background:${ACCENT};color:#fff;font:600 11px/1.4 system-ui,sans-serif;padding:2px 6px;border-radius:4px;display:none;max-width:320px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .bar{position:fixed;left:50%;top:12px;transform:translateX(-50%);pointer-events:auto;display:flex;gap:10px;align-items:center;
             background:#0f172a;color:#f8fafc;font:500 13px/1.4 system-ui,sans-serif;padding:8px 10px 8px 14px;border-radius:999px;
             box-shadow:0 10px 30px rgba(15,23,42,.35);border:1px solid rgba(255,255,255,.12)}
        .dot{width:8px;height:8px;border-radius:50%;background:#14b8a6;box-shadow:0 0 0 4px rgba(20,184,166,.25)}
        button{all:unset;cursor:pointer;background:${ACCENT};color:#fff;padding:5px 12px;border-radius:999px;font-weight:600}
        button:hover{filter:brightness(1.1)}
        kbd{font:11px ui-monospace,monospace;background:rgba(255,255,255,.12);padding:1px 5px;border-radius:4px}
      </style>
      <div class="box"></div><div class="tag"></div>
      <div class="bar"><span class="dot"></span><span class="msg"></span><span><kbd>Esc</kbd></span><button type="button">Done</button></div>`;
    shadow.querySelector('.msg').textContent = text;
    shadow.querySelector('button').addEventListener('click', (e) => {
      e.stopPropagation();
      stop(true);
    });
    document.documentElement.appendChild(host);
    return { host, box: shadow.querySelector('.box'), tag: shadow.querySelector('.tag'), msg: shadow.querySelector('.msg') };
  }

  function isOurs(el) {
    return el && el.id === 'sn-picker-host';
  }

  function moveBox(el) {
    const { box, tag } = state.ui;
    if (!el) {
      box.style.display = tag.style.display = 'none';
      return;
    }
    const r = el.getBoundingClientRect();
    Object.assign(box.style, { display: 'block', left: r.left - 2 + 'px', top: r.top - 2 + 'px', width: r.width + 'px', height: r.height + 'px' });
    const label = dom.signature(el) + (cleanText(el.textContent) ? ' · ' + cleanText(el.textContent).slice(0, 40) : '');
    tag.textContent = label;
    Object.assign(tag.style, { display: 'block', left: Math.max(4, r.left) + 'px', top: Math.max(4, r.top - 22) + 'px' });
  }

  function clearMarks() {
    for (const a of ['data-sn-record', 'data-sn-field']) {
      for (const el of document.querySelectorAll(`[${a}]`)) el.removeAttribute(a);
    }
  }

  /* ---------------- record logic ---------------- */

  /** All ancestors of `el` that have ≥3 similar siblings: possible "record" levels. */
  function recordLevels(el) {
    const levels = [];
    for (let a = el; a && a.parentElement && a !== document.body; a = a.parentElement) {
      const p = a.parentElement;
      const sig = dom.signature(a);
      let count = 0;
      for (const c of p.children) if (c === a || dom.signature(c) === sig) count++;
      if (count >= 3) levels.push({ container: p, sig, count });
    }
    return levels;
  }

  function recordOf(el, level) {
    for (let a = el; a && a !== document.body; a = a.parentElement) {
      if (a.parentElement === level.container && a.matches(level.sig)) return a;
    }
    return null;
  }

  function currentRecipe() {
    if (state.table) return state.table;
    const level = state.levels[state.levelIdx];
    const cols = [];
    for (const f of state.fields) {
      const rec = recordOf(f.el, level);
      if (!rec) continue;
      const sel = dom.relativeSelector(rec, f.el);
      if (sel == null) continue;
      cols.push({ name: f.name, selector: sel, attr: f.attr, _fid: f.fid });
    }
    return {
      kind: 'list',
      container: dom.uniqueSelector(level.container),
      item: level.sig,
      columns: cols.length ? cols : [{ name: 'Text', selector: '', attr: 'text' }]
    };
  }

  function paint() {
    clearMarks();
    const recipe = currentRecipe();
    const recs = X.records(recipe);
    recs.slice(0, 600).forEach((r) => r.setAttribute('data-sn-record', ''));
    if (recipe.kind === 'list') {
      for (const r of recs.slice(0, 300)) {
        for (const c of recipe.columns) {
          const el = c.selector ? dom.safeQuery(r, c.selector) : null;
          if (el) el.setAttribute('data-sn-field', '');
        }
      }
    }
    const preview = X.extract(recipe, { limit: 8 });
    state.ui.msg.textContent =
      recipe.kind === 'table'
        ? `Table selected · ${recs.length} rows. Click "Done" or pick another area.`
        : `${recs.length} records · ${recipe.columns.length} column(s). Click more fields to add columns.`;
    send({
      type: 'picker:update',
      recipe,
      count: recs.length,
      preview: preview.rows,
      levels: state.levels ? state.levels.length : 0,
      levelIdx: state.levelIdx || 0
    });
  }

  function fieldName(el, attr) {
    return D.guessName(el, attr) || (attr === 'href' ? 'Link URL' : attr === 'src' ? 'Image' : '');
  }

  function addField(el) {
    const attr = el.tagName === 'IMG' ? 'src' : 'text';
    const names = state.fields.map((f) => f.name);
    const add = (target, a) => {
      if (state.fields.some((f) => f.el === target && f.attr === a)) return;
      const base = fieldName(target, a) || `Field ${state.fields.length + 1}`;
      const name = uniqueNames(names.concat(base)).pop();
      names.push(name);
      state.fields.push({ fid: fidSeq++, el: target, attr: a, name });
    };
    add(el, attr);
    const link = el.closest('a[href]');
    if (link && attr === 'text') add(link, 'href');
  }

  /** Build a column definition for `el` relative to the records of an existing recipe. */
  function columnFor(recipe, el) {
    if (!recipe) return null;
    const attr = el.tagName === 'IMG' ? 'src' : 'text';
    const rec = X.records(recipe).find((r) => r.contains(el));
    if (!rec) return null;
    const name = fieldName(el, attr) || 'New column';
    if (recipe.kind === 'table') {
      const cells = X.rowCells(rec);
      const cell = cells.find((c) => c.contains(el));
      if (!cell) return null;
      return { name, cell: cells.indexOf(cell), selector: dom.relativeSelector(cell, el) || '', attr };
    }
    return { name, selector: dom.relativeSelector(rec, el) || '', attr };
  }

  function onRecordsClick(target) {
    const tableEl = target.closest('table,[role=table],[role=grid],[role=treegrid]');
    if (tableEl) {
      const { headerRows } = X.tableHeaders(tableEl);
      if (X.tableBodyRows(tableEl, headerRows).length >= 2) {
        state.table = { kind: 'table', container: dom.uniqueSelector(tableEl), columns: X.tableColumns(tableEl) };
        state.levels = null;
        state.fields = [];
        paint();
        return;
      }
    }
    // Click inside current records → add a column
    if (!state.table && state.levels) {
      const level = state.levels[state.levelIdx];
      if (recordOf(target, level)) {
        addField(target);
        paint();
        return;
      }
    }
    // Otherwise start a new selection
    const levels = recordLevels(target);
    if (!levels.length) {
      state.ui.msg.textContent = 'No repeating pattern found here – try clicking text inside a list item.';
      return;
    }
    // Default level: the one with most similar siblings (ties → outermost)
    let idx = 0;
    levels.forEach((l, i) => {
      if (l.count >= levels[idx].count) idx = i;
    });
    state.table = null;
    state.levels = levels;
    state.levelIdx = idx;
    state.fields = [];
    addField(target);
    paint();
  }

  /* ---------------- events ---------------- */

  function onMove(e) {
    if (!state) return;
    const el = e.target;
    if (isOurs(el)) return moveBox(null);
    state.hover = el;
    moveBox(el);
  }

  function swallow(e) {
    if (!state || isOurs(e.target)) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
  }

  function onClick(e) {
    if (!state || isOurs(e.target)) return;
    swallow(e);
    const target = e.target;
    if (state.mode === 'single' && state.purpose === 'column') {
      const column = columnFor(state.recipe, target);
      if (!column) {
        state.ui.msg.textContent = 'That element is not inside one of the selected records – try again.';
        return;
      }
      send({ type: 'picker:picked', purpose: 'column', column });
      stop(false);
      return;
    }
    if (state.mode === 'single') {
      const el = state.purpose === 'next' || state.purpose === 'loadmore' ? target.closest('a,button,[role=button],input') || target : target;
      send({
        type: 'picker:picked',
        purpose: state.purpose,
        selector: dom.uniqueSelector(el),
        text: cleanText(el.textContent || el.value || '').slice(0, 80),
        attr: el.tagName === 'IMG' ? 'src' : el.tagName === 'A' && !cleanText(el.textContent) ? 'href' : 'text',
        name: fieldName(el, 'text')
      });
      stop(false);
      return;
    }
    onRecordsClick(target);
  }

  function onKey(e) {
    if (!state) return;
    if (e.key === 'Escape') {
      swallow(e);
      stop(true);
    }
  }

  const EVENTS = ['mousedown', 'mouseup', 'pointerdown', 'pointerup', 'dblclick', 'submit', 'contextmenu'];

  function start(mode, purpose, recipe) {
    stop(false);
    ensureStyle();
    const text =
      mode === 'single'
        ? purpose === 'column'
          ? 'Click the value you want as a new column (inside any record)'
          : purpose === 'next'
          ? 'Click the "Next page" button'
          : purpose === 'loadmore'
            ? 'Click the "Load more" button'
            : 'Click the element to extract on this page'
        : 'Click any field inside a list or table you want to scrape';
    state = { mode, purpose, recipe, ui: buildOverlay(text), fields: [], levels: null, levelIdx: 0, table: null };
    if (purpose === 'column' && recipe) {
      X.records(recipe).slice(0, 600).forEach((r) => r.setAttribute('data-sn-record', ''));
    }
    document.documentElement.classList.add('sn-picking');
    window.addEventListener('mousemove', onMove, true);
    window.addEventListener('click', onClick, true);
    window.addEventListener('keydown', onKey, true);
    for (const ev of EVENTS) window.addEventListener(ev, swallow, true);
    return { started: true };
  }

  function stop(notify) {
    if (!state) return { stopped: false };
    window.removeEventListener('mousemove', onMove, true);
    window.removeEventListener('click', onClick, true);
    window.removeEventListener('keydown', onKey, true);
    for (const ev of EVENTS) window.removeEventListener(ev, swallow, true);
    document.documentElement.classList.remove('sn-picking');
    state.ui.host.remove();
    const wasRecords = state.mode === 'records';
    state = null;
    clearMarks();
    if (notify) send({ type: 'picker:closed', records: wasRecords });
    return { stopped: true };
  }

  /** Move record level up/down (wider = bigger records, narrower = smaller). */
  function setLevel(delta) {
    if (!state || !state.levels) return { ok: false };
    state.levelIdx = Math.max(0, Math.min(state.levels.length - 1, state.levelIdx + delta));
    paint();
    return { ok: true, levelIdx: state.levelIdx };
  }

  /** Apply column edits made in the side panel (rename / attr / delete). */
  function sync(columns) {
    if (!state || state.table) return { ok: false };
    const byId = new Map(columns.filter((c) => c._fid).map((c) => [c._fid, c]));
    state.fields = state.fields.filter((f) => byId.has(f.fid));
    for (const f of state.fields) {
      const c = byId.get(f.fid);
      f.name = c.name;
      f.attr = c.attr;
    }
    paint();
    return { ok: true };
  }

  /* ---------------- candidate highlighting ---------------- */

  function highlight(selector) {
    unhighlight();
    const el = dom.safeQuery(document, selector);
    if (!el) return { ok: false };
    ensureStyle();
    el.setAttribute('data-sn-candidate', '');
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return { ok: true };
  }

  function unhighlight() {
    for (const el of document.querySelectorAll('[data-sn-candidate]')) el.removeAttribute('data-sn-candidate');
    return { ok: true };
  }

  SN.picker = { start, stop: () => stop(false), setLevel, sync, highlight, unhighlight, active: () => !!state };
})(typeof globalThis !== 'undefined' ? globalThis : self);
