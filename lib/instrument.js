'use strict';
/**
 * Prepares an HTML document for multi-device preview:
 *  - tags every element with data-rps-line (source line) for alt-click → source navigation
 *  - injects <base href> so relative CSS/JS/images resolve to the workspace
 *  - injects a probe script that reports layout metrics (overflow, tap targets, small text) to the parent
 */

const DEVICES = [
  { id: 'iphone-se', name: 'iPhone SE', w: 375, h: 667, type: 'phone' },
  { id: 'iphone-15', name: 'iPhone 15 Pro', w: 393, h: 852, type: 'phone' },
  { id: 'pixel-8', name: 'Pixel 8', w: 412, h: 915, type: 'phone' },
  { id: 'galaxy-fold', name: 'Galaxy Z Fold (folded)', w: 344, h: 882, type: 'phone' },
  { id: 'ipad-mini', name: 'iPad Mini', w: 768, h: 1024, type: 'tablet' },
  { id: 'ipad-pro', name: 'iPad Pro 12.9"', w: 1024, h: 1366, type: 'tablet' },
  { id: 'laptop', name: 'Laptop', w: 1366, h: 768, type: 'desktop' },
  { id: 'desktop', name: 'Desktop HD', w: 1920, h: 1080, type: 'desktop' }
];

function lineStarts(src) { const s = [0]; for (let i = 0; i < src.length; i++) if (src[i] === '\n') s.push(i + 1); return s; }
function lineOf(starts, off) { let lo = 0; let hi = starts.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (starts[m] <= off) lo = m; else hi = m - 1; } return lo; }

/** Add data-rps-line="N" to every start tag (skipping inside script/style/comments). */
function tagLines(src) {
  const starts = lineStarts(src); let out = ''; let i = 0;
  const re = /<!--[\s\S]*?-->|<(script|style|textarea)\b[^>]*>[\s\S]*?<\/\1\s*>|<([A-Za-z][\w:-]*)(\s|\/?>)/gi; let m;
  while ((m = re.exec(src))) {
    if (m[0].startsWith('<!--')) continue;
    if (m[1]) { // raw element: tag the opening tag only
      const tag = m[1]; const at = m.index + 1 + tag.length;
      out += src.slice(i, at) + ` data-rps-line="${lineOf(starts, m.index)}"`; i = at; continue;
    }
    const tag = m[2].toLowerCase();
    if (/^(html|head|meta|link|base|title|br|wbr)$/.test(tag)) continue;
    const at = m.index + 1 + m[2].length;
    out += src.slice(i, at) + ` data-rps-line="${lineOf(starts, m.index)}"`; i = at;
  }
  return out + src.slice(i);
}

