import type { VimMode } from "./vim";

export const VIM_KEYMAP_STORAGE_KEY = "sesume.vim.keymap";
export const VIM_KEYMAP_VERSION = 1;

export type VimKeymapMode = "normal" | "visual";
export type VimActionKind = "motion" | "insert" | "operator" | "edit" | "visual" | "page";

export const VIM_ACTION_IDS = [
    "motion.left",
    "motion.down",
    "motion.up",
    "motion.right",
    "motion.wordNext",
    "motion.wordPrev",
    "motion.wordEnd",
    "motion.lineStart",
    "motion.lineEnd",
    "motion.firstLine",
    "motion.lastLine",
    "motion.bigWordNext",
    "motion.bigWordPrev",
    "motion.bigWordEnd",
    "motion.firstNonBlank",
    "motion.spaceRight",
    "insert.before",
    "insert.after",
    "insert.lineStart",
    "insert.lineEnd",
    "insert.lineBelow",
    "insert.lineAbove",
    "edit.deleteChar",
    "edit.deleteCharBack",
    "edit.deleteLine",
    "edit.yankLine",
    "edit.deleteToEnd",
    "edit.changeToEnd",
    "edit.changeLine",
    "edit.yankLineUpper",
    "edit.pasteAfter",
    "edit.pasteBefore",
    "edit.joinLines",
    "edit.toggleCase",
    "edit.replace",
    "edit.undo",
    "edit.redo",
    "operator.delete",
    "operator.change",
    "operator.yank",
    "operator.g",
    "visual.char",
    "visual.line",
    "visual.swapEnds",
    "visual.delete",
    "visual.change",
    "visual.yank",
    "page.halfDown",
    "page.halfUp",
    "page.fullDown",
    "page.fullUp",
] as const;

export type VimActionId = (typeof VIM_ACTION_IDS)[number];

export interface VimActionDef {
    id: VimActionId;
    group: string;
    label: string;
    binding: string;
    modes: readonly VimKeymapMode[];
    kind: VimActionKind;
}

export type VimKeymap = Record<VimActionId, string>;

const BOTH: readonly VimKeymapMode[] = ["normal", "visual"];
const NORMAL: readonly VimKeymapMode[] = ["normal"];
const VISUAL: readonly VimKeymapMode[] = ["visual"];

