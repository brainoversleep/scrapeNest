/*
 * Feedback composer.
 *
 * ScrapeNest has no server, so feedback is never sent in the background.
 * Instead we compose a ready-to-send message and hand it to the user's own
 * email app (mailto:), Gmail on the web, or a GitHub issue. The user sees the
 * exact text and presses "Send" themselves – nothing leaves silently.
 *
 * The recipient address is configured in src/config.js.
 */

export const FEEDBACK_TYPES = {
  idea: 'Idea / feature request',
  bug: 'Bug report',
  site: "A site didn't work",
  praise: 'Praise',
  other: 'Other'
};

/** Keep mailto: links well under the ~2,000 character limit of many mail clients. */
export const MAX_MESSAGE = 1500;

const stars = (n) => (n ? '★'.repeat(n) + '☆'.repeat(5 - n) + ` (${n}/5)` : 'not rated');

/** Very small sanity check for the configured address. */
export function isEmail(s) {
  return typeof s === 'string' && /^[^\s@<>()"',;]+@[^\s@<>()"',;]+\.[a-z]{2,}$/i.test(s.trim());
}

/**
 * Build the subject and body.
 * input: { type, rating, message, siteUrl, tech: { version, browser, platform, lastJob } }
 * siteUrl / tech are only included when present (the UI controls this with checkboxes).
 */
export function buildFeedback(input) {
  const type = FEEDBACK_TYPES[input.type] ? input.type : 'other';
  const message = String(input.message || '').trim().slice(0, MAX_MESSAGE);
  const firstLine = message.split('\n')[0].slice(0, 60);
  const subject = `[ScrapeNest feedback] ${FEEDBACK_TYPES[type]}${firstLine ? ': ' + firstLine : ''}`;

  const lines = [`Type: ${FEEDBACK_TYPES[type]}`, `Rating: ${stars(Number(input.rating) || 0)}`, '', message || '(no message)', ''];
  if (input.siteUrl) lines.push(`Site: ${input.siteUrl}`, '');
  const t = input.tech;
  if (t) {
    lines.push('--- Technical details ---');
    if (t.version) lines.push(`ScrapeNest: v${t.version}`);
    if (t.browser) lines.push(`Browser: ${t.browser}`);
    if (t.platform) lines.push(`Platform: ${t.platform}`);
    if (t.lastJob) {
      const j = t.lastJob;
      lines.push(
        `Last scrape: ${j.status || '?'} · ${j.rows ?? 0} rows · ${j.pages ?? 0} page(s) · mode ${j.mode || 'none'} · ${j.kind || '?'} · ${j.columns ?? 0} columns${j.deep ? ' · go-deeper' : ''}`
      );
      if (j.reason) lines.push(`Stop reason: ${j.reason}`);
    }
    lines.push('(No scraped data is included.)');
  }
  return { subject, body: lines.join('\n') };
}

export function mailtoUrl(fb, to) {
  return `mailto:${encodeURIComponent(to).replace('%40', '@')}?subject=${encodeURIComponent(fb.subject)}&body=${encodeURIComponent(fb.body)}`;
}

export function gmailUrl(fb, to) {
  const q = new URLSearchParams({ view: 'cm', fs: '1', to, su: fb.subject, body: fb.body });
  return `https://mail.google.com/mail/?${q}`;
}

export function githubIssueUrl(fb, repo) {
  const q = new URLSearchParams({ title: fb.subject.replace('[ScrapeNest feedback] ', ''), body: fb.body, labels: 'feedback' });
  return `https://github.com/${repo}/issues/new?${q}`;
}

/** Short, privacy-safe summary of a job for the technical details section (no scraped values). */
export function summarizeJob(job, recipe, pagination, deepEnabled) {
  if (!job) return null;
  return {
    status: job.status,
    rows: job.rowCount,
    pages: job.pages,
    reason: job.reason,
    mode: (pagination && pagination.mode) || 'none',
    kind: recipe && recipe.kind,
    columns: recipe && recipe.columns ? recipe.columns.length : 0,
    deep: !!deepEnabled
  };
}

/** "Chrome 158" style label – avoids sending the full user-agent string. */
export function browserLabel(nav) {
  const n = nav || globalThis.navigator;
  const brands = (n.userAgentData && n.userAgentData.brands) || [];
  const b = brands.find((x) => !/Not.?A.?Brand|Chromium/i.test(x.brand)) || brands.find((x) => /Chromium/i.test(x.brand));
  if (b) return `${b.brand} ${b.version}`;
  // Edge and Opera also contain "Chrome/" in their UA, so check them first.
  const ua = n.userAgent || '';
  for (const [re, name] of [[/Edg\/(\d+)/, 'Edge'], [/OPR\/(\d+)/, 'Opera'], [/Chrome\/(\d+)/, 'Chrome']]) {
    const m = re.exec(ua);
    if (m) return `${name} ${m[1]}`;
  }
  return 'unknown';
}
