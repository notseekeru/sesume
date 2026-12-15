import { bindingTokens, DEFAULT_VIM_KEYMAP, VIM_ACTIONS, type VimActionDef, type VimActionId, type VimKeymap, type VimKeymapMode, vimKeyToken } from "./vimKeymap";

export type VimMode = "normal" | "insert" | "visual" | "visual-line";

export type VimOperator = "" | "d" | "c" | "y";

export interface VimRegister {
    text: string;
    linewise: boolean;
}

export interface VimSession {
    mode: VimMode;
    cursor: number;
    anchor: number;
    count: string;
    operator: VimOperator;
    prefix: string;
    replace: boolean;
    register: VimRegister;
}

export interface VimResult {
    handled: boolean;
    session: VimSession;
    text: string;
    undo?: "undo" | "redo";
}

interface Target {
    linewise: boolean;
    from: number;
    to: number;
    startLine: number;
    endLine: number;
}

interface Motion extends Target {
    cursor: number;
}

export const VIM_KEY = "sesume.vim";

export const VIM_LABEL: Record<VimMode, string> = {
    normal: "VIM NORMAL",
    insert: "VIM INSERT",
    visual: "VIM VISUAL",
    "visual-line": "VIM V-LINE",
};

export const VIM_MODE_TEXT: Record<VimMode, string> = {
    normal: "NORMAL",
    insert: "INSERT",
    visual: "VISUAL",
    "visual-line": "V-LINE",
};

export type VimPageKey = "d" | "u" | "f" | "b";

export function vimSession(mode: VimMode = "normal"): VimSession {
    return { mode, cursor: 0, anchor: 0, count: "", operator: "", prefix: "", replace: false, register: { text: "", linewise: false } };
}

const WORD = /[A-Za-z0-9_]/;

function charKind(ch: string | undefined, big: boolean): 0 | 1 | 2 {
    if (ch === undefined || /\s/.test(ch)) return 0;
    if (big) return 1;
    return WORD.test(ch) ? 1 : 2;
}

function lineStartAt(text: string, line: number): number {
    let current = 0;
    let at = 0;
    for (let i = 0; i < text.length && current < line; i++) {
        if (text[i] === "\n") {
            current++;
            at = i + 1;
        }
    }
    return current < line ? text.length : at;
}

function lineEndAt(text: string, line: number): number {
    const start = lineStartAt(text, line);
    const next = text.indexOf("\n", start);
    return next === -1 ? text.length : next;
}

function lineCount(text: string): number {
    let count = 1;
    for (let i = 0; i < text.length; i++) if (text[i] === "\n") count++;
    return count;
}

function lineIndexAt(text: string, pos: number): number {
    const end = Math.max(0, Math.min(pos, text.length));
    let line = 0;
    for (let i = 0; i < end; i++) if (text[i] === "\n") line++;
    return line;
}

function lineBounds(text: string, pos: number): { start: number; end: number } {
    const at = Math.max(0, Math.min(pos, text.length));
    const start = at === 0 ? 0 : text.lastIndexOf("\n", at - 1) + 1;
    const next = text.indexOf("\n", at);
    return { start, end: next === -1 ? text.length : next };
}

function clampCursor(text: string, pos: number): number {
    const { start, end } = lineBounds(text, pos);
    if (end === start) return start;
    return Math.max(start, Math.min(end - 1, pos));
}

function firstNonBlank(text: string, start: number, end: number): number {
    let i = start;
    while (i < end && (text[i] === " " || text[i] === "\t")) i++;
    return i < end ? i : Math.max(start, end - 1);
}

function linePosition(text: string, line: number): number {
    const target = Math.max(0, Math.min(lineCount(text) - 1, line));
    const start = lineStartAt(text, target);
    const end = lineEndAt(text, target);
    return firstNonBlank(text, start, end);
}

export function normalCursorFromInsert(text: string, caret: number): number {
    const at = Math.max(0, Math.min(caret, text.length));
    const { start, end } = lineBounds(text, at);
    if (end === start) return start;
    return at > start ? Math.max(start, Math.min(end - 1, at - 1)) : start;
}

function wordStartForward(text: string, pos: number, big: boolean, count: number): number {
    const len = text.length;
    const times = Math.max(1, count);
    let i = Math.min(pos, len);
    for (let n = 0; n < times; n++) {
        if (i >= len) break;
        const k = charKind(text[i], big);
        if (k !== 0) while (i < len && charKind(text[i], big) === k) i++;
        while (i < len && charKind(text[i], big) === 0) i++;
    }
    return i;
}

