/*
 * ScrapeNest side panel – the main UI.
 * All page data is rendered with textContent (never innerHTML) so scraped
 * content can never execute inside the extension.
 */
import { callTab, explainError, isScriptable, originPattern } from '../lib/bridge.js';
import * as store from '../lib/store.js';
import { FEEDBACK_EMAIL, GITHUB_REPO } from '../config.js';
import * as fbk from '../lib/feedback.js';

const core = globalThis.ScrapeNest.core;
const $ = (id) => document.getElementById(id);

const S = {
  tab: null,
  candidates: [],
  selectedId: null,
  recipe: null,
  preview: [],
  count: 0,
  picking: false,
  levels: 0,
  levelIdx: 0,
  pagination: { mode: 'none', selector: '' },
  deepFields: [],
  job: null,
  settings: null
};

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */

function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked' || k === 'selected') el[k] = !!v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

let toastTimer;
function toast(text) {
  const t = $('toast');
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 2200);
}

function showAlert(text, kind) {
  const a = $('alert');
  if (!text) {
    a.hidden = true;
    return;
  }
  a.textContent = text;
  a.className = 'alert' + (kind ? ' ' + kind : '');
  a.hidden = false;
}

function download(text, filename, mime) {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

const clone = (o) => JSON.parse(JSON.stringify(o));

/**
 * Two-step confirmation without window.confirm() (dialogs are unreliable in side panels):
 * first click arms the button, a second click within 3 s runs the action.
 */
function confirmClick(btn, armedLabel, action) {
  const original = btn.textContent;
  btn.addEventListener('click', async () => {
    if (btn.dataset.armed) {
      clearTimeout(Number(btn.dataset.armed));
      delete btn.dataset.armed;
      btn.classList.remove('confirming');
      btn.textContent = original;
      await action();
      return;
    }
    btn.classList.add('confirming');
    btn.textContent = armedLabel;
    btn.dataset.armed = String(
      setTimeout(() => {
        delete btn.dataset.armed;
        btn.classList.remove('confirming');
        btn.textContent = original;
      }, 3000)
    );
  });
  return btn;
}

/** Call the content script of the current tab, turning errors into friendly alerts. */
async function page(type, payload) {
  if (!S.tab || !isScriptable(S.tab.url)) {
    throw new Error('Open a normal web page (http/https) to use ScrapeNest here.');
  }
  try {
    return await callTab(S.tab.id, type, payload);
  } catch (e) {
    const msg = explainError(e);
    if (/no access/i.test(msg)) $('grantBtn').hidden = false;
    throw new Error(msg);
  }
}

async function guard(fn) {
  try {
    showAlert('');
    return await fn();
  } catch (e) {
    showAlert(String(e.message || e));
  }
}

/* ------------------------------------------------------------------ */
/* tabs / navigation                                                   */
/* ------------------------------------------------------------------ */

function switchView(name) {
  for (const b of document.querySelectorAll('.tabs button')) b.setAttribute('aria-selected', String(b.dataset.view === name));
  for (const v of document.querySelectorAll('.view')) v.hidden = v.id !== 'view-' + name;
  if (name === 'datasets') renderDatasets();
  if (name === 'recipes') renderRecipes();
  if (name === 'settings') renderSettings();
  if (name === 'feedback') renderFeedback();
}

async function refreshTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  S.tab = tab || null;
  $('pageTitle').textContent = (tab && tab.title) || '—';
  $('pageUrl').textContent = (tab && tab.url) || '';
  $('grantBtn').hidden = true;
  const ok = tab && isScriptable(tab.url);
  $('detectBtn').disabled = $('pickBtn').disabled = !ok;
  if (!ok) showAlert('Open a normal web page (http/https) to start scraping.', 'info');
  else if ($('alert').classList.contains('info')) showAlert('');
  renderRecipeHint();
}

/* ------------------------------------------------------------------ */
/* step 1: find data                                                   */
/* ------------------------------------------------------------------ */

async function detect() {
  await guard(async () => {
    $('detectBtn').disabled = true;
    $('detectBtn').textContent = 'Scanning…';
    try {
      const res = await page('detect');
      S.candidates = res.candidates;
      renderCandidates();
      if (!res.candidates.length) showAlert('No tables or repeating lists found. Try "Point & click".', 'info');
      else selectCandidate(res.candidates[0].id);
    } finally {
      $('detectBtn').disabled = false;
      $('detectBtn').textContent = 'Auto-detect';
    }
  });
}

