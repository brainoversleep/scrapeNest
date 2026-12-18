<p align="center">
  <img src="docs/images/hero.png" alt="ScrapeNest – point, click, export. Scrape tables and multi-page lists 100% inside your browser." width="100%">
</p>

<h1 align="center">ScrapeNest</h1>

<p align="center">
  <b>A zero-backend, privacy-first Chrome extension for scraping tables and multi-page lists.</b><br>
  Point and click to select data on tables, paginated lists, infinite-scroll feeds and nested directories. Export to CSV or JSON.<br>
  Nothing ever leaves your browser.
</p>

<p align="center">
  <img alt="Manifest V3" src="https://img.shields.io/badge/Chrome-Manifest%20V3-7c3aed?logo=googlechrome&logoColor=white">
  <img alt="100% local" src="https://img.shields.io/badge/data-100%25%20local-14b8a6">
  <img alt="No backend" src="https://img.shields.io/badge/backend-none-0f172a">
  <img alt="Dependencies" src="https://img.shields.io/badge/dependencies-0-059669">
  <img alt="License MIT" src="https://img.shields.io/badge/license-MIT-blue">
  <img alt="PRs welcome" src="https://img.shields.io/badge/PRs-welcome-ff69b4">
</p>

<p align="center">
  <a href="#-quick-start">Quick start</a> ·
  <a href="#-features">Features</a> ·
  <a href="#-how-to-use">How to use</a> ·
  <a href="#-privacy--security-model">Privacy</a> ·
  <a href="#-architecture">Architecture</a> ·
  <a href="#-development">Development</a> ·
  <a href="#-roadmap">Roadmap</a> ·
  <a href="#-sustainability--social-impact">Sustainability</a>
</p>

---

## 💡 Why ScrapeNest?

Most scraping tools need a cloud setup, sell monthly credits, or send the pages you visit to their servers. Enterprise analysts, recruiters, journalists, NGO staff and researchers often **can't use them** because company data-privacy rules forbid sending data to third parties.

ScrapeNest does all of its work **inside your own browser tab**:

| | Typical cloud scraper | **ScrapeNest** |
|---|---|---|
| Where pages are processed | Vendor's servers | **Your browser** |
| Account / API key | Required | **None** |
| Pricing | Monthly credits | **Free & open source** |
| Works behind logins / SSO / VPN | Often not (you share cookies) | **Yes, using your existing session** |
| Data stored | Vendor cloud | **`chrome.storage.local` on your device** |
| Outbound network calls by the extension | Many | **Zero** (enforced by CSP) |
| Auditable | Closed source | **About 2,800 lines of plain JavaScript, no build step, no dependencies** |

> **Built for privacy-conscious teams.** Because there's no server, there is nothing to sign a DPA for, no vendor to breach, and nothing for your security team to whitelist beyond the extension itself.

---

## ✨ Features

- **🔍 Auto-detect.** One click finds every `<table>`, ARIA grid (`role=grid/table`) and repeated card/list structure on the page, ranks them, and shows a live preview.
- **🎯 Point & click picker.** Click any value in a list. ScrapeNest finds all similar records, and each further click adds a column. Use *Wider* or *Narrower* when it guessed the record boundary wrong.
- **🧠 Smart columns.** Column names are guessed from `itemprop`, class names and headings. Link URLs and image URLs are added automatically. `colspan` is expanded, `<thead>` and `<tfoot>` are handled, and hashed CSS-in-JS classes are ignored so selectors stay stable.
- **📄 Multi-page scraping**:
  - **Next button**, including SPA pagination, full page reloads, `rel="next"` and numbered pagers.
  - **Infinite scroll**, including scrollable inner panels and virtualized lists. Rows are collected incrementally and de-duplicated.
  - **"Load more" buttons.**
