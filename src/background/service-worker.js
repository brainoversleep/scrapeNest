/*
 * ScrapeNest service worker: runs multi-page scrape jobs so they keep going
 * across full page loads, and when the side panel is closed.
 * It never talks to any server – there is no backend.
 */
import '../lib/core.js';
import { callTab, explainError, sleep } from '../lib/bridge.js';
import * as store from '../lib/store.js';

const core = globalThis.ScrapeNest.core;

chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
});
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});

/** The single active (or last finished) job. */
let job = null;

function publicJob(j) {
  if (!j) return null;
  return {
    id: j.id,
    tabId: j.tabId,
    status: j.status,
    phase: j.phase,
    pages: j.pages,
    rowCount: j.rowCount,
    deepDone: j.deepDone,
    deepTotal: j.deepTotal,
    reason: j.reason,
    datasetId: j.datasetId,
    name: j.name,
    log: j.log.slice(-12),
    startedAt: j.startedAt,
    endedAt: j.endedAt
  };
}

let lastProgress = 0;
function progress(force) {
  const now = Date.now();
  if (!force && now - lastProgress < 250) return;
  lastProgress = now;
  chrome.runtime.sendMessage({ type: 'job:progress', job: publicJob(job) }).catch(() => {});
}

function log(text) {
  job.log.push({ t: Date.now(), text });
  if (job.log.length > 200) job.log.shift();
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || msg.target !== 'background') return false;
  if (msg.type === 'job:start') {
    if (job && job.status === 'running') {
      sendResponse({ ok: false, error: 'A scrape is already running. Stop it first.' });
      return false;
    }
    job = {
      id: core.uid('job'),
      datasetId: core.uid('ds'),
      tabId: msg.tabId,
      recipe: msg.recipe,
      opts: msg.opts || {},
      name: msg.name || 'Scrape',
      url: msg.url || '',
      status: 'running',
      phase: 'pages',
      pages: 0,
      rowCount: 0,
      deepDone: 0,
      deepTotal: 0,
      reason: '',
      log: [],
      startedAt: Date.now(),
      stopRequested: false
    };
    runJob(job);
    sendResponse({ ok: true, job: publicJob(job) });
    return false;
  }
  if (msg.type === 'job:stop') {
    if (job && job.status === 'running') job.stopRequested = true;
    sendResponse({ ok: true });
    return false;
  }
  if (msg.type === 'job:status') {
    sendResponse({ ok: true, job: publicJob(job) });
    return false;
  }
  return false;
});

/* ------------------------------------------------------------------ */

async function waitForChange(j, prev, timeoutMs) {
  const end = Date.now() + timeoutMs;
  let lastErr = '';
  await sleep(600);
  while (Date.now() < end && !j.stopRequested) {
    try {
      const tab = await chrome.tabs.get(j.tabId);
      if (tab.status === 'complete') {
        const r = await callTab(j.tabId, 'fingerprint', { recipe: j.recipe });
        if (r.fingerprint !== '0' && r.fingerprint !== prev) {
          await sleep(500); // let the new page settle
          return { changed: true };
        }
      }
    } catch (e) {
      lastErr = explainError(e);
      if (/closed/i.test(lastErr)) break;
    }
    await sleep(400);
  }
  return { changed: false, error: lastErr };
}

async function persist(j, columns, rows) {
  await store.saveDataset(
    {
      id: j.datasetId,
      name: j.name,
      url: j.url,
      createdAt: j.startedAt,
      columns,
      pages: j.pages,
      recipe: j.recipe
    },
    rows
  );
}

