/*
 * Bridge between extension pages / service worker and the content scripts.
 * Scripts are injected on demand with chrome.scripting – nothing runs on pages
 * you have not explicitly asked ScrapeNest to work on.
 */

export const CONTENT_FILES = [
  'src/lib/core.js',
  'src/content/dom.js',
  'src/content/extractor.js',
  'src/content/detector.js',
  'src/content/paginator.js',
  'src/content/deep.js',
  'src/content/picker.js',
  'src/content/main.js'
];

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Pages Chrome never lets extensions script. */
export function isScriptable(url) {
  if (!url) return false;
  if (!/^(https?|file):/i.test(url)) return false;
  return !/^https:\/\/(chrome\.google\.com\/webstore|chromewebstore\.google\.com)/i.test(url);
}

/** Host-permission pattern for a URL's origin, e.g. "https://example.com/*". */
export function originPattern(url) {
  const u = new URL(url);
  return `${u.protocol}//${u.hostname}/*`;
}

export async function ensureInjected(tabId) {
  const [probe] = await chrome.scripting.executeScript({
    target: { tabId, frameIds: [0] },
    func: () => !!(globalThis.ScrapeNest && globalThis.ScrapeNest.routerInstalled)
  });
  if (!probe || !probe.result) {
    await chrome.scripting.executeScript({ target: { tabId, frameIds: [0] }, files: CONTENT_FILES });
  }
}

/** Send a command to the page and return its response (throws on error). */
export async function callTab(tabId, type, payload) {
  await ensureInjected(tabId);
  const res = await chrome.tabs.sendMessage(tabId, Object.assign({ target: 'content', type }, payload || {}), { frameId: 0 });
  if (!res) throw new Error('No response from the page');
  if (!res.ok) throw new Error(res.error || 'Page command failed');
  return res;
}

/** Make Chrome's injection errors understandable. */
export function explainError(err) {
  const m = String((err && err.message) || err || '');
  if (/Cannot access|permission|Missing host/i.test(m)) {
    return 'ScrapeNest has no access to this page yet. Click "Allow on this site" (or the toolbar icon) and try again.';
  }
  if (/chrome:\/\/|extensions gallery|webstore/i.test(m)) return 'Chrome does not allow extensions on this page.';
  if (/No tab with id|tab was closed/i.test(m)) return 'The tab was closed.';
  if (/Receiving end does not exist|message port closed/i.test(m)) return 'The page reloaded – please try again.';
  return m;
}