- **🪺 Go deeper (nested directories).** Follow the link in each row to its detail page and merge the details in as extra columns:
  - *Quick mode* fetches the page's HTML inside the tab. It is same-origin, uses your session, and runs no JavaScript.
  - *Render mode* opens each link in a background tab for JavaScript-heavy sites.
  - *Auto-extract* collects the title, description, `<dl>` label/value pairs, two-column spec tables, microdata, email and phone.
  - *Custom fields* let you pick values on any detail page.
- **📦 Export**: CSV (RFC 4180, optional UTF-8 BOM for Excel, `,` `;` tab or `|` delimiters), JSON, and a one-click **"Copy for Sheets"** (TSV).
- **🛡️ Safe exports.** Formula-injection protection (CWE-1236) neutralises cells such as `=HYPERLINK(...)` while keeping negative numbers intact.
- **🗂️ Datasets.** Every run is saved locally. You can re-export, preview or delete it later.
- **📋 Recipes.** Save "where and how to scrape" for a site and re-run it in one click. Export and import recipes as JSON to share with your team. Recipes contain no scraped data.
- **⏱️ Polite by default.** Configurable delays, page and row limits, a parallelism cap for detail pages, and a Stop button.
- **💬 Built-in feedback.** A Feedback screen (footer → *Feedback*, or the "How did this scrape go?" prompt after each run) composes a message with an optional rating, page address and technical summary. It opens in the user's own email app or Gmail, or as a GitHub issue, so the user sees exactly what is sent and nothing goes out silently.
- **🌗 Light and dark mode**, keyboard shortcut <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd>, and an accessible side-panel UI.

---

## 🚀 Quick start

### Install from source (2 minutes)

1. **Clone** the repo:
   ```bash
   git clone https://github.com/brainoversleep/scrapeNest.git
   ```
2. Open **`chrome://extensions`** in Chrome, Edge, Brave or any Chromium browser (version 116 or later).
3. Switch on **Developer mode** (top-right).
4. Click **Load unpacked** and select the `scrapeNest` folder (the one containing `manifest.json`).
5. Pin ScrapeNest from the puzzle-piece menu, then click the icon to open the side panel.

There is no `npm install` and no build step. The source is the extension.

### Try it on the demo playground

The repo ships with local demo pages for every scenario:

```bash
./scripts/serve-demo.sh
# open http://localhost:8787/test/fixtures/
```

| Demo page | What to try |
|---|---|
| `table.html` | Auto-detect a table with `colspan`, link columns, `tfoot`, and a cell value that looks like a formula |
| `directory.html` | SPA pagination with **Next**, then **Go deeper** into each profile |
| `multipage-1.html` | Classic full-page pagination with `rel="next"` |
| `infinite.html` | Infinite scroll |
| `loadmore.html` | "Load more" button |

---

## 🧭 How to use

<p align="center"><img src="docs/images/sidepanel.png" width="320" alt="ScrapeNest side panel: detected candidates, editable columns, live preview, pagination settings and a running job"></p>

<table>
<tr><td width="36"><b>1</b></td><td>

**Find the data.** Click **Auto-detect** and hover the candidates to see them outlined on the page. Or use **Point & click**: click a value in any record. All matching records get a dashed outline, and each further click adds a column.

</td></tr>
<tr><td><b>2</b></td><td>

**Shape your columns.** Rename them, remove them, or switch what each one extracts (*Text*, *Link URL*, *Image URL*, *HTML* or any attribute). **+ Add column by clicking** lets you pick a missing value straight from the page. The preview updates live.

</td></tr>
<tr><td><b>3</b></td><td>

**Choose pages.** *This page*, *Next button*, *Infinite scroll* or *Load more*. The button is auto-detected; if the guess is wrong, click **Pick** to choose it yourself. Then set the max pages, delay and max rows.

</td></tr>
<tr><td><b>4</b></td><td>

**Go deeper (optional).** Pick the link column. Choose *Quick* or *Render* mode, auto-extract, and/or custom fields picked on a sample detail page.

</td></tr>
<tr><td><b>5</b></td><td>

**Start scraping.** Watch the rows, pages and detail progress counters. The **"0 B sent to servers"** counter is not a joke. When the run finishes, **Download CSV**, **JSON** or **Copy for Sheets**. Click **Save recipe** to repeat it next week.

