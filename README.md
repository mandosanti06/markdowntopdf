# Markdown to PDF

[Open the editor](https://mandosanti06.github.io/markdowntopdf/)

Write Markdown or drop in a .md, .markdown or .txt file. Use Files to switch documents or download a Markdown backup. Choose Inter, Serif or Mono, set paper size and margins, then download a PDF.

Documents live in IndexedDB on this browser profile. A one-year, path-scoped SameSite cookie holds the active file UUID only. Clearing site data or closing a private browsing session can remove documents. Other sites under the same GitHub Pages origin share the browser storage security boundary. Avoid editing the same file simultaneously in multiple tabs.

PDF creation runs in the browser. External images and raw HTML are disabled. Insert local PNG or JPEG files with the toolbar. The preview is continuous and PDF pagination can change line breaks. Bundled PDF fonts primarily cover Latin text. Some symbols, emoji and other scripts may be missing.

## Development

Use Node 24 and npm ci, then npm run dev. For production testing, run npm run build and npm run preview. In another terminal, run npx playwright install chromium and npm test. Set BROWSER_PATH for an existing Chromium executable or SITE to test a deployed URL.

Pushing to main builds and deploys dist through GitHub Actions.
