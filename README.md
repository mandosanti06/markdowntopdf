# Markdown to PDF

[Open the editor](https://mandosanti06.github.io/markdowntopdf/)

Write Markdown or drop in a .md, .markdown or .txt file. Use Files to switch documents or download a Markdown backup. Choose from six themes and eleven bundled typefaces. Use the palette button to write or import custom CSS, then download the stylesheet to reuse it. The theme, font, page settings and CSS save with each file.

The + menu inserts examples for tables, fenced code, nested lists, checklists, Mermaid flowcharts and KaTeX math. Use $x^2$ for inline math or $$ on separate lines around a display equation. Click checkboxes in the preview to edit the matching Markdown task. Use Ctrl or Command with F to find and replace, O for the file switcher, S to export, and / for shortcuts.

Regular Markdown downloads directly as a PDF. For custom CSS, math or diagrams, the export button opens the print dialog. Choose Save as PDF with background graphics enabled and browser headers and footers disabled. Math support uses the KaTeX subset of LaTeX. Mermaid loads on demand and diagrams are displayed as inert SVG images.

Documents live in IndexedDB on this browser profile. A one-year, path-scoped SameSite cookie holds the active file UUID only. Clearing site data or closing a private browsing session can remove documents. Other sites under the same GitHub Pages origin share the browser storage security boundary. Avoid editing the same file simultaneously in multiple tabs.

PDF creation runs in the browser. External images and raw HTML are disabled. Insert local PNG or JPEG files with the toolbar. The preview is continuous and PDF pagination can change line breaks. Bundled PDF fonts primarily cover Latin text. Some symbols, emoji and other scripts may be missing.

## Development

Use Node 24 and npm ci, then npm run dev. For production testing, run npm run build and npm run preview. In another terminal, run npx playwright install chromium and npm test. Set BROWSER_PATH for an existing Chromium executable or SITE to test a deployed URL.

Pushing to main builds and deploys dist through GitHub Actions.
