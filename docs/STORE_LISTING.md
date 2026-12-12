# Chrome Web Store listing kit

Copy and paste these into the [Developer Dashboard](https://chrome.google.com/webstore/devconsole) when publishing.

## Name
ScrapeNest – Local Table & Multi-Page Scraper

## Summary (max 132 characters)
Point-and-click scraping of tables, paginated lists, infinite scroll & nested pages. 100% local – no cloud, no credits. CSV/JSON.

## Category
Productivity → Tools

## Description

ScrapeNest turns any web page into a clean spreadsheet without sending a single byte to a server.

Most scrapers need a cloud account, sell monthly credits or route your pages through their servers. That isn't allowed under many company data-privacy policies. ScrapeNest runs entirely inside your browser.

★ ONE-CLICK AUTO-DETECT
Finds tables, data grids and repeated lists (search results, product grids, directories, job boards) and previews them instantly.

★ POINT & CLICK
Click a value. ScrapeNest finds every similar record. Click more values to add columns.

★ MULTI-PAGE
• "Next" buttons, including modern single-page apps and classic page reloads
• Infinite scroll feeds
• "Load more" buttons
Duplicates are removed automatically.

★ GO DEEPER
Open the link in every row (profiles, products, listings) and merge their details as extra columns: title, description, label/value pairs, email and phone, or any field you pick.

★ EXPORT
CSV (Excel-friendly, with formula-injection protection), JSON, or copy straight into Google Sheets.

★ PRIVATE BY DESIGN
• No account, no server, no analytics
• Works on pages behind your login, using your existing session
• Data is stored only on your device, and you can erase it in one click
• Open source, with no dependencies

★ REUSABLE RECIPES
Save how a site is scraped and re-run it in one click. Share recipe files with your team.

Perfect for analysts, recruiters, researchers, journalists, NGOs, sales ops and anyone who needs data out of web pages without compromising privacy.

Please scrape responsibly and respect each website's terms of service.

## Single purpose description
ScrapeNest extracts structured data (tables and lists) from web pages the user selects and exports it as CSV/JSON, entirely on the user's device.

## Permission justifications

| Permission | Justification |
|---|---|
| activeTab | Read the page the user is viewing, only after they open ScrapeNest and click an action. |
| scripting | Inject the extraction and picker scripts into the current tab on demand. No scripts run automatically on any site. |
| sidePanel | The user interface is a side panel, so it stays open while the user clicks on the page. |
| storage | Save the user's datasets, recipes and settings locally on their device. |
| unlimitedStorage | Large multi-page scrapes can exceed the default 10 MB local storage quota. |
| tabs | Show the current tab's title and URL, continue a multi-page job after the tab reloads, and open and close background tabs when the user enables "Render pages" mode. |
| Optional host permissions | Requested at runtime for the specific site only, when the user starts a multi-page or detail-page job, so scraping can continue after a full page navigation. |

## Data usage disclosures
- Does **not** collect or use any user data. Tick nothing under "data types collected".
- Certify: data is not sold, not used for unrelated purposes, and not used for creditworthiness.

## Privacy policy URL
https://github.com/brainoversleep/scrapeNest/blob/main/PRIVACY.md

## Assets
| Asset | File |
|---|---|
| Icon 128×128 | `icons/icon128.png` |
| Small promo tile 440×280 | `docs/images/store-small-tile.png` |
| Marquee 1400×560 | `docs/images/store-marquee.png` |
| Screenshots 1280×800 | Capture from the demo playground (`./scripts/serve-demo.sh`) with the side panel open |
