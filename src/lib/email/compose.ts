import { decodeEntities } from './text';
// What Greg types in the CRM → the mail that leaves: links written
// [texte](adresse) become real links (HTML part), with a plain-text part in
// Apple Mail's "texte <adresse>" form for clients that show text only.

const LINK = /\[([^\]\n]+)\]\(([^)\s]+)\)/g;

/** "kruzberg.com/epk" → "https://kruzberg.com/epk"; only web and mail links. */
export function normalizeHref(raw: string): string | null {
  const h = raw.trim();
  if (/^mailto:[^\s@]+@[^\s@]+\.[a-z]{2,}/i.test(h)) return h;
  if (/^[^\s@/]+@[^\s@]+\.[a-z]{2,}$/i.test(h)) return `mailto:${h}`;
  if (/^https?:\/\/[^\s]+\.[^\s]+/i.test(h)) return h;
  if (/^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(h)) return `https://${h}`;
  return null;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// **gras** and *italique*: markers stay on one line and hug the text (no space
// just inside), so a lone "*" or "5 * 3" is left alone.
const BOLD = /\*\*(?=\S)([^*\n]+?)(?<=\S)\*\*/g;
const ITALIC = /(^|[^*\w])\*(?=[^\s*])([^*\n]+?)(?<=[^\s*])\*(?![*\w])/g;

/** Markers → <strong>/<em> (in already-escaped HTML). */
function emphasisHtml(s: string) {
  return s.replace(BOLD, '<strong>$1</strong>').replace(ITALIC, '$1<em>$2</em>');
}

/** Markers removed, for the plain-text part and the copy kept in the CRM. */
export function stripEmphasis(s: string) {
  return s.replace(BOLD, '$1').replace(ITALIC, '$1$2');
}

export function composeBodies(body: string): { text: string; html: string; hasLinks: boolean } {
  let hasLinks = false;
  const text = stripEmphasis(body).replace(LINK, (m, label: string, href: string) => {
    const h = normalizeHref(href);
    if (!h) return m;
    hasLinks = true;
    return `${label} <${h}>`;
  });

  // HTML: escape everything, then rebuild the links, then auto-link bare URLs.
  const parts: string[] = [];
  let last = 0;
  for (const m of body.matchAll(LINK)) {
    const h = normalizeHref(m[2]);
    if (!h) continue;
    parts.push(autolink(esc(body.slice(last, m.index))));
    parts.push(`<a href="${esc(h)}">${esc(m[1])}</a>`);
    last = m.index! + m[0].length;
  }
  parts.push(autolink(esc(body.slice(last))));
  const inner = emphasisHtml(parts.join('')).replace(/\n/g, '<br>\n');
  const html = `<div style="font-family:-apple-system,BlinkMacSystemFont,'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:14px;line-height:1.5;color:#1d1d1f">${inner}</div>`;
  return { text, html, hasLinks };
}

/** Bare https:// URLs in already-escaped text become links too. */
function autolink(escaped: string) {
  return escaped.replace(/(^|[\s(])(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/g, (_, pre: string, url: string) => `${pre}<a href="${url}">${url}</a>`);
}

/**
 * ⌘B / ⌘I: wraps the selection [start, end) in ** or * (or removes the
 * markers when it already has them). With no selection, puts an empty pair
 * and the caret between.
 */
export function toggleEmphasis(value: string, start: number, end: number, kind: 'bold' | 'italic') {
  const m = kind === 'bold' ? '**' : '*';
  const sel = value.slice(start, end);
  const before = value.slice(start - m.length, start);
  const after = value.slice(end, end + m.length);
  // For italic, "**x**" around is bold, not italic: only a single "*" counts.
  const single = kind === 'bold' || (value[start - 2] !== '*' && value[end + 1] !== '*');
  if (before === m && after === m && single) {
    return { value: value.slice(0, start - m.length) + sel + value.slice(end + m.length), start: start - m.length, end: end - m.length };
  }
  if (sel.length > m.length * 2 && sel.startsWith(m) && sel.endsWith(m) && (kind === 'bold' || !sel.startsWith('**'))) {
    const inner = sel.slice(m.length, -m.length);
    return { value: value.slice(0, start) + inner + value.slice(end), start, end: start + inner.length };
  }
  // Spaces selected around the words stay outside the markers.
  const lead = sel.length - sel.trimStart().length;
  const trail = sel.length - sel.trimEnd().length;
  const core = sel.trim();
  const s = start + lead;
  const wrapped = `${m}${core}${m}`;
  return {
    value: value.slice(0, s) + wrapped + value.slice(end - trail),
    start: s + m.length,
    end: s + m.length + core.length,
  };
}

/** Inserts [label](href) in place of the selection [start, end). */
export function insertLink(value: string, start: number, end: number, label: string, href: string) {
  const md = `[${label.replace(/[[\]]/g, '')}](${href})`;
  return { value: value.slice(0, start) + md + value.slice(end), caret: start + md.length };
}

/**
 * Rich text copied from a page, a mail or a document (clipboard text/html)
 * → what the composer holds: plain text, links kept as [label](url).
 * Null when the copied text has no link (the plain paste is then enough).
 * With the clipboard's text/plain, its lines and spacing are kept as they are
 * (the browser already laid them out) and only the links come from the HTML.
 */
export function pastedHtmlToComposer(html: string, plain?: string): string | null {
  if (!/<a\b[^>]*href=/i.test(html)) return null;
  const text = plain?.replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ');
  if (text?.trim()) return linksIntoPlain(html, text);
  const strip = (s: string) => decodeEntities(s.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
  let found = false;
  let s = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(head|style|script)\b[\s\S]*?<\/\1>/gi, '')
    // Links first: [label](url), or the bare url when the label is the url itself.
    .replace(/<a\b[^>]*?href\s*=\s*("([^"]*)"|'([^']*)')[^>]*>([\s\S]*?)<\/a>/gi, (m, _q, h1: string, h2: string, inner: string) => {
      const href = normalizeHref(decodeEntities(h1 ?? h2 ?? ''));
      const label = strip(inner);
      if (!href || !label) return label || m.replace(/<[^>]+>/g, '');
      found = true;
      const bare = href.replace(/^mailto:/, '').replace(/\/$/, '');
      return label.replace(/\/$/, '') === bare || `https://${label}`.replace(/\/$/, '') === bare ? href.replace(/^mailto:/, '') : `\u0001${label.replace(/[[\]]/g, '')}\u0002${href}\u0003`;
    })
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<li\b[^>]*>/gi, '\n- ')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<\/(div|h[1-6]|tr|blockquote|ul|ol)>/gi, '\n')
    .replace(/<[^>]+>/g, '');
  if (!found) return null;
  s = decodeEntities(s)
    .replace(/ /g, ' ')
    .replace(/[ \t]+/g, ' ')
    .split('\n')
    .map((l) => l.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  // Markers → markdown links, once the text is decoded (an entity can't break them).
  return s.replace(/\u0001([^\u0002]*)\u0002([^\u0003]*)\u0003/g, (_m, label: string, href: string) => `[${label}](${href})`);
}

