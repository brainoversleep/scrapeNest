# Contributing to ScrapeNest

Thanks for helping build a privacy-first scraper for everyone! 💜

## Ground rules

1. **Zero network.** The extension must never send data anywhere. No analytics, no CDNs, no remote config. PRs that add outbound requests will not be merged.
2. **Zero runtime dependencies, no build step.** Plain modern JavaScript that Chrome runs directly. This keeps the codebase auditable by enterprise security teams.
3. **Never render scraped content as HTML** in extension pages. Use `textContent` (see the `h()` helper in `src/sidepanel/sidepanel.js`).
4. **Minimal permissions.** Prefer optional, per-site permissions requested at the moment they're needed.

## Getting started

```bash
git clone https://github.com/brainoversleep/scrapeNest.git
cd scrapeNest
./scripts/test.sh          # all tests must pass
./scripts/serve-demo.sh    # manual testing playground
```

Load the folder via `chrome://extensions` → Developer mode → **Load unpacked**.

## Where things live

| Area | File |
|---|---|
| Selector generation and value reading | `src/content/dom.js` |
| Auto-detection heuristics | `src/content/detector.js` |
| Extraction (recipes → rows) | `src/content/extractor.js` |
| Pagination | `src/content/paginator.js` + loop in `src/background/service-worker.js` |
| Detail pages | `src/content/deep.js` |
| Picker overlay | `src/content/picker.js` |
| UI | `src/sidepanel/*` |
| Export formats | `src/lib/core.js` |
| Feedback composer | `src/lib/feedback.js` (recipient in `src/config.js`) |

Content scripts are classic scripts wrapped in IIFEs that attach to `globalThis.ScrapeNest`, so they can be injected repeatedly and unit-tested in a normal page. Extension pages and the service worker use ES modules.

## Adding a feature or fixing a bug

1. Open an issue first for anything bigger than a small fix.
2. If a site breaks detection, **add a minimal reproduction** to `test/fixtures/` or a test case in `test/unit/tests.js`. Never commit real scraped personal data.
3. Keep functions small and commented where heuristics are non-obvious.
4. Run `./scripts/test.sh` and try the demo playground manually.
5. Update `CHANGELOG.md` under **Unreleased**.

## Code style

- 2-space indentation, single quotes, semicolons, `const` by default.
- Prefer readable heuristics with a comment explaining *why* over clever one-liners.

## Contributing recipes

Recipe files (exported from the **Recipes** tab) for public, scraping-friendly sites are welcome in a future `recipes/` folder. Include the site's URL pattern and confirm that its terms allow automated collection.

## Code of conduct

Be kind, assume good intent, and help newcomers. Harassment of any kind is not tolerated.