</td></tr>
</table>

> **Tip:** Multi-page and "Go deeper" runs ask for access to *that one site* (`https://example.com/*`) so the job can continue after a full page reload. ScrapeNest never asks for blanket "all sites" access.

---

## 🔐 Privacy & security model

ScrapeNest is designed so that **leaking data is structurally impossible, not just against policy**:

1. **No backend exists.** There are no servers, no analytics, no telemetry, no error reporting and no remote config.
2. **CSP lock-down.** The extension's own pages run under `connect-src 'self'`, so the UI and service worker cannot make network requests to other hosts even if a bug tried to.
3. **On-demand injection.** No content script runs on page load. Code is injected only into the tab you are actively scraping, when you click.
4. **Your session, your tab.** Pages are read through the DOM you already loaded. Quick-mode detail fetches are same-origin requests made from that tab, just like the site's own JavaScript.
5. **Local storage only.** Datasets, recipes and settings live in `chrome.storage.local` (never `sync`). **Settings → Erase all local data** wipes everything.
6. **XSS-safe UI.** Scraped content is rendered with `textContent` only. It is never interpreted as HTML inside the extension.
7. **Safe CSV.** Formula-injection guard is on by default.
8. **Feedback is user-sent.** The Feedback form never transmits anything itself. It hands a pre-filled message to the user's own email app, Gmail tab or GitHub, where the user reviews it and presses Send. The page address and technical details are opt-in checkboxes, and scraped data is never included.

### Permissions, and why each one is needed

| Permission | Why |
|---|---|
| `activeTab`, `scripting` | Inject the scraper into the tab you're on, only when you click |
| `sidePanel` | The UI lives in Chrome's side panel so it stays open while you click on the page |
| `storage`, `unlimitedStorage` | Keep datasets and recipes locally; large scrapes can exceed the 10 MB default |
| `tabs` | Show the current page's title and URL, follow a job through page reloads, open background tabs in *Render* mode |
| *Optional* host access, per site | Requested at runtime, only for the site you're scraping, so multi-page jobs survive full page loads |

See [PRIVACY.md](PRIVACY.md) for the full privacy policy, which is also suitable for the Chrome Web Store listing.

---

## 🏗️ Architecture

```mermaid
flowchart LR
    subgraph Browser["Your browser – nothing crosses this line"]
        direction LR
        SP["Side panel UI<br/>src/sidepanel"]
        SW["Service worker<br/>job runner<br/>src/background"]
        ST[("chrome.storage.local<br/>datasets · recipes · settings")]
        subgraph Tab["Web page tab (injected on demand)"]
            DET["detector.js<br/>tables · ARIA grids · repeated lists"]
            PK["picker.js<br/>point & click overlay"]
            EX["extractor.js<br/>recipe → rows"]
            PG["paginator.js<br/>next · scroll · load more"]
            DP["deep.js<br/>detail pages"]
        end
        SP -- "detect / pick / preview" --> Tab
        SP -- "start · stop" --> SW
        SW -- "extract → paginate → wait → repeat" --> Tab
        SW -- "save rows" --> ST
        SP -- "export CSV / JSON" --> ST
    end
```

**Recipes** are the core abstraction: small JSON documents describing *where* the data is and *what* to collect.

```jsonc
{
  "kind": "list",                       // or "table"
  "container": "#results > div.grid",   // unique CSS selector
  "item": "article.product",            // signature of each repeated record
  "columns": [
    { "name": "Title",     "selector": ":scope > h2.title > a", "attr": "text" },
    { "name": "Title URL", "selector": ":scope > h2.title > a", "attr": "href" },
    { "name": "Price",     "selector": ":scope > span.price",   "attr": "text" }
  ]
}
```

**Multi-page jobs** run in the service worker as a loop: *extract → de-duplicate → paginate → wait for the page fingerprint to change (or a full reload to finish) → re-inject if needed → repeat*. Because the loop runs in the service worker, a job keeps going through full page loads and even when you close the side panel.

