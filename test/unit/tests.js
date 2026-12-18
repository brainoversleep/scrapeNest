/* Minimal zero-dependency test runner – runs in a real browser so DOM/layout logic is exercised. */
const SN = globalThis.ScrapeNest;
const results = document.getElementById('results');
const sandbox = document.getElementById('sandbox');
let passed = 0;
let failed = 0;

function report(name, ok, detail) {
  const li = document.createElement('li');
  li.className = ok ? 'pass' : 'fail';
  li.textContent = (ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' — ' + detail : '');
  results.append(li);
  ok ? passed++ : failed++;
}

async function test(name, fn) {
  try {
    await fn();
    report(name, true);
  } catch (e) {
    report(name, false, e && e.message ? e.message : String(e));
  }
}

function eq(actual, expected, msg) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error(`${msg || 'not equal'}: got ${a}, expected ${b}`);
}
function ok(v, msg) {
  if (!v) throw new Error(msg || 'expected truthy');
}
function mount(html) {
  sandbox.innerHTML = html;
  return sandbox;
}

/* ------------------------------ core ------------------------------ */
const { core } = SN;

await test('core.cleanText collapses whitespace', () => {
  eq(core.cleanText('  a\n\t b  c  '), 'a b c');
  eq(core.cleanText(null), '');
});

await test('core.uniqueNames fills blanks and de-duplicates', () => {
  eq(core.uniqueNames(['', 'Price', 'price', 'Name']), ['Column 1', 'Price', 'price (2)', 'Name']);
});

await test('core.toCSV escapes quotes, delimiters and newlines', () => {
  const csv = core.toCSV(['a', 'b'], [{ a: 'x,y', b: 'say "hi"' }, { a: 'line1\nline2', b: '' }]);
  eq(csv, 'a,b\r\n"x,y","say ""hi"""\r\n"line1\nline2",\r\n');
});

await test('core.toCSV guards formulas but keeps negative numbers', () => {
  const csv = core.toCSV(['v'], [{ v: '=HYPERLINK("x")' }, { v: '-12.5' }, { v: '@SUM(A1)' }, { v: '+1 555 0100' }]);
  const lines = csv.trim().split('\r\n');
  eq(lines[1], `"'=HYPERLINK(""x"")"`);
  eq(lines[2], '-12.5');
  eq(lines[3], "'@SUM(A1)");
  eq(lines[4], '+1 555 0100');
});

await test('core.toCSV optional BOM and delimiter', () => {
  const csv = core.toCSV(['a', 'b'], [{ a: '1;2', b: 3 }], { bom: true, delimiter: ';' });
  ok(csv.startsWith('﻿a;b'), 'BOM + header');
  ok(csv.includes('"1;2";3'), 'escapes custom delimiter');
});

await test('core.toJSON keeps column order and fills blanks', () => {
  eq(core.toJSON(['b', 'a'], [{ a: 1 }], false), '[{"b":"","a":1}]');
});

await test('core.toTSV strips tabs/newlines', () => {
  eq(core.toTSV(['x'], [{ x: 'a\tb\nc' }]), 'x\na b c');
});

await test('core.fileName is safe', () => {
  const n = core.fileName('Members: Page / 3 ✓', 'csv', new Date(2026, 0, 2, 3, 4));
  eq(n, 'members-page-3-2026-01-02-0304.csv');
});

await test('core.rowKey distinguishes rows', () => {
  ok(core.rowKey({ a: '1', b: '2' }, ['a', 'b']) !== core.rowKey({ a: '12', b: '' }, ['a', 'b']));
});

/* ------------------------------ dom ------------------------------- */
const { dom } = SN;

await test('dom.isStableClass filters generated / state classes', () => {
  for (const c of ['product-card', 'title', 'col-md-6', 'search_result']) ok(dom.isStableClass(c), c + ' should be stable');
  for (const c of ['css-1x2y3z', 'active', 'sc-bdVaJa', 'a1B2c3', 'title__a8f3k', 'item-12345', 'sn-picking'])
    ok(!dom.isStableClass(c), c + ' should be unstable');
});

await test('dom.uniqueSelector resolves to exactly the element', () => {
  mount(`<div class="wrap"><ul class="list"><li class="row">A</li><li class="row">B</li><li class="row"><span>C</span></li></ul><ul class="list"><li class="row">D</li></ul></div>`);
  for (const el of sandbox.querySelectorAll('li, span')) {
    const sel = dom.uniqueSelector(el);
    const found = document.querySelectorAll(sel);
    ok(found.length === 1 && found[0] === el, `selector "${sel}" not unique/correct`);
  }
});

