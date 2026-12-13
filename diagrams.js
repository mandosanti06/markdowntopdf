let engine;
const cache = new Map();
async function render(source) {
  if (cache.has(source)) return cache.get(source);
  engine ??= import("mermaid").then(({ default: mermaid }) => {
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      theme: "neutral",
      htmlLabels: false,
      suppressErrorRendering: true,
    });
    return mermaid;
  });
  const mermaid = await engine;
  const host = document.createElement("div");
  host.style.cssText =
    "position:fixed;left:-10000px;top:0;width:800px;visibility:hidden";
  document.body.append(host);
  try {
    const { svg } = await mermaid.render(
      "diagram" + crypto.randomUUID().replaceAll("-", ""),
      source,
      host,
    );
    // SVG images are inert. Never inject diagram markup into the editor or preview.
    const url = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    if (cache.size >= 12) cache.delete(cache.keys().next().value);
    cache.set(source, url);
    return url;
  } finally {
    host.remove();
  }
}

export async function drawDiagrams(doc, signal) {
  const blocks = doc.querySelectorAll("pre.mermaid");
  if (!blocks.length) return;
  await new Promise((resolve) => setTimeout(resolve, 250));
  for (const block of blocks) {
    if (signal.aborted) return;
    const source = block.textContent;
    try {
      const image = doc.createElement("img");
      image.className = "diagram";
      image.alt = "Mermaid diagram";
      image.src = await render(source);
      if (signal.aborted) return;
      await image.decode();
      block.replaceWith(image);
    } catch {
      block.textContent =
        "Could not render Mermaid. Check the diagram syntax.\n\n" + source;
    }
  }
}
