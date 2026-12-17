/* Responsive Preview Studio */
(function () {
  const { h, clear, fmt, post, on, badge, btn, card, empty, table, segmented } = UI;
  const app = document.getElementById('app');
  const INIT = window.__INITIAL__ || {};
  let page = null;
  let enabled = UI.getState('enabled', INIT.enabled || ['iphone-se', 'pixel-8', 'ipad-mini', 'laptop']);
  let custom = UI.getState('custom', []); // [{id,name,w,h,type}]
  let landscape = UI.getState('landscape', false);
  let scaleMode = UI.getState('scale', INIT.scale || 'fit');
  let syncScroll = UI.getState('sync', true);
  const metrics = {}; const frames = {};
  let insightsHost = null; let gridHost = null;

  on('page', (p) => {
    const first = !page; page = p;
    if (first) render(); else reloadFrames(p.reason);
  });

  window.addEventListener('message', (e) => {
    const m = e.data; if (!m || !m.__rps) return;
    if (m.type === 'metrics') { metrics[m.frame] = m; updateBadge(m.frame); renderInsights(); }
    else if (m.type === 'reveal' && m.line >= 0) { post('reveal', { line: m.line }); UI.toast(`Line ${m.line + 1} · ${m.tag}`); }
    else if (m.type === 'scroll' && syncScroll) Object.entries(frames).forEach(([id, f]) => { if (id !== m.frame && f.contentWindow) { try { const w = f.contentWindow; w.__rpsSync = true; w.scrollTo(0, m.ratio * Math.max(0, w.document.documentElement.scrollHeight - w.innerHeight)); setTimeout(() => { w.__rpsSync = false; }, 60); } catch (_) { /* cross-origin */ } } });
  });

  const allDevices = () => (page ? page.devices : []).concat(custom);
  const dims = (d) => (landscape && d.type !== 'desktop' ? { w: d.h, h: d.w } : { w: d.w, h: d.h });

  function render() {
    clear(app);
    const bar = h('header', { class: 'hero', style: { padding: '12px 20px' } }, h('div', { class: 'hero-inner', style: { gap: '10px' } },
      h('div', { class: 'logo', style: { width: '34px', height: '34px', fontSize: '16px' } }, '📱'),
      h('div', null, h('h1', { style: { fontSize: '16px' } }, 'Responsive Preview'), h('div', { class: 'sub' }, `${page.name} · Alt+click any element to jump to its source`)),
      h('div', { class: 'actions' },
        segmented([{ label: 'Fit', value: 'fit' }, { label: '50%', value: '0.5' }, { label: '75%', value: '0.75' }, { label: '100%', value: '1' }], scaleMode, (v) => { scaleMode = v; UI.setState('scale', v); layout(); }),
        btn(landscape ? '⤿ Landscape' : '⤾ Portrait', () => { landscape = !landscape; UI.setState('landscape', landscape); render(); }),
        btn(syncScroll ? '⇅ Sync scroll: on' : '⇅ Sync scroll: off', (e) => { syncScroll = !syncScroll; UI.setState('sync', syncScroll); e.target.textContent = syncScroll ? '⇅ Sync scroll: on' : '⇅ Sync scroll: off'; }),
        btn('⟳ Reload', () => reloadFrames('manual'), { kind: 'primary' }))));
    app.appendChild(bar);
    // device chips + breakpoints
    const chips = h('div', { class: 'row wrap mt-12', style: { gap: '6px' } }, allDevices().map((d) => {
      const on_ = enabled.includes(d.id); const dd = dims(d);
      return h('button', { class: 'btn sm' + (on_ ? ' primary' : ''), title: `${dd.w}×${dd.h}`, onclick: () => { enabled = on_ ? enabled.filter((x) => x !== d.id) : enabled.concat(d.id); UI.setState('enabled', enabled); post('saveDevices', { enabled }); render(); } }, `${d.type === 'phone' ? '📱' : d.type === 'tablet' ? '▭' : d.type === 'custom' ? '↔' : '🖥'} ${d.name}`);
    }));
    const w = h('input', { class: 'input', type: 'number', min: 240, max: 3840, value: 600, style: { width: '90px' } });
    chips.appendChild(h('span', { class: 'row', style: { gap: '6px', marginLeft: '8px' } }, w, btn('+ Custom width', () => addCustom(+w.value), { sm: true })));
    app.appendChild(chips);
    if (page.breakpoints.length) app.appendChild(h('div', { class: 'row wrap mt-8', style: { gap: '6px' } }, h('span', { class: 'muted', style: { fontSize: '12px' } }, 'CSS breakpoints:'),
      page.breakpoints.map((b) => h('button', { class: 'btn sm ghost', title: `Add devices just below and at ${b.px}px`, onclick: () => { addCustom(b.kind === 'max' ? b.px : b.px - 1); addCustom(b.kind === 'max' ? b.px + 1 : b.px); } }, h('span', { class: 'pill' }, `${b.kind === 'min' ? '≥' : '≤'} ${b.px}px`)))));
    gridHost = h('div', { class: 'row wrap mt-16', style: { gap: '18px', alignItems: 'flex-start' } });
    app.appendChild(gridHost);
    buildFrames();
    insightsHost = h('div', { class: 'grid' }); app.appendChild(insightsHost);
    renderInsights();
  }

  function addCustom(px) {
    if (!(px >= 240 && px <= 3840)) { UI.toast('Width must be 240–3840px'); return; }
    const id = 'custom-' + px; if (!custom.find((c) => c.id === id)) custom = custom.concat({ id, name: `${px}px`, w: px, h: Math.round(px < 800 ? px * 1.9 : px * 0.62), type: 'custom' });
    if (!enabled.includes(id)) enabled = enabled.concat(id);
    UI.setState('custom', custom); UI.setState('enabled', enabled); render();
  }

  function scaleFor(d) { const dd = dims(d); if (scaleMode !== 'fit') return +scaleMode; return Math.min(1, 560 / dd.h, 640 / dd.w); }

  function buildFrames() {
    clear(gridHost); Object.keys(frames).forEach((k) => delete frames[k]);
    const list = allDevices().filter((d) => enabled.includes(d.id));
    if (!list.length) { gridHost.appendChild(empty('📱', 'No devices selected', 'Pick one or more devices above.')); return; }
    list.forEach((d) => {
      const dd = dims(d); const sc = scaleFor(d);
      const iframe = h('iframe', { title: `${d.name} preview`, sandbox: 'allow-scripts allow-same-origin allow-forms allow-popups allow-modals', style: { width: dd.w + 'px', height: dd.h + 'px', border: '0', background: '#fff', transform: `scale(${sc})`, transformOrigin: '0 0', display: 'block' } });
      iframe.srcdoc = page.html.replace("var FRAME = '__RPS_FRAME__'", `var FRAME = '${d.id}'`);
      frames[d.id] = iframe;
      const status = h('span', { id: 'st-' + d.id }, h('span', { class: 'spinner', style: { width: '12px', height: '12px' } }));
      gridHost.appendChild(h('div', { class: 'card', style: { padding: '10px', flex: 'none' } },
        h('div', { class: 'row', style: { marginBottom: '8px', gap: '8px' } }, h('b', null, d.name), h('span', { class: 'subtle mono' }, `${dd.w}×${dd.h}`), h('span', { class: 'subtle' }, sc < 1 ? `${Math.round(sc * 100)}%` : ''), h('span', { class: 'spacer' }), status),
        h('div', { class: 'frame-box', dataset: { id: d.id }, style: { width: Math.round(dd.w * sc) + 'px', height: Math.round(dd.h * sc) + 'px', overflow: 'hidden', borderRadius: d.type === 'phone' ? '18px' : '8px', border: '6px solid var(--ink)', boxSizing: 'content-box', background: '#fff' } }, iframe)));
    });
  }
  function layout() { buildFrames(); }
  function reloadFrames(reason) {
    Object.entries(frames).forEach(([id, f]) => {
      let y = 0; try { y = f.contentWindow.scrollY; } catch (_) { /* ignore */ }
      f.addEventListener('load', () => { try { f.contentWindow.scrollTo(0, y); } catch (_) { /* ignore */ } }, { once: true });
      f.srcdoc = page.html.replace("var FRAME = '__RPS_FRAME__'", `var FRAME = '${id}'`);
      const st = document.getElementById('st-' + id); if (st) { clear(st); st.appendChild(h('span', { class: 'spinner', style: { width: '12px', height: '12px' } })); }
    });
    if (reason === 'edit' || reason === 'asset') UI.toast(reason === 'edit' ? 'Live reload' : 'Assets changed: reloaded');
  }
  function updateBadge(id) {
    const st = document.getElementById('st-' + id); const m = metrics[id]; if (!st || !m) return; clear(st);
    const issues = (m.overflow ? 1 : 0) + (m.taps.length ? 1 : 0) + (m.small.length ? 1 : 0);
    st.appendChild(m.overflow ? badge('critical', `overflow +${m.sw - m.vw}px`) : issues ? badge('warning', `${issues} issue${issues > 1 ? 's' : ''}`) : badge('good', 'OK'));
  }

  function renderInsights() {
    if (!insightsHost) return; clear(insightsHost);
    const list = allDevices().filter((d) => enabled.includes(d.id));
    const rows = [];
    list.forEach((d) => { const m = metrics[d.id]; if (!m) return;
      if (m.overflow) m.offenders.forEach((o) => rows.push({ device: d.name, kind: 'Horizontal overflow', sev: 'critical', el: o.tag, detail: `extends to ${o.right}px in a ${m.vw}px viewport`, line: o.line }));
      if (d.type !== 'desktop') m.taps.forEach((t) => rows.push({ device: d.name, kind: 'Small tap target', sev: 'warning', el: t.tag, detail: `${t.w}×${t.h}px (WCAG 2.2 minimum 24×24)`, line: t.line }));
      if (d.type !== 'desktop') m.small.forEach((t) => rows.push({ device: d.name, kind: 'Small text', sev: 'info', el: t.tag, detail: `${t.size}px font`, line: t.line }));
      m.images.forEach((t) => rows.push({ device: d.name, kind: 'Oversized image', sev: 'info', el: t.src, detail: `${t.natural}px image shown at ${t.rendered}px`, line: t.line }));
    });
    insightsHost.appendChild(card(`Layout insights (${rows.length})`, rows.length ? table(rows, [
      { key: 'sev', label: 'Severity', render: (r) => badge(r.sev, r.kind) },
      { key: 'device', label: 'Device' }, { key: 'el', label: 'Element', render: (r) => h('code', null, r.el) }, { key: 'detail', label: 'Detail', render: (r) => h('span', { class: 'muted' }, r.detail) },
      { key: 'line', label: 'Line', num: true, fmt: (v) => (v >= 0 ? v + 1 : '—') }
    ], { onRowClick: (r) => r.line >= 0 && post('reveal', { line: r.line }), sort: { key: 'sev', dir: 'asc' }, sortValue: null, placeholder: 'Filter insights…' }) : empty('✓', Object.keys(metrics).length ? 'No layout problems detected' : 'Measuring…', 'Overflow, tap targets, text size and image sizes are measured in each device frame.'), { span: 8, flush: rows.length > 0 }));
    insightsHost.appendChild(card('Static checks', UI.findingsList(page.checks, { emptyTitle: 'Looks responsive', emptyText: 'Viewport and layout basics are in place.' }), { span: 4 }));
  }

  post('ready');
  app.appendChild(h('div', { class: 'boot' }, h('span', { class: 'spinner' }), h('div', { class: 'mt-8' }, 'Preparing preview…')));
  void fmt;
})();
