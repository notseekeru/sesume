const LINK_ID = "favicon";
const FAVICON = { tile: "#ffffff", mark: "#000000", dot: "#000000" };

function faviconHref({ tile, mark, dot }: typeof FAVICON): string {
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='8' fill='${tile}'/><rect x='8' y='8.5' width='4.6' height='15' rx='2.3' fill='${dot}'/><path d='M17.2 11.5H24M17.2 16H22.5M17.2 20.5H24' fill='none' stroke='${mark}' stroke-width='2.8' stroke-linecap='round'/></svg>`;
    return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export function applyFavicon(): void {
    const link = document.getElementById(LINK_ID);
    if (!(link instanceof HTMLLinkElement)) return;
    const href = faviconHref(FAVICON);
    if (link.getAttribute("href") !== href) link.setAttribute("href", href);
}

if (import.meta.env.DEV) {
    const href = faviconHref(FAVICON);
    if (!href.startsWith("data:image/svg+xml,") || !href.includes("%23ffffff") || !href.includes("%23000000") || /%23(?!000000|ffffff)[0-9a-f]{6}/i.test(href)) console.error("favicon: self-check failed");
}