function renderCandidates() {
  const ul = $('candidates');
  ul.replaceChildren(
    ...S.candidates.map((c) => {
      const first = c.preview[0] || {};
      const sample = Object.values(first).filter(Boolean).slice(0, 3).join(' · ');
      return h(
        'li',
        {
          class: 'card' + (c.id === S.selectedId ? ' selected' : ''),
          tabindex: '0',
          onclick: () => selectCandidate(c.id),
          onkeydown: (e) => e.key === 'Enter' && selectCandidate(c.id),
          onmouseenter: () => page('highlight', { selector: c.recipe.container }).catch(() => {}),
          onmouseleave: () => page('unhighlight').catch(() => {})
        },
        h('span', { class: 'kind ' + c.kind }, c.kind),
        h('span', { class: 'label', title: c.label }, c.label),
        h('span', { class: 'count' }, `${c.count} × ${c.recipe.columns.length}`),
        h('span', { class: 'sample' }, sample || '(empty)')
      );
    })
  );
}

function selectCandidate(id) {
  const c = S.candidates.find((x) => x.id === id);
  if (!c) return;
  S.selectedId = id;
  setRecipe(clone(c.recipe), c.preview, c.count);
  renderCandidates();
}

function setRecipe(recipe, preview, count) {
  S.recipe = recipe;
  S.preview = preview || [];
  S.count = count || 0;
  renderRecipe();
}

async function startPicker() {
  await guard(async () => {
    await page('pickStart', { mode: 'records' });
    S.picking = true;
    S.selectedId = null;
    renderCandidates();
    renderPickerBar();
  });
}

async function stopPicker() {
  S.picking = false;
  renderPickerBar();
  await page('pickStop').catch(() => {});
}

function renderPickerBar() {
  $('pickerBar').hidden = !S.picking;
  $('pickBtn').disabled = S.picking;
  $('narrowerBtn').disabled = !S.levels || S.levelIdx <= 0;
  $('widerBtn').disabled = !S.levels || S.levelIdx >= S.levels - 1;
  if (S.picking) {
    $('pickerMsg').textContent = S.recipe
      ? `${S.count} records found. Click more fields to add columns.`
      : 'Click any field inside a list or table on the page…';
  }
}

/* ------------------------------------------------------------------ */
/* step 2: columns                                                     */
/* ------------------------------------------------------------------ */

const ATTRS = [
  ['text', 'Text'],
  ['href', 'Link URL'],
  ['src', 'Image URL'],
  ['html', 'HTML'],
  ['title', 'title attr'],
  ['datetime', 'datetime attr'],
  ['aria-label', 'aria-label']
];

function renderRecipe() {
  const has = !!S.recipe;
  for (const id of ['step2', 'step3', 'step4', 'step5']) $(id).hidden = !has;
  renderPickerBar();
  if (!has) return;

  $('recordCount').textContent = `${S.count} ${S.recipe.kind === 'table' ? 'rows' : 'records'} on this page`;
  const ul = $('columns');
  ul.replaceChildren(
    ...S.recipe.columns.map((col, i) =>
      h(
        'li',
        { class: 'col-row' },
        h('input', {
          type: 'text',
          value: col.name,
          'aria-label': 'Column name',
          onchange: (e) => {
            col.name = e.target.value;
            normalizeNames();
            columnsChanged();
          }
        }),
        h(
          'select',
          {
            'aria-label': 'Value to extract',
            onchange: (e) => {
              col.attr = e.target.value;
              columnsChanged();
            }
          },
          ...ATTRS.map(([v, l]) => h('option', { value: v, selected: col.attr === v }, l)),
          ATTRS.some(([v]) => v === col.attr) ? null : h('option', { value: col.attr, selected: true }, col.attr)
        ),
        h(
          'button',
          {
            class: 'icon-btn',
            title: 'Remove column',
            'aria-label': 'Remove column ' + col.name,
            onclick: () => {
              S.recipe.columns.splice(i, 1);
              columnsChanged();
            }
          },
          '×'
        )
      )
    )
  );
  renderPreview();
  renderDeepLinkOptions();
}

function normalizeNames() {
  const names = core.uniqueNames(S.recipe.columns.map((c) => c.name));
  S.recipe.columns.forEach((c, i) => (c.name = names[i]));
}

let previewTimer;
function columnsChanged() {
  if (!S.recipe.columns.length) S.recipe.columns.push({ name: 'Text', selector: '', attr: 'text' });
  renderRecipe();
  clearTimeout(previewTimer);
  previewTimer = setTimeout(async () => {
    if (S.picking && S.recipe.kind === 'list') {
      await page('pickSync', { columns: S.recipe.columns }).catch(() => {});
    } else {
      await refreshPreview();
    }
  }, 150);
}

async function refreshPreview() {
  if (!S.recipe) return;
  await guard(async () => {
    const res = await page('extract', { recipe: S.recipe, limit: 10 });
    S.preview = res.rows;
    S.count = res.count;
    renderRecipe();
  });
}

