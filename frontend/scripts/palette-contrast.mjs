import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");

const textPairs = [
    ["ink", "bg"],
    ["ink", "surface"],
    ["ink", "surface-2"],
    ["ink", "surface-3"],
    ["ink-soft", "bg"],
    ["ink-soft", "surface"],
    ["ink-soft", "surface-2"],
    ["ink-soft", "surface-3"],
    ["muted", "bg"],
    ["muted", "surface"],
    ["muted", "surface-2"],
    ["subtle", "bg"],
    ["subtle", "surface"],
    ["subtle", "surface-2"],
    ["code-command", "surface"],
    ["code-math", "surface"],
    ["code-comment", "surface"],
    ["warn", "surface"],
    ["danger", "surface"],
    ["danger", "surface-2"],
    ["danger", "danger-soft"],
    ["ok", "surface"],
    ["accent", "bg"],
    ["accent", "surface"],
    ["accent", "surface-2"],
    ["accent", "accent-soft"],
    ["accent-hover", "surface"],
];

function parseBlock(selector) {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = css.match(new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\n\\}`));
    if (!match) return null;
    const tokens = {};
    for (const [, name, value] of match[1].matchAll(/(--[\w-]+):\s*([^;]+);/g)) tokens[name] = value.trim();
    return tokens;
}

function toRgb(hex) {
    const raw = hex.replace("#", "");
    const full = raw.length === 3 ? [...raw].map((char) => char + char).join("") : raw;
    return [0, 2, 4].map((index) => Number.parseInt(full.slice(index, index + 2), 16));
}

function luminance(rgb) {
    const channel = (value) => {
        const scaled = value / 255;
        return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2]);
}

function ratio(first, second) {
    const a = luminance(first);
    const b = luminance(second);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function resolve(value, backdrop) {
    if (value.startsWith("#")) return toRgb(value);
    const parts = value
        .match(/rgba?\(([^)]+)\)/)[1]
        .split(",")
        .map((part) => Number.parseFloat(part));
    const alpha = parts[3] ?? 1;
    return parts.slice(0, 3).map((channel, index) => Math.round(channel * alpha + backdrop[index] * (1 - alpha)));
}

const blocks = [
    ["proofing-light", parseBlock(":root")],
    ["proofing-dark", parseBlock('[data-theme="dark"]')],
];
for (const [, id] of css.matchAll(/:root\[data-palette="([^"]+)"\]/g)) blocks.push([id, parseBlock(`:root[data-palette="${id}"]`)]);

let failed = false;
for (const [name, tokens] of blocks) {
    if (!tokens) continue;
    const surface = resolve(tokens["--surface"], [0, 0, 0]);
    const failures = [];
    for (const [foreground, background] of textPairs) {
        const backdrop = background.endsWith("-soft") ? resolve(tokens[`--${background}`], surface) : resolve(tokens[`--${background}`], [0, 0, 0]);
        const value = ratio(resolve(tokens[`--${foreground}`], backdrop), backdrop);
        if (value < 4.5) failures.push(`${foreground}/${background} ${value.toFixed(2)}`);
    }
    for (const background of ["accent", "accent-hover"]) {
        const backdrop = resolve(tokens[`--${background}`], [0, 0, 0]);
        const value = ratio(resolve(tokens["--accent-on"], backdrop), backdrop);
        if (value < 4.5) failures.push(`accent-on/${background} ${value.toFixed(2)}`);
    }
    const aiBackdrop = resolve(tokens["--ai"], [0, 0, 0]);
    const aiValue = ratio(resolve(tokens["--ai-ink"], aiBackdrop), aiBackdrop);
    if (aiValue < 4.5) failures.push(`ai-ink/ai ${aiValue.toFixed(2)}`);
    const wash = resolve(tokens["--accent-soft"], surface);
    const commentValue = ratio(resolve(tokens["--code-comment"], wash), wash);
    if (commentValue < 4.5) failures.push(`code-comment/accent-soft ${commentValue.toFixed(2)}`);
    if (failures.length) {
        failed = true;
        console.error(`${name}: ${failures.join(", ")}`);
    } else {
        console.log(`${name}: ok`);
    }
}

if (failed) process.exitCode = 1;