function wordStartBackward(text: string, pos: number, big: boolean, count: number): number {
    const times = Math.max(1, count);
    let i = Math.min(pos, text.length);
    for (let n = 0; n < times; n++) {
        if (i <= 0) break;
        i--;
        while (i > 0 && charKind(text[i], big) === 0) i--;
        const k = charKind(text[i], big);
        if (k !== 0) while (i > 0 && charKind(text[i - 1], big) === k) i--;
    }
    return i;
}

function wordEndForward(text: string, pos: number, big: boolean, count: number): number {
    const len = text.length;
    if (len === 0) return 0;
    const times = Math.max(1, count);
    let i = Math.min(pos, len - 1);
    for (let n = 0; n < times; n++) {
        if (i >= len - 1) break;
        i++;
        while (i < len && charKind(text[i], big) === 0) i++;
        if (i >= len) {
            i = len - 1;
            break;
        }
        const k = charKind(text[i], big);
        while (i + 1 < len && charKind(text[i + 1], big) === k) i++;
    }
    return i;
}

function motion(text: string, pos: number, key: string, count: number): Motion | null {
    const cur = clampCursor(text, pos);
    const { start, end } = lineBounds(text, cur);
    const last = end > start ? end - 1 : start;
    const line = lineIndexAt(text, cur);
    const times = Math.max(1, count);
    switch (key) {
        case "h": {
            const target = Math.max(start, cur - times);
            return { cursor: target, linewise: false, from: target, to: cur, startLine: line, endLine: line };
        }
        case " ":
        case "l": {
            const target = Math.min(last, cur + times);
            return { cursor: target, linewise: false, from: cur, to: Math.min(end, cur + times), startLine: line, endLine: line };
        }
        case "0":
            return { cursor: start, linewise: false, from: start, to: cur, startLine: line, endLine: line };
        case "^": {
            const target = firstNonBlank(text, start, end);
            return { cursor: target, linewise: false, from: Math.min(target, cur), to: Math.max(target, cur), startLine: line, endLine: line };
        }
        case "$": {
            const targetLine = Math.min(lineCount(text) - 1, line + (count > 0 ? count - 1 : 0));
            const targetBounds = lineBounds(text, lineStartAt(text, targetLine));
            const target = targetBounds.end > targetBounds.start ? targetBounds.end - 1 : targetBounds.start;
            if (targetLine === line) return { cursor: target, linewise: false, from: cur, to: targetBounds.end, startLine: line, endLine: line };
            return { cursor: target, linewise: false, from: Math.min(cur, targetBounds.end), to: Math.max(cur, targetBounds.end), startLine: line, endLine: targetLine };
        }
        case "j":
        case "k": {
            const targetLine = Math.max(0, Math.min(lineCount(text) - 1, line + (key === "j" ? times : -times)));
            const startLine = Math.min(line, targetLine);
            const endLine = Math.max(line, targetLine);
            const targetStart = lineStartAt(text, targetLine);
            const targetEnd = lineEndAt(text, targetLine);
            const targetLast = targetEnd > targetStart ? targetEnd - 1 : targetStart;
            const column = cur - start;
            const target = Math.max(targetStart, Math.min(targetLast, targetStart + column));
            return { cursor: target, linewise: true, from: lineStartAt(text, startLine), to: lineEndAt(text, endLine), startLine, endLine };
        }
        case "w":
        case "W": {
            const boundary = wordStartForward(text, cur, key === "W", count);
            const target = boundary >= text.length ? clampCursor(text, text.length) : clampCursor(text, boundary);
            const to = Math.min(boundary, end);
            return { cursor: target, linewise: false, from: cur, to: Math.max(to, cur), startLine: line, endLine: line };
        }
        case "b":
        case "B": {
            const target = clampCursor(text, wordStartBackward(text, cur, key === "B", count));
            return { cursor: target, linewise: false, from: Math.min(target, cur), to: Math.max(target, cur), startLine: line, endLine: line };
        }
        case "e":
        case "E": {
            const target = wordEndForward(text, cur, key === "E", count);
            return { cursor: target, linewise: false, from: Math.min(cur, target), to: Math.min(text.length, target + 1), startLine: line, endLine: line };
        }
        case "gg":
        case "G": {
            const lines = lineCount(text);
            const targetLine = count > 0 ? Math.max(0, Math.min(lines - 1, count - 1)) : key === "G" ? lines - 1 : 0;
            const startLine = Math.min(line, targetLine);
            const endLine = Math.max(line, targetLine);
            const targetStart = lineStartAt(text, targetLine);
            const targetEnd = lineEndAt(text, targetLine);
            return { cursor: firstNonBlank(text, targetStart, targetEnd), linewise: true, from: lineStartAt(text, startLine), to: lineEndAt(text, endLine), startLine, endLine };
        }
        default:
            return null;
    }
}