export const VIM_ACTIONS: VimActionDef[] = [
    { id: "motion.left", group: "Motions", label: "Move left", binding: "h", modes: BOTH, kind: "motion" },
    { id: "motion.down", group: "Motions", label: "Move down", binding: "j", modes: BOTH, kind: "motion" },
    { id: "motion.up", group: "Motions", label: "Move up", binding: "k", modes: BOTH, kind: "motion" },
    { id: "motion.right", group: "Motions", label: "Move right", binding: "l", modes: BOTH, kind: "motion" },
    { id: "motion.wordNext", group: "Motions", label: "Next word", binding: "w", modes: BOTH, kind: "motion" },
    { id: "motion.wordPrev", group: "Motions", label: "Previous word", binding: "b", modes: BOTH, kind: "motion" },
    { id: "motion.wordEnd", group: "Motions", label: "End of word", binding: "e", modes: BOTH, kind: "motion" },
    { id: "motion.lineStart", group: "Motions", label: "Start of line", binding: "0", modes: BOTH, kind: "motion" },
    { id: "motion.lineEnd", group: "Motions", label: "End of line", binding: "$", modes: BOTH, kind: "motion" },
    { id: "motion.firstLine", group: "Motions", label: "First line", binding: "gg", modes: BOTH, kind: "motion" },
    { id: "motion.lastLine", group: "Motions", label: "Last line", binding: "G", modes: BOTH, kind: "motion" },
    { id: "motion.bigWordNext", group: "Motions", label: "Next WORD", binding: "W", modes: BOTH, kind: "motion" },
    { id: "motion.bigWordPrev", group: "Motions", label: "Previous WORD", binding: "B", modes: BOTH, kind: "motion" },
    { id: "motion.bigWordEnd", group: "Motions", label: "End of WORD", binding: "E", modes: BOTH, kind: "motion" },
    { id: "motion.firstNonBlank", group: "Motions", label: "First non-blank", binding: "^", modes: BOTH, kind: "motion" },
    { id: "motion.spaceRight", group: "Motions", label: "Move right (space)", binding: "Space", modes: BOTH, kind: "motion" },
    { id: "insert.before", group: "Insert", label: "Insert before cursor", binding: "i", modes: NORMAL, kind: "insert" },
    { id: "insert.after", group: "Insert", label: "Insert after cursor", binding: "a", modes: NORMAL, kind: "insert" },
    { id: "insert.lineStart", group: "Insert", label: "Insert at line start", binding: "I", modes: NORMAL, kind: "insert" },
    { id: "insert.lineEnd", group: "Insert", label: "Insert at line end", binding: "A", modes: NORMAL, kind: "insert" },
    { id: "insert.lineBelow", group: "Insert", label: "Open line below", binding: "o", modes: NORMAL, kind: "insert" },
    { id: "insert.lineAbove", group: "Insert", label: "Open line above", binding: "O", modes: NORMAL, kind: "insert" },
    { id: "edit.deleteChar", group: "Editing", label: "Delete character", binding: "x", modes: BOTH, kind: "edit" },
    { id: "edit.deleteCharBack", group: "Editing", label: "Delete previous character", binding: "X", modes: NORMAL, kind: "edit" },
    { id: "edit.deleteLine", group: "Editing", label: "Delete line", binding: "dd", modes: NORMAL, kind: "edit" },
    { id: "edit.yankLine", group: "Editing", label: "Yank line", binding: "yy", modes: NORMAL, kind: "edit" },
    { id: "edit.deleteToEnd", group: "Editing", label: "Delete to line end", binding: "D", modes: NORMAL, kind: "edit" },
    { id: "edit.changeToEnd", group: "Editing", label: "Change to line end", binding: "C", modes: NORMAL, kind: "edit" },
    { id: "edit.changeLine", group: "Editing", label: "Change line", binding: "S", modes: NORMAL, kind: "edit" },
    { id: "edit.yankLineUpper", group: "Editing", label: "Yank line (Y)", binding: "Y", modes: NORMAL, kind: "edit" },
    { id: "edit.pasteAfter", group: "Editing", label: "Paste after", binding: "p", modes: NORMAL, kind: "edit" },
    { id: "edit.pasteBefore", group: "Editing", label: "Paste before", binding: "P", modes: NORMAL, kind: "edit" },
    { id: "edit.joinLines", group: "Editing", label: "Join lines", binding: "J", modes: NORMAL, kind: "edit" },
    { id: "edit.toggleCase", group: "Editing", label: "Toggle case", binding: "~", modes: NORMAL, kind: "edit" },
    { id: "edit.replace", group: "Editing", label: "Replace character", binding: "r", modes: NORMAL, kind: "edit" },
    { id: "edit.undo", group: "Editing", label: "Undo", binding: "u", modes: NORMAL, kind: "edit" },
    { id: "edit.redo", group: "Editing", label: "Redo", binding: "Ctrl+r", modes: NORMAL, kind: "edit" },
    { id: "operator.delete", group: "Operators", label: "Delete operator", binding: "d", modes: NORMAL, kind: "operator" },
    { id: "operator.change", group: "Operators", label: "Change operator", binding: "c", modes: NORMAL, kind: "operator" },
    { id: "operator.yank", group: "Operators", label: "Yank operator", binding: "y", modes: NORMAL, kind: "operator" },
    { id: "operator.g", group: "Operators", label: "Prefix g", binding: "g", modes: BOTH, kind: "operator" },
    { id: "visual.char", group: "Visual", label: "Visual character mode", binding: "v", modes: BOTH, kind: "visual" },
    { id: "visual.line", group: "Visual", label: "Visual line mode", binding: "V", modes: BOTH, kind: "visual" },
    { id: "visual.swapEnds", group: "Visual", label: "Swap selection ends", binding: "o", modes: VISUAL, kind: "visual" },
    { id: "visual.delete", group: "Visual", label: "Delete selection", binding: "d", modes: VISUAL, kind: "visual" },
    { id: "visual.change", group: "Visual", label: "Change selection", binding: "c", modes: VISUAL, kind: "visual" },
    { id: "visual.yank", group: "Visual", label: "Yank selection", binding: "y", modes: VISUAL, kind: "visual" },
    { id: "page.halfDown", group: "Pages", label: "Half page down", binding: "Ctrl+d", modes: BOTH, kind: "page" },
    { id: "page.halfUp", group: "Pages", label: "Half page up", binding: "Ctrl+u", modes: BOTH, kind: "page" },
    { id: "page.fullDown", group: "Pages", label: "Page down", binding: "Ctrl+f", modes: BOTH, kind: "page" },
    { id: "page.fullUp", group: "Pages", label: "Page up", binding: "Ctrl+b", modes: BOTH, kind: "page" },
];

