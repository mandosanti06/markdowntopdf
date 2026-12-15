import React, {
  useState,
  useRef,
  useLayoutEffect,
  forwardRef,
  useImperativeHandle,
} from "react";
import { documentCSS } from "./themes";
import { fontNames, fontFiles } from "./fonts";
import mathStyles from "katex/dist/katex.min.css?inline";
import { drawDiagrams } from "./diagrams";
const fonts = Object.entries(fontFiles)
  .flatMap(([key, urls]) =>
    urls.map(
      (url, i) =>
        `@font-face{font-family:"${fontNames[key]}";src:url("${new URL(url, location.href).href}");font-weight:${i % 2 ? 700 : 400};font-style:${i > 1 ? "italic" : "normal"}}`,
    ),
  )
  .join("");
// Static frame markup. User CSS is assigned as text, never parsed as HTML.
const skeleton = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src 'self' data:; img-src data:; base-uri 'none'; form-action 'none'"><style>${fonts}${mathStyles}
html{print-color-adjust:exact;-webkit-print-color-adjust:exact}
@media screen{html{overflow:hidden}}</style><style id="theme"></style><style id="custom"></style></head><body><article></article></body></html>`;

export default forwardRef(function Paper(
  { html, settings, zoom, name, onTask },
  ref,
) {
  const rendering = useRef(),
    task = useRef();
  task.current = onTask;
  const frame = useRef(),
    box = useRef();
  const [doc, ready] = useState(null);
  const [height, measure] = useState(0);
  const [space, resize] = useState(0);
  const letter = settings.paper === "Letter";
  const width = letter ? 816 : 794;
  const factor =
    ((Math.min(width, space * (space < 500 ? 0.94 : 0.9)) / width) * zoom) /
    100;
  const pageHeight = Math.max(letter ? 1056 : 1123, height);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      resize(entry.contentRect.width),
    );
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    if (!doc) return;
    const observer = new ResizeObserver(() =>
      measure(Math.ceil(doc.body.getBoundingClientRect().height)),
    );
    observer.observe(doc.body);
    const stop = (e) => {
      if (e.target.closest("a")) e.preventDefault();
    };
    const changed = (e) => {
      if (e.target.matches(".task-list-checkbox"))
        task.current(e.target.dataset.line);
    };
    doc.addEventListener("change", changed);
    doc.addEventListener("click", stop);
    return () => {
      observer.disconnect();
      doc.removeEventListener("click", stop);
      doc.removeEventListener("change", changed);
    };
  }, [doc]);
  useLayoutEffect(() => {
    if (!doc) return;
    doc.querySelector("article").innerHTML = html;
    const controller = new AbortController();
    rendering.current = drawDiagrams(doc, controller.signal);
    return () => controller.abort();
  }, [doc, html]);
  useLayoutEffect(() => {
    if (!doc) return;
    doc.title = name;
    doc.querySelector("#theme").textContent = documentCSS(settings);
    doc.querySelector("#custom").textContent = settings.css;
  }, [doc, settings, name]);
  useImperativeHandle(
    ref,
    () => ({
      showHeading(index, viewport) {
        const heading = doc?.querySelectorAll("article :is(h1,h2,h3,h4,h5,h6)")[
          index
        ];
        if (!heading || !viewport?.clientHeight) return;
        // The iframe scales the page, while the outer viewport owns scrolling.
        const top = heading.getBoundingClientRect().top * factor;
        viewport.scrollTop = index === 0 ? 0 : top;
      },
      async print() {
        if (!doc) throw Error("Preview unavailable");
        await rendering.current;
        await doc.fonts.ready;
        await Promise.all(
          [...doc.images].map((img) => img.decode().catch(() => {})),
        );
        frame.current.contentWindow.print();
      },
    }),
    [doc, factor],
  );
  return (
    <div className="paperBox" ref={box}>
      <div
        className="sheet"
        style={{ width: width * factor, height: pageHeight * factor }}
      >
        <iframe
          ref={frame}
          title="Document preview"
          sandbox="allow-same-origin allow-modals"
          srcDoc={skeleton}
          onLoad={() => ready(frame.current.contentDocument)}
          style={{
            width,
            height: pageHeight,
            transform: "scale(" + factor + ")",
          }}
        />
      </div>
    </div>
  );
});
