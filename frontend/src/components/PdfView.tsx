import type { PDFDocumentLoadingTask } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { type CSSProperties, type KeyboardEvent, useEffect, useRef, useState } from "react";
import { type HighlightRect, highlightRects, type PdfTextItem } from "../lib/highlight";

const SETTLE_MS = 250;
const PIXEL_RATIO_CAP = 2;

// AI HERE: pages rasterize at fit width and zoom scales them with CSS. Ceiling: past 100% the bitmap is
// interpolated. Upgrade path: re-render the visible pages at the zoomed scale once the gesture settles.
export function PdfView({ data, zoom, onZoom, onReset, highlight }: { data: Uint8Array; zoom: number; onZoom: (dir: number) => void; onReset: () => void; highlight: boolean }) {
    const view = useRef<HTMLDivElement>(null);
    const host = useRef<HTMLDivElement>(null);
    const [width, setWidth] = useState(0);
    const [error, setError] = useState<{ detail: string; attempt: number } | null>(null);
    const [loading, setLoading] = useState(true);
    const [attempt, setAttempt] = useState(0);
    const marks = useRef<HighlightRect[][]>([]);
    const layers = useRef<HTMLDivElement[]>([]);
    const highlightRef = useRef(highlight);
    highlightRef.current = highlight;
    const paintRef = useRef<() => void>(() => undefined);
    const paint = () => {
        layers.current.forEach((layer, index) => {
            if (!layer) return;
            const rects = highlightRef.current ? (marks.current[index] ?? []) : [];
            layer.replaceChildren(
                ...rects.map((rect) => {
                    const mark = document.createElement("span");
                    mark.className = "pdf-mark";
                    mark.dataset.kind = rect.kind;
                    mark.style.left = `${rect.left * 100}%`;
                    mark.style.top = `${rect.top * 100}%`;
                    mark.style.width = `${rect.width * 100}%`;
                    mark.style.height = `${rect.height * 100}%`;
                    return mark;
                }),
            );
        });
    };
    paintRef.current = paint;

    useEffect(() => {
        highlightRef.current = highlight;
        paintRef.current();
    }, [highlight]);

    useEffect(() => {
        const node = host.current;
        if (!node) return;
        let timer = 0;
        const observer = new ResizeObserver((entries) => {
            const next = Math.floor(entries[0].contentRect.width);
            window.clearTimeout(timer);
            timer = window.setTimeout(() => setWidth(next), SETTLE_MS);
        });
        observer.observe(node);
        return () => {
            window.clearTimeout(timer);
            observer.disconnect();
        };
    }, []);

    useEffect(() => {
        const node = view.current;
        if (!node) return;
        const wheel = (event: WheelEvent) => {
            if (!event.ctrlKey && !event.metaKey) return;
            event.preventDefault();
            onZoom(event.deltaY < 0 ? 1 : -1);
        };
        node.addEventListener("wheel", wheel, { passive: false });
        return () => node.removeEventListener("wheel", wheel);
    }, [onZoom]);

    useEffect(() => {
        const node = host.current;
        if (!node || width === 0) return;
        let alive = true;
        let task: PDFDocumentLoadingTask | null = null;
        let observer: IntersectionObserver | null = null;
        setError(null);
        setLoading(true);
        marks.current = [];
        layers.current = [];
        node.replaceChildren();

        const fail = (problem: unknown) => {
            if (!alive) return;
            setError({ detail: problem instanceof Error ? problem.message : "", attempt });
            setLoading(false);
        };

        (async () => {
            const { getDocument, GlobalWorkerOptions } = await import("pdfjs-dist");
            GlobalWorkerOptions.workerSrc = workerUrl;
            task = getDocument({ data: new Uint8Array(data) });
            const doc = await task.promise;
            const ratio = Math.min(PIXEL_RATIO_CAP, window.devicePixelRatio || 1);
            const wraps: HTMLDivElement[] = [];
            const queue: number[] = [];
            let busy = false;

            const draw = async (index: number) => {
                const page = await doc.getPage(index);
                const base = page.getViewport({ scale: 1 });
                const viewport = page.getViewport({ scale: (width * ratio) / base.width });
                const canvas = document.createElement("canvas");
                canvas.className = "pdf-page";
                canvas.setAttribute("aria-hidden", "true");
                canvas.width = Math.floor(viewport.width);
                canvas.height = Math.floor(viewport.height);
                await page.render({ canvas, viewport }).promise;
                if (!alive) return;
                const content = await page.getTextContent();
                const items = content.items.filter((item) => "str" in item) as unknown as PdfTextItem[];
                marks.current[index - 1] = highlightRects(items, content.styles as Record<string, { fontFamily?: string }>, base.transform, base.width, base.height);
                const text = document.createElement("div");
                text.className = "sr-only";
                text.textContent = `Page ${index}. ${items
                    .map((item) => item.str)
                    .join(" ")
                    .replace(/\s+/g, " ")
                    .trim()}`;
                wraps[index - 1]?.prepend(canvas);
                wraps[index - 1]?.append(text);
                page.cleanup();
                paintRef.current();
            };

            const pump = async () => {
                if (busy) return;
                busy = true;
                try {
                    while (queue.length && alive) await draw(queue.shift() as number);
                } finally {
                    busy = false;
                }
            };

            observer = new IntersectionObserver(
                (entries) => {
                    for (const entry of entries) {
                        if (!entry.isIntersecting) continue;
                        observer?.unobserve(entry.target);
                        queue.push(Number((entry.target as HTMLElement).dataset.page));
                    }
                    void pump().catch(fail);
                },
                { root: view.current, rootMargin: "50% 0px" },
            );

            for (let index = 1; index <= doc.numPages; index += 1) {
                if (!alive) break;
                const page = await doc.getPage(index);
                const base = page.getViewport({ scale: 1 });
                const layer = document.createElement("div");
                layer.className = "pdf-mark-layer";
                const wrap = document.createElement("div");
                wrap.className = "pdf-page-wrap";
                wrap.dataset.page = String(index);
                wrap.style.aspectRatio = `${base.width} / ${base.height}`;
                wrap.append(layer);
                node.append(wrap);
                wraps[index - 1] = wrap;
                layers.current[index - 1] = layer;
                observer.observe(wrap);
            }
            if (alive) setLoading(false);
        })().catch(fail);

        return () => {
            alive = false;
            observer?.disconnect();
            marks.current = [];
            layers.current = [];
            node.replaceChildren();
            void task?.destroy();
        };
    }, [data, width, attempt]);

    function keys(event: KeyboardEvent<HTMLDivElement>) {
        if (!event.ctrlKey && !event.metaKey) return;
        if (event.key === "0") {
            event.preventDefault();
            onReset();
            return;
        }
        const dir = event.key === "+" || event.key === "=" ? 1 : event.key === "-" ? -1 : 0;
        if (dir === 0) return;
        event.preventDefault();
        onZoom(dir);
    }

    return (
        // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrollable region has to take focus before its keyboard zoom shortcuts can fire
        <section className="pdf-view" ref={view} aria-label="PDF preview" aria-busy={loading} tabIndex={0} onKeyDown={keys}>
            {loading && (
                <p className="state" role="status">
                    <span className="state-dot busy" aria-hidden="true" />
                    Rendering PDF…
                </p>
            )}
            {error && error.attempt === attempt && (
                <p className="alert pad" role="alert">
                    That PDF could not be rendered. Open it in a new tab or reload the page.
                    {error.detail && ` ${error.detail}`}{" "}
                    <button type="button" className="btn link" onClick={() => setAttempt((count) => count + 1)}>
                        Retry
                    </button>
                </p>
            )}
            <div className="pdf-pages" ref={host} style={{ "--page-width": `${(width * zoom) / 100}px` } as CSSProperties} />
        </section>
    );
}