const ACTION_BY_ID = new Map(VIM_ACTIONS.map((def) => [def.id, def]));

export const DEFAULT_VIM_KEYMAP: VimKeymap = Object.fromEntries(VIM_ACTIONS.map((def) => [def.id, def.binding])) as VimKeymap;

const SPACE_TOKEN = "Space";

function normalizeToken(part: string): string | null {
    if (part === " ") return SPACE_TOKEN;
    if (part === SPACE_TOKEN) return SPACE_TOKEN;
    if (/^ctrl\+/i.test(part)) {
        const rest = part.slice(5);
        if (rest.length !== 1 || /\s/.test(rest)) return null;
        return `Ctrl+${rest.toLowerCase()}`;
    }
    if (part.length === 1 && !/\s/.test(part)) return part;
    return null;
}

export function parseBinding(binding: string): string[] {
    const trimmed = binding.trim();
    if (!trimmed) return [];
    const parts = trimmed.split(/\s+/);
    const tokens: string[] = [];
    for (const part of parts) {
        const direct = normalizeToken(part);
        if (direct) {
            tokens.push(direct);
            continue;
        }
        if (/^ctrl\+/i.test(part) || part === SPACE_TOKEN) return [];
        if (part.length === 2) {
            for (const ch of part) {
                const token = normalizeToken(ch);
                if (!token) return [];
                tokens.push(token);
            }
            continue;
        }
        return [];
    }
    return tokens;
}

export function formatBinding(tokens: string[]): string {
    if (!tokens.length) return "";
    if (tokens.length === 1) return tokens[0];
    if (tokens.every((token) => token.length === 1)) return tokens.join("");
    return tokens.join(" ");
}

export function isValidBinding(binding: string): boolean {
    return parseBinding(binding).length > 0;
}

export function vimKeyToken(key: string): string | null {
    if (key === " " || key === SPACE_TOKEN) return SPACE_TOKEN;
    if (key.length === 1) return key;
    if (/^ctrl\+/i.test(key)) return normalizeToken(key);
    return null;
}

export function vimEventToken(key: string, ctrl = false): string | null {
    if (ctrl) {
        if (key.length !== 1 || /\s/.test(key)) return null;
        return normalizeToken(`Ctrl+${key}`);
    }
    if (key === " " || key === SPACE_TOKEN) return SPACE_TOKEN;
    if (key.length === 1) return key;
    return null;
}

export function keymapMode(mode: VimMode): VimKeymapMode {
    return mode === "normal" || mode === "insert" ? "normal" : "visual";
}

export function bindingTokens(keymap: VimKeymap, actionId: VimActionId): string[] {
    return parseBinding(keymap[actionId] ?? ACTION_BY_ID.get(actionId)?.binding ?? "");
}

export function actionForKeymapToken(keymap: VimKeymap, token: string, mode: VimKeymapMode): VimActionId | null {
    for (const def of VIM_ACTIONS) {
        if (!def.modes.includes(mode)) continue;
        const tokens = bindingTokens(keymap, def.id);
        if (tokens.length === 1 && tokens[0] === token) return def.id;
    }
    return null;
}

function sharesMode(a: VimActionDef, b: VimActionDef): boolean {
    return a.modes.some((mode) => b.modes.includes(mode));
}

