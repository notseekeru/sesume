import { type CSSProperties, type KeyboardEvent, type Ref, useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import { tokenize } from "../lib/latex";
import { callByLine, type LineCall, lineOf, type Suggestion } from "../lib/resumeText";
import { normalCursorFromInsert, pageLineCount, pageRows, type VimMode, type VimPageKey, type VimResult, type VimSession, vimKey, vimPage, vimSession, visualDomRange } from "../lib/vim";
import { actionForKeymapToken, DEFAULT_VIM_KEYMAP, keymapMode, type VimActionId, type VimKeymap, vimEventToken } from "../lib/vimKeymap";

// AI HERE: wrapped source measures per-line heights from the mirror layer so the gutter and review marks
// follow wrapped lines. Ceiling: every edit reads each line box in the DOM. Upgrade path: CodeMirror.
const LINE_HEIGHT = 22;
const PAD_TOP = 14;

const PAGE_KEYS: Partial<Record<VimActionId, VimPageKey>> = {
    "page.halfDown": "d",
    "page.halfUp": "u",
    "page.fullDown": "f",
    "page.fullUp": "b",
};

interface CodeEditorProps {
    value: string;
    latex: boolean;
    marks: { text: string; call: LineCall }[];
    hover: Suggestion | null;
    focus: { quote: string; n: number } | null;
    placeholder: string;
    vim: boolean;
    keymap?: VimKeymap;
    onVimMode: (mode: VimMode) => void;
    onUndo: () => void;
    onRedo: () => void;
    onChange: (value: string) => void;
    ref?: Ref<CodeEditorHandle>;
}

export interface CodeEditorHandle {
    toNormal: () => void;
}

interface LineBox {
    top: number;
    height: number;
}

interface PendingSelection {
    start: number;
    end: number;
    direction: "forward" | "backward" | "none";
    expect: string | null;
}

function selectionFor(session: VimSession, text: string): PendingSelection {
    if (session.mode === "visual" || session.mode === "visual-line") {
        const range = visualDomRange(text, session.mode, session.anchor, session.cursor);
        return { ...range, expect: text };
    }
    const at = Math.max(0, Math.min(session.cursor, text.length));
    return { start: at, end: at, direction: "none", expect: text };
}

function applySelection(node: HTMLTextAreaElement, session: VimSession, text: string): void {
    if (session.mode === "visual" || session.mode === "visual-line") {
        const range = visualDomRange(text, session.mode, session.anchor, session.cursor);
        node.setSelectionRange(range.start, range.end, range.direction);
        return;
    }
    const at = Math.max(0, Math.min(session.cursor, text.length));
    node.setSelectionRange(at, at);
}

export function CodeEditor({ value, latex, marks, hover, focus, placeholder, vim, keymap = DEFAULT_VIM_KEYMAP, onVimMode, onUndo, onRedo, onChange, ref }: CodeEditorProps) {
    const layer = useRef<HTMLPreElement>(null);
    const area = useRef<HTMLTextAreaElement>(null);
    const gutter = useRef<HTMLDivElement>(null);
    const scroller = useRef<HTMLDivElement>(null);
    const boxes = useRef<LineBox[]>([]);
    const styled = useRef(latex);
    const [metrics, setMetrics] = useState<LineBox[]>([]);
    const callNotesId = useId();
    const seen = useRef(0);
    const pending = useRef<PendingSelection | null>(null);
    const pendingTimer = useRef(0);
    const [session, setSession] = useState<VimSession>(() => vimSession());
    const rows = useMemo(() => value.split("\n"), [value]);
    useImperativeHandle(ref, () => ({ toNormal }));
    const calls = useMemo(() => callByLine(value, marks), [value, marks]);
    const callNotes = useMemo(() => {
        if (!calls.size) return "";
        return [...calls.entries()]
            .sort((a, b) => a[0] - b[0])
            .map(([line, call]) => `line ${line + 1} ${call}`)
            .join(", ");
    }, [calls]);
    const [contained, setContained] = useState(false);
    const hoverLine = useMemo(() => (hover ? lineOf(value, hover.source) : null), [hover, value]);

    const sync = useCallback((node: HTMLTextAreaElement) => {
        if (layer.current) {
            layer.current.scrollTop = node.scrollTop;
            layer.current.scrollLeft = 0;
        }
        if (gutter.current) gutter.current.style.transform = `translateY(${-node.scrollTop}px)`;
    }, []);

    const measure = useCallback(() => {
        const pre = layer.current;
        const node = area.current;
        if (!pre || !node || pre.children.length !== rows.length) return;
        const width = `${node.clientWidth}px`;
        if (node.clientWidth > 0 && pre.style.width !== width) {
            pre.style.width = width;
            if (contained) {
                setContained(false);
                return;
            }
        }
        const preRect = pre.getBoundingClientRect();
        const next: LineBox[] = [];
        for (const child of Array.from(pre.children)) {
            const rect = child.getBoundingClientRect();
            next.push({ top: rect.top - preRect.top + pre.scrollTop, height: rect.height });
        }
        const prev = boxes.current;
        const modeChanged = styled.current !== latex;
        styled.current = latex;
        let changed = modeChanged || prev.length !== next.length;
        if (!changed) {
            for (let i = 0; i < next.length; i++) {
                if (Math.abs(prev[i].top - next[i].top) > 0.5 || Math.abs(prev[i].height - next[i].height) > 0.5) {
                    changed = true;
                    break;
                }
            }
        }
        boxes.current = next;
        if (changed) setMetrics(next);
        if (!contained) setContained(true);
    }, [contained, latex, rows]);
    const measureRef = useRef(measure);
    measureRef.current = measure;

    useLayoutEffect(() => {
        measure();
    }, [measure]);

    useEffect(() => {
        const target = scroller.current;
        const input = area.current;
        if (!target) return;
        const observer = new ResizeObserver(() => {
            measureRef.current();
        });
        observer.observe(target);
        if (input) observer.observe(input);
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        if (!document.fonts) return;
        const handle = () => {
            setContained(false);
            measureRef.current();
        };
        void document.fonts.ready.then(handle);
        document.fonts.addEventListener("loadingdone", handle);
        return () => document.fonts.removeEventListener("loadingdone", handle);
    }, []);

    useLayoutEffect(() => {
        const bump = focus?.n ?? 0;
        const node = area.current;
        if (!focus || !node || seen.current === bump) return;
        seen.current = bump;
        const line = lineOf(value, focus.quote);
        if (line === null) return;
        const at = rows.slice(0, line).reduce((sum, row) => sum + row.length + 1, 0);
        node.focus();
        node.setSelectionRange(at, at + (rows[line]?.length ?? 0));
        const box = boxes.current[line];
        const top = box ? box.top : PAD_TOP + line * LINE_HEIGHT;
        const height = box ? box.height : LINE_HEIGHT;
        const viewTop = node.scrollTop;
        const viewBottom = viewTop + node.clientHeight;
        if (top < viewTop || top + height > viewBottom) node.scrollTop = Math.max(0, top - LINE_HEIGHT * 3);
        sync(node);
    }, [focus, rows, sync, value]);

    useLayoutEffect(() => {
        const node = area.current;
        if (hoverLine === null || !node) return;
        const box = metrics[hoverLine] ?? boxes.current[hoverLine];
        const top = box ? box.top : PAD_TOP + hoverLine * LINE_HEIGHT;
        const height = box ? box.height : LINE_HEIGHT;
        if (top < node.scrollTop || top + height > node.scrollTop + node.clientHeight - LINE_HEIGHT * 3) {
            node.scrollTop = Math.max(0, top - LINE_HEIGHT * 3);
            sync(node);
        }
    }, [hoverLine, metrics, sync]);

    useLayoutEffect(() => {
        const next = pending.current;
        const node = area.current;
        if (!next || !node) return;
        if (next.expect !== null && node.value !== next.expect) {
            pending.current = null;
            return;
        }
        pending.current = null;
        const start = Math.max(0, Math.min(next.start, node.value.length));
        const end = Math.max(start, Math.min(next.end, node.value.length));
        node.setSelectionRange(start, end, next.direction);
    });

    useEffect(() => () => window.clearTimeout(pendingTimer.current), []);

    useEffect(() => {
        const node = area.current;
        const cursor = node ? normalCursorFromInsert(node.value, node.selectionStart) : 0;
        setSession((current) => ({ ...current, mode: "normal", cursor, anchor: cursor, count: "", operator: "", prefix: "", replace: false }));
        if (node && vim) node.setSelectionRange(cursor, cursor);
    }, [vim]);

    useEffect(() => {
        if (vim) onVimMode(session.mode);
    }, [onVimMode, session.mode, vim]);

    useLayoutEffect(() => {
        if (!import.meta.env.DEV) return;
        const node = area.current;
        const pre = layer.current;
        if (node && pre && Math.abs(node.scrollHeight - pre.scrollHeight) > 1) console.warn(`editor layers disagree: textarea ${node.scrollHeight}, layer ${pre.scrollHeight}`);
    });

    function queueCaret(at: number) {
        pending.current = { start: Math.max(0, at), end: Math.max(0, at), direction: "none", expect: null };
        window.clearTimeout(pendingTimer.current);
        pendingTimer.current = window.setTimeout(() => {
            if (pending.current?.expect === null) pending.current = null;
        }, 0);
    }

    function toNormal() {
        const node = area.current;
        if (!node) return;
        const text = node.value;
        const at = session.mode === "insert" ? normalCursorFromInsert(text, node.selectionStart) : session.mode === "normal" ? node.selectionStart : session.cursor;
        const cursor = Math.max(0, Math.min(at, text.length));
        setSession((current) => ({ ...current, mode: "normal", cursor, anchor: cursor, count: "", operator: "", prefix: "", replace: false }));
        node.focus();
        node.setSelectionRange(cursor, cursor);
    }

    function pageJump(node: HTMLTextAreaElement, text: string, base: VimSession, key: VimPageKey) {
        const measured = boxes.current;
        const lines = measured.length ? pageLineCount(measured, node.scrollTop, node.clientHeight) : pageRows(node.clientHeight, LINE_HEIGHT);
        const result = vimPage(base, text, key, lines);
        setSession(result.session);
        if (result.text !== text) {
            pending.current = selectionFor(result.session, result.text);
            onChange(result.text);
            return;
        }
        applySelection(node, result.session, text);
    }

    function applyResult(node: HTMLTextAreaElement, text: string, result: VimResult) {
        setSession(result.session);
        if (result.undo) {
            if (result.undo === "undo") onUndo();
            else onRedo();
            queueCaret(result.session.cursor);
            return;
        }
        if (result.text !== text) {
            pending.current = selectionFor(result.session, result.text);
            onChange(result.text);
            return;
        }
        applySelection(node, result.session, text);
    }

    function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
        if (!vim) return;
        const node = event.currentTarget;
        const text = node.value;
        if (event.ctrlKey || event.metaKey || event.altKey) {
            const plainCtrl = event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey;
            const token = plainCtrl ? vimEventToken(event.key, true) : null;
            const action = plainCtrl && token ? actionForKeymapToken(keymap, token, keymapMode(session.mode)) : null;
            if (plainCtrl && event.key.toLowerCase() === "r") {
                event.preventDefault();
                event.stopPropagation();
                if (session.mode === "normal" && action === "edit.redo") {
                    setSession((current) => ({ ...current, count: "", operator: "", prefix: "", replace: false, anchor: current.cursor }));
                    queueCaret(session.cursor);
                    onRedo();
                    return;
                }
                if (!action || session.mode === "insert" || action === "edit.redo") return;
            }
            if (!plainCtrl || !token || !action || session.mode === "insert") return;
            const pageKey = PAGE_KEYS[action];
            event.preventDefault();
            event.stopPropagation();
            if (pageKey) {
                const base = session.mode === "normal" ? { ...session, cursor: node.selectionStart } : session;
                pageJump(node, text, base, pageKey);
                return;
            }
            if (action === "edit.redo") {
                setSession((current) => ({ ...current, count: "", operator: "", prefix: "", replace: false, anchor: current.cursor }));
                queueCaret(session.cursor);
                onRedo();
                return;
            }
            const base = session.mode === "normal" ? { ...session, cursor: node.selectionStart } : session;
            const result = vimKey(base, text, token, keymap);
            if (!result.handled) return;
            applyResult(node, text, result);
            return;
        }
        if (event.nativeEvent.isComposing) return;
        if (session.mode === "insert") {
            if (event.key !== "Escape") return;
            event.preventDefault();
            event.stopPropagation();
            const caret = normalCursorFromInsert(text, node.selectionStart);
            setSession((current) => ({ ...current, mode: "normal", cursor: caret, anchor: caret, count: "", operator: "", prefix: "", replace: false }));
            node.setSelectionRange(caret, caret);
            return;
        }
        if (event.key === "PageUp" || event.key === "PageDown") {
            event.preventDefault();
            event.stopPropagation();
            const base = session.mode === "normal" ? { ...session, cursor: node.selectionStart } : session;
            pageJump(node, text, base, event.key === "PageUp" ? "b" : "f");
            return;
        }
        const plainToken = vimEventToken(event.key);
        const action = plainToken ? actionForKeymapToken(keymap, plainToken, keymapMode(session.mode)) : null;
        if (action === "edit.redo") {
            event.preventDefault();
            event.stopPropagation();
            setSession((current) => ({ ...current, count: "", operator: "", prefix: "", replace: false, anchor: current.cursor }));
            queueCaret(session.cursor);
            onRedo();
            return;
        }
        const pageKey = action ? PAGE_KEYS[action] : undefined;
        if (pageKey) {
            event.preventDefault();
            event.stopPropagation();
            const base = session.mode === "normal" ? { ...session, cursor: node.selectionStart } : session;
            pageJump(node, text, base, pageKey);
            return;
        }
        const base = session.mode === "normal" ? { ...session, cursor: node.selectionStart } : session;
        const result = vimKey(base, text, event.key, keymap);
        if (!result.handled) {
            if (event.key !== "Tab") event.preventDefault();
            return;
        }
        event.preventDefault();
        if (event.key === "Escape") event.stopPropagation();
        applyResult(node, text, result);
    }

    return (
        <div className="editor" style={{ "--line-height": `${LINE_HEIGHT}px`, "--pad-top": `${PAD_TOP}px` } as CSSProperties}>
            <div className="gutter" aria-hidden>
                <div ref={gutter} className="gutter-inner">
                    {rows.map((_row, index) => {
                        const call = calls.get(index);
                        const touched = hoverLine === index;
                        const box = metrics[index];
                        return (
                            <div key={index} className={`no${call ? ` ${call}` : ""}${touched ? " touched" : ""}`} style={box ? { height: box.height } : undefined}>
                                {index + 1}
                            </div>
                        );
                    })}
                </div>
            </div>
            <div ref={scroller} className="scroller">
                <pre ref={layer} className="layer" aria-hidden>
                    {rows.map((row, index) => {
                        const call = calls.get(index);
                        const touched = hoverLine === index;
                        const box = metrics[index];
                        const lineStyle: CSSProperties = contained ? { contentVisibility: "auto", containIntrinsicSize: `auto ${box ? box.height : LINE_HEIGHT}px` } : {};
                        return (
                            <span key={index} className={`line${call ? ` ${call}` : ""}${touched ? " touched" : ""}`} style={contained ? lineStyle : undefined}>
                                {latex
                                    ? tokenize(row).map((token, at) => (
                                          <span key={`${at}:${token.text}`} className={`tok-${token.kind}`}>
                                              {token.text}
                                          </span>
                                      ))
                                    : row}
                            </span>
                        );
                    })}
                </pre>
                <textarea
                    ref={area}
                    className="input"
                    name="resume-source"
                    value={value}
                    onChange={(event) => onChange(event.target.value)}
                    onKeyDown={onKeyDown}
                    onScroll={(event) => sync(event.currentTarget)}
                    spellCheck={false}
                    autoComplete="off"
                    wrap="soft"
                    readOnly={vim && session.mode !== "insert"}
                    placeholder={placeholder}
                    aria-label="Resume source"
                    aria-describedby={callNotes ? callNotesId : undefined}
                />
                {callNotes && (
                    <p id={callNotesId} className="sr-only">
                        Line calls: {callNotes}.
                    </p>
                )}
            </div>
        </div>
    );
}
