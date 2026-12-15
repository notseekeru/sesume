export type ThemePref = "system" | "light" | "dark";
export type PaletteId = "vscode-dark-modern" | "proofing" | "tokyo-night" | "catppuccin-mocha" | "rose-pine-moon" | "nord" | "one-dark" | "gruvbox-dark" | "solarized-light" | "github-dark" | "macos-dark" | "github-light";
export type PaletteSwatches = [string, string, string] | [string, string, string, string];

export interface Palette {
    id: PaletteId;
    label: string;
    mode: "light" | "dark";
    swatches: PaletteSwatches;
    canvas: string;
}

export const THEME_LABEL: Record<ThemePref, string> = { system: "Auto", light: "Light", dark: "Dark" };

export const DEFAULT_PALETTE: PaletteId = "proofing";
export const INITIAL_PALETTE: PaletteId = "vscode-dark-modern";

export const PALETTES: Palette[] = [
    { id: "vscode-dark-modern", label: "VS Code Dark Modern", mode: "dark", swatches: ["#1f1f1f", "#0078d4", "#89d185"], canvas: "#181818" },
    { id: "proofing", label: "Proofing Room", mode: "light", swatches: ["#f2f5f3", "#dce5df", "#0d1511", "#2854ff"], canvas: "#f2f5f3" },
    { id: "tokyo-night", label: "Tokyo Night", mode: "dark", swatches: ["#16161e", "#24283b", "#c0caf5", "#7aa2f7"], canvas: "#16161e" },
    { id: "catppuccin-mocha", label: "Catppuccin Mocha", mode: "dark", swatches: ["#181825", "#313244", "#cdd6f4", "#89b4fa"], canvas: "#181825" },
    { id: "rose-pine-moon", label: "Rosé Pine Moon", mode: "dark", swatches: ["#191724", "#2a273f", "#e0def4", "#c4a7e7"], canvas: "#191724" },
    { id: "nord", label: "Nord", mode: "dark", swatches: ["#2e3440", "#3b4252", "#eceff4", "#88c0d0"], canvas: "#2e3440" },
    { id: "one-dark", label: "One Dark", mode: "dark", swatches: ["#21252b", "#2f343f", "#abb2bf", "#61afef"], canvas: "#21252b" },
    { id: "gruvbox-dark", label: "Gruvbox Dark", mode: "dark", swatches: ["#1d2021", "#32302f", "#ebdbb2", "#fe8019"], canvas: "#1d2021" },
    { id: "solarized-light", label: "Solarized Light", mode: "light", swatches: ["#fdf6e3", "#eee8d5", "#073642", "#1a669f"], canvas: "#fdf6e3" },
    { id: "github-dark", label: "GitHub Dark", mode: "dark", swatches: ["#0d1117", "#2f81f7", "#3fb950"], canvas: "#0d1117" },
    { id: "macos-dark", label: "macOS Dark", mode: "dark", swatches: ["#1e1e1e", "#0a84ff", "#30d158"], canvas: "#1e1e1e" },
    { id: "github-light", label: "GitHub Light", mode: "light", swatches: ["#f6f8fa", "#f0f3f6", "#1f2328", "#0969da"], canvas: "#f6f8fa" },
];

const KEY = "sesume.theme";
const PALETTE_KEY = "sesume.palette";
const ORDER: ThemePref[] = ["system", "light", "dark"];
const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
const paletteIds = new Set<string>(PALETTES.map((palette) => palette.id));

export function paletteById(id: PaletteId): Palette {
    return PALETTES.find((palette) => palette.id === id) ?? PALETTES[0];
}

export function loadTheme(): ThemePref {
    try {
        const raw = localStorage.getItem(KEY);
        return raw === "light" || raw === "dark" || raw === "system" ? raw : "dark";
    } catch {
        return "dark";
    }
}

function fallbackPalette(pref: ThemePref): PaletteId {
    if (pref === "dark") return INITIAL_PALETTE;
    if (pref === "light") return DEFAULT_PALETTE;
    return darkQuery.matches ? INITIAL_PALETTE : DEFAULT_PALETTE;
}

export function loadPalette(pref: ThemePref = loadTheme()): PaletteId {
    try {
        const raw = localStorage.getItem(PALETTE_KEY);
        return raw && paletteIds.has(raw) ? (raw as PaletteId) : fallbackPalette(pref);
    } catch {
        return fallbackPalette(pref);
    }
}

function resolved(pref: ThemePref): "light" | "dark" {
    return pref === "system" ? (darkQuery.matches ? "dark" : "light") : pref;
}

function canvasFor(palette: Palette, theme: "light" | "dark"): string {
    return palette.id === DEFAULT_PALETTE ? (theme === "dark" ? "#070B09" : "#F2F5F3") : palette.canvas;
}

export function applyTheme(pref: ThemePref, palette: PaletteId = DEFAULT_PALETTE): void {
    const theme = resolved(pref);
    const info = paletteById(palette);
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.palette = info.id;
    document.documentElement.style.colorScheme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", canvasFor(info, theme));
}

export function saveTheme(pref: ThemePref, palette: PaletteId = DEFAULT_PALETTE): void {
    applyTheme(pref, palette);
    try {
        localStorage.setItem(KEY, pref);
    } catch {
        return;
    }
}

export function savePalette(palette: PaletteId): void {
    try {
        localStorage.setItem(PALETTE_KEY, paletteById(palette).id);
    } catch {
        return;
    }
}

export function nextTheme(pref: ThemePref): ThemePref {
    return ORDER[(ORDER.indexOf(pref) + 1) % ORDER.length];
}

export function watchSystem(pref: ThemePref, palette: PaletteId = DEFAULT_PALETTE): () => void {
    const sync = () => {
        if (pref === "system" && palette === DEFAULT_PALETTE) applyTheme("system", palette);
    };
    darkQuery.addEventListener("change", sync);
    return () => darkQuery.removeEventListener("change", sync);
}

if (
    import.meta.env.DEV &&
    (nextTheme("system") !== "light" ||
        nextTheme("light") !== "dark" ||
        nextTheme("dark") !== "system" ||
        new Set(PALETTES.map((palette) => palette.id)).size !== PALETTES.length ||
        !PALETTES.some((palette) => palette.id === DEFAULT_PALETTE) ||
        !PALETTES.some((palette) => palette.id === INITIAL_PALETTE) ||
        PALETTES[0].id !== INITIAL_PALETTE ||
        PALETTES.some((palette) => !palette.canvas || (palette.mode !== "light" && palette.mode !== "dark") || (palette.swatches.length !== 3 && palette.swatches.length !== 4) || palette.swatches.some((swatch) => !swatch)))
)
    console.error("theme: self-check failed");