export function pageRows(viewportHeight: number, lineHeight: number): number {
    return Math.max(1, Math.floor(viewportHeight / lineHeight));
}

export function pageLineCount(boxes: ReadonlyArray<{ top: number; height: number }>, scrollTop: number, viewportHeight: number): number {
    if (viewportHeight <= 0) return 1;
    const top = Math.max(0, scrollTop);
    const bottom = top + viewportHeight;
    let count = 0;
    for (const box of boxes) {
        if (box.top + box.height <= top) continue;
        if (box.top >= bottom) break;
        count++;
    }
    return Math.max(1, count);
}

const ALIAS_ACTIONS: Record<string, VimActionId> = {
    ArrowLeft: "motion.left",
    ArrowRight: "motion.right",
    ArrowUp: "motion.up",
    ArrowDown: "motion.down",
    Home: "motion.lineStart",
    End: "motion.lineEnd",
};

export function vimKeyAlias(key: string, keymap: VimKeymap = DEFAULT_VIM_KEYMAP): string {
    const action = ALIAS_ACTIONS[key];
    return action ? (keymap[action] ?? DEFAULT_VIM_KEYMAP[action]) : key;
}

export function pageMotion(text: string, cursor: number, rows: number, up: boolean): Motion {
    const cur = clampCursor(text, cursor);
    const line = lineIndexAt(text, cur);
    const step = Math.max(1, rows);
    const targetLine = Math.max(0, Math.min(lineCount(text) - 1, line + (up ? -step : step)));
    const startLine = Math.min(line, targetLine);
    const endLine = Math.max(line, targetLine);
    const targetStart = lineStartAt(text, targetLine);
    const targetEnd = lineEndAt(text, targetLine);
    const targetLast = targetEnd > targetStart ? targetEnd - 1 : targetStart;
    const column = cur - lineStartAt(text, line);
    const target = Math.max(targetStart, Math.min(targetLast, targetStart + column));
    return { cursor: target, linewise: true, from: lineStartAt(text, startLine), to: lineEndAt(text, endLine), startLine, endLine };
}

function clearPending(session: VimSession, text: string): VimSession {
    const cursor = clampCursor(text, session.cursor);
    return { ...session, mode: "normal", cursor, anchor: cursor, count: "", operator: "", prefix: "", replace: false };
}

function move(session: VimSession, text: string, m: Motion): VimResult {
    if (session.operator) {
        return applyOperator(text, session.cursor, session.operator, m, session);
    }
    if (session.mode === "visual" || session.mode === "visual-line") {
        return { handled: true, session: { ...session, cursor: m.cursor, count: "", prefix: "", replace: false }, text };
    }
    const cursor = clampCursor(text, m.cursor);
    return { handled: true, session: { ...session, mode: "normal", cursor, anchor: cursor, count: "", operator: "", prefix: "", replace: false }, text };
}

function lineTarget(text: string, cursor: number, count: number): Target {
    const line = lineIndexAt(text, clampCursor(text, cursor));
    const endLine = Math.min(lineCount(text) - 1, line + Math.max(1, count) - 1);
    return { linewise: true, from: lineStartAt(text, line), to: lineEndAt(text, endLine), startLine: line, endLine };
}

function visualTarget(text: string, session: VimSession): Target {
    const a = clampCursor(text, session.anchor);
    const b = clampCursor(text, session.cursor);
    if (session.mode === "visual-line") {
        const lineA = lineIndexAt(text, a);
        const lineB = lineIndexAt(text, b);
        const startLine = Math.min(lineA, lineB);
        const endLine = Math.max(lineA, lineB);
        return { linewise: true, from: lineStartAt(text, startLine), to: lineEndAt(text, endLine), startLine, endLine };
    }
    const from = Math.min(a, b);
    const to = text.length === 0 ? 0 : Math.min(text.length, Math.max(a, b) + 1);
    return { linewise: false, from, to, startLine: 0, endLine: 0 };
}

export function visualDomRange(text: string, mode: VimMode, anchor: number, cursor: number): { start: number; end: number; direction: "forward" | "backward" | "none" } {
    if (mode === "visual-line") {
        const a = lineIndexAt(text, clampCursor(text, anchor));
        const b = lineIndexAt(text, clampCursor(text, cursor));
        const startLine = Math.min(a, b);
        const endLine = Math.max(a, b);
        const start = lineStartAt(text, startLine);
        const contentEnd = lineEndAt(text, endLine);
        return { start, end: contentEnd < text.length ? contentEnd + 1 : contentEnd, direction: a <= b ? "forward" : "backward" };
    }
    const a = clampCursor(text, anchor);
    const b = clampCursor(text, cursor);
    const start = Math.min(a, b);
    const end = text.length === 0 ? 0 : Math.min(text.length, Math.max(a, b) + 1);
    if (start === end) return { start, end, direction: "none" };
    return { start, end, direction: a <= b ? "forward" : "backward" };
}