function renderPreview() {
  const cols = S.recipe.columns.map((c) => c.name);
  const rows = S.preview.slice(0, 10);
  $('preview').replaceChildren(
    h('thead', {}, h('tr', {}, ...cols.map((c) => h('th', { title: c }, c)))),
    h(
      'tbody',
      {},
      ...(rows.length
        ? rows.map((r) => h('tr', {}, ...cols.map((c) => h('td', { title: r[c] || '' }, r[c] || ''))))
        : [h('tr', {}, h('td', { colspan: String(cols.length) }, 'No rows yet – adjust columns or click "Refresh preview".'))])
    )
  );
}

async function addColumnByClick() {
  await guard(async () => {
    if (S.picking && S.recipe && S.recipe.kind === 'list') {
      toast('Just click another field on the page');
      return;
    }
    await page('pickStart', { mode: 'single', purpose: 'column', recipe: S.recipe });
    toast('Click a value inside any highlighted record');
  });
}

/* ------------------------------------------------------------------ */
/* step 3: pagination                                                  */
/* ------------------------------------------------------------------ */

async function setPgMode(mode) {
  S.pagination.mode = mode;
  S.pagination.selector = '';
  $('pgLimits').hidden = mode === 'none';
  $('pgControl').hidden = !(mode === 'next' || mode === 'loadmore');
  $('maxPages').closest('label').firstChild.textContent = mode === 'scroll' || mode === 'loadmore' ? 'Max rounds' : 'Max pages';
  if (mode === 'next' || mode === 'loadmore') await describePg();
}

async function describePg() {
  const mode = S.pagination.mode;
  if (S.pagination.selector) {
    $('pgControlText').textContent = 'Using the button you picked ✓';
    return;
  }
  $('pgControlText').textContent = 'Looking for the button…';
  try {
    const d = await page('describePagination', { kind: mode });
    $('pgControlText').textContent = d.found
      ? `Auto-detected: “${d.text || 'next'}”`
      : `No ${mode === 'next' ? '"Next"' : '"Load more"'} button found – click Pick.`;
  } catch (e) {
    $('pgControlText').textContent = explainError(e);
  }
}

/* ------------------------------------------------------------------ */
/* step 4: go deeper                                                   */
/* ------------------------------------------------------------------ */

function renderDeepLinkOptions() {
  const sel = $('deepLink');
  const prev = sel.value;
  const cols = S.recipe.columns;
  const linkCols = cols.filter((c) => c.attr === 'href');
  const opts = (linkCols.length ? linkCols : cols).map((c) => h('option', { value: c.name }, c.name));
  sel.replaceChildren(...opts);
  if (prev && [...sel.options].some((o) => o.value === prev)) sel.value = prev;
  if (!linkCols.length) {
    sel.title = 'Tip: set a column to "Link URL" so ScrapeNest knows which link to follow.';
  }
}

function renderDeepFields() {
  $('deepFields').replaceChildren(
    ...S.deepFields.map((f, i) =>
      h(
        'li',
        { class: 'col-row' },
        h('input', { type: 'text', value: f.name, onchange: (e) => (f.name = e.target.value || f.name) }),
        h(
          'select',
          { onchange: (e) => (f.attr = e.target.value) },
          ...ATTRS.map(([v, l]) => h('option', { value: v, selected: f.attr === v }, l))
        ),
        h(
          'button',
          {
            class: 'icon-btn',
            title: 'Remove',
            onclick: () => {
              S.deepFields.splice(i, 1);
              renderDeepFields();
            }
          },
          '×'
        )
      )
    )
  );
}

/* ------------------------------------------------------------------ */
/* step 5: run                                                         */
/* ------------------------------------------------------------------ */

function currentOptions() {
  const pg = S.pagination;
  return {
    pagination: {
      mode: pg.mode,
      selector: pg.selector,
      maxPages: Number($('maxPages').value) || S.settings.maxPages,
      delayMs: Number($('delayMs').value) || 0
    },
    maxRows: Number($('maxRows').value) || S.settings.maxRows,
    deep: {
      enabled: $('deepOn').checked,
      linkColumn: $('deepLink').value,
      render: document.querySelector('input[name=deepMode]:checked').value === 'render',
      auto: $('deepAuto').checked,
      fields: S.deepFields.map((f) => ({ name: f.name, selector: f.selector, attr: f.attr })),
      concurrency: Number($('deepConc').value) || 2,
      delayMs: Number($('deepDelay').value) || 0
    }
  };
}

function stripRecipe(r) {
  const out = clone(r);
  for (const c of out.columns) delete c._fid;
  return out;
}