### Project structure

```
scrapeNest/
├── manifest.json                 # MV3 manifest
├── icons/                        # 16/32/48/128 px icons (generated)
├── src/
│   ├── background/service-worker.js   # job runner: pagination loop, go-deeper, persistence
│   ├── content/
│   │   ├── dom.js                # stable selector generation, value reading, visibility
│   │   ├── extractor.js          # recipe → rows (tables, ARIA grids, lists), fingerprints
│   │   ├── detector.js           # auto-detection & column inference
│   │   ├── paginator.js          # next / infinite scroll / load more
│   │   ├── deep.js               # detail-page extraction (quick fetch + render)
│   │   ├── picker.js             # visual point-and-click overlay (shadow DOM)
│   │   └── main.js               # message router
│   ├── lib/
│   │   ├── core.js               # CSV/JSON/TSV, formula guard, hashing (pure functions)
│   │   ├── bridge.js             # on-demand injection + messaging
│   │   └── store.js              # local persistence
│   └── sidepanel/                # UI (HTML/CSS/JS, no framework)
├── assets/brand/                 # logo.svg + HTML sources for all artwork
├── docs/images/                  # hero, store tiles, logo renders
├── test/
│   ├── unit/                     # browser unit tests (run headless)
│   └── fixtures/                 # demo playground pages
└── scripts/                      # test.sh, serve-demo.sh, build-images.sh, package.sh
```

---

## 🛠️ Development

The only requirements are **Chrome** and **python3**, which comes with macOS and most Linux distros. There is no Node toolchain to install.

```bash
./scripts/test.sh          # run the unit tests in headless Chrome
./scripts/serve-demo.sh    # demo playground at http://localhost:8787/test/fixtures/
./scripts/build-images.sh  # re-render icons, hero and Web Store tiles from assets/brand
./scripts/package.sh       # build dist/scrapenest-<version>.zip for the Chrome Web Store
```

**Configuration:** [`src/config.js`](src/config.js) holds the address that receives in-app feedback (`FEEDBACK_EMAIL`) and the GitHub repo used for issue links. While `FEEDBACK_EMAIL` is empty, the email buttons are hidden and only GitHub and Copy are offered.

**Edit → reload loop:** change a file, then press the ↻ button on ScrapeNest's card in `chrome://extensions` and reopen the side panel. Content scripts are injected fresh on the next action.

**Debugging:**
- Side panel: right-click inside it → *Inspect*.
- Service worker: `chrome://extensions` → ScrapeNest → *service worker* link.
- Content scripts: the page's DevTools → *Sources* → *Content scripts*. Everything lives under `window.ScrapeNest` in the extension's isolated world.

The unit tests run in a **real browser engine**, so selector generation, layout-dependent visibility, infinite scroll and DOMParser-based detail extraction are all exercised. The current suite covers CSV/JSON/TSV export, formula guarding, stable-class heuristics, unique and relative selectors, tables, ARIA grids, auto-detection, pagination detection, infinite scroll, detail-page extraction and module syntax.

### Publishing to the Chrome Web Store

