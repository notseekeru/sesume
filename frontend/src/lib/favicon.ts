const LINK_ID = "favicon";
const FALLBACK = { tile: "#0078d4", mark: "#ffffff", dot: "#89d185" };

export interface FaviconColors {
    tile: string;
    mark: string;
    dot: string;
}

export function faviconHref({ tile, mark, dot }: FaviconColors): string {
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='8' fill='${tile}'/><rect x='8' y='8.5' width='4.6' height='15' rx='2.3' fill='${dot}'/><path d='M17.2 11.5H24M17.2 16H22.5M17.2 20.5H24' fill='none' stroke='${mark}' stroke-width='2.8' stroke-linecap='round'/></svg>`;
    return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function readColors(): FaviconColors {
    const styles = getComputedStyle(document.documentElement);
    return {
        tile: styles.getPropertyValue("--logo-tile").trim() || FALLBACK.tile,
        mark: styles.getPropertyValue("--logo-mark").trim() || FALLBACK.mark,
        dot: styles.getPropertyValue("--logo-dot").trim() || FALLBACK.dot,
    };
}

export function applyFavicon(): void {
    const link = document.getElementById(LINK_ID);
    if (!(link instanceof HTMLLinkElement)) return;
    const href = faviconHref(readColors());
    if (link.getAttribute("href") !== href) link.setAttribute("href", href);
}

export function watchFavicon(): () => void {
    applyFavicon();
    const observer = new MutationObserver(applyFavicon);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-palette"] });
    return () => observer.disconnect();
}

if (import.meta.env.DEV) {
    const base = faviconHref(FALLBACK);
    const next = faviconHref({ tile: "#2f81f7", mark: "#ffffff", dot: "#3fb950" });
    if (!base.startsWith("data:image/svg+xml,") || !base.includes("%230078d4") || base === next) console.error("favicon: self-check failed");
}
