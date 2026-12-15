# Markdown to PDF

[Open the editor](https://mandosanti06.github.io/markdowntopdf/)

Write Markdown or drop in a .md, .markdown or .txt file. Use Files to switch documents or download a Markdown backup. Choose from six themes and eleven bundled typefaces. Use the palette button to write or import custom CSS, then download the stylesheet to reuse it. The theme, font, page settings and CSS save with each file.

On desktop, switch files in the sidebar or select a heading in Document outline to jump to that section in both panes. Use the sidebar button next to Editor to make more room. Drag the divider to resize the panes, or focus it and use the arrow keys. Double-click it or press Enter to reset. On narrow screens, switch between Editor and Preview and open the outline from the list icon beside Editor.

The + menu inserts examples for tables, fenced code, nested lists, checklists, Mermaid flowcharts and KaTeX math. Use $x^2$ for inline math or $$ on separate lines around a display equation. Click checkboxes in the preview to edit the matching Markdown task. The reading estimate counts each math expression once. Use Ctrl or Command with F to find and replace, O for the file switcher, S to export, and / for shortcuts.

Regular Markdown downloads directly as a PDF. For custom CSS, math or diagrams, the export button opens the print dialog. Choose Save as PDF with background graphics enabled and browser headers and footers disabled. Math support uses the KaTeX subset of LaTeX. Mermaid loads on demand and diagrams are displayed as inert SVG images.

Documents live in IndexedDB on this browser profile. A one-year, path-scoped SameSite cookie holds the active file UUID only. Clearing site data or closing a private browsing session can remove documents. Other sites under the same GitHub Pages origin share the browser storage security boundary. Opening a file refreshes its saved contents. If another tab saves or deletes a file while you are editing an older version, your next save creates a separate recovered copy. Compare the files before deciding which to keep. Reload to see new files from other tabs.

PDF creation runs in the browser. External images and raw HTML are disabled. Insert local PNG or JPEG files with the toolbar. Direct PDF downloads place images in headings and table cells on their own lines. A bundled Noto Emoji font subset preserves ✅ in text and code. The preview is continuous and PDF pagination can change line breaks. Bundled PDF fonts primarily cover Latin text. Some symbols, emoji and other scripts may be missing.

## Development

Use Node 24 and run `npm ci`, then `npm run dev`. To inspect the production build manually, run `npm run build` followed by `npm run preview`.

### Test the production build

The browser tests use Chromium and Python 3 with PyMuPDF to inspect actual PDF downloads. With Node dependencies installed, run these commands from the project root.

```sh
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install --only-binary=:all: -r requirements-test.txt
npx playwright install --only-shell chromium
npm run build
npm test
```

The suite starts and closes a local Vite preview automatically. Set `BROWSER_PATH` for an existing Chromium executable or `SITE` to test a specific running instance. Each test group uses a fresh browser profile. Tests exercise multi-tab saves, task editing, accessibility, PDF contents and the browser print event. Check the final print layout manually in the print dialog.

A push to main runs the build and tests in GitHub Actions. Only a successful run can upload the artifact for the Pages deployment.
