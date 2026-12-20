# 📱 Responsive Preview Studio

© 2026 Imudaypamu · Source: [github.com/Imudaypamu/responsive-preview-studio](https://github.com/Imudaypamu/responsive-preview-studio)

![VS Code](https://img.shields.io/badge/VS%20Code-%5E1.85-007ACC?logo=visualstudiocode) ![License](https://img.shields.io/badge/license-MIT-green) ![Dependencies](https://img.shields.io/badge/runtime%20deps-0-brightgreen)

**See your page on an iPhone, a Pixel, an iPad and a laptop at the same time, right next to your code.** Responsive Preview Studio renders the HTML file you're editing in real device-sized frames, so CSS media queries apply per device. It reloads as you type, keeps scrolling in sync, and tells you which element breaks the layout on which device. **Alt+click** anything in a preview to jump to its line in the source.

No dev server, browser or extension host for your page. Relative CSS, JS, images and fonts resolve from your workspace.

---

## Features

### 🖼 Multi-device canvas
- 8 presets: iPhone SE, iPhone 15 Pro, Pixel 8, Galaxy Z Fold, iPad Mini, iPad Pro 12.9", Laptop and Desktop HD. Toggle any combination.
- **Custom widths** and one-click **breakpoint testing**: the CSS `@media (min/max-width)` breakpoints found in the page's stylesheets appear as chips. Click one to add frames just below and at the breakpoint.
- Portrait/landscape rotation, **Fit / 50% / 75% / 100%** zoom, and **synchronised scrolling** across devices.

### ⚡ Live reload
- Frames refresh as you type (debounced) and when a linked CSS/JS/image file in the page folder is saved, with cache-busting so changes show immediately.
- Scroll position is kept across reloads.

### 🎯 Alt+click to source
Hold **Alt** to highlight elements in any frame; **Alt+click** selects the exact source line in the editor.

### 🔎 Layout insights (measured in each frame)
| Insight | Why it matters |
|---|---|
| **Horizontal overflow**, naming the deepest elements that cause it | The #1 mobile layout bug |
| **Tap targets smaller than 24×24 px** (WCAG 2.2 Target Size) on phones and tablets | Hard to tap, fails accessibility |
| **Text smaller than 12 px** on phones and tablets | Unreadable without zooming |
| **Oversized images** (natural width > 2.5× rendered width) | Wasted mobile bandwidth |
| Static checks: missing viewport meta, large fixed widths, unscrollable tables, images without `srcset` | Catch problems before rendering |

Each device frame shows a status badge (`OK`, `2 issues`, `overflow +412px`). Click an insight to jump to the element's line.

## Commands
| Command | Keybinding | Description |
|---|---|---|
| `Responsive Preview: Open Responsive Preview` | `Ctrl+Alt+R` | Preview the current HTML file (also in the editor title and Explorer menus) |
| `Responsive Preview: Open Sample Site` | | A dashboard page with a deliberately overflowing table |

## Settings
| Setting | Default | Description |
|---|---|---|
| `responsivePreview.devices` | `["iphone-se","pixel-8","ipad-mini","laptop"]` | Default devices |
| `responsivePreview.scale` | `fit` | Default zoom |
| `responsivePreview.liveReload` | `true` | Reload while typing |
| `responsivePreview.reloadDelay` | `350` | Debounce in ms |

## How it works
The page is rendered in sandboxed `srcdoc` iframes at true device widths, with a `<base href>` that points at your workspace folder. Every element gets a `data-rps-line` attribute for source mapping, and a small probe script reports layout metrics back to the dashboard. Your files are never modified.

**Limitations:** absolute-root URLs (`/css/app.css`) and pages that need a backend (APIs, server-side templates) may not render fully. Use relative paths or a static build output.

<!-- common:start -->
## Installation

**From a release (recommended)**

1. Download `responsive-preview-studio-x.y.z.vsix` from the [Releases](https://github.com/Imudaypamu/responsive-preview-studio/releases) page.
2. In VS Code, open the Extensions view → `⋯` menu → **Install from VSIX…** and pick the file.
   Or from a terminal: `code --install-extension responsive-preview-studio-1.0.0.vsix`

**From source**

```bash
git clone https://github.com/Imudaypamu/responsive-preview-studio.git
cd responsive-preview-studio
code .        # then press F5 to launch an Extension Development Host
```

The extension is written in plain JavaScript with **zero runtime dependencies**. There's no `npm install` and no build step.

## Development

| Task | Command |
|---|---|
| Run unit tests | `node test/run.js` (or `npm test`) |
| Debug the extension | Open the folder in VS Code and press **F5** |
| Build a `.vsix` | `npx @vscode/vsce package` |
| Publish to the Marketplace | `npx @vscode/vsce publish` (requires a publisher + PAT) |

Project layout:

```
extension.js      # activation, commands, providers
lib/              # analysis engine (unit-tested, no VS Code dependency) + webview helper
media/            # dashboard UI: app.js, ui.css and charts.js (self-contained SVG charts, no CDN)
samples/          # example inputs to try the extension instantly
test/             # zero-dependency unit tests
```

## Branching model

| Branch | Purpose |
|---|---|
| `main` | Stable, released code. Every commit is tagged and shippable. |
| `develop` | Integration branch. Feature branches merge here first. |
| `release` | Release staging: version bumps, changelog and final QA before merging into `main`. |

Workflow: `feature/*` → `develop` → `release` → `main` (tagged `vX.Y.Z`).

## License

[MIT](LICENSE) · © 2026 Imudaypamu · Source: [github.com/Imudaypamu/responsive-preview-studio](https://github.com/Imudaypamu/responsive-preview-studio)
<!-- common:end -->