await test('dom.relativeSelector generalises across records', () => {
  mount(`<div id="cards">
    <div class="card"><h3 class="title">One</h3><p><span class="price">$1</span></p></div>
    <div class="card"><h3 class="title">Two</h3><p><span class="price">$2</span></p></div></div>`);
  const [c1, c2] = sandbox.querySelectorAll('.card');
  const sel = dom.relativeSelector(c1, c1.querySelector('.price'));
  eq(c2.querySelector(sel).textContent, '$2');
  eq(dom.relativeSelector(c1, c1), '');
});

await test('dom.readValue reads text, absolute href and image src', () => {
  mount(`<div><a class="l" href="/x?y=1">Go <b>there</b></a><img class="i" src="pic.png" alt="Alt"></div>`);
  eq(dom.readValue(sandbox.querySelector('.l'), 'text'), 'Go there');
  eq(dom.readValue(sandbox.querySelector('.l b'), 'href'), new URL('/x?y=1', location.href).href);
  eq(dom.readValue(sandbox.querySelector('.i'), 'src'), new URL('pic.png', location.href).href);
  eq(dom.readValue(sandbox.querySelector('.i'), 'text'), 'Alt');
});

/* ---------------------------- extractor ---------------------------- */
const X = SN.extractor;

await test('extractor: table with thead, colspan and link column', () => {
  mount(`<table id="t1">
    <thead><tr><th>Name</th><th>City</th><th>Score</th></tr></thead>
    <tbody>
      <tr><td><a href="/p/1">Ada</a></td><td>London</td><td>9</td></tr>
      <tr><td><a href="/p/2">Linus</a></td><td colspan="2">Helsinki</td></tr>
      <tr><td><a href="/p/3">Grace</a></td><td>NYC</td><td>10</td></tr>
    </tbody></table>`);
  const t = document.getElementById('t1');
  const cols = X.tableColumns(t);
  eq(cols.map((c) => c.name), ['Name', 'Name URL', 'City', 'Score']);
  const res = X.extract({ kind: 'table', container: '#t1', columns: cols });
  eq(res.rows.length, 3);
  eq(res.rows[1], { Name: 'Linus', 'Name URL': new URL('/p/2', location.href).href, City: 'Helsinki', Score: 'Helsinki' });
});

await test('extractor: header row made of <th> without <thead>', () => {
  mount(`<table id="t2"><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr><tr><td>3</td><td>4</td></tr></table>`);
  const res = X.extract({ kind: 'table', container: '#t2', columns: X.tableColumns(document.getElementById('t2')) });
  eq(res.rows, [{ A: '1', B: '2' }, { A: '3', B: '4' }]);
});

await test('extractor: ARIA grid', () => {
  mount(`<div role="grid" id="g">
    <div role="row"><span role="columnheader">Ticker</span><span role="columnheader">Price</span></div>
    <div role="row"><span role="gridcell">ACME</span><span role="gridcell">12</span></div>
    <div role="row"><span role="gridcell">INIT</span><span role="gridcell">7</span></div></div>`);
  const res = X.extract({ kind: 'table', container: '#g', columns: X.tableColumns(document.getElementById('g')) });
  eq(res.rows, [{ Ticker: 'ACME', Price: '12' }, { Ticker: 'INIT', Price: '7' }]);
});

await test('extractor: fingerprint changes when records change', () => {
  mount(`<ul id="l"><li class="it">a</li><li class="it">b</li><li class="it">c</li></ul>`);
  const recipe = { kind: 'list', container: '#l', item: 'li.it', columns: [{ name: 'v', selector: '', attr: 'text' }] };
  const f1 = X.fingerprint(recipe);
  document.querySelector('#l').insertAdjacentHTML('beforeend', '<li class="it">d</li>');
  ok(f1 !== X.fingerprint(recipe));
});

/* ---------------------------- detector ----------------------------- */

const PRODUCT_PAGE = `
  <nav class="menu"><a href="/a">Home</a><a href="/b">Shop</a><a href="/c">About</a><a href="/d">Help</a></nav>
  <section class="results">
    ${[1, 2, 3, 4, 5, 6]
      .map(
        (i) => `<article class="product">
          <img src="/img/${i}.jpg" alt="Product ${i}">
          <h2 class="title"><a href="/product/${i}">Ergonomic chair model ${i}</a></h2>
          <span class="price">$${i}9.00</span>
          <span class="rating">${(3 + i / 10).toFixed(1)} stars</span>
        </article>`
      )
      .join('')}
  </section>
  <table class="specs"><thead><tr><th>Plan</th><th>Seats</th></tr></thead>
    <tbody><tr><td>Free</td><td>1</td></tr><tr><td>Team</td><td>10</td></tr><tr><td>NGO</td><td>∞</td></tr></tbody></table>`;