function applyOperator(text: string, cursor: number, op: VimOperator, target: Target, session: VimSession): VimResult {
    const clean: VimSession = { ...session, count: "", operator: "", prefix: "", replace: false };
    if (target.linewise) {
        const from = lineStartAt(text, target.startLine);
        const endContent = lineEndAt(text, target.endLine);
        const removed = text.slice(from, endContent);
        const register: VimRegister = { text: removed, linewise: true };
        if (op === "y") {
            const nextCursor = clampCursor(text, cursor);
            return { handled: true, session: { ...clean, mode: "normal", cursor: nextCursor, anchor: nextCursor, register }, text };
        }
        if (op === "c") {
            const nextText = text.slice(0, from) + text.slice(endContent);
            return { handled: true, session: { ...clean, mode: "insert", cursor: from, anchor: from, register }, text: nextText };
        }
        let cutStart = from;
        let cutEnd = endContent;
        if (endContent < text.length) cutEnd = endContent + 1;
        else if (from > 0) cutStart = from - 1;
        const nextText = text.slice(0, cutStart) + text.slice(cutEnd);
        const nextLine = Math.min(target.startLine, lineCount(nextText) - 1);
        const nextCursor = linePosition(nextText, nextLine);
        return { handled: true, session: { ...clean, mode: "normal", cursor: nextCursor, anchor: nextCursor, register }, text: nextText };
    }
    const from = Math.max(0, Math.min(target.from, text.length));
    const to = Math.max(from, Math.min(target.to, text.length));
    const removed = text.slice(from, to);
    if (op === "y") {
        const nextCursor = clampCursor(text, cursor);
        return { handled: true, session: { ...clean, mode: "normal", cursor: nextCursor, anchor: nextCursor, register: { text: removed, linewise: false } }, text };
    }
    if (op === "c") {
        if (from === to) return { handled: true, session: { ...clean, mode: "insert", cursor: from, anchor: from }, text };
        const nextText = text.slice(0, from) + text.slice(to);
        return { handled: true, session: { ...clean, mode: "insert", cursor: from, anchor: from, register: { text: removed, linewise: false } }, text: nextText };
    }
    if (from === to) {
        const nextCursor = clampCursor(text, cursor);
        return { handled: true, session: { ...clean, mode: "normal", cursor: nextCursor, anchor: nextCursor }, text };
    }
    const nextText = text.slice(0, from) + text.slice(to);
    const nextCursor = clampCursor(nextText, from);
    return { handled: true, session: { ...clean, mode: "normal", cursor: nextCursor, anchor: nextCursor, register: { text: removed, linewise: false } }, text: nextText };
}

function paste(text: string, cursor: number, register: VimRegister, after: boolean): { text: string; cursor: number } {
    if (!register.text) return { text, cursor: clampCursor(text, cursor) };
    const cur = clampCursor(text, cursor);
    const { start, end } = lineBounds(text, cur);
    if (register.linewise) {
        if (after) {
            const nextText = end < text.length ? `${text.slice(0, end + 1)}${register.text}\n${text.slice(end + 1)}` : `${text}\n${register.text}`;
            return { text: nextText, cursor: clampCursor(nextText, end + 1) };
        }
        const nextText = `${text.slice(0, start)}${register.text}\n${text.slice(start)}`;
        return { text: nextText, cursor: clampCursor(nextText, start) };
    }
    const insertAt = after ? (end > start ? Math.min(end, cur + 1) : start) : cur;
    const nextText = `${text.slice(0, insertAt)}${register.text}${text.slice(insertAt)}`;
    return { text: nextText, cursor: clampCursor(nextText, insertAt + register.text.length - 1) };
}

function joinLines(text: string, cursor: number, count: number): { text: string; cursor: number } {
    const joins = Math.max(0, (count || 2) - 1);
    let nextText = text;
    let pos = clampCursor(text, cursor);
    const line = lineIndexAt(nextText, pos);
    for (let n = 0; n < joins; n++) {
        const bounds = lineBounds(nextText, lineStartAt(nextText, line));
        if (bounds.end >= nextText.length) break;
        const nextStart = bounds.end + 1;
        const nextEnd = lineEndAt(nextText, line + 1);
        const current = nextText.slice(bounds.start, bounds.end);
        const following = nextText.slice(nextStart, nextEnd).replace(/^[ \t]+/, "");
        const sep = current.length > 0 && !/[ \t]$/.test(current) && following.length > 0 ? " " : "";
        nextText = nextText.slice(0, bounds.end) + sep + following + nextText.slice(nextEnd);
        pos = clampCursor(nextText, bounds.end);
    }
    return { text: nextText, cursor: pos };
}