async function start() {
  if (!S.recipe || !S.tab) return;
  const opts = currentOptions();

  // Ask for persistent access only when needed (multi-page / deeper) and only for the sites involved.
  const origins = new Set();
  if (opts.pagination.mode !== 'none' || opts.deep.enabled) origins.add(originPattern(S.tab.url));
  if (opts.deep.enabled && opts.deep.render) {
    for (const r of S.preview) {
      try {
        origins.add(originPattern(r[opts.deep.linkColumn]));
      } catch (_) {
        /* not a URL */
      }
    }
  }
  if (origins.size) {
    try {
      const granted = await chrome.permissions.request({ origins: [...origins] });
      if (!granted) toast('Without site access, scraping stops after a full page reload');
    } catch (_) {
      /* file:// or unsupported pattern */
    }
  }

  await guard(async () => {
    if (S.picking) await stopPicker();
    await page('unhighlight').catch(() => {});
    const res = await chrome.runtime.sendMessage({
      target: 'background',
      type: 'job:start',
      tabId: S.tab.id,
      url: S.tab.url,
      name: S.tab.title || new URL(S.tab.url).hostname,
      recipe: stripRecipe(S.recipe),
      opts
    });
    if (!res || !res.ok) throw new Error((res && res.error) || 'Could not start');
    renderJob(res.job);
  });
}

function renderJob(job) {
  S.job = job;
  if (!job) return;
  $('job').hidden = false;
  $('step5').hidden = false;
  const running = job.status === 'running';
  const label = {
    running: job.phase === 'deep' ? 'Visiting detail pages…' : 'Scraping…',
    done: 'Done ✓',
    stopped: 'Stopped',
    error: 'Failed'
  }[job.status];
  $('jobStatus').textContent = label + (job.reason && !running ? ' – ' + job.reason : '');
  $('stopBtn').hidden = !running;
  $('startBtn').disabled = running;
  $('statRows').textContent = job.rowCount.toLocaleString();
  $('statPages').textContent = job.pages;
  $('statDeep').textContent = job.deepTotal ? `${job.deepDone}/${job.deepTotal}` : '–';
  const bar = $('jobBar');
  if (running && job.phase === 'deep' && job.deepTotal) {
    bar.classList.remove('indeterminate');
    bar.style.width = Math.round((job.deepDone / job.deepTotal) * 100) + '%';
  } else if (running) {
    bar.classList.add('indeterminate');
  } else {
    bar.classList.remove('indeterminate');
    bar.style.width = '100%';
  }
  $('jobLog').replaceChildren(...job.log.map((l) => h('li', {}, l.text)));
  $('jobLog').scrollTop = 1e6;
  $('jobExport').hidden = running || !job.rowCount;
  $('fbNudge').hidden = running || S.fb.nudgedJob === job.id;
  if (!running) refreshDatasetCount();
}

/* ------------------------------------------------------------------ */
/* feedback                                                            */
/* ------------------------------------------------------------------ */

S.fb = { rating: 0, nudgedJob: null };
const emailReady = fbk.isEmail(FEEDBACK_EMAIL);

function openFeedback(preset) {
  if (preset && preset.type) $('fbType').value = preset.type;
  if (preset && preset.rating) S.fb.rating = preset.rating;
  if (preset && preset.type === 'site' && S.tab && isScriptable(S.tab.url)) $('fbSite').checked = true;
  switchView('feedback');
  $('fbMsg').focus();
}

function renderStars() {
  $('fbStars').replaceChildren(
    ...[1, 2, 3, 4, 5].map((n) =>
      h(
        'button',
        {
          type: 'button',
          role: 'radio',
          class: n <= S.fb.rating ? 'on' : '',
          'aria-checked': String(n === S.fb.rating),
          'aria-label': `${n} star${n > 1 ? 's' : ''}`,
          onclick: () => {
            S.fb.rating = S.fb.rating === n ? 0 : n;
            renderStars();
            feedbackChanged();
          }
        },
        '★'
      )
    )
  );
}