/** Extract media-query breakpoints (px) from CSS text. */
function breakpoints(css) {
  const out = new Map(); const re = /@media[^{]*?\(\s*(min|max)-width\s*:\s*([\d.]+)(px|em|rem)\s*\)/gi; let m;
  while ((m = re.exec(css))) { const px = Math.round(+m[2] * (m[3] === 'px' ? 1 : 16)); const k = `${m[1]}:${px}`; out.set(k, { kind: m[1], px, count: (out.get(k) || { count: 0 }).count + 1 }); }
  return [...out.values()].sort((a, b) => a.px - b.px);
}

/** Local stylesheet hrefs referenced by the page. */
function linkedStyles(src) {
  const re = /<link\b[^>]*rel\s*=\s*["']?stylesheet["']?[^>]*>/gi; const out = []; let m;
  while ((m = re.exec(src))) { const h = m[0].match(/href\s*=\s*["']([^"']+)["']/i); if (h && !/^(https?:)?\/\//i.test(h[1]) && !/^data:/.test(h[1])) out.push(h[1].split(/[?#]/)[0]); }
  return out;
}
function inlineStyles(src) { const re = /<style\b[^>]*>([\s\S]*?)<\/style>/gi; let m; let css = ''; while ((m = re.exec(src))) css += m[1] + '\n'; return css; }

const PROBE = `(function(){
  var FRAME = '__FRAME__';
  function send(m){ m.__rps = true; m.frame = FRAME; try { parent.postMessage(m, '*'); } catch (e) {} }
  function lineOf(el){ while (el && el.nodeType === 1 && !el.hasAttribute('data-rps-line')) el = el.parentElement; return el && el.getAttribute ? +el.getAttribute('data-rps-line') : -1; }
  function label(el){ var s = el.tagName.toLowerCase(); if (el.id) s += '#' + el.id; else if (el.className && typeof el.className === 'string') s += '.' + el.className.trim().split(/\\s+/).slice(0,2).join('.'); return s; }
  var hl = null;
  document.addEventListener('mousemove', function(e){ if (!e.altKey) { if (hl) { hl.style.outline = hl.__o || ''; hl = null; } return; } var t = e.target; if (t === hl) return; if (hl) hl.style.outline = hl.__o || ''; hl = t; t.__o = t.style.outline; t.style.outline = '2px solid #e24d8b'; }, true);
  document.addEventListener('click', function(e){ if (!e.altKey) return; e.preventDefault(); e.stopPropagation(); send({ type: 'reveal', line: lineOf(e.target), tag: label(e.target) }); }, true);
  function visible(el){ var r = el.getBoundingClientRect(); var cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; }
  function measure(){
    var de = document.documentElement, vw = de.clientWidth, sw = Math.max(de.scrollWidth, document.body ? document.body.scrollWidth : 0);
    var offenders = [], taps = [], small = [], imgs = [];
    var all = document.body ? document.body.getElementsByTagName('*') : [];
    for (var i = 0; i < all.length && i < 6000; i++) {
      var el = all[i]; if (!visible(el)) continue; var r = el.getBoundingClientRect();
      if (r.right > vw + 1 && offenders.length < 40) { var cs = getComputedStyle(el); if (cs.position !== 'fixed') offenders.push({ line: lineOf(el), tag: label(el), right: Math.round(r.right), width: Math.round(r.width) }); }
      if (/^(A|BUTTON|SELECT|TEXTAREA|SUMMARY)$/.test(el.tagName) || (el.tagName === 'INPUT' && el.type !== 'hidden') || el.getAttribute('role') === 'button') { if ((r.width < 24 || r.height < 24) && taps.length < 40) taps.push({ line: lineOf(el), tag: label(el), w: Math.round(r.width), h: Math.round(r.height) }); }
      if (el.childNodes.length && small.length < 40) { for (var k = 0; k < el.childNodes.length; k++) { var n = el.childNodes[k]; if (n.nodeType === 3 && n.textContent.trim().length > 2) { var fs = parseFloat(getComputedStyle(el).fontSize); if (fs < 12) small.push({ line: lineOf(el), tag: label(el), size: fs }); break; } } }
      if (el.tagName === 'IMG' && el.naturalWidth && el.naturalWidth > r.width * 2.5 && r.width > 0 && imgs.length < 20) imgs.push({ line: lineOf(el), src: (el.getAttribute('src') || '').slice(0, 80), natural: el.naturalWidth, rendered: Math.round(r.width) });
    }
    // keep only the deepest overflowing elements (the actual culprits)
    offenders = offenders.filter(function(o, idx){ return !offenders.some(function(p, j){ return j > idx && p.line > o.line && p.right >= o.right - 1; }); }).slice(0, 12);
    send({ type: 'metrics', vw: vw, sw: sw, height: de.scrollHeight, overflow: sw > vw + 1, offenders: offenders, taps: taps, small: small, images: imgs, title: document.title });
  }
  window.addEventListener('load', function(){ setTimeout(measure, 120); });
  window.addEventListener('resize', function(){ clearTimeout(window.__rpsT); window.__rpsT = setTimeout(measure, 150); });
  window.addEventListener('message', function(e){ if (e.data && e.data.__rpsCmd === 'measure') measure(); if (e.data && e.data.__rpsCmd === 'scroll') window.scrollTo(0, e.data.y || 0); });
  window.addEventListener('scroll', function(){ if (window.__rpsSync) return; send({ type: 'scroll', y: window.scrollY, ratio: window.scrollY / Math.max(1, de().scrollHeight - innerHeight) }); }, { passive: true });
  function de(){ return document.documentElement; }
})();`;

/**
 * Build the srcdoc HTML for one frame.
 * @param {string} src    page HTML
 * @param {object} o      { baseHref, frameId, extraCss }
 */
function instrument(src, o = {}) {
  let html = tagLines(src);
  const base = o.baseHref ? `<base href="${o.baseHref}">` : '';
  const probe = `<script data-rps-probe>${PROBE.replace('__FRAME__', String(o.frameId || 'f'))}</script>`;
  const extra = o.extraCss ? `<style data-rps>${o.extraCss}</style>` : '';
  if (/<head\b[^>]*>/i.test(html)) html = html.replace(/<head\b[^>]*>/i, (m) => m + base + extra);
  else if (/<html\b[^>]*>/i.test(html)) html = html.replace(/<html\b[^>]*>/i, (m) => m + '<head>' + base + extra + '</head>');
  else html = '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' + base + extra + '</head><body>' + html + '</body></html>';
  if (/<\/body>/i.test(html)) html = html.replace(/<\/body>(?![\s\S]*<\/body>)/i, probe + '</body>'); else html += probe;
  return html;
}

/** Static pre-flight checks that do not need rendering. */
function staticChecks(src) {
  const out = [];
  if (!/<meta[^>]+name\s*=\s*["']?viewport/i.test(src)) out.push({ severity: 'critical', title: 'No viewport meta tag', detail: 'Mobile browsers will render a 980px-wide desktop layout and scale it down.', fix: '<meta name="viewport" content="width=device-width, initial-scale=1">' });
  const fixedW = [...src.matchAll(/(?:^|[;{\s"])width\s*:\s*(\d{4,})px/gi)].map((m) => +m[1]).filter((v) => v > 400);
  if (fixedW.length) out.push({ severity: 'warning', title: `Fixed widths up to ${Math.max(...fixedW)}px`, detail: 'Large fixed widths overflow small screens.', fix: 'Use max-width, %, or min(…, 100%).' });
  if (/<table\b/i.test(src) && !/overflow-x\s*:\s*(auto|scroll)/i.test(src)) out.push({ severity: 'info', title: 'Tables without a scroll container', detail: 'Wide tables are a common cause of horizontal scrolling on phones.', fix: 'Wrap tables in a div with overflow-x: auto.' });
  if (/<img\b(?![^>]*\bsrcset=)[^>]*>/i.test(src) && (src.match(/<img\b/gi) || []).length > 2) out.push({ severity: 'info', title: 'Images without srcset', detail: 'Phones download desktop-sized images.', fix: 'Add srcset/sizes or use <picture>.' });
  return out;
}

module.exports = { instrument, tagLines, breakpoints, linkedStyles, inlineStyles, staticChecks, DEVICES, PROBE };