function toggleCase(text: string, cursor: number, count: number): { text: string; cursor: number } {
    const cur = clampCursor(text, cursor);
    const { end } = lineBounds(text, cur);
    if (cur >= end) return { text, cursor: cur };
    const span = Math.max(1, Math.min(count || 1, end - cur));
    let swapped = "";
    for (let i = 0; i < span; i++) {
        const ch = text[cur + i];
        swapped += ch === ch.toLowerCase() ? ch.toUpperCase() : ch.toLowerCase();
    }
    const nextText = text.slice(0, cur) + swapped + text.slice(cur + span);
    return { text: nextText, cursor: clampCursor(nextText, cur + span) };
}

const MOTION_KEYS: Partial<Record<VimActionId, string>> = {
    "motion.left": "h",
    "motion.right": "l",
    "motion.down": "j",
    "motion.up": "k",
    "motion.wordNext": "w",
    "motion.bigWordNext": "W",
    "motion.wordPrev": "b",
    "motion.bigWordPrev": "B",
    "motion.wordEnd": "e",
    "motion.bigWordEnd": "E",
    "motion.lineStart": "0",
    "motion.firstNonBlank": "^",
    "motion.lineEnd": "$",
    "motion.firstLine": "gg",
    "motion.lastLine": "G",
    "motion.spaceRight": " ",
};

const INSERT_KEYS: Partial<Record<VimActionId, "i" | "a" | "I" | "A" | "o" | "O">> = {
    "insert.before": "i",
    "insert.after": "a",
    "insert.lineStart": "I",
    "insert.lineEnd": "A",
    "insert.lineBelow": "o",
    "insert.lineAbove": "O",
};

interface KeymapEntry {
    def: VimActionDef;
    tokens: string[];
}

function entriesFor(keymap: VimKeymap, mode: VimKeymapMode): KeymapEntry[] {
    const entries: KeymapEntry[] = [];
    for (const def of VIM_ACTIONS) {
        if (!def.modes.includes(mode)) continue;
        const tokens = bindingTokens(keymap, def.id);
        if (tokens.length) entries.push({ def, tokens });
    }
    return entries;
}

function matchEntries(entries: KeymapEntry[], prefix: string[], token: string) {
    const tokens = [...prefix, token];
    const exact: VimActionDef[] = [];
    let partial = false;
    for (const entry of entries) {
        if (entry.tokens.length < tokens.length) continue;
        let same = true;
        for (let i = 0; i < tokens.length; i++) {
            if (entry.tokens[i] !== tokens[i]) {
                same = false;
                break;
            }
        }
        if (!same) continue;
        if (entry.tokens.length === tokens.length) exact.push(entry.def);
        else partial = true;
    }
    return { exact, partial, tokens };
}

function leaderPrefix(keymap: VimKeymap): string {
    const tokens = bindingTokens(keymap, "motion.firstLine");
    return tokens.length > 1 ? tokens[0] : "";
}

function cleared(session: VimSession, text: string): VimSession {
    const cur = clampCursor(text, session.cursor);
    return { ...session, cursor: cur, anchor: cur, count: "", operator: "", prefix: "", replace: false };
}