function currentFeedback() {
  const opts = S.recipe ? currentOptions() : null;
  return fbk.buildFeedback({
    type: $('fbType').value,
    rating: S.fb.rating,
    message: $('fbMsg').value,
    siteUrl: $('fbSite').checked && S.tab ? S.tab.url : '',
    tech: $('fbTech').checked
      ? {
          version: chrome.runtime.getManifest().version,
          browser: fbk.browserLabel(navigator),
          platform: (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform,
          lastJob: fbk.summarizeJob(S.job, S.recipe, opts && opts.pagination, opts && opts.deep.enabled)
        }
      : null
  });
}

let draftTimer;
function feedbackChanged() {
  const n = $('fbMsg').value.length;
  $('fbCount').textContent = `${n} / ${fbk.MAX_MESSAGE}`;
  $('fbMsg').classList.remove('invalid');
  const fb = currentFeedback();
  $('fbPreview').textContent = (emailReady ? `To: ${FEEDBACK_EMAIL}\n` : '') + `Subject: ${fb.subject}\n\n${fb.body}`;
  clearTimeout(draftTimer);
  draftTimer = setTimeout(() => {
    chrome.storage.local.set({ feedbackDraft: { type: $('fbType').value, rating: S.fb.rating, message: $('fbMsg').value } });
  }, 400);
}

async function renderFeedback() {
  $('fbEmailBtns').hidden = !emailReady;
  $('fbNoEmail').hidden = emailReady;
  $('fbSiteUrl').textContent = S.tab && isScriptable(S.tab.url) ? `(${new URL(S.tab.url).hostname})` : '';
  $('fbSite').disabled = !(S.tab && isScriptable(S.tab.url));
  if (!S.fb.draftLoaded) {
    S.fb.draftLoaded = true;
    const { feedbackDraft: d } = await chrome.storage.local.get('feedbackDraft');
    if (d) {
      if (d.type) $('fbType').value = d.type;
      if (!S.fb.rating && d.rating) S.fb.rating = d.rating;
      if (d.message && !$('fbMsg').value) $('fbMsg').value = d.message;
    }
  }
  renderStars();
  feedbackChanged();
}

function validFeedback() {
  if ($('fbMsg').value.trim().length < 5 && !S.fb.rating) {
    $('fbMsg').classList.add('invalid');
    $('fbMsg').focus();
    toast('Please write a short message or give a rating');
    return null;
  }
  return currentFeedback();
}

async function feedbackSent(how) {
  await chrome.storage.local.remove('feedbackDraft');
  $('fbMsg').value = '';
  S.fb.rating = 0;
  renderStars();
  feedbackChanged();
  toast(how === 'copy' ? 'Copied – paste it anywhere. Thank you! 💜' : 'Opened – press Send there. Thank you! 💜');
}

function sendFeedback(channel) {
  const fb = validFeedback();
  if (!fb) return;
  if (channel === 'mail') {
    // mailto: hands the message to the user's own email app; nothing is sent by ScrapeNest.
    const a = h('a', { href: fbk.mailtoUrl(fb, FEEDBACK_EMAIL) });
    document.body.append(a);
    a.click();
    a.remove();
  } else if (channel === 'gmail') {
    chrome.tabs.create({ url: fbk.gmailUrl(fb, FEEDBACK_EMAIL) });
  } else if (channel === 'github') {
    chrome.tabs.create({ url: fbk.githubIssueUrl(fb, GITHUB_REPO) });
  }
  feedbackSent(channel);
}

async function exportDataset(id, kind) {
  const meta = (await store.listDatasets()).find((d) => d.id === id);
  if (!meta) return toast('Dataset not found');
  const rows = await store.getRows(id);
  const st = S.settings;
  if (kind === 'csv') {
    download(core.toCSV(meta.columns, rows, st), core.fileName(meta.name, 'csv'), 'text/csv;charset=utf-8');
  } else if (kind === 'json') {
    download(core.toJSON(meta.columns, rows), core.fileName(meta.name, 'json'), 'application/json');
  } else if (kind === 'tsv') {
    await navigator.clipboard.writeText(core.toTSV(meta.columns, rows));
    toast(`Copied ${rows.length} rows – paste into Sheets/Excel`);
  }
}

/* ------------------------------------------------------------------ */
/* datasets                                                            */
/* ------------------------------------------------------------------ */

async function refreshDatasetCount() {
  $('dsCount').textContent = (await store.listDatasets()).length;
}

async function renderDatasets() {
  const list = await store.listDatasets();
  $('dsCount').textContent = list.length;
  $('datasetEmpty').hidden = list.length > 0;
  $('datasetList').replaceChildren(
    ...list.map((d) => {
      const previewBox = h('div', { class: 'preview-wrap', hidden: true });
      return h(
        'li',
        { class: 'item' },
        h(
          'div',
          { class: 'item-h' },
          h(
            'div',
            {},
            h('div', { class: 'item-title' }, d.name),
            h('div', { class: 'item-sub' }, `${d.rowCount.toLocaleString()} rows · ${d.columns.length} cols · ${d.pages || 1} page(s) · ${new Date(d.createdAt).toLocaleString()}`),
            h('div', { class: 'item-sub' }, d.url)
          ),
          confirmClick(h('button', { class: 'icon-btn', title: 'Delete dataset (click twice)' }, '×'), 'Delete?', async () => {
            await store.deleteDataset(d.id);
            renderDatasets();
          })
        ),
        h(
          'div',
          { class: 'btn-row tight' },
          h('button', { class: 'btn small primary', onclick: () => exportDataset(d.id, 'csv') }, 'CSV'),
          h('button', { class: 'btn small', onclick: () => exportDataset(d.id, 'json') }, 'JSON'),
          h('button', { class: 'btn small', onclick: () => exportDataset(d.id, 'tsv') }, 'Copy'),
          h(
            'button',
            {
              class: 'btn small ghost',
              onclick: async () => {
                if (previewBox.hidden) {
                  const rows = (await store.getRows(d.id)).slice(0, 25);
                  previewBox.replaceChildren(
                    h(
                      'table',
                      { class: 'preview' },
                      h('thead', {}, h('tr', {}, ...d.columns.map((c) => h('th', {}, c)))),
                      h('tbody', {}, ...rows.map((r) => h('tr', {}, ...d.columns.map((c) => h('td', { title: r[c] || '' }, r[c] || '')))))
                    )
                  );
                }
                previewBox.hidden = !previewBox.hidden;
              }
            },
            'Preview'
          )
        ),
        previewBox
      );
    })
  );
}

/* ------------------------------------------------------------------ */
/* recipes                                                             */
/* ------------------------------------------------------------------ */

function siteKey(url) {
  try {
    return new URL(url).hostname;
  } catch (_) {
    return '';
  }
}

function openRecipeForm() {
  if (!S.recipe || !S.tab) return;
  $('recipeForm').hidden = false;
  $('recipeName').value = S.tab.title || siteKey(S.tab.url);
  $('recipeName').select();
}

async function saveRecipe(name) {
  if (!S.recipe || !S.tab || !name) return;
  $('recipeForm').hidden = true;
  const opts = currentOptions();
  await store.saveRecipe({
    id: core.uid('rcp'),
    name,
    site: siteKey(S.tab.url),
    url: S.tab.url,
    createdAt: Date.now(),
    recipe: stripRecipe(S.recipe),
    pagination: opts.pagination,
    maxRows: opts.maxRows,
    deep: opts.deep,
    version: 1
  });
  toast('Recipe saved');
  renderRecipeHint();
}

async function loadRecipe(r) {
  switchView('scrape');
  S.selectedId = null;
  S.candidates = [];
  renderCandidates();
  setRecipe(clone(r.recipe), [], 0);
  // pagination
  const mode = (r.pagination && r.pagination.mode) || 'none';
  document.querySelector(`input[name=pg][value="${mode}"]`).checked = true;
  await setPgMode(mode);
  S.pagination.selector = (r.pagination && r.pagination.selector) || '';
  if (r.pagination) {
    $('maxPages').value = r.pagination.maxPages || S.settings.maxPages;
    $('delayMs').value = r.pagination.delayMs != null ? r.pagination.delayMs : S.settings.delayMs;
  }
  if (r.maxRows) $('maxRows').value = r.maxRows;
  if (S.pagination.selector) describePg();
  // deep
  const d = r.deep || {};
  $('deepOn').checked = !!d.enabled;
  $('deepCfg').hidden = !d.enabled;
  $('deepAuto').checked = d.auto !== false;
  document.querySelector(`input[name=deepMode][value="${d.render ? 'render' : 'quick'}"]`).checked = true;
  S.deepFields = (d.fields || []).map((f) => Object.assign({}, f));
  renderDeepFields();
  if (d.linkColumn) $('deepLink').value = d.linkColumn;
  if (d.concurrency) $('deepConc').value = d.concurrency;
  if (d.delayMs != null) $('deepDelay').value = d.delayMs;
  await refreshPreview();
  toast(`Loaded "${r.name}"`);
}

function validRecipe(r) {
  return (
    r &&
    typeof r.name === 'string' &&
    r.recipe &&
    (r.recipe.kind === 'table' || r.recipe.kind === 'list') &&
    typeof r.recipe.container === 'string' &&
    Array.isArray(r.recipe.columns) &&
    r.recipe.columns.every((c) => typeof c.name === 'string')
  );
}

async function renderRecipes() {
  const list = await store.listRecipes();
  const here = S.tab ? siteKey(S.tab.url) : '';
  $('recipeEmpty').hidden = list.length > 0;
  $('recipeList').replaceChildren(
    ...list.map((r) =>
      h(
        'li',
        { class: 'item' },
        h(
          'div',
          { class: 'item-h' },
          h(
            'div',
            {},
            h('div', { class: 'item-title' }, r.name, r.site === here ? h('span', { class: 'tag' }, 'this site') : null),
            h(
              'div',
              { class: 'item-sub' },
              `${r.recipe.kind} · ${r.recipe.columns.length} columns · ${(r.pagination && r.pagination.mode) || 'none'} pagination${r.deep && r.deep.enabled ? ' · deep' : ''}`
            ),
            h('div', { class: 'item-sub' }, r.url || r.site)
          ),
          confirmClick(h('button', { class: 'icon-btn', title: 'Delete recipe (click twice)' }, '×'), 'Delete?', async () => {
            await store.deleteRecipe(r.id);
            renderRecipes();
            renderRecipeHint();
          })
        ),
        h('div', { class: 'btn-row tight' }, h('button', { class: 'btn small primary', onclick: () => loadRecipe(r) }, 'Use on current tab'))
      )
    )
  );
}

async function renderRecipeHint() {
  const box = $('recipeHint');
  if (!S.tab) return (box.hidden = true);
  const here = siteKey(S.tab.url);
  const matches = (await store.listRecipes()).filter((r) => r.site === here);
  box.hidden = !matches.length;
  if (matches.length) {
    box.replaceChildren(
      `You have ${matches.length} saved recipe${matches.length > 1 ? 's' : ''} for ${here}. `,
      h('button', { onclick: () => loadRecipe(matches[0]) }, `Use "${matches[0].name}"`)
    );
  }
}

async function importRecipes(file) {
  try {
    const data = JSON.parse(await file.text());
    const arr = Array.isArray(data) ? data : data.recipes || [data];
    let n = 0;
    for (const r of arr) {
      if (!validRecipe(r)) continue;
      await store.saveRecipe(Object.assign({}, r, { id: core.uid('rcp'), importedAt: Date.now() }));
      n++;
    }
    toast(n ? `Imported ${n} recipe${n > 1 ? 's' : ''}` : 'No valid recipes in that file');
    renderRecipes();
    renderRecipeHint();
  } catch (e) {
    toast('Could not read file: ' + e.message);
  }
}

/* ------------------------------------------------------------------ */
/* settings                                                            */
/* ------------------------------------------------------------------ */

async function renderSettings() {
  const f = $('settingsForm');
  const st = S.settings;
  f.delimiter.value = st.delimiter;
  f.bom.checked = st.bom;
  f.formulaGuard.checked = st.formulaGuard;
  f.provenance.checked = st.provenance;
  f.delayMs.value = st.delayMs;
  f.maxPages.value = st.maxPages;
  f.maxRows.value = st.maxRows;
  $('bytesUsed').textContent = core.formatBytes(await store.bytesInUse());
}

async function saveSettings() {
  const f = $('settingsForm');
  S.settings = await store.setSettings({
    delimiter: f.delimiter.value,
    bom: f.bom.checked,
    formulaGuard: f.formulaGuard.checked,
    provenance: f.provenance.checked,
    delayMs: Math.max(0, Number(f.delayMs.value) || 0),
    maxPages: Math.max(1, Number(f.maxPages.value) || 1),
    maxRows: Math.max(1, Number(f.maxRows.value) || 1)
  });
  toast('Settings saved');
}

/* ------------------------------------------------------------------ */
/* messages from content script / background                          */
/* ------------------------------------------------------------------ */

chrome.runtime.onMessage.addListener((msg, sender) => {
  if (!msg || !msg.type) return;
  const fromCurrentTab = !sender.tab || !S.tab || sender.tab.id === S.tab.id;
  switch (msg.type) {
    case 'picker:update':
      if (!fromCurrentTab) return;
      S.selectedId = null;
      S.levels = msg.levels;
      S.levelIdx = msg.levelIdx;
      setRecipe(msg.recipe, msg.preview, msg.count);
      break;
    case 'picker:closed':
      S.picking = false;
      renderPickerBar();
      if (S.recipe) refreshPreview();
      break;
    case 'picker:picked':
      if (msg.purpose === 'column' && S.recipe) {
        S.recipe.columns.push(msg.column);
        normalizeNames();
        columnsChanged();
        toast('Column added');
      } else if (msg.purpose === 'next' || msg.purpose === 'loadmore') {
        S.pagination.selector = msg.selector;
        $('pgControlText').textContent = `Using: “${msg.text || msg.selector}” ✓`;
      } else if (msg.purpose === 'detail') {
        const name = core.uniqueNames(S.deepFields.map((f) => f.name).concat(msg.name || 'Detail field')).pop();
        S.deepFields.push({ name, selector: msg.selector, attr: msg.attr || 'text' });
        renderDeepFields();
        toast(`Added "${name}" – sample: ${msg.text || '(empty)'}`);
      }
      break;
    case 'job:progress':
      renderJob(msg.job);
      break;
  }
});

/* ------------------------------------------------------------------ */
/* wiring                                                              */
/* ------------------------------------------------------------------ */

async function init() {
  S.settings = await store.getSettings();
  $('version').textContent = 'v' + chrome.runtime.getManifest().version;
  $('maxPages').value = S.settings.maxPages;
  $('delayMs').value = S.settings.delayMs;
  $('maxRows').value = S.settings.maxRows;

  for (const b of document.querySelectorAll('.tabs button')) b.addEventListener('click', () => switchView(b.dataset.view));

  $('detectBtn').addEventListener('click', detect);
  $('pickBtn').addEventListener('click', startPicker);
  $('pickDoneBtn').addEventListener('click', stopPicker);
  $('narrowerBtn').addEventListener('click', () => page('pickLevel', { delta: -1 }).catch(() => {}));
  $('widerBtn').addEventListener('click', () => page('pickLevel', { delta: 1 }).catch(() => {}));
  $('addColBtn').addEventListener('click', addColumnByClick);
  $('refreshBtn').addEventListener('click', refreshPreview);

  for (const r of document.querySelectorAll('input[name=pg]')) r.addEventListener('change', () => setPgMode(r.value));
  $('pgPickBtn').addEventListener('click', () =>
    guard(() => page('pickStart', { mode: 'single', purpose: S.pagination.mode }))
  );
  $('pgAutoBtn').addEventListener('click', () => {
    S.pagination.selector = '';
    describePg();
  });

  $('deepOn').addEventListener('change', () => ($('deepCfg').hidden = !$('deepOn').checked));
  $('deepPickBtn').addEventListener('click', () => guard(() => page('pickStart', { mode: 'single', purpose: 'detail' })));

  $('startBtn').addEventListener('click', start);
  $('stopBtn').addEventListener('click', () => chrome.runtime.sendMessage({ target: 'background', type: 'job:stop' }));
  $('saveRecipeBtn').addEventListener('click', openRecipeForm);
  $('recipeCancel').addEventListener('click', () => ($('recipeForm').hidden = true));
  $('recipeForm').addEventListener('submit', (e) => {
    e.preventDefault();
    saveRecipe($('recipeName').value.trim());
  });
  for (const b of document.querySelectorAll('[data-export]')) {
    b.addEventListener('click', () => S.job && exportDataset(S.job.datasetId, b.dataset.export));
  }

  $('grantBtn').addEventListener('click', async () => {
    try {
      const ok = await chrome.permissions.request({ origins: [originPattern(S.tab.url)] });
      if (ok) {
        $('grantBtn').hidden = true;
        showAlert('Access granted – try again.', 'info');
      }
    } catch (e) {
      showAlert(String(e.message || e));
    }
  });

  $('importBtn').addEventListener('click', () => $('importFile').click());
  $('importFile').addEventListener('change', (e) => e.target.files[0] && importRecipes(e.target.files[0]));
  $('exportRecipesBtn').addEventListener('click', async () => {
    const list = await store.listRecipes();
    download(JSON.stringify({ app: 'ScrapeNest', version: 1, recipes: list }, null, 2), core.fileName('scrapenest-recipes', 'json'), 'application/json');
  });

  $('settingsForm').addEventListener('change', saveSettings);
  confirmClick($('eraseBtn'), 'Click again to erase everything', async () => {
    await store.eraseEverything();
    S.settings = await store.getSettings();
    renderSettings();
    refreshDatasetCount();
    toast('All local data erased');
  });

  chrome.tabs.onActivated.addListener(refreshTab);
  chrome.tabs.onUpdated.addListener((id, info) => {
    if (S.tab && id === S.tab.id && (info.status === 'complete' || info.title)) refreshTab();
  });

  // feedback
  $('fbOpen').addEventListener('click', () => openFeedback());
  $('fbBack').addEventListener('click', () => switchView('scrape'));
  $('fbForm').addEventListener('submit', (e) => {
    e.preventDefault();
    sendFeedback('mail');
  });
  $('fbForm').addEventListener('input', feedbackChanged);
  $('fbForm').addEventListener('change', feedbackChanged);
  $('fbGmail').addEventListener('click', () => sendFeedback('gmail'));
  $('fbGithub').addEventListener('click', () => sendFeedback('github'));
  $('fbCopy').addEventListener('click', async () => {
    const fb = validFeedback();
    if (!fb) return;
    await navigator.clipboard.writeText((emailReady ? `To: ${FEEDBACK_EMAIL}\n` : '') + `Subject: ${fb.subject}\n\n${fb.body}`);
    feedbackSent('copy');
  });
  for (const b of document.querySelectorAll('[data-fb]')) {
    b.addEventListener('click', () => {
      S.fb.nudgedJob = S.job && S.job.id;
      $('fbNudge').hidden = true;
      openFeedback({ type: b.dataset.fb, rating: b.dataset.fb === 'praise' ? 5 : 0 });
    });
  }

  await refreshTab();
  await refreshDatasetCount();
  const st = await chrome.runtime.sendMessage({ target: 'background', type: 'job:status' }).catch(() => null);
  if (st && st.job) renderJob(st.job);
}

init();