1. Bump `version` in `manifest.json` and add an entry to [CHANGELOG.md](CHANGELOG.md).
2. `./scripts/test.sh && ./scripts/package.sh`
3. Upload `dist/scrapenest-x.y.z.zip` in the [Developer Dashboard](https://chrome.google.com/webstore/devconsole).
4. Use the artwork in `docs/images/` (`store-small-tile.png` 440×280 and `store-marquee.png` 1400×560) plus the copy and permission justifications in [docs/STORE_LISTING.md](docs/STORE_LISTING.md).

---

## 🗺️ Roadmap

- [x] Table, ARIA grid and repeated-list auto-detection
- [x] Point & click picker with record-level adjustment
- [x] Next button, infinite scroll and load-more pagination
- [x] Go deeper: quick and render modes, auto facts, custom fields
- [x] CSV, JSON and TSV export, formula guard, BOM
- [x] Local datasets, shareable recipes
- [ ] XLSX export (local, using a tiny zero-dependency writer)
- [ ] iframe and shadow-DOM support in the detector
- [ ] Scheduled re-runs of recipes (local alarms, change detection, diff export)
- [ ] Column transforms: trim, regex, number/date parsing, split
- [ ] Firefox (MV3) build
- [ ] Recipe gallery: a community-contributed recipe library (JSON files in this repo)
- [ ] Localisation (i18n), starting with Hindi, Spanish, French and Portuguese

Have an idea? [Open an issue](https://github.com/brainoversleep/scrapeNest/issues).

---

## 🌱 Sustainability & social impact

ScrapeNest is built to **benefit the whole developer and analyst community** and to fund social work over time. The plan is an **open-core** model that never compromises the privacy promise:

| Tier | What | Price |
|---|---|---|
| **Community** (this repo) | Everything listed above, forever | Free, MIT |
| **Pro** (planned) | Scheduled runs, XLSX, column transforms, recipe sync via *your own* storage (file or Drive) | Small one-time or yearly licence, verified offline |
| **Teams / Enterprise** (planned) | Managed deployment policy (`ExtensionSettings`), pre-loaded recipe packs, priority support, security review docs | Annual licence |
| **Free for good** | Pro free for registered NGOs, students, journalists and public-interest researchers | ₹0 / $0 |

A planned share of all revenue goes to the maintainer's social-work initiatives. Ways to help today:

- ⭐ **Star the repo** and share it with analysts, recruiters and researchers who need a private scraper.
- 💬 **Send feedback** from inside the extension (footer → *Feedback*). It's the fastest way to tell us which sites to support next.
- 🧩 **Contribute** code, recipes, translations or docs (see [CONTRIBUTING.md](CONTRIBUTING.md)).
- 💜 **Sponsor**: GitHub Sponsors and other donation links will be added here.

---

## ⚖️ Responsible use

ScrapeNest is a tool. **You** are responsible for how you use it:

- Respect each website's **terms of service** and `robots.txt` intent, and don't overload servers. Keep the default delays.
- Personal data is subject to laws such as **GDPR, CCPA and India's DPDP Act**. Collect only what you need and have a lawful basis for it.
- Don't use ScrapeNest to bypass paywalls, access controls or CAPTCHAs.

---

## ❓ FAQ

<details>
<summary><b>Does it work on pages behind a login?</b></summary>

Yes. ScrapeNest reads the page you're already viewing, so it works wherever *you* are logged in (intranets, CRMs, SSO portals). Your cookies are never copied anywhere.
</details>

<details>
<summary><b>The picker selected the wrong "record" (too small or too big).</b></summary>

Use **Narrower** or **Wider** in the picker bar. They move the record boundary up or down the DOM tree between levels that have at least three similar siblings.
</details>

<details>
<summary><b>"Go deeper" returns empty values.</b></summary>

The detail pages are probably rendered by JavaScript. Switch to **Render pages (JS)** mode. Cross-origin detail links also need Render mode.
</details>

<details>
<summary><b>Pagination stops after one page.</b></summary>

Allow access to the site when prompted, since full page reloads need it. Then try **Pick** to choose the Next button yourself, and increase the delay for slow sites.
</details>

<details>
<summary><b>How big can a scrape get?</b></summary>

The default cap is 50,000 rows, and you can raise it in Settings. Storage uses `unlimitedStorage`, so the practical limit is your disk and patience.
</details>

---

## 🤝 Contributing

PRs are very welcome: bug fixes, new detection heuristics, demo fixtures, translations, docs. Read [CONTRIBUTING.md](CONTRIBUTING.md) to get started. Every PR must keep the **zero-network, zero-dependency** promise.

## 📄 License

[MIT](LICENSE) © 2026 ScrapeNest contributors.

<p align="center"><img src="docs/images/logo-512.png" width="72" alt=""><br><sub>Made with 💜 for analysts, researchers and the people they serve.</sub></p>