/** The links of the HTML put back, in order, on their labels in the plain text. */
function linksIntoPlain(html: string, plain: string): string | null {
  const strip = (s: string) => decodeEntities(s.replace(/<[^>]+>/g, '')).replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
  let out = '';
  let from = 0;
  let found = false;
  for (const m of html.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<a\b[^>]*?href\s*=\s*("([^"]*)"|'([^']*)')[^>]*>([\s\S]*?)<\/a>/gi)) {
    const href = normalizeHref(decodeEntities(m[2] ?? m[3] ?? ''));
    const label = strip(m[4]);
    if (!href || !label) continue;
    const bare = href.replace(/^mailto:/, '').replace(/\/$/, '');
    if (label.replace(/\/$/, '') === bare || `https://${label}`.replace(/\/$/, '') === bare) continue; // the url is already in the text
    const at = plain.indexOf(label, from);
    if (at < 0) continue;
    // Already written "label <url>" or "label (url)" in the text: drop the copy of the url.
    const after = plain.slice(at + label.length).match(/^\s*[<(]\s*(\S+?)\s*[>)]/);
    const skip = after && normalizeHref(after[1]) === href ? after[0].length : 0;
    out += plain.slice(from, at) + `[${label.replace(/[[\]]/g, '')}](${href})`;
    from = at + label.length + skip;
    found = true;
  }
  if (!found) return null;
  return (out + plain.slice(from)).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
