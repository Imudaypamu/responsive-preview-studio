'use strict';
const vscode = require('vscode');
const path = require('path');
const { instrument, breakpoints, linkedStyles, inlineStyles, staticChecks, DEVICES } = require('./lib/instrument');
const { createPanel, readText } = require('./lib/panel');

const VIEW = 'responsivePreview.dashboard';
const previews = new Map(); // docUri -> { panel, post, uri, dirUri }

function cfg() { return vscode.workspace.getConfiguration('responsivePreview'); }

const csp = (webview) => [
  "default-src 'none'",
  `img-src ${webview.cspSource} https: http: data: blob:`,
  `media-src ${webview.cspSource} https: data: blob:`,
  `style-src ${webview.cspSource} 'unsafe-inline' https:`,
  `font-src ${webview.cspSource} https: data:`,
  `script-src ${webview.cspSource} 'unsafe-inline' https:`,
  `connect-src ${webview.cspSource} https:`,
  `frame-src ${webview.cspSource} https: data: blob:`
].join('; ');

async function buildPayload(doc, webview, reason) {
  const src = doc.getText();
  const dirUri = vscode.Uri.joinPath(doc.uri, '..');
  const baseHref = webview.asWebviewUri(dirUri).toString() + '/';
  const v = Date.now();
  // cache-bust local stylesheets so saved CSS changes show up immediately
  const busted = src.replace(/(<link\b[^>]*href\s*=\s*["'])(?!https?:|\/\/|data:)([^"']+)(["'])/gi, (m, a, href, q) => `${a}${href}${href.includes('?') ? '&' : '?'}rps=${v}${q}`);
  let css = inlineStyles(src);
  for (const href of linkedStyles(src)) { try { css += '\n' + await readText(vscode.Uri.joinPath(dirUri, href)); } catch (_) { /* missing stylesheet */ } }
  return { file: doc.uri.fsPath, name: path.basename(doc.fileName), html: instrument(busted, { baseHref, frameId: '__RPS_FRAME__' }), breakpoints: breakpoints(css), checks: staticChecks(src + '\n<style>' + css + '</style>'), devices: DEVICES, reason: reason || 'open', at: v };
}

async function openPreview(context, uri) {
  const doc = uri && uri.fsPath ? await vscode.workspace.openTextDocument(uri) : vscode.window.activeTextEditor && vscode.window.activeTextEditor.document;
  if (!doc || !(doc.languageId === 'html' || /\.html?$/i.test(doc.fileName))) { vscode.window.showWarningMessage('Responsive Preview: open an HTML file first.'); return; }
  const key = doc.uri.toString();
  const roots = [vscode.Uri.joinPath(doc.uri, '..')].concat((vscode.workspace.workspaceFolders || []).map((f) => f.uri));
  let entry = previews.get(key);
  const { panel, reused, post } = createPanel(context, {
    viewType: VIEW, key, title: `Responsive · ${path.basename(doc.fileName)}`, script: 'app.js', column: vscode.ViewColumn.Beside, preserveFocus: true, roots, csp,
    initial: { enabled: cfg().get('devices', ['iphone-se', 'pixel-8', 'ipad-mini', 'laptop']), scale: cfg().get('scale', 'fit') },
    onMessage: async (msg, p, postMsg) => {
      const pl = msg.payload || {};
      if (msg.type === 'ready') postMsg('page', await buildPayload(doc, p.webview, 'open'));
      else if (msg.type === 'reveal') {
        const target = vscode.window.visibleTextEditors.find((e) => e.document.uri.toString() === key);
        const ed = target || await vscode.window.showTextDocument(doc, { viewColumn: vscode.ViewColumn.One, preserveFocus: false });
        const line = Math.max(0, Math.min(pl.line, doc.lineCount - 1)); const r = doc.lineAt(line).range;
        ed.selection = new vscode.Selection(r.start, r.end); ed.revealRange(r, vscode.TextEditorRevealType.InCenterIfOutsideViewport);
        if (target) await vscode.window.showTextDocument(target.document, { viewColumn: target.viewColumn, preserveFocus: false });
      } else if (msg.type === 'saveDevices') await cfg().update('devices', pl.enabled, vscode.ConfigurationTarget.Global);
    }
  });
  if (!reused) { entry = { panel, post, doc, dirUri: vscode.Uri.joinPath(doc.uri, '..') }; previews.set(key, entry); panel.onDidDispose(() => previews.delete(key)); }
  else post('page', await buildPayload(doc, panel.webview, 'open'));
}

function activate(context) {
  const timers = new Map();
  const refresh = (entry, reason, delay) => {
    clearTimeout(timers.get(entry)); timers.set(entry, setTimeout(async () => { if (previews.has(entry.doc.uri.toString())) entry.post('page', await buildPayload(entry.doc, entry.panel.webview, reason)); }, delay));
  };
  context.subscriptions.push(
    vscode.commands.registerCommand('responsivePreview.open', (uri) => openPreview(context, uri)),
    vscode.commands.registerCommand('responsivePreview.openSample', async () => {
      const uri = vscode.Uri.file(path.join(context.extensionPath, 'samples', 'site', 'index.html'));
      await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(uri), vscode.ViewColumn.One);
      await openPreview(context, uri);
    }),
    vscode.workspace.onDidChangeTextDocument((e) => { if (!cfg().get('liveReload', true)) return; const entry = previews.get(e.document.uri.toString()); if (entry) refresh(entry, 'edit', cfg().get('reloadDelay', 350)); }),
    vscode.workspace.onDidSaveTextDocument((d) => {
      if (!/\.(css|js|svg|png|jpe?g|webp)$/i.test(d.fileName)) return;
      previews.forEach((entry) => { if (d.uri.fsPath.startsWith(entry.dirUri.fsPath)) refresh(entry, 'asset', 100); });
    })
  );
  return { openPreview };
}
function deactivate() {}
module.exports = { activate, deactivate };