function executeAction(session: VimSession, text: string, action: VimActionId, count: number, keymap: VimKeymap): VimResult {
    const motionKey = MOTION_KEYS[action];
    if (motionKey !== undefined) {
        const cur = clampCursor(text, session.cursor);
        if (session.operator === "c" && (action === "motion.wordNext" || action === "motion.bigWordNext")) {
            const result = motion(text, cur, action === "motion.wordNext" ? "e" : "E", count);
            if (result) return applyOperator(text, cur, "c", result, session);
            return { handled: true, session: { ...session, count: "", operator: "", prefix: "", replace: false }, text };
        }
        const result = motion(text, cur, motionKey, count);
        if (!result) return { handled: false, session, text };
        if (session.operator) return applyOperator(text, cur, session.operator, result, session);
        if (session.mode === "visual" || session.mode === "visual-line") return move({ ...session, operator: "", prefix: "" }, text, result);
        return move({ ...session, prefix: "" }, text, result);
    }
    const insertKey = INSERT_KEYS[action];
    if (insertKey !== undefined) {
        const cur = clampCursor(text, session.cursor);
        if (insertKey === "o" || insertKey === "O") {
            const { start, end } = lineBounds(text, cur);
            if (insertKey === "o") {
                const nextText = `${text.slice(0, end)}\n${text.slice(end)}`;
                const at = end + 1;
                return { handled: true, session: { ...session, mode: "insert", cursor: at, anchor: at, count: "", operator: "", prefix: "", replace: false }, text: nextText };
            }
            const nextText = `${text.slice(0, start)}\n${text.slice(start)}`;
            return { handled: true, session: { ...session, mode: "insert", cursor: start, anchor: start, count: "", operator: "", prefix: "", replace: false }, text: nextText };
        }
        const { start, end } = lineBounds(text, cur);
        let at = cur;
        if (insertKey === "a") at = end > start ? Math.min(end, cur + 1) : start;
        if (insertKey === "I") at = firstNonBlank(text, start, end);
        if (insertKey === "A") at = end;
        return { handled: true, session: { ...session, mode: "insert", cursor: at, anchor: at, count: "", operator: "", prefix: "", replace: false }, text };
    }
    if (action === "operator.delete") return { handled: true, session: { ...session, operator: "d", prefix: "", replace: false }, text };
    if (action === "operator.change") return { handled: true, session: { ...session, operator: "c", prefix: "", replace: false }, text };
    if (action === "operator.yank") return { handled: true, session: { ...session, operator: "y", prefix: "", replace: false }, text };
    if (action === "operator.g") {
        return { handled: true, session: { ...session, prefix: leaderPrefix(keymap) }, text };
    }
    if (action === "edit.deleteChar") {
        const cur = clampCursor(text, session.cursor);
        if (session.mode === "visual" || session.mode === "visual-line") return applyOperator(text, cur, "d", visualTarget(text, session), session);
        const { start, end } = lineBounds(text, cur);
        if (end === start) return { handled: true, session: cleared(session, text), text };
        const span = Math.min(end - cur, count || 1);
        return applyOperator(text, cur, "d", { linewise: false, from: cur, to: cur + span, startLine: 0, endLine: 0 }, session);
    }
    if (action === "edit.deleteCharBack") {
        const cur = clampCursor(text, session.cursor);
        const { start } = lineBounds(text, cur);
        if (cur <= start) return { handled: true, session: cleared(session, text), text };
        const from = Math.max(start, cur - (count || 1));
        return applyOperator(text, cur, "d", { linewise: false, from, to: cur, startLine: 0, endLine: 0 }, session);
    }
    if (action === "edit.deleteLine") {
        const cur = clampCursor(text, session.cursor);
        const op: VimOperator = session.operator || "d";
        return applyOperator(text, cur, op, lineTarget(text, cur, count || 1), session);
    }
    if (action === "edit.yankLine") {
        const cur = clampCursor(text, session.cursor);
        return applyOperator(text, cur, "y", lineTarget(text, cur, count || 1), session);
    }
    if (action === "edit.deleteToEnd" || action === "edit.changeToEnd") {
        const cur = clampCursor(text, session.cursor);
        const { end } = lineBounds(text, cur);
        const target: Target = { linewise: false, from: cur, to: end, startLine: 0, endLine: 0 };
        return applyOperator(text, cur, action === "edit.deleteToEnd" ? "d" : "c", target, session);
    }
    if (action === "edit.changeLine") {
        const cur = clampCursor(text, session.cursor);
        return applyOperator(text, cur, "c", lineTarget(text, cur, count || 1), session);
    }
    if (action === "edit.yankLineUpper") {
        const cur = clampCursor(text, session.cursor);
        return applyOperator(text, cur, "y", lineTarget(text, cur, count || 1), session);
    }
    if (action === "edit.pasteAfter" || action === "edit.pasteBefore") {
        const cur = clampCursor(text, session.cursor);
        const pasted = paste(text, cur, session.register, action === "edit.pasteAfter");
        return { handled: true, session: { ...session, cursor: pasted.cursor, anchor: pasted.cursor, count: "", operator: "", prefix: "", replace: false }, text: pasted.text };
    }
    if (action === "edit.joinLines") {
        const cur = clampCursor(text, session.cursor);
        const joined = joinLines(text, cur, count);
        return { handled: true, session: { ...session, cursor: joined.cursor, anchor: joined.cursor, count: "", operator: "", prefix: "", replace: false }, text: joined.text };
    }
    if (action === "edit.toggleCase") {
        const cur = clampCursor(text, session.cursor);
        const toggled = toggleCase(text, cur, count);
        return { handled: true, session: { ...session, cursor: toggled.cursor, anchor: toggled.cursor, count: "", operator: "", prefix: "", replace: false }, text: toggled.text };
    }
    if (action === "edit.replace") return { handled: true, session: { ...session, prefix: "", replace: true }, text };
    if (action === "edit.undo" || action === "edit.redo") {
        const cur = clampCursor(text, session.cursor);
        return {
            handled: true,
            session: { ...session, cursor: cur, anchor: cur, count: "", operator: "", prefix: "", replace: false },
            text,
            undo: action === "edit.undo" ? "undo" : "redo",
        };
    }
    if (action === "visual.char" || action === "visual.line") {
        const cur = clampCursor(text, session.cursor);
        const targetMode: VimMode = action === "visual.char" ? "visual" : "visual-line";
        if (session.mode === targetMode) return { handled: true, session: clearPending({ ...session, cursor: cur }, text), text };
        if (session.mode === "normal") {
            return { handled: true, session: { ...session, mode: targetMode, anchor: cur, cursor: cur, count: "", operator: "", prefix: "", replace: false }, text };
        }
        return { handled: true, session: { ...session, mode: targetMode, cursor: cur, count: "", operator: "", prefix: "", replace: false }, text };
    }
    if (action === "visual.swapEnds") {
        const cur = clampCursor(text, session.cursor);
        const anchor = clampCursor(text, session.anchor);
        return { handled: true, session: { ...session, anchor: cur, cursor: anchor, count: "", prefix: "" }, text };
    }
    if (action === "visual.delete") {
        const cur = clampCursor(text, session.cursor);
        return applyOperator(text, cur, "d", visualTarget(text, session), session);
    }
    if (action === "visual.change") {
        const cur = clampCursor(text, session.cursor);
        return applyOperator(text, cur, "c", visualTarget(text, session), session);
    }
    if (action === "visual.yank") {
        const target = visualTarget(text, session);
        const start = target.linewise ? linePosition(text, target.startLine) : clampCursor(text, target.from);
        return applyOperator(text, start, "y", target, session);
    }
    return { handled: false, session, text };
}

