/*
 * ScrapeNest core utilities (pure functions, no DOM, no network).
 * Loaded as a classic script in content scripts, the side panel and unit tests.
 * Everything hangs off globalThis.ScrapeNest.core.
 */
(function (root) {
  'use strict';
  const SN = (root.ScrapeNest = root.ScrapeNest || {});
  if (SN.core) return;

  const core = {};

  /** Collapse all whitespace (incl. NBSP and newlines) into single spaces. */
  core.cleanText = function cleanText(value) {
    if (value == null) return '';
    return String(value).replace(/[\s ​]+/g, ' ').trim();
  };

  /** Make column names non-empty and unique: ["", "A", "A"] -> ["Column 1", "A", "A (2)"]. */
  core.uniqueNames = function uniqueNames(names) {
    const seen = new Map();
    return names.map((raw, i) => {
      let base = core.cleanText(raw) || `Column ${i + 1}`;
      if (base.length > 60) base = base.slice(0, 57) + '…';
      const n = (seen.get(base.toLowerCase()) || 0) + 1;
      seen.set(base.toLowerCase(), n);
      return n === 1 ? base : `${base} (${n})`;
    });
  };

  /** Stable key used to de-duplicate rows across pages / scroll rounds. */
  core.rowKey = function rowKey(row, columns) {
    return columns.map((c) => (row[c] == null ? '' : String(row[c]))).join('␟');
  };

  /** True if every value in the row is empty. */
  core.isEmptyRow = function isEmptyRow(row, columns) {
    return columns.every((c) => row[c] == null || String(row[c]).trim() === '');
  };

  const NUMERIC = /^[-+]?(\d[\d,. ]*)(%|[eE][-+]?\d+)?$/;

  /**
   * Neutralise spreadsheet formula injection (CWE-1236): values starting with
   * = + - @ TAB CR are prefixed with an apostrophe, except plain numbers like "-12.5".
   */
  core.guardFormula = function guardFormula(s) {
    if (/^[=+\-@\t\r]/.test(s) && !NUMERIC.test(s.trim())) return "'" + s;
    return s;
  };

  /** RFC 4180 CSV. Options: delimiter (","), bom (false), formulaGuard (true). */
  core.toCSV = function toCSV(columns, rows, opts) {
    const o = Object.assign({ delimiter: ',', bom: false, formulaGuard: true }, opts || {});
    const d = o.delimiter;
    const esc = (v) => {
      let s = v == null ? '' : String(v);
      if (o.formulaGuard) s = core.guardFormula(s);
      if (s.includes(d) || /["\r\n]/.test(s) || /^\s|\s$/.test(s)) {
        s = '"' + s.replace(/"/g, '""') + '"';
      }
      return s;
    };
    const lines = [columns.map(esc).join(d)];
    for (const row of rows) lines.push(columns.map((c) => esc(row[c])).join(d));
    return (o.bom ? '﻿' : '') + lines.join('\r\n') + '\r\n';
  };

  /** Tab-separated text for pasting straight into Excel / Google Sheets. */
  core.toTSV = function toTSV(columns, rows) {
    const clean = (v) => (v == null ? '' : String(v)).replace(/[\t\r\n]+/g, ' ');
    return [columns.map(clean).join('\t')]
      .concat(rows.map((r) => columns.map((c) => clean(r[c])).join('\t')))
      .join('\n');
  };

  /** JSON array of objects with keys in column order. */
  core.toJSON = function toJSON(columns, rows, pretty) {
    const ordered = rows.map((r) => {
      const o = {};
      for (const c of columns) o[c] = r[c] == null ? '' : r[c];
      return o;
    });
    return JSON.stringify(ordered, null, pretty === false ? 0 : 2);
  };

  /** Safe file name: "My Page: Results" -> "my-page-results-2026-12-11-1530.csv". */
  core.fileName = function fileName(base, ext, date) {
    const d = date || new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
    const slug =
      String(base || 'scrapenest')
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[^\w\s-]/g, '')
        .trim()
        .replace(/[\s_-]+/g, '-')
        .slice(0, 50)
        .replace(/^-+|-+$/g, '') || 'scrapenest';
    return `${slug}-${stamp}.${ext}`;
  };

  /** Short, fast, non-cryptographic hash (FNV-1a) for fingerprints. */
  core.hash = function hash(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(36);
  };

  /** Human readable byte size. */
  core.formatBytes = function formatBytes(n) {
    if (!n) return '0 B';
    const u = ['B', 'KB', 'MB', 'GB'];
    const i = Math.min(u.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
    return `${(n / Math.pow(1024, i)).toFixed(i ? 1 : 0)} ${u[i]}`;
  };

  /** Simple unique id. */
  core.uid = function uid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  };

  SN.core = core;
})(typeof globalThis !== 'undefined' ? globalThis : self);
