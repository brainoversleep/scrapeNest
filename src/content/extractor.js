/*
 * Extraction engine. Turns a "recipe" into rows.
 *
 * Table recipe: { kind: "table", container, columns: [{ name, cell, attr }] }
 *   container = selector of a <table> or an ARIA grid (role=table|grid|treegrid)
 * List recipe:  { kind: "list", container, item, columns: [{ name, selector, attr }] }
 *   item = signature of each repeated record directly under container,
 *   column.selector is relative to the record (":scope > …", "" = record itself)
 */
(function (root) {
  'use strict';
  const SN = (root.ScrapeNest = root.ScrapeNest || {});
  if (SN.extractor) return;
  const { cleanText, hash } = SN.core;
  const dom = SN.dom;
  const X = {};

  /* ---------------- tables ---------------- */

  const ARIA_TABLE = '[role=table],[role=grid],[role=treegrid]';
  const ARIA_CELL = '[role=cell],[role=gridcell],[role=columnheader],[role=rowheader]';

  X.isTableLike = (el) => el && (el.tagName === 'TABLE' || el.matches(ARIA_TABLE));

  /** All row elements that belong directly to this table (not nested tables). */
  X.tableRows = function tableRows(table) {
    if (table.tagName === 'TABLE') return Array.from(table.rows);
    return dom.safeQueryAll(table, '[role=row]').filter((r) => r.closest(ARIA_TABLE) === table);
  };

  /** Cells of a row with colspan expanded, so cell index == visual column index. */
  X.rowCells = function rowCells(row) {
    const cells =
      row.tagName === 'TR'
        ? Array.from(row.cells)
        : dom.safeQueryAll(row, ARIA_CELL).filter((c) => c.closest('[role=row]') === row);
    const out = [];
    for (const c of cells) {
      const span = Math.min(Number(c.colSpan || c.getAttribute('aria-colspan') || 1) || 1, 50);
      for (let i = 0; i < span; i++) out.push(c);
    }
    return out;
  };

  function isHeaderCell(c) {
    return c.tagName === 'TH' || c.getAttribute('role') === 'columnheader';
  }

  /** Returns { headers: string[], headerRows: Set<Element>, width } */
  X.tableHeaders = function tableHeaders(table) {
    const rows = X.tableRows(table);
    const headerRows = new Set();
    let headerRow = null;

    if (table.tagName === 'TABLE' && table.tHead && table.tHead.rows.length) {
      for (const r of table.tHead.rows) headerRows.add(r);
      headerRow = table.tHead.rows[table.tHead.rows.length - 1];
    } else {
      const first = rows.find((r) => X.rowCells(r).length);
      if (first && X.rowCells(first).every(isHeaderCell)) {
        headerRows.add(first);
        headerRow = first;
      }
    }

    let width = 0;
    for (const r of rows.slice(0, 50)) width = Math.max(width, X.rowCells(r).length);

    let headers = [];
    if (headerRow) headers = X.rowCells(headerRow).map((c) => cleanText(c.innerText || c.textContent));
    while (headers.length < width) headers.push('');
    headers = headers.slice(0, Math.max(width, 1));
    return { headers: SN.core.uniqueNames(headers), headerRows, width };
  };

  X.tableBodyRows = function tableBodyRows(table, headerRows) {
    return X.tableRows(table).filter((r) => {
      if (headerRows && headerRows.has(r)) return false;
      if (r.parentElement && (r.parentElement.tagName === 'THEAD' || r.parentElement.tagName === 'TFOOT')) return false;
      const cells = X.rowCells(r);
      return cells.length > 0;
    });
  };

  /** Build default columns for a table, adding "URL"/"Image" columns where cells hold links/images. */
  X.tableColumns = function tableColumns(table) {
    const { headers, headerRows } = X.tableHeaders(table);
    const body = X.tableBodyRows(table, headerRows).slice(0, 40);
    const cols = [];
    headers.forEach((name, i) => {
      cols.push({ name, cell: i, attr: 'text' });
      let links = 0;
      let imgs = 0;
      for (const r of body) {
        const c = X.rowCells(r)[i];
        if (!c) continue;
        if (c.querySelector('a[href]')) links++;
        if (c.querySelector('img')) imgs++;
      }
      if (body.length && links / body.length >= 0.5) cols.push({ name: name + ' URL', cell: i, attr: 'href' });
      if (body.length && imgs / body.length >= 0.5) cols.push({ name: name + ' Image', cell: i, attr: 'src' });
    });
    return cols;
  };

  /* ---------------- lists ---------------- */

  /** The record elements for a list recipe. */
  X.listItems = function listItems(recipe, doc) {
    const d = doc || document;
    const container = dom.safeQuery(d, recipe.container);
    let items = container ? dom.safeQueryAll(container, ':scope > ' + recipe.item) : [];
    if (!items.length && recipe.item && recipe.item.includes('.')) {
      // Container was re-rendered with a different path: fall back to the record signature.
      items = dom.safeQueryAll(d, recipe.item);
    }
    return items;
  };

  /* ---------------- shared ---------------- */

  /** The elements representing each record (tr for tables, item for lists). */
  X.records = function records(recipe, doc) {
    const d = doc || document;
    if (recipe.kind === 'table') {
      const table = dom.safeQuery(d, recipe.container);
      if (!table) return [];
      const { headerRows } = X.tableHeaders(table);
      return X.tableBodyRows(table, headerRows);
    }
    return X.listItems(recipe, d);
  };

  function readColumn(record, col, recipe) {
    if (recipe.kind === 'table') {
      const cell = X.rowCells(record)[col.cell];
      if (!cell) return '';
      const target = col.selector ? dom.safeQuery(cell, col.selector) : cell;
      return dom.readValue(target, col.attr);
    }
    const target = col.selector ? dom.safeQuery(record, col.selector) : record;
    return dom.readValue(target, col.attr);
  }

  /** Extract rows. Returns { columns, rows, count, fingerprint }. */
  X.extract = function extract(recipe, opts) {
    const o = opts || {};
    const recs = X.records(recipe, o.doc);
    const limit = o.limit || Infinity;
    const columns = recipe.columns.map((c) => c.name);
    const rows = [];
    for (const rec of recs) {
      if (rows.length >= limit) break;
      const row = {};
      let any = false;
      for (const col of recipe.columns) {
        const v = readColumn(rec, col, recipe);
        row[col.name] = v;
        if (v) any = true;
      }
      if (any) rows.push(row);
    }
    return { columns, rows, count: recs.length, fingerprint: X.fingerprint(recipe, recs) };
  };

  /** Cheap signature of the current records: changes when the page / scroll window changes. */
  X.fingerprint = function fingerprint(recipe, recs) {
    const r = recs || X.records(recipe);
    if (!r.length) return '0';
    const pick = [r[0], r[Math.floor(r.length / 2)], r[r.length - 1]];
    return r.length + ':' + hash(pick.map((e) => (e.textContent || '').slice(0, 400)).join('|') + location.href);
  };

  SN.extractor = X;
})(typeof globalThis !== 'undefined' ? globalThis : self);
