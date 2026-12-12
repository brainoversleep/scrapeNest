# ScrapeNest Privacy Policy

_Last updated: 11 December 2026_

ScrapeNest is a browser extension that extracts data from web pages **entirely on your device**.

## What we collect

**Nothing.** ScrapeNest has no server, no account system, no analytics, no telemetry, no crash reporting and no advertising. The developers never receive any data from the extension.

## What the extension processes locally

| Data | Where it goes | How long |
|---|---|---|
| Content of the pages you choose to scrape | Read in your browser tab and turned into rows | Until you delete the dataset |
| Scraped datasets | `chrome.storage.local` on your device | Until you delete them or erase all data |
| Recipes (selectors and settings, no scraped data) | `chrome.storage.local` | Until you delete them |
| Settings | `chrome.storage.local` | Until you erase all data |

Data is never synced through your Google account (`chrome.storage.sync` is not used) and never transmitted to the developers or to any third party.

## Network activity

- The extension's own pages (side panel, service worker) are restricted by a Content-Security-Policy (`connect-src 'self'`) that blocks requests to external hosts.
- When you enable **Go deeper → Quick mode**, the page you are scraping fetches the linked detail pages **from the same website**, using your existing browser session, exactly as if you had opened those links yourself. The responses are parsed locally.
- When you enable **Go deeper → Render mode**, linked pages are opened in background tabs of your own browser and closed after reading.

## Feedback

The extension includes an optional **Feedback** form. It does not send anything by itself. When you click *Send with email app*, *Send with Gmail* or *Post as GitHub issue*, ScrapeNest opens a pre-filled message in that app or website, and **you** review it and choose whether to send it. The message contains only what you typed, your optional star rating and, if you tick the boxes, the current page's address and technical details (extension version, browser name and version, platform, and a summary of your last scrape: row and page counts, pagination mode and stop reason). Scraped data is never included. If you send it, the maintainer receives it like any normal email or GitHub issue and uses it only to improve ScrapeNest.

## Permissions

- `activeTab`, `scripting`: run the scraper in the current tab when you click.
- `sidePanel`: display the user interface.
- `storage`, `unlimitedStorage`: store datasets, recipes and settings on your device.
- `tabs`: show the current page title and URL, follow a job across page loads, and open and close background tabs in Render mode.
- Optional host permissions: requested per site, only when you start a multi-page or Go-deeper job, so the job can continue after a page reload.

## Exports

Files you export (CSV, JSON) or copy to the clipboard are created locally. What you do with them afterwards is up to you.

## Deleting your data

Open ScrapeNest → **Settings** → **Erase all local data**, or remove the extension. Both delete everything ScrapeNest stored.

## Children

ScrapeNest is not directed at children and collects no personal information from anyone.

## Changes

Changes to this policy will be published in this file in the project repository.

## Contact

Open an issue at https://github.com/brainoversleep/scrapeNest/issues.