export function vimKey(session: VimSession, text: string, key: string, keymap: VimKeymap = DEFAULT_VIM_KEYMAP): VimResult {
    if (key === "Escape") return { handled: true, session: clearPending(session, text), text };
    const parsed = session.count ? Number.parseInt(session.count, 10) : 0;
    const count = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;

    if (session.replace) {
        if (key.length !== 1) return { handled: true, session: clearPending(session, text), text };
        const cur = clampCursor(text, session.cursor);
        const { start, end } = lineBounds(text, cur);
        if (end === start) return { handled: true, session: clearPending(session, text), text };
        const span = Math.min(end - cur, count || 1);
        const nextText = text.slice(0, cur) + key.repeat(span) + text.slice(cur + span);
        const cursor = cur + span - 1;
        return { handled: true, session: { ...clearPending(session, nextText), cursor, anchor: cursor }, text: nextText };
    }

    const scope: VimKeymapMode = session.mode === "normal" ? "normal" : "visual";
    const entries = entriesFor(keymap, scope);
    const token = vimKeyToken(key);

    if (session.prefix) {
        if (!token) return { handled: true, session: { ...session, prefix: "", count: "", operator: "", replace: false }, text };
        const pending = session.prefix.split(" ");
        const result = matchEntries(entries, pending, token);
        if (result.exact.length) return executeAction({ ...session, prefix: "" }, text, result.exact[0].id, count, keymap);
        if (result.partial) return { handled: true, session: { ...session, prefix: result.tokens.join(" ") }, text };
        return { handled: true, session: { ...session, prefix: "", count: "", operator: "", replace: false }, text };
    }

    if (/^[1-9]$/.test(key) || (key === "0" && session.count !== "")) {
        return { handled: true, session: { ...session, count: session.count + key }, text };
    }

    const alias = ALIAS_ACTIONS[key];
    if (alias) return executeAction({ ...session, prefix: "" }, text, alias, count, keymap);
    if (!token) return { handled: false, session, text };

    if (session.operator) {
        const op = session.operator;
        const opAction: VimActionId = op === "d" ? "operator.delete" : op === "c" ? "operator.change" : "operator.yank";
        const opTokens = bindingTokens(keymap, opAction);
        const continuation = matchEntries(entries, opTokens, token);
        const expectedLine: VimActionId = op === "d" ? "edit.deleteLine" : op === "c" ? "edit.changeLine" : "edit.yankLine";
        if (continuation.exact[0]?.id === expectedLine) {
            return executeAction({ ...session, prefix: "" }, text, expectedLine, count, keymap);
        }
        if (opTokens.length === 1 && opTokens[0] === token) {
            const cur = clampCursor(text, session.cursor);
            return applyOperator(text, cur, op, lineTarget(text, cur, count || 1), session);
        }
        const root = matchEntries(entries, [], token);
        const rootExact = root.exact[0];
        if (rootExact && (MOTION_KEYS[rootExact.id] !== undefined || rootExact.id === "operator.g")) {
            return executeAction({ ...session, prefix: "" }, text, rootExact.id, count, keymap);
        }
        if (root.partial) return { handled: true, session: { ...session, prefix: token }, text };
        return { handled: true, session: { ...session, count: "", operator: "", prefix: "", replace: false }, text };
    }

    const result = matchEntries(entries, [], token);
    if (result.exact.length) return executeAction({ ...session, prefix: "" }, text, result.exact[0].id, count, keymap);
    if (result.partial) return { handled: true, session: { ...session, prefix: token }, text };
    if (key.length === 1) {
        if (session.mode === "visual" || session.mode === "visual-line") {
            const cur = clampCursor(text, session.cursor);
            return { handled: true, session: { ...session, cursor: cur, count: "", prefix: "" }, text };
        }
        return { handled: true, session: cleared(session, text), text };
    }
    return { handled: false, session, text };
}