async function runJob(j) {
  const settings = await store.getSettings();
  const pg = Object.assign({ mode: 'none' }, j.opts.pagination || {});
  const maxPages = Math.max(1, Math.min(Number(pg.maxPages) || settings.maxPages, 100000));
  const maxRows = Math.max(1, Number(j.opts.maxRows) || settings.maxRows);
  const delay = Math.max(0, pg.delayMs != null ? Number(pg.delayMs) : settings.delayMs);
  const baseCols = j.recipe.columns.map((c) => c.name);
  let columns = settings.provenance ? baseCols.concat(['_page', '_source_url']) : baseCols.slice();
  const rows = [];
  const seen = new Set();
  let idle = 0;

  log(`Started on ${j.url}`);
  progress(true);

  try {
    for (let page = 1; ; page++) {
      if (j.stopRequested) {
        j.reason = 'Stopped by you';
        break;
      }
      const res = await callTab(j.tabId, 'extract', { recipe: j.recipe });
      let added = 0;
      for (const r of res.rows) {
        const key = core.rowKey(r, baseCols);
        if (seen.has(key)) continue;
        seen.add(key);
        if (settings.provenance) {
          r._page = page;
          r._source_url = res.url;
        }
        rows.push(r);
        added++;
        if (rows.length >= maxRows) break;
      }
      j.pages = page;
      j.rowCount = rows.length;
      log(`${pg.mode === 'scroll' || pg.mode === 'loadmore' ? 'Round' : 'Page'} ${page}: +${added} new rows (${rows.length} total)`);
      progress();
      if (page % 5 === 0) await persist(j, columns, rows);

      if (rows.length >= maxRows) {
        j.reason = `Reached row limit (${maxRows})`;
        break;
      }
      if (pg.mode === 'none') {
        j.reason = 'Single page scraped';
        break;
      }
      if (page >= maxPages) {
        j.reason = `Reached page limit (${maxPages})`;
        break;
      }

      if (pg.mode === 'next') {
        const nx = await callTab(j.tabId, 'next', { selector: pg.selector || '' });
        if (!nx.clicked) {
          j.reason = 'No more pages – the "Next" control is gone or disabled';
          break;
        }
        const w = await waitForChange(j, res.fingerprint, Number(pg.timeoutMs) || 20000);
        if (!w.changed) {
          j.reason = j.stopRequested ? 'Stopped by you' : 'The page did not change after clicking "Next"' + (w.error ? ` (${w.error})` : '');
          break;
        }
      } else {
        const step =
          pg.mode === 'scroll'
            ? await callTab(j.tabId, 'scroll', { recipe: j.recipe, waitMs: Number(pg.waitMs) || 4000 })
            : await callTab(j.tabId, 'loadMore', { recipe: j.recipe, selector: pg.selector || '', waitMs: Number(pg.waitMs) || 6000 });
        if (pg.mode === 'loadmore' && !step.clicked) {
          j.reason = 'No "Load more" button left – end of list';
          break;
        }
        idle = step.changed ? 0 : idle + 1;
        if (idle >= 3) {
          j.reason = 'No new items after 3 attempts – end of list';
          break;
        }
      }
      await sleep(delay);
    }

    if (j.opts.deep && j.opts.deep.enabled && !j.stopRequested && rows.length) {
      columns = await runDeep(j, rows, columns, baseCols);
    }
    j.status = j.stopRequested ? 'stopped' : 'done';
  } catch (e) {
    j.status = rows.length ? 'stopped' : 'error';
    j.reason = explainError(e);
    log('Error: ' + j.reason);
  }

  await persist(j, columns, rows);
  j.endedAt = Date.now();
  if (!j.reason) j.reason = 'Finished';
  log(`${j.status === 'error' ? 'Failed' : 'Finished'}: ${rows.length} rows · ${j.reason}`);
  progress(true);
}

/* ------------------------- go deeper ------------------------------ */

async function waitTabComplete(tabId, timeoutMs) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const t = await chrome.tabs.get(tabId);
    if (t.status === 'complete') return true;
    await sleep(300);
  }
  return false;
}

async function renderExtract(url, d) {
  const tab = await chrome.tabs.create({ url, active: false });
  try {
    await waitTabComplete(tab.id, 30000);
    await sleep(Number(d.renderWaitMs) || 1500);
    return await callTab(tab.id, 'deepHere', { fields: d.fields || [], auto: !!d.auto });
  } finally {
    chrome.tabs.remove(tab.id).catch(() => {});
  }
}

async function runDeep(j, rows, columns, baseCols) {
  const d = j.opts.deep;
  const targets = rows.filter((r) => /^https?:\/\//i.test(String(r[d.linkColumn] || '')));
  j.phase = 'deep';
  j.deepTotal = targets.length;
  j.deepDone = 0;
  log(`Going deeper: visiting ${targets.length} linked pages (${d.render ? 'render' : 'quick'} mode)`);
  progress(true);

  const custom = new Set((d.fields || []).map((f) => f.name));
  const added = [];
  const addCol = (k) => {
    if (!columns.includes(k) && !added.includes(k)) added.push(k);
  };
  const conc = Math.max(1, Math.min(Number(d.concurrency) || 2, d.render ? 3 : 6));
  const pause = Math.max(0, Number(d.delayMs) || 500);
  let i = 0;
  let errors = 0;

  async function worker() {
    while (i < targets.length && !j.stopRequested) {
      const row = targets[i++];
      const url = row[d.linkColumn];
      let out;
      try {
        out = d.render ? await renderExtract(url, d) : await callTab(j.tabId, 'deepFetch', { url, fields: d.fields || [], auto: !!d.auto });
      } catch (e) {
        out = { error: explainError(e) };
      }
      if (out && out.data) {
        for (const [k, v] of Object.entries(out.data)) {
          const key = baseCols.includes(k) && !custom.has(k) ? `${k} (detail)` : k;
          row[key] = v;
          addCol(key);
        }
      } else {
        errors++;
        row._detail_error = (out && out.error) || 'Unknown error';
        addCol('_detail_error');
      }
      j.deepDone++;
      progress();
      await sleep(pause);
    }
  }

  await Promise.all(Array.from({ length: conc }, worker));
  log(`Detail pages done: ${j.deepDone - errors} ok, ${errors} failed`);
  // Fill missing cells so every row has every column
  const all = columns.concat(added);
  for (const r of rows) for (const c of all) if (r[c] == null) r[c] = '';
  return all;
}
