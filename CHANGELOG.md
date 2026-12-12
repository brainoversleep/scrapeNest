# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/) and [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- In-app **Feedback** screen: type, star rating, message, optional page address and technical summary, and a live preview. Sends through the user's own email app, Gmail or a GitHub issue (no background network calls). The draft is kept locally until it is sent.
- "How did this scrape go?" prompt after each run.
- `src/config.js` for the feedback address and GitHub repo.

## [1.0.0] – 2026-12-11

### Added
- Side panel UI with Scrape, Datasets, Recipes and Settings views, in light and dark themes.
- Auto-detection of HTML tables, ARIA grids and repeated list/card structures, with ranking and live preview.
- Point-and-click picker with record-level adjustment (Wider/Narrower) and click-to-add columns.
- Pagination: Next button (SPA and full reload, `rel=next`, numbered pagers), infinite scroll and Load more.
- Go deeper: follow row links to detail pages (Quick fetch or Render mode) with auto-extracted facts and custom fields.
- Export to CSV (delimiter choice, BOM, formula-injection guard), JSON and clipboard TSV.
- Local datasets, plus shareable recipes with JSON import/export.
- Browser-based unit tests, demo playground, artwork build script and Web Store packaging script.