function bindingsConflict(a: VimActionDef, at: string[], b: VimActionDef, bt: string[]): boolean {
    if (!at.length || !bt.length) return false;
    const shared = Math.min(at.length, bt.length);
    for (let i = 0; i < shared; i++) if (at[i] !== bt[i]) return false;
    if (at.length === bt.length) return true;
    const shortDef = at.length < bt.length ? a : b;
    const shortTokens = at.length < bt.length ? at : bt;
    const longTokens = at.length < bt.length ? bt : at;
    const repeated = longTokens.length === 2 && longTokens[0] === shortTokens[0] && longTokens[1] === shortTokens[0];
    return !(shortTokens.length === 1 && repeated && shortDef.kind === "operator");
}

export function keymapConflicts(keymap: VimKeymap): Partial<Record<VimActionId, VimActionId>> {
    const conflicts: Partial<Record<VimActionId, VimActionId>> = {};
    const entries = VIM_ACTIONS.map((def) => ({ def, tokens: bindingTokens(keymap, def.id) }));
    for (let i = 0; i < entries.length; i++) {
        for (let j = i + 1; j < entries.length; j++) {
            const a = entries[i];
            const b = entries[j];
            if (!sharesMode(a.def, b.def)) continue;
            if (!bindingsConflict(a.def, a.tokens, b.def, b.tokens)) continue;
            conflicts[a.def.id] ??= b.def.id;
            conflicts[b.def.id] ??= a.def.id;
        }
    }
    return conflicts;
}

export function findKeymapConflict(keymap: VimKeymap, actionId: VimActionId, binding: string): VimActionId | null {
    const def = ACTION_BY_ID.get(actionId);
    const tokens = parseBinding(binding);
    if (!def || !tokens.length) return null;
    for (const other of VIM_ACTIONS) {
        if (other.id === actionId) continue;
        if (!sharesMode(def, other)) continue;
        if (bindingsConflict(def, tokens, other, bindingTokens(keymap, other.id))) return other.id;
    }
    return null;
}

export function loadVimKeymap(): VimKeymap {
    try {
        const raw = localStorage.getItem(VIM_KEYMAP_STORAGE_KEY);
        if (!raw) return { ...DEFAULT_VIM_KEYMAP };
        const parsed = JSON.parse(raw) as { version?: unknown; bindings?: unknown };
        if (parsed.version !== VIM_KEYMAP_VERSION || typeof parsed.bindings !== "object" || parsed.bindings === null) return { ...DEFAULT_VIM_KEYMAP };
        const stored = parsed.bindings as Record<string, unknown>;
        const next: VimKeymap = { ...DEFAULT_VIM_KEYMAP };
        for (const def of VIM_ACTIONS) {
            const value = stored[def.id];
            if (typeof value !== "string") continue;
            const tokens = parseBinding(value);
            if (tokens.length) next[def.id] = formatBinding(tokens);
        }
        if (Object.keys(keymapConflicts(next)).length > 0) return { ...DEFAULT_VIM_KEYMAP };
        return next;
    } catch {
        return { ...DEFAULT_VIM_KEYMAP };
    }
}

export function saveVimKeymap(keymap: VimKeymap): void {
    try {
        localStorage.setItem(VIM_KEYMAP_STORAGE_KEY, JSON.stringify({ version: VIM_KEYMAP_VERSION, bindings: keymap }));
    } catch {
        return;
    }
}

export function resetVimKeymap(): VimKeymap {
    try {
        localStorage.removeItem(VIM_KEYMAP_STORAGE_KEY);
    } catch {
        return { ...DEFAULT_VIM_KEYMAP };
    }
    return { ...DEFAULT_VIM_KEYMAP };
}

if (import.meta.env.DEV) {
    const ids = new Set(VIM_ACTIONS.map((def) => def.id));
    const complete = VIM_ACTIONS.every((def) => parseBinding(DEFAULT_VIM_KEYMAP[def.id]).length > 0);
    const unique = ids.size === VIM_ACTIONS.length && ids.size === VIM_ACTION_IDS.length;
    const conflictFree = Object.keys(keymapConflicts(DEFAULT_VIM_KEYMAP)).length === 0;
    const ctrl = parseBinding("Ctrl+d").length === 1 && formatBinding(parseBinding("Ctrl+d")) === "Ctrl+d";
    const sequence = formatBinding(parseBinding("gg")) === "gg";
    if (!complete || !unique || !conflictFree || !ctrl || !sequence) console.error("vim keymap: self-check failed");
}