export function vimPage(session: VimSession, text: string, key: VimPageKey, rows: number): VimResult {
    const half = key === "d" || key === "u";
    const step = half ? Math.max(1, Math.floor(rows / 2)) : Math.max(1, rows);
    const target = pageMotion(text, session.cursor, step, key === "u" || key === "b");
    return move({ ...session, count: "", prefix: "", replace: false }, text, target);
}

if (import.meta.env.DEV) {
    const start = vimSession();
    const sample = "alpha beta gamma";
    const moved = vimKey(start, sample, "w");
    const twice = vimKey(moved.session, moved.text, "w");
    const backed = vimKey(twice.session, twice.text, "b");
    const counted = vimKey(start, sample, "3");
    const stepped = vimKey(counted.session, sample, "l");
    const lines = "one\ntwo\nthree";
    const edge = vimKey(start, "a\nb", "x");
    const op = vimKey(start, lines, "d");
    const dd = vimKey(op.session, op.text, "d");
    const yankOp = vimKey(start, lines, "y");
    const yy = vimKey(yankOp.session, yankOp.text, "y");
    const visual = vimKey(start, sample, "v");
    const visualMove = vimKey(visual.session, visual.text, "l");
    const visualDelete = vimKey(visualMove.session, visualMove.text, "d");
    const spaced = vimKey(start, sample, " ");
    const paged = vimPage(start, "abcd\nwxyz\nabcd", "d", pageRows(22, 22));
    const fullPage = vimPage(start, "abcd\nwxyz\nabcd", "f", pageRows(220, 22));
    const clamped = pageMotion("abcd\nxy", 3, 5, false);
    const remap: VimKeymap = { ...DEFAULT_VIM_KEYMAP, "motion.right": "Ctrl+e", "motion.left": "a" };
    const remapRight = vimKey(start, sample, "Ctrl+e", remap);
    const remapLeft = vimKey(remapRight.session, sample, "a", remap);
    const remapArrow = vimKey(start, sample, "ArrowRight", remap);
    const gStart = vimKey(start, lines, "G");
    const gOne = vimKey(gStart.session, gStart.text, "g");
    const gTwo = vimKey(gOne.session, gOne.text, "g");
    const checks = [
        moved.session.cursor === 6,
        twice.session.cursor === 11,
        backed.session.cursor === 6,
        stepped.session.cursor === 3,
        edge.text === "\nb" && edge.session.cursor === 0,
        dd.text === "two\nthree" && dd.session.register.text === "one" && dd.session.register.linewise,
        yy.text === lines && yy.session.register.text === "one" && yy.session.register.linewise,
        visualDelete.text === "pha beta gamma" && visualDelete.session.mode === "normal",
        normalCursorFromInsert("abc", 3) === 2,
        spaced.session.cursor === 1,
        pageRows(220, 22) === 10 && pageRows(10, 22) === 1,
        paged.session.cursor === 5,
        fullPage.session.cursor === 10,
        clamped.cursor === 6,
        pageLineCount(
            [
                { top: 0, height: 44 },
                { top: 44, height: 44 },
                { top: 88, height: 44 },
            ],
            0,
            80,
        ) === 2,
        vimKeyAlias("ArrowDown") === "j" && vimKeyAlias("Home") === "0" && vimKeyAlias("x") === "x",
        remapRight.session.cursor === 1 && remapLeft.session.cursor === 0 && remapArrow.session.cursor === 1,
        gStart.session.cursor === lines.indexOf("three") && gTwo.session.cursor === 0,
    ];
    if (checks.includes(false)) console.error("vim: self-check failed");
}