await test('detector: finds product list (not the nav) and the table', () => {
  mount(PRODUCT_PAGE);
  const c = SN.detector.detect();
  const list = c.find((x) => x.kind === 'list');
  const table = c.find((x) => x.kind === 'table');
  ok(list, 'list detected');
  ok(table, 'table detected');
  eq(list.count, 6, 'list count');
  ok(!c.some((x) => x.recipe.container.includes('menu')), 'nav must not be a candidate');
  const names = list.recipe.columns.map((x) => x.name);
  ok(names.includes('Price'), 'Price column guessed: ' + names.join(','));
  ok(names.includes('Title URL') || names.some((n) => /URL/.test(n)), 'link column: ' + names.join(','));
  eq(list.preview[0].Price, '$19.00');
});

await test('detector: recipe survives JSON round trip (as stored/sent)', () => {
  mount(PRODUCT_PAGE);
  const c = SN.detector.detect().find((x) => x.kind === 'list');
  const recipe = JSON.parse(JSON.stringify(c.recipe));
  eq(X.extract(recipe).rows.length, 6);
});

/* ---------------------------- paginator ---------------------------- */

await test('paginator: finds "Next ›" and skips disabled', () => {
  mount(`<div class="pagination"><a href="?p=1">1</a><a class="active" aria-current="page" href="?p=2">2</a><a href="?p=3">3</a><a href="?p=3" class="next-link">Next ›</a></div>`);
  eq(SN.paginator.findNext().textContent, 'Next ›');
  mount(`<div><button disabled>Next</button><a aria-disabled="true" href="#">Next</a></div>`);
  eq(SN.paginator.findNext(), null);
});

await test('paginator: numbered pagination fallback', () => {
  mount(`<ul class="pages"><li><a href="?p=1" aria-current="page">1</a></li><li><a href="?p=2">2</a></li></ul>`);
  eq(SN.paginator.findNext().textContent, '2');
});

await test('paginator: finds "Load more"', () => {
  mount(`<div><button>Subscribe</button><button class="x">Show more</button></div>`);
  eq(SN.paginator.findLoadMore().textContent, 'Show more');
});

await test('paginator: infinite scroll step detects new records', async () => {
  mount(`<div id="feed" style="height:200px;overflow:auto">${'<div class="post" style="height:80px">post</div>'.repeat(5)}</div>`);
  let n = 5;
  let busy = false;
  const feed = document.getElementById('feed');
  feed.addEventListener('scroll', () => {
    if (!busy && feed.scrollTop + feed.clientHeight >= feed.scrollHeight - 5 && n < 15) {
      busy = true;
      setTimeout(() => {
        for (let i = 0; i < 5; i++) feed.insertAdjacentHTML('beforeend', `<div class="post" style="height:80px">post ${++n}</div>`);
        busy = false;
      }, 100);
    }
  });
  const recipe = { kind: 'list', container: '#feed', item: 'div.post', columns: [{ name: 't', selector: '', attr: 'text' }] };
  const r = await SN.paginator.scroll(recipe, 2000);
  ok(r.changed, 'should detect new posts');
  eq(X.records(recipe).length, 10);
});

await test('demo pages: table.html and multipage-1.html are detected', async () => {
  const load = async (u) => new DOMParser().parseFromString(await (await fetch(u)).text(), 'text/html').body.innerHTML;
  mount(await load('/test/fixtures/table.html'));
  let c = SN.detector.detect();
  const t = c.find((x) => x.kind === 'table');
  ok(t && t.count === 5, 'table with 5 body rows (tfoot excluded)');
  eq(t.label, 'Grants awarded');
  mount(await load('/test/fixtures/multipage-1.html'));
  c = SN.detector.detect();
  ok(c[0].kind === 'list' && c[0].count === 6, 'report list first: ' + c.map((x) => x.label + ':' + x.count).join(' | '));
  eq(SN.paginator.findNext().textContent, 'Next ›');
});

/* ------------------------------ deep ------------------------------- */

await test('deep: auto-extracts title, dl pairs, spec tables, contacts', () => {
  const html = `<html><head><title>T</title><meta name="description" content="About Ada"></head><body>
    <h1>Ada Lovelace</h1>
    <dl><dt>Role:</dt><dd>Analyst</dd><dt>City</dt><dd>London</dd></dl>
    <table><tr><th>Founded</th><td>1843</td></tr></table>
    <a href="mailto:ada@example.org?subject=hi">mail</a><a href="tel:+44123">call</a></body></html>`;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const out = SN.deep.extractFrom(doc, [{ name: 'Heading', selector: 'h1', attr: 'text' }], true);
  eq(out['Page title'], 'Ada Lovelace');
  eq(out['Description'], 'About Ada');
  eq(out['Role'], 'Analyst');
  eq(out['City'], 'London');
  eq(out['Founded'], '1843');
  eq(out['Email'], 'ada@example.org');
  eq(out['Phone'], '+44123');
  eq(out['Heading'], 'Ada Lovelace');
});

