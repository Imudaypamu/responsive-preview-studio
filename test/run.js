'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { test, run, assert } = require('./harness');
const { instrument, tagLines, breakpoints, linkedStyles, inlineStyles, staticChecks, DEVICES, PROBE } = require('../lib/instrument');
const site = path.join(__dirname, '..', 'samples', 'site');
const html = fs.readFileSync(path.join(site, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(site, 'css', 'site.css'), 'utf8');

test('tagLines annotates elements with source lines, skipping raw content', () => {
  const out = tagLines('<div>\n  <p class="a">x</p>\n<!-- <span> -->\n<script>if (a<b) {}</script>\n</div>');
  assert.ok(out.includes('<div data-rps-line="0">'));
  assert.ok(out.includes('<p data-rps-line="1" class="a">'));
  assert.ok(out.includes('<!-- <span> -->'));
  assert.ok(out.includes('<script data-rps-line="3">if (a<b) {}</script>'));
  const lines = html.split('\n');
  const tagged = tagLines(html);
  const m = tagged.match(/<table data-rps-line="(\d+)"/);
  assert.ok(lines[+m[1]].includes('<table'));
});

test('instrument injects base href and probe', () => {
  const out = instrument(html, { baseHref: 'https://file+.vscode-resource/site/', frameId: 'iphone-se' });
  assert.ok(/<head[^>]*><base href="https:\/\/file\+\.vscode-resource\/site\/">/.test(out));
  assert.ok(out.includes("var FRAME = 'iphone-se'"));
  assert.ok(out.indexOf('data-rps-probe') < out.lastIndexOf('</body>'));
  const frag = instrument('<p>hi</p>', { frameId: 'x' });
  assert.ok(frag.startsWith('<!DOCTYPE html><html><head>') && frag.includes('name="viewport"'));
  new vm.Script(PROBE); // probe is valid JavaScript
});

test('breakpoints and linked styles', () => {
  assert.deepStrictEqual(linkedStyles(html), ['css/site.css']);
  assert.deepStrictEqual(breakpoints(css).map((b) => `${b.kind}:${b.px}`), ['max:640', 'max:1024', 'min:1440']);
  assert.strictEqual(breakpoints('@media screen and (min-width: 48em) {}')[0].px, 768);
  assert.strictEqual(inlineStyles('<style>a{}</style><p></p><style>b{}</style>').trim(), 'a{}\nb{}');
});

test('static checks and device presets', () => {
  assert.ok(staticChecks('<html><body><div style="width: 1200px"></div></body></html>').some((c) => /viewport/.test(c.title)));
  assert.ok(staticChecks(css).some((c) => /Fixed widths/.test(c.title)) === false, '900px is below the 1000px heuristic');
  assert.ok(staticChecks(html + '<style>.x{width:1400px}</style>').some((c) => /Fixed widths up to 1400px/.test(c.title)));
  assert.ok(DEVICES.length >= 8 && DEVICES.every((d) => d.w && d.h && d.name));
});

run();