await test('deep: fetchAndExtract parses a same-origin page', async () => {
  const res = await SN.deep.fetchAndExtract('/test/fixtures/detail.html?id=7', [{ name: 'Org', selector: '.org', attr: 'text' }], true);
  ok(res.data, res.error);
  eq(res.data.Org, 'Open Data Collective');
  ok(res.data['Focus area'], 'dl pair from fixture');
});

/* ---------------------------- feedback ----------------------------- */

const fbk = await import('../../src/lib/feedback.js');
const TO = 'team@example.org';

await test('feedback: subject, rating and message', () => {
  const fb = fbk.buildFeedback({ type: 'idea', rating: 4, message: 'Please add XLSX export\nIt would help a lot' });
  eq(fb.subject, '[ScrapeNest feedback] Idea / feature request: Please add XLSX export');
  ok(fb.body.includes('Rating: ★★★★☆ (4/5)'), fb.body);
  ok(fb.body.includes('It would help a lot'));
  ok(!fb.body.includes('Technical details'), 'no tech unless asked');
  ok(!fb.body.includes('Site:'), 'no site unless asked');
});

await test('feedback: optional site + technical details, never scraped data', () => {
  const lastJob = fbk.summarizeJob(
    { status: 'done', rowCount: 60, pages: 8, reason: 'No more pages', id: 'j' },
    { kind: 'list', columns: [{ name: 'Name' }, { name: 'Secret' }] },
    { mode: 'next' },
    true
  );
  const fb = fbk.buildFeedback({ type: 'site', message: 'Stopped early', siteUrl: 'https://x.test/list', tech: { version: '1.0.0', browser: 'Chrome 158', platform: 'macOS', lastJob } });
  ok(fb.body.includes('Site: https://x.test/list'));
  ok(fb.body.includes('Last scrape: done · 60 rows · 8 page(s) · mode next · list · 2 columns · go-deeper'), fb.body);
  ok(fb.body.includes('Stop reason: No more pages'));
  ok(!fb.body.includes('Secret'), 'column names are not leaked');
});

await test('feedback: message is capped and unknown types fall back', () => {
  const fb = fbk.buildFeedback({ type: 'hack', message: 'x'.repeat(5000) });
  ok(fb.subject.includes('Other'));
  ok(fb.body.length < fbk.MAX_MESSAGE + 200, 'capped');
});

await test('feedback: mailto / Gmail / GitHub URLs round-trip the text', () => {
  const fb = fbk.buildFeedback({ type: 'bug', rating: 2, message: 'Café & "quotes" + 100% broken?\nline 2' });
  const m = fbk.mailtoUrl(fb, TO);
  ok(m.startsWith('mailto:' + TO + '?subject='), m.slice(0, 60));
  const params = new URLSearchParams(m.split('?')[1]);
  eq(params.get('subject'), fb.subject);
  eq(params.get('body'), fb.body);
  const g = new URL(fbk.gmailUrl(fb, TO));
  eq(g.searchParams.get('to'), TO);
  eq(g.searchParams.get('body'), fb.body);
  const gh = new URL(fbk.githubIssueUrl(fb, 'owner/repo'));
  eq(gh.pathname, '/owner/repo/issues/new');
  eq(gh.searchParams.get('labels'), 'feedback');
  ok(!gh.searchParams.get('title').includes('[ScrapeNest feedback]'));
});

await test('feedback: isEmail + browserLabel', () => {
  ok(fbk.isEmail(TO));
  ok(!fbk.isEmail(''));
  ok(!fbk.isEmail('not an email'));
  eq(fbk.browserLabel({ userAgentData: { brands: [{ brand: 'Not_A Brand', version: '8' }, { brand: 'Chromium', version: '158' }, { brand: 'Google Chrome', version: '158' }] } }), 'Google Chrome 158');
  eq(fbk.browserLabel({ userAgent: 'Mozilla/5.0 ... Chrome/158.0 Safari/537.36 Edg/158.0' }), 'Edge 158');
});

/* -------------------------- module syntax -------------------------- */

for (const path of ['../../src/config.js', '../../src/lib/bridge.js', '../../src/lib/store.js', '../../src/sidepanel/sidepanel.js', '../../src/background/service-worker.js']) {
  await test('module parses: ' + path.replace('../../', ''), async () => {
    try {
      await import(path);
    } catch (e) {
      // Outside the extension `chrome` is undefined – that is fine; only syntax errors fail.
      if (e instanceof SyntaxError) throw e;
    }
  });
}

sandbox.innerHTML = '';
document.title = failed ? `FAIL ${failed}/${passed + failed}` : `PASS ${passed}/${passed}`;
document.body.dataset.done = '1';
