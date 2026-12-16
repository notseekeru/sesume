import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { type CSSProperties, Fragment, type PointerEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CodeEditor, type CodeEditorHandle } from "../components/CodeEditor";
import { type Command, CommandPalette } from "../components/CommandPalette";
import { Explorer } from "../components/Explorer";
import { AlertTriangle, Code, ExternalLink, Eye, FileText, Folder as FolderIcon, Gear, Highlight, Info, Keyboard, LogOut, Menu, Minus, Monitor, Moon, Plus, Redo, RotateCw, Save, Search, Sparkles, Sun, Trash, Undo, Upload, User, Wand } from "../components/Icons";
import { Logo } from "../components/Logo";
import { PdfView } from "../components/PdfView";
import { ReviewPanel } from "../components/ReviewPanel";
import { Settings } from "../components/Settings";
import { ThemeToggle } from "../components/ThemeToggle";
import { VimKeymap } from "../components/VimKeymap";
import { ApiError, compileLatex, createFolder, createResume, currentProvider, deleteResume, extractResume, type Folder, keyOnServer, loadProvider, logout, type Provider, type ResumeSummary, retryRewrite, reviewResume, saveProvider, takeAdoptNotice, updateResume } from "../lib/api";
import { HIGHLIGHT_HINT } from "../lib/highlight";
import { isLatex } from "../lib/latex";
import { foldersQueryOptions, queryKeys, resumeQueryOptions, resumeReviewQueryOptions, resumesQueryOptions, sessionQueryOptions } from "../lib/queries";
import { replaceLine, type Suggestion } from "../lib/resumeText";
import { SAMPLE_NAME, SAMPLE_RESUME } from "../lib/sample";
import { DEFAULT_PALETTE, loadPalette, loadTheme, nextTheme, type PaletteId, paletteById, savePalette, saveTheme, THEME_LABEL, type ThemePref } from "../lib/theme";
import { toLatex } from "../lib/toLatex";
import { VIM_KEY, VIM_LABEL, VIM_MODE_TEXT, type VimMode } from "../lib/vim";
import { loadVimKeymap, resetVimKeymap, saveVimKeymap, type VimKeymap as VimKeymapConfig } from "../lib/vimKeymap";

interface Draft {
    id: string | null;
    name: string;
    text: string;
    folderId: string | null;
}

type Panel = "editor" | "pdf" | "review";

interface Layout {
    shown: Record<Panel, boolean>;
    widths: Record<Panel, number>;
}

const PANELS: Panel[] = ["editor", "pdf", "review"];
const PANEL_LABEL: Record<Panel, string> = { editor: "Editor", pdf: "PDF", review: "Review" };
const LAYOUT_KEY = "sesume.layout";
const TREE_KEY = "sesume.tree";
const EXPLORER_KEY = "sesume.explorer";
const HIGHLIGHT_KEY = "sesume.highlight";
const EXPLORER_QUERY = "(min-width: 1024px)";
const SHOW_SHARE = 0.3;
const MIN_SHARE = 0.16;
const EMPTY: Draft = { id: null, name: "", text: "", folderId: null };
const BURST_MS = 700;
const MAX_UNDO = 30;
// AI HERE: mirrors RESUME_MAX_CHARS, which the backend owns. Ceiling: a deployment that raises the env
// lets the editor stop before the server does. Upgrade path: publish the limit with the app.
const MAX_CHARS = 60000;
const ZOOM_FIT = 100;
const ZOOM_MIN = 25;
const ZOOM_MAX = 300;
const ZOOM_STEP = 25;
const LOAD_ERROR = "Could not load your resumes.";

function clampZoom(percent: number): number {
    return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, percent));
}

const DEFAULT_LAYOUT: Layout = {
    shown: { editor: true, pdf: true, review: true },
    widths: { editor: 0.42, pdf: 0.3, review: 0.28 },
};

const COMPACT_QUERY = "(max-width: 900px)";
const MOD = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl";

type ShortcutEvent = { metaKey: boolean; ctrlKey: boolean; key: string; shiftKey: boolean };
type ShortcutIntent = { action: "save" | "undo" | "redo" | null; prevent: boolean };

function shortcut(event: ShortcutEvent, showEditor: boolean, dirty: boolean, busy: boolean): ShortcutIntent {
    if (!(event.metaKey || event.ctrlKey)) return { action: null, prevent: false };
    const pressed = event.key.toLowerCase();
    if (pressed === "s") return { action: dirty && !busy ? "save" : null, prevent: true };
    if (!showEditor || pressed !== "z") return { action: null, prevent: false };
    return { action: event.shiftKey ? "redo" : "undo", prevent: true };
}

if (import.meta.env.DEV) {
    const press = (init: Partial<ShortcutEvent>): ShortcutEvent => ({ metaKey: false, ctrlKey: false, key: "", shiftKey: false, ...init });
    const checks = [
        shortcut(press({ ctrlKey: true, key: "s" }), true, true, false).action === "save",
        shortcut(press({ ctrlKey: true, key: "s" }), false, true, false).action === "save",
        shortcut(press({ metaKey: true, key: "s" }), true, false, false).action === null,
        shortcut(press({ ctrlKey: true, key: "s" }), true, false, false).prevent,
        shortcut(press({ ctrlKey: true, key: "z" }), true, false, false).action === "undo",
        shortcut(press({ ctrlKey: true, key: "Z", shiftKey: true }), true, false, false).action === "redo",
        shortcut(press({ ctrlKey: true, key: "z" }), false, false, false).prevent === false,
        clampZoom(ZOOM_MIN - ZOOM_STEP) === ZOOM_MIN,
        clampZoom(ZOOM_MAX + ZOOM_STEP) === ZOOM_MAX,
        clampZoom(ZOOM_FIT) === ZOOM_FIT,
    ];
    if (checks.includes(false)) console.error("self-check failed");
}

interface UndoStep {
    text: string;
    source?: string;
}

function useCompact(): boolean {
    const [compact, setCompact] = useState(() => window.matchMedia(COMPACT_QUERY).matches);
    useEffect(() => {
        const query = window.matchMedia(COMPACT_QUERY);
        const sync = () => setCompact(query.matches);
        query.addEventListener("change", sync);
        return () => query.removeEventListener("change", sync);
    }, []);
    return compact;
}

function loadLayout(): Layout {
    try {
        const raw = localStorage.getItem(LAYOUT_KEY);
        if (!raw) return DEFAULT_LAYOUT;
        const parsed = JSON.parse(raw) as Partial<Layout>;
        const shown = { ...DEFAULT_LAYOUT.shown };
        const widths = { ...DEFAULT_LAYOUT.widths };
        for (const panel of PANELS) {
            if (typeof parsed.shown?.[panel] === "boolean") shown[panel] = parsed.shown[panel];
            const width = parsed.widths?.[panel];
            if (typeof width === "number" && Number.isFinite(width) && width > 0) widths[panel] = width;
        }
        if (!PANELS.some((panel) => shown[panel])) return DEFAULT_LAYOUT;
        return { shown, widths };
    } catch {
        return DEFAULT_LAYOUT;
    }
}

function loadVim(): boolean {
    try {
        return localStorage.getItem(VIM_KEY) === "1";
    } catch {
        return false;
    }
}

function loadTree(): Set<string> {
    try {
        const raw = localStorage.getItem(TREE_KEY);
        const parsed = raw ? (JSON.parse(raw) as unknown) : [];
        return new Set(Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : []);
    } catch {
        return new Set();
    }
}

function loadExplorerOpen(): boolean {
    const fallback = window.matchMedia(EXPLORER_QUERY).matches;
    try {
        const raw = localStorage.getItem(EXPLORER_KEY);
        if (raw === "1") return true;
        if (raw === "0") return false;
        return fallback;
    } catch {
        return fallback;
    }
}

function loadHighlight(): boolean {
    try {
        return localStorage.getItem(HIGHLIGHT_KEY) !== "0";
    } catch {
        return true;
    }
}

function folderTrail(folders: Folder[], id: string | null): string[] {
    const map = new Map(folders.map((folder) => [folder.id, folder]));
    const trail: string[] = [];
    const seen = new Set<string>();
    let current = id;
    while (current !== null && !seen.has(current)) {
        seen.add(current);
        const folder = map.get(current);
        if (!folder) break;
        trail.push(folder.id);
        current = folder.parent_id;
    }
    return trail;
}

function addExpanded(current: Set<string>, ids: Iterable<string>): Set<string> {
    const missing = [...ids].filter((id) => !current.has(id));
    if (missing.length === 0) return current;
    return new Set([...current, ...missing]);
}

function defaultExpanded(folders: Folder[], rows: ResumeSummary[]): string[] {
    return folders.filter((folder) => folder.parent_id === null && (folders.some((child) => child.parent_id === folder.id) || rows.some((row) => row.folder_id === folder.id))).map((folder) => folder.id);
}

function normalize(widths: Record<Panel, number>, shown: Record<Panel, boolean>): Record<Panel, number> {
    const visible = PANELS.filter((panel) => shown[panel]);
    const total = visible.reduce((sum, panel) => sum + widths[panel], 0) || 1;
    const next = { ...widths };
    for (const panel of visible) next[panel] = widths[panel] / total;
    return next;
}

export default function ResumePage() {
    const queryClient = useQueryClient();
    const sessionQuery = useQuery(sessionQueryOptions);
    const email = sessionQuery.data?.email ?? null;
    const offline = sessionQuery.data?.offline ?? false;
    const ready = sessionQuery.isSuccess && !offline;
    const resumesQuery = useQuery({ ...resumesQueryOptions, enabled: ready });
    const foldersQuery = useQuery({ ...foldersQueryOptions, enabled: ready });
    const loading = sessionQuery.isPending || (ready && (resumesQuery.isPending || foldersQuery.isPending));
    const rows = resumesQuery.data ?? [];
    const folders = foldersQuery.data ?? [];
    const [tree] = useState(loadTree);
    const [expanded, setExpanded] = useState<Set<string>>(tree);
    const [draft, setDraft] = useState<Draft>(EMPTY);
    const [saved, setSaved] = useState<{ name: string; text: string } | null>(null);
    const [past, setPast] = useState<UndoStep[]>([]);
    const [future, setFuture] = useState<UndoStep[]>([]);
    const [finished, setFinished] = useState<Set<string>>(new Set());
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [expired, setExpired] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);
    const [reviewing, setReviewing] = useState(false);
    const [reviewError, setReviewError] = useState<string | null>(null);
    const [pasting, setPasting] = useState(false);
    const [dropping, setDropping] = useState(false);
    const [focus, setFocus] = useState<{ quote: string; n: number } | null>(null);
    const [hover, setHover] = useState<Suggestion | null>(null);
    const [provider, setProvider] = useState<Provider>({ baseUrl: "", model: "", key: "" });
    const [storedKey, setStoredKey] = useState(false);
    const providerTimer = useRef(0);
    const pendingProvider = useRef<Provider | null>(null);
    const [layout, setLayout] = useState<Layout>(loadLayout);
    // AI HERE: compact mode reuses the pane toggles as tabs and keeps the choice in memory, not storage. Upgrade path: persist the mobile pane.
    const [tab, setTab] = useState<Panel>(() => PANELS.find((panel) => layout.shown[panel]) ?? "editor");
    const [theme, setTheme] = useState<ThemePref>(loadTheme);
    const [palette, setPalette] = useState<PaletteId>(loadPalette);
    const [vim, setVim] = useState(loadVim);
    const [vimMode, setVimMode] = useState<VimMode>("normal");
    const [keymap, setKeymap] = useState(loadVimKeymap);
    const [keymapOpen, setKeymapOpen] = useState(false);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [explorerOpen, setExplorerOpen] = useState(loadExplorerOpen);
    const [drawerOpen, setDrawerOpen] = useState(false);
    const [commandsOpen, setCommandsOpen] = useState(false);
    const compact = useCompact();
    const burst = useRef(0);
    const columns = useRef<HTMLDivElement>(null);
    const titleRef = useRef<HTMLInputElement>(null);
    const editorRef = useRef<CodeEditorHandle>(null);
    const defaultedTree = useRef(false);
    const draftRef = useRef<Draft>(EMPTY);
    draftRef.current = draft;
    const bootstrapped = useRef(false);
    const previousDraftId = useRef(draft.id);
    const wasEmpty = useRef(true);
    const reviewQuery = useQuery({ ...resumeReviewQueryOptions(draft.id ?? ""), enabled: draft.id !== null });
    const review = draft.id ? (reviewQuery.data ?? null) : null;

    const saveMutation = useMutation({
        mutationFn: (input: { id: string | null; name: string; text: string; folderId: string | null }) => (input.id ? updateResume(input.id, { name: input.name, text: input.text, folder_id: input.folderId }) : createResume({ name: input.name, text: input.text, folder_id: input.folderId })),
        onSuccess: async (written) => {
            queryClient.setQueryData(queryKeys.resume(written.id), written);
            queryClient.setQueryData<ResumeSummary[]>(queryKeys.resumes, (list) => {
                const current = list ?? [];
                return current.some((row) => row.id === written.id) ? current.map((row) => (row.id === written.id ? written : row)) : [written, ...current];
            });
            await queryClient.invalidateQueries({ queryKey: queryKeys.resumeReview(written.id) });
        },
    });
    const deleteMutation = useMutation({
        mutationFn: deleteResume,
        onSuccess: (_data, id) => {
            queryClient.setQueryData<ResumeSummary[]>(queryKeys.resumes, (list) => (list ?? []).filter((row) => row.id !== id));
            queryClient.removeQueries({ queryKey: queryKeys.resume(id) });
            queryClient.removeQueries({ queryKey: queryKeys.resumeReview(id) });
        },
    });
    const reviewMutation = useMutation({
        mutationFn: reviewResume,
        onSuccess: (result, id) => {
            queryClient.setQueryData(queryKeys.resumeReview(id), result);
        },
    });
    const rewriteMutation = useMutation({
        mutationFn: ({ id, source }: { id: string; source: string }) => retryRewrite(id, source),
        onSuccess: (result, { id }) => {
            queryClient.setQueryData(queryKeys.resumeReview(id), result);
        },
    });
    const extractMutation = useMutation({ mutationFn: extractResume });
    const folderMutation = useMutation({
        mutationFn: createFolder,
        onSuccess: (created) => {
            queryClient.setQueryData<Folder[]>(queryKeys.folders, (list) => [...(list ?? []), created]);
        },
    });

    const dirty = draft.id === null ? Boolean(draft.name.trim() || draft.text.trim()) : saved !== null && (draft.name !== saved.name || draft.text !== saved.text);
    const latex = isLatex(draft.text);
    const suggestions = useMemo(() => (review?.rewrites ?? []).filter((line) => !finished.has(line.source)), [review, finished]);
    const visible = compact ? [tab] : PANELS.filter((panel) => layout.shown[panel]);
    const showEditor = visible.includes("editor");
    const empty = !pasting && draft.text.trim() === "";
    const mass = visible.reduce((sum, panel) => sum + layout.widths[panel], 0) || 1;
    const share = (panel: Panel) => (layout.widths[panel] / mass) * 100;
    const pairShare = (left: Panel, right: Panel) => {
        const pair = layout.widths[left] + layout.widths[right];
        return Math.round((layout.widths[left] / pair) * 100);
    };
    const minPair = (left: Panel, right: Panel) => {
        const pair = layout.widths[left] + layout.widths[right];
        return Math.round((Math.min(MIN_SHARE * mass, pair / 2) / pair) * 100);
    };
    const words = draft.text.trim() ? draft.text.trim().split(/\s+/).length : 0;
    const status = busy ? { kind: "busy", label: "Working" } : dirty ? { kind: "dirty", label: "Unsaved changes" } : draft.id === null ? { kind: "draft", label: "Draft" } : { kind: "saved", label: "Saved" };

    useEffect(() => {
        if (draft.text.trim() !== "") setPasting(false);
    }, [draft.text]);

    useEffect(() => {
        if (wasEmpty.current && !empty) {
            window.requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>('textarea[name="resume-source"]')?.focus());
        }
        wasEmpty.current = empty;
    }, [empty]);

    useEffect(() => {
        if (!dirty) return;
        function warn(event: BeforeUnloadEvent) {
            event.preventDefault();
            event.returnValue = "";
        }
        window.addEventListener("beforeunload", warn);
        return () => window.removeEventListener("beforeunload", warn);
    }, [dirty]);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            try {
                localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout));
            } catch {
                return;
            }
        }, 150);
        return () => window.clearTimeout(timer);
    }, [layout]);

    useEffect(() => {
        if (!compact && drawerOpen) setDrawerOpen(false);
    }, [compact, drawerOpen]);

    useEffect(() => {
        if (!compact || !drawerOpen) return;
        function key(event: KeyboardEvent) {
            if (event.key !== "Escape" || event.defaultPrevented || commandsOpen || keymapOpen || settingsOpen) return;
            event.preventDefault();
            setDrawerOpen(false);
        }
        window.addEventListener("keydown", key);
        return () => window.removeEventListener("keydown", key);
    }, [compact, drawerOpen, commandsOpen, keymapOpen, settingsOpen]);

    useEffect(() => {
        try {
            localStorage.setItem(TREE_KEY, JSON.stringify([...expanded]));
        } catch {
            return;
        }
    }, [expanded]);

    useEffect(() => {
        if (folders.length === 0) return;
        const known = new Set(folders.map((folder) => folder.id));
        const fill = ![...tree].some((id) => known.has(id)) && !defaultedTree.current;
        if (fill) defaultedTree.current = true;
        const trail = folderTrail(folders, draft.folderId);
        setExpanded((current) => {
            const next = new Set([...current].filter((id) => known.has(id)));
            if (fill) for (const id of defaultExpanded(folders, rows)) next.add(id);
            for (const id of trail) next.add(id);
            return next.size === current.size && [...next].every((id) => current.has(id)) ? current : next;
        });
    }, [tree, folders, rows, draft.folderId]);

    const resetHistory = useCallback(() => {
        setPast([]);
        setFuture([]);
    }, []);

    const expire = useCallback(() => {
        setExpired(true);
        void queryClient.invalidateQueries({ queryKey: queryKeys.session });
    }, [queryClient]);

    const load = useCallback(
        async (list: ResumeSummary[] | undefined) => {
            setError(null);
            const first = list?.[0];
            if (!first) {
                setSaved(null);
                return;
            }
            try {
                const full = await queryClient.query({ ...resumeQueryOptions(first.id), staleTime: 0 });
                setDraft({ id: full.id, name: full.name, text: full.text, folderId: full.folder_id });
                setSaved({ name: full.name, text: full.text });
            } catch (problem) {
                if (problem instanceof ApiError && problem.status === 401) expire();
                else setError(LOAD_ERROR);
            }
        },
        [queryClient, expire],
    );

    useEffect(() => {
        if (bootstrapped.current || !resumesQuery.isSuccess) return;
        bootstrapped.current = true;
        void load(resumesQuery.data);
    }, [load, resumesQuery.data, resumesQuery.isSuccess]);

    useEffect(() => {
        const errors = [resumesQuery.error, foldersQuery.error];
        if (errors.some((problem) => problem instanceof ApiError && problem.status === 401)) {
            expire();
            return;
        }
        if (errors.some((problem) => problem !== null)) setError(LOAD_ERROR);
    }, [resumesQuery.error, foldersQuery.error, expire]);

    useEffect(() => {
        if (email !== null) setExpired(false);
    }, [email]);

    useEffect(() => {
        const message = takeAdoptNotice();
        if (message) setNotice(message);
    }, []);

    async function retryLoad() {
        setError(null);
        const [fetched] = await Promise.all([resumesQuery.refetch(), foldersQuery.refetch()]);
        if (fetched.error) {
            setError(LOAD_ERROR);
            return;
        }
        await load(fetched.data);
    }

    useEffect(() => {
        if (previousDraftId.current === draft.id) return;
        previousDraftId.current = draft.id;
        setReviewError(null);
        setFinished(new Set());
    }, [draft.id]);

    function toggleVim() {
        const next = !vim;
        setVim(next);
        setVimMode("normal");
        try {
            localStorage.setItem(VIM_KEY, next ? "1" : "0");
        } catch {
            return;
        }
    }

    function openSettings() {
        setKeymapOpen(false);
        setSettingsOpen(true);
    }

    function setDesktopExplorer(open: boolean) {
        setExplorerOpen(open);
        try {
            localStorage.setItem(EXPLORER_KEY, open ? "1" : "0");
        } catch {
            return;
        }
    }

    function toggleExplorer() {
        if (compact) {
            setDrawerOpen((value) => !value);
            return;
        }
        setDesktopExplorer(!explorerOpen);
    }

    function closeExplorer() {
        if (compact) setDrawerOpen(false);
        else setDesktopExplorer(false);
    }

    function changeKeymap(next: VimKeymapConfig) {
        setKeymap(next);
        saveVimKeymap(next);
    }

    function resetKeymap() {
        setKeymap(resetVimKeymap());
    }

    function togglePanel(panel: Panel) {
        if (compact) {
            setTab(panel);
            return;
        }
        setLayout((current) => {
            const showing = !current.shown[panel];
            const shown = { ...current.shown, [panel]: showing };
            if (!PANELS.some((next) => shown[next])) return current;
            const widths = { ...current.widths };
            if (showing) {
                for (const next of PANELS) if (next !== panel && current.shown[next]) widths[next] *= 1 - SHOW_SHARE;
                widths[panel] = SHOW_SHARE;
            }
            return { shown, widths: normalize(widths, shown) };
        });
    }

    function resetLayout() {
        setLayout((current) => ({ shown: current.shown, widths: normalize(DEFAULT_LAYOUT.widths, current.shown) }));
    }

    function nudge(direction: number, left: Panel, right: Panel) {
        setLayout((current) => {
            const pair = current.widths[left] + current.widths[right];
            const floor = Math.min(MIN_SHARE * mass, pair / 2);
            const step = pair * 0.02;
            const at = Math.min(pair - floor, Math.max(floor, current.widths[left] + direction * step));
            return { ...current, widths: { ...current.widths, [left]: at, [right]: pair - at } };
        });
    }

    function startResize(event: PointerEvent<HTMLDivElement>, left: Panel, right: Panel) {
        event.preventDefault();
        const rect = columns.current?.getBoundingClientRect();
        if (!rect) return;
        const startX = event.clientX;
        const start = { ...layout.widths };
        const pair = start[left] + start[right];
        const floor = Math.min(MIN_SHARE * mass, pair / 2);

        const move = (next: globalThis.PointerEvent) => {
            const delta = ((next.clientX - startX) / rect.width) * mass;
            const at = Math.min(pair - floor, Math.max(floor, start[left] + delta));
            setLayout((current) => ({ ...current, widths: { ...current.widths, [left]: at, [right]: pair - at } }));
        };
        const stop = () => {
            window.removeEventListener("pointermove", move);
            window.removeEventListener("pointerup", stop);
            document.body.classList.remove("resizing");
        };
        document.body.classList.add("resizing");
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", stop);
    }

    function remember(source?: string) {
        setPast((list) => [...list.slice(-(MAX_UNDO - 1)), { text: draft.text, source }]);
        setFuture([]);
    }

    function editText(text: string) {
        if (text.length > MAX_CHARS) {
            setNotice(`A resume holds up to ${MAX_CHARS.toLocaleString()} characters. Shorten it to keep editing.`);
            return;
        }
        const now = Date.now();
        if (now - burst.current > BURST_MS) remember();
        burst.current = now;
        setDraft((current) => ({ ...current, text }));
    }

    function undo() {
        const last = past[past.length - 1];
        if (!last) return;
        setPast((list) => list.slice(0, -1));
        setFuture((list) => [...list.slice(-(MAX_UNDO - 1)), { text: draft.text, source: last.source }]);
        burst.current = 0;
        setHover(null);
        setDraft((current) => ({ ...current, text: last.text }));
        if (last.source) finish(last.source, false);
    }

    function redo() {
        const next = future[future.length - 1];
        if (!next) return;
        setFuture((list) => list.slice(0, -1));
        setPast((list) => [...list.slice(-(MAX_UNDO - 1)), { text: draft.text, source: next.source }]);
        burst.current = 0;
        setHover(null);
        setDraft((current) => ({ ...current, text: next.text }));
        if (next.source) finish(next.source, true);
    }

    function finish(source: string, done: boolean) {
        setFinished((set) => {
            if (set.has(source) === done) return set;
            const next = new Set(set);
            if (done) next.add(source);
            else next.delete(source);
            return next;
        });
    }

    useEffect(() => {
        function key(event: KeyboardEvent) {
            if (keymapOpen || settingsOpen) return;
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
                event.preventDefault();
                setCommandsOpen((value) => !value);
                return;
            }
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "b") {
                event.preventDefault();
                toggleExplorer();
                return;
            }
            const { action, prevent } = shortcut(event, showEditor, dirty, busy);
            if (!prevent) return;
            if ((action === "undo" || action === "redo") && (event.target as HTMLElement | null)?.tagName === "INPUT") return;
            event.preventDefault();
            if (action === "save") void save();
            else if (action === "redo") redo();
            else if (action === "undo") undo();
        }
        window.addEventListener("keydown", key);
        return () => window.removeEventListener("keydown", key);
    });

    async function pick(file: File | undefined) {
        if (!file || busy) return;
        if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") {
            setError("That isn't a PDF. Drop a PDF, or paste it instead.");
            return;
        }
        setBusy(true);
        setError(null);
        setNotice(null);
        const folderId = draft.id === null ? draft.folderId : null;
        try {
            const got = await extractMutation.mutateAsync(file);
            setDraft({ id: null, name: file.name.replace(/\.pdf$/i, "").slice(0, 80), text: got.text, folderId });
            setSaved(null);
            setPasting(true);
            resetHistory();
            setNotice(got.truncated ? `Read the first ${got.pages} pages. Check the text and fix anything missing. Not saved yet.` : "Read the PDF. Check the text, then Save. Not saved yet.");
        } catch (problem) {
            setError(problem instanceof ApiError ? problem.message : "Could not import that PDF.");
        } finally {
            setBusy(false);
        }
    }

    async function save() {
        const name = draft.name.trim() || "Untitled resume";
        if (!draft.text.trim()) {
            setError("A resume needs some text.");
            return;
        }
        setBusy(true);
        setError(null);
        try {
            const written = await saveMutation.mutateAsync({ id: draft.id, name, text: draft.text, folderId: draft.folderId });
            setDraft({ id: written.id, name: written.name, text: written.text, folderId: written.folder_id });
            setSaved({ name: written.name, text: written.text });
            setExpanded((current) => addExpanded(current, folderTrail(folders, written.folder_id)));
            setPasting(false);
            setNotice(null);
            setReviewError(null);
            setFinished(new Set());
        } catch (problem) {
            setError(problem instanceof ApiError ? problem.message : "Could not save this resume.");
        } finally {
            setBusy(false);
        }
    }

    function confirmDiscard() {
        return !dirty || confirm("Discard these unsaved changes?");
    }

    async function open(id: string, force = false) {
        if (draft.id === id) return;
        if (!force && !confirmDiscard()) return;
        setError(null);
        setNotice(null);
        setPasting(false);
        try {
            const full = await queryClient.query({ ...resumeQueryOptions(id), staleTime: 0 });
            setDraft({ id: full.id, name: full.name, text: full.text, folderId: full.folder_id });
            setSaved({ name: full.name, text: full.text });
            setExpanded((current) => addExpanded(current, folderTrail(folders, full.folder_id)));
            resetHistory();
        } catch (problem) {
            setError(problem instanceof ApiError ? problem.message : "Could not open that resume.");
        }
    }

    function changeTheme(next: ThemePref) {
        saveTheme(next, palette);
        setTheme(next);
    }

    function changePalette(next: PaletteId) {
        const info = paletteById(next);
        savePalette(info.id);
        if (info.id === DEFAULT_PALETTE) {
            saveTheme(theme, info.id);
            setPalette(info.id);
            return;
        }
        saveTheme(info.mode, info.id);
        setTheme(info.mode);
        setPalette(info.id);
    }

    function loadSample() {
        setDraft({ id: null, name: SAMPLE_NAME, text: SAMPLE_RESUME, folderId: draft.id === null ? draft.folderId : null });
        setSaved(null);
        resetHistory();
        setPasting(true);
        setError(null);
        setNotice("Loaded a sample resume. Save to compile the PDF.");
    }

    function startNew(folderId: string | null = null): boolean {
        if (!confirmDiscard()) return false;
        setDraft({ ...EMPTY, folderId });
        setSaved(null);
        resetHistory();
        setPasting(false);
        setError(null);
        setNotice(null);
        return true;
    }

    function newFileIn(folderId: string | null) {
        if (!startNew(folderId)) return;
        if (folderId !== null) setExpanded((current) => addExpanded(current, folderTrail(folders, folderId)));
        window.requestAnimationFrame(() => {
            titleRef.current?.focus();
            titleRef.current?.select();
        });
    }

    function toggleFolder(id: string) {
        setExpanded((current) => {
            const next = new Set(current);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    }

    async function makeFolder(name: string, parentId: string | null): Promise<string | null> {
        setError(null);
        try {
            await folderMutation.mutateAsync({ name, parentId });
            if (parentId !== null) setExpanded((current) => addExpanded(current, folderTrail(folders, parentId)));
            return null;
        } catch (problem) {
            const message = problem instanceof ApiError ? problem.message : "Could not create that folder.";
            setError(message);
            return message;
        }
    }

    function discard() {
        if (!confirmDiscard()) return;
        setDraft(EMPTY);
        draftRef.current = EMPTY;
        setSaved(null);
        resetHistory();
        setPasting(false);
        setNotice(null);
        void load(resumesQuery.data);
    }

    async function remove() {
        if (!draft.id || !confirm(`Delete "${draft.name}"?`)) return;
        setBusy(true);
        setError(null);
        try {
            await deleteMutation.mutateAsync(draft.id);
            const rest = rows.filter((row) => row.id !== draft.id);
            setDraft(EMPTY);
            setSaved(null);
            resetHistory();
            setPasting(false);
            setNotice(null);
            if (rest.length) await open(rest[0].id, true);
        } catch (problem) {
            setError(problem instanceof ApiError ? problem.message : "Could not delete that resume.");
        } finally {
            setBusy(false);
        }
    }

    async function reviewCurrent() {
        if (!draft.id) return;
        setReviewing(true);
        setReviewError(null);
        setFinished(new Set());
        try {
            await reviewMutation.mutateAsync(draft.id);
        } catch (problem) {
            setReviewError(problem instanceof ApiError ? problem.message : "Could not review this resume.");
        } finally {
            setReviewing(false);
        }
    }

    async function retryEdit(source: string) {
        if (!draft.id) return;
        setReviewError(null);
        try {
            await rewriteMutation.mutateAsync({ id: draft.id, source });
        } catch (problem) {
            setReviewError(problem instanceof ApiError ? problem.message : "Could not retry that edit.");
        }
    }

    function applyRewrite(source: string, rewrite: string) {
        const next = replaceLine(draft.text, source, rewrite);
        if (next === null) return false;
        if (next.length > MAX_CHARS) {
            setNotice(`That edit would pass the ${MAX_CHARS.toLocaleString()} character limit.`);
            return false;
        }
        remember(source);
        burst.current = 0;
        setHover(null);
        setDraft((current) => ({ ...current, text: next }));
        return true;
    }

    function convertToLatex() {
        const next = toLatex(draft.text);
        if (next.length > MAX_CHARS) {
            setNotice(`Converting adds the LaTeX preamble and would pass the ${MAX_CHARS.toLocaleString()} character limit. Remove some text first.`);
            return;
        }
        remember();
        burst.current = 0;
        setHover(null);
        setDraft((current) => ({ ...current, text: next }));
        setNotice("Converted to LaTeX. Check the structure, then Save.");
    }

    useEffect(() => {
        void loadProvider()
            .then(() => {
                setProvider(currentProvider());
                setStoredKey(keyOnServer());
            })
            .catch((problem) => setReviewError(problem instanceof ApiError ? problem.message : "Could not load provider settings."));
    }, []);

    useEffect(
        () => () => {
            window.clearTimeout(providerTimer.current);
            if (pendingProvider.current) void saveProvider(pendingProvider.current).catch(() => undefined);
        },
        [],
    );

    function updateProvider(next: Provider) {
        setProvider(next);
        pendingProvider.current = next;
        window.clearTimeout(providerTimer.current);
        providerTimer.current = window.setTimeout(() => {
            const pending = pendingProvider.current;
            pendingProvider.current = null;
            if (!pending) return;
            void saveProvider(pending)
                .then(() => setStoredKey(keyOnServer()))
                .catch((problem) => setReviewError(problem instanceof ApiError ? problem.message : "Could not save provider settings."));
        }, 600);
    }

    const commands: Command[] = [
        { id: "save", group: "Actions", label: "Save", hint: `${MOD} S`, icon: <Save size={16} />, disabled: busy || !dirty, run: () => void save() },
        { id: "review", group: "Actions", label: "Review resume", icon: <Sparkles size={16} />, disabled: busy || draft.id === null || dirty, run: () => void reviewCurrent() },
        { id: "vim", group: "Actions", label: "Toggle Vim mode", hint: vim ? "On" : "Off", keywords: "vim modal keyboard editor", icon: <Code size={16} />, run: toggleVim },
        {
            id: "keymap",
            group: "Actions",
            label: "Edit Vim keymap",
            keywords: "vim bindings remap keys",
            icon: <Keyboard size={16} />,
            run: () => setKeymapOpen(true),
        },
        { id: "settings", group: "Actions", label: "Open settings", keywords: "preferences options configuration appearance account", icon: <Gear size={16} />, run: openSettings },
    ];
    if (!latex && draft.text.trim() !== "") commands.push({ id: "convert", group: "Actions", label: "Convert to LaTeX", icon: <Wand size={16} />, run: convertToLatex });
    if (draft.id) commands.push({ id: "new", group: "Actions", label: "New resume", icon: <Plus size={16} />, run: () => startNew() });
    if (empty) commands.push({ id: "sample", group: "Actions", label: "Try a sample", keywords: "sample resume example", icon: <FileText size={16} />, disabled: busy, run: loadSample });
    if (draft.id) commands.push({ id: "delete", group: "Actions", label: "Delete resume", icon: <Trash size={16} />, disabled: busy, run: () => void remove() });
    commands.push(email ? { id: "signout", group: "Actions", label: "Sign out", icon: <LogOut size={16} />, run: () => void signOut() } : { id: "signin", group: "Actions", label: "Sign in", icon: <User size={16} />, run: () => window.location.assign("/login") });
    for (const panel of PANELS) {
        commands.push({
            id: `pane-${panel}`,
            group: "Panes",
            label: compact ? `Switch to ${PANEL_LABEL[panel]}` : layout.shown[panel] ? `Hide ${PANEL_LABEL[panel]}` : `Show ${PANEL_LABEL[panel]}`,
            icon: panel === "editor" ? <Code size={16} /> : panel === "pdf" ? <Eye size={16} /> : <Sparkles size={16} />,
            run: () => togglePanel(panel),
        });
    }
    commands.push({ id: "explorer", group: "Panes", label: "Toggle file explorer", hint: `${MOD} B`, keywords: "files sidebar tree explorer", icon: <FolderIcon size={16} />, run: toggleExplorer });
    if (!compact) commands.push({ id: "reset-layout", group: "Panes", label: "Reset pane layout", icon: <RotateCw size={16} />, run: resetLayout });
    for (const row of rows) {
        if (row.id === draft.id) continue;
        commands.push({ id: `open-${row.id}`, group: "Resumes", label: row.name, hint: "Open", icon: <FileText size={16} />, run: () => void open(row.id) });
    }
    commands.push({
        id: "theme",
        group: "Appearance",
        label: "Switch theme",
        hint: THEME_LABEL[theme],
        keywords: "theme dark light auto appearance",
        icon: theme === "system" ? <Monitor size={16} /> : theme === "light" ? <Sun size={16} /> : <Moon size={16} />,
        run: () => changeTheme(nextTheme(theme)),
    });

    const signOut = async () => {
        try {
            await logout();
        } catch (problem) {
            setError(problem instanceof ApiError ? problem.message : "Could not sign out. Check your connection, then try again.");
            return;
        }
        queryClient.clear();
        window.location.assign("/");
    };

    if (loading) {
        return (
            <div className="studio">
                <main className="stage" id="resume-content" tabIndex={-1}>
                    <div className="pane-body pane-empty">
                        <p className="hint">Loading your resumes…</p>
                    </div>
                </main>
            </div>
        );
    }

    const accountRow = email ? (
        <button type="button" className="switcher-row account" title={email} aria-label={`Sign out (${email})`} onClick={() => void signOut()}>
            <LogOut size={15} />
            <span>Sign out</span>
        </button>
    ) : (
        <Link className="switcher-row" to="/login" aria-label="Sign in">
            <User size={15} />
            <span>Sign in</span>
        </Link>
    );

    const compactFooter = compact ? (
        <>
            <ThemeToggle pref={theme} palette={palette} onModeChange={changeTheme} onPaletteChange={changePalette} />
            {accountRow}
        </>
    ) : undefined;

    return (
        <div className="studio">
            <a className="skip-link" href="#resume-content">
                Skip to content
            </a>
            <aside className="rail">
                <div className="rail-brand">
                    <Logo />
                </div>
                <button type="button" className="btn icon quiet" aria-label="Files" aria-pressed={explorerOpen} aria-keyshortcuts="Control+B Meta+B" title={`Files (${MOD} B)`} onClick={toggleExplorer}>
                    <FolderIcon size={16} />
                </button>
                {draft.id && (
                    <button type="button" className="btn icon quiet" aria-label="New resume" title="+ New" onClick={() => startNew()}>
                        <Plus size={16} />
                    </button>
                )}
                <div className="rail-foot">
                    {!compact && (
                        <>
                            <ThemeToggle pref={theme} palette={palette} onModeChange={changeTheme} onPaletteChange={changePalette} />
                            {accountRow}
                        </>
                    )}
                    <button type="button" className="btn icon quiet" aria-label="Settings" aria-haspopup="dialog" aria-expanded={settingsOpen} title="Settings" onClick={openSettings}>
                        <Gear size={16} />
                    </button>
                </div>
            </aside>
            {(compact ? drawerOpen : explorerOpen) && (
                <>
                    {compact && <button type="button" className="explorer-scrim" aria-label="Close explorer" tabIndex={-1} onClick={closeExplorer} />}
                    <Explorer
                        folders={folders}
                        rows={rows}
                        activeId={draft.id}
                        dirty={dirty}
                        expanded={expanded}
                        onCreateFolder={makeFolder}
                        onNewFile={newFileIn}
                        onToggleFolder={toggleFolder}
                        onOpen={(id) => void open(id)}
                        onClose={closeExplorer}
                        onCollapseAll={() => setExpanded(new Set())}
                        compact={compact}
                        footer={compactFooter}
                    />
                </>
            )}
            <main className="stage" id="resume-content" tabIndex={-1}>
                <h1 className="sr-only">{draft.name.trim() || "Untitled resume"}</h1>
                <header className="topbar">
                    {compact && (
                        <button type="button" className="btn icon quiet topbar-explorer" aria-label="Toggle file explorer" aria-pressed={drawerOpen} aria-keyshortcuts="Control+B Meta+B" title={`Files (${MOD} B)`} onClick={toggleExplorer}>
                            <Menu size={16} />
                        </button>
                    )}
                    <div className="title-wrap">
                        <input ref={titleRef} name="name" className="title-input" value={draft.name} maxLength={80} placeholder="Untitled resume" aria-label="Resume name" autoComplete="off" onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))} />
                    </div>
                    <div className="topbar-tools">
                        {!compact && (
                            <fieldset className="pane-seg" aria-label="Panes">
                                <legend className="sr">Panes</legend>
                                {PANELS.map((panel) => {
                                    const on = layout.shown[panel];
                                    return (
                                        <button key={panel} type="button" className={on ? "on" : ""} aria-pressed={on} onClick={() => togglePanel(panel)}>
                                            {panel === "editor" ? <Code size={14} /> : panel === "pdf" ? <Eye size={14} /> : <Sparkles size={14} />}
                                            {PANEL_LABEL[panel]}
                                        </button>
                                    );
                                })}
                            </fieldset>
                        )}
                        <button type="button" className="cmd-trigger" aria-label="Commands" aria-keyshortcuts="Control+K Meta+K" onClick={() => setCommandsOpen(true)}>
                            <Search size={15} />
                            <span className="cmd-label">Commands</span>
                            <kbd>{MOD} K</kbd>
                        </button>
                        {compact && (
                            <button type="button" className="btn icon quiet" aria-label="Settings" aria-haspopup="dialog" aria-expanded={settingsOpen} title="Settings" onClick={openSettings}>
                                <Gear size={16} />
                            </button>
                        )}
                        <button type="button" className="btn primary save" disabled={busy || !dirty} title="Save (Ctrl/Cmd+S)" aria-keyshortcuts="Control+S Meta+S" onClick={() => void save()}>
                            <Save size={15} />
                            <span>{saveMutation.isPending ? "Saving…" : "Save"}</span>
                        </button>
                    </div>
                </header>

                {offline && (
                    <p className="banner error" role="alert">
                        <AlertTriangle size={16} />
                        <span>
                            Cannot reach the server. Nothing saved has been lost.{" "}
                            <button type="button" className="btn link" onClick={() => void sessionQuery.refetch()}>
                                Retry
                            </button>
                        </span>
                    </p>
                )}

                {expired && !offline && (
                    <p className="banner error" role="alert">
                        <AlertTriangle size={16} />
                        <span>
                            Your session expired.{" "}
                            <Link className="btn link" to="/login">
                                Sign in again
                            </Link>
                        </span>
                    </p>
                )}

                {(error || notice) && !offline && (
                    <p className={error ? "banner error" : "banner notice"} role={error ? "alert" : "status"}>
                        {error ? <AlertTriangle size={16} /> : <Info size={16} />}
                        <span>
                            {error ?? notice}
                            {error === LOAD_ERROR && (
                                <>
                                    {" "}
                                    <button type="button" className="btn link" onClick={() => void retryLoad()}>
                                        Retry
                                    </button>
                                </>
                            )}
                        </span>
                    </p>
                )}

                <div className="columns" ref={columns}>
                    {visible.map((panel, index) => {
                        const left = index > 0 ? visible[index - 1] : null;
                        const min = left ? minPair(left, panel) : 0;
                        return (
                            <Fragment key={panel}>
                                {left && (
                                    // biome-ignore lint/a11y/useSemanticElements: a focusable splitter needs pointer and key handlers
                                    <div
                                        className="splitter"
                                        role="separator"
                                        aria-orientation="vertical"
                                        aria-label={`Resize ${PANEL_LABEL[left]} and ${PANEL_LABEL[panel]} panes`}
                                        aria-valuenow={pairShare(left, panel)}
                                        aria-valuemin={min}
                                        aria-valuemax={100 - min}
                                        tabIndex={0}
                                        title="Drag to resize. Double-click to reset."
                                        onPointerDown={(event) => startResize(event, left, panel)}
                                        onDoubleClick={resetLayout}
                                        onKeyDown={(event) => {
                                            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
                                            event.preventDefault();
                                            nudge(event.key === "ArrowLeft" ? -1 : 1, left, panel);
                                        }}
                                    />
                                )}
                                <section className="pane" style={{ "--share": `${share(panel)}%` } as CSSProperties}>
                                    {panel === "editor" && (
                                        <>
                                            <div className="pane-bar">
                                                <span className="pane-label">
                                                    <Code size={14} />
                                                    Editor
                                                </span>
                                                <div className="actions">
                                                    <button type="button" className="btn quiet vim-toggle" aria-pressed={vim} aria-label={vim ? "Disable Vim mode" : "Enable Vim mode"} title={vim ? "Disable Vim mode" : "Enable Vim mode"} onClick={toggleVim}>
                                                        VIM
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="btn icon quiet"
                                                        aria-label="Edit Vim keymap"
                                                        title="Edit Vim keymap"
                                                        onClick={() => {
                                                            setSettingsOpen(false);
                                                            setKeymapOpen(true);
                                                        }}
                                                    >
                                                        <Keyboard size={15} />
                                                    </button>
                                                    {!latex && draft.text.trim() !== "" && (
                                                        <button type="button" className="btn quiet convert" aria-label="Convert to LaTeX" title="Convert to LaTeX" onClick={convertToLatex}>
                                                            <Wand size={15} />
                                                            <span className="btn-label">Convert to LaTeX</span>
                                                        </button>
                                                    )}
                                                    <button type="button" className="btn icon quiet" disabled={busy || past.length === 0} aria-label="Undo" title="Undo (Ctrl/Cmd+Z)" aria-keyshortcuts="Control+Z Meta+Z" onClick={undo}>
                                                        <Undo size={15} />
                                                    </button>
                                                    <button type="button" className="btn icon quiet" disabled={busy || future.length === 0} aria-label="Redo" title="Redo (Ctrl/Cmd+Shift+Z)" aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z" onClick={redo}>
                                                        <Redo size={15} />
                                                    </button>
                                                    {draft.id ? (
                                                        <button type="button" className="btn icon quiet danger" disabled={busy} aria-label="Delete" title="Delete" onClick={() => void remove()}>
                                                            <Trash size={15} />
                                                        </button>
                                                    ) : (
                                                        <button type="button" className="btn quiet" disabled={busy || !dirty} onClick={discard}>
                                                            {dirty ? "Discard" : "Cancel"}
                                                        </button>
                                                    )}
                                                </div>
                                                {vim && (
                                                    <button
                                                        type="button"
                                                        className={`vim-badge vim-chip vim-${vimMode}`}
                                                        aria-label="Switch to Vim normal mode"
                                                        title="Switch to normal mode (Esc)"
                                                        onClick={() => {
                                                            setVimMode("normal");
                                                            editorRef.current?.toNormal();
                                                        }}
                                                    >
                                                        {VIM_MODE_TEXT[vimMode]}
                                                    </button>
                                                )}
                                            </div>
                                            {empty ? (
                                                <div className="pane-body pane-empty">
                                                    <label
                                                        className={dropping ? "dropzone dropping" : "dropzone"}
                                                        onDragOver={(event) => {
                                                            event.preventDefault();
                                                            setDropping(true);
                                                        }}
                                                        onDragLeave={(event) => {
                                                            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropping(false);
                                                        }}
                                                        onDrop={(event) => {
                                                            event.preventDefault();
                                                            setDropping(false);
                                                            void pick(event.dataTransfer.files?.[0]);
                                                        }}
                                                    >
                                                        <span className="drop-icon" aria-hidden="true">
                                                            <Upload size={22} />
                                                        </span>
                                                        <span className="dropzone-title">{dropping ? "Drop it" : busy ? "Reading the PDF…" : "Drop PDF"}</span>
                                                        <span className="drop-hint">Drop a PDF to extract editable text</span>
                                                        <input
                                                            type="file"
                                                            className="sr"
                                                            accept="application/pdf,.pdf"
                                                            disabled={busy}
                                                            onChange={(event) => {
                                                                const file = event.target.files?.[0];
                                                                event.target.value = "";
                                                                void pick(file);
                                                            }}
                                                        />
                                                    </label>
                                                    <span className="empty-alt" aria-hidden="true">
                                                        or
                                                    </span>
                                                    <div className="empty-actions">
                                                        <button type="button" className="btn" disabled={busy} onClick={() => setPasting(true)}>
                                                            Paste resume instead
                                                        </button>
                                                        <button type="button" className="btn sample" disabled={busy} onClick={loadSample}>
                                                            <Sparkles size={13} />
                                                            Try a sample
                                                        </button>
                                                    </div>
                                                </div>
                                            ) : (
                                                <CodeEditor
                                                    ref={editorRef}
                                                    value={draft.text}
                                                    latex={latex}
                                                    marks={review?.lines ?? []}
                                                    suggestions={suggestions}
                                                    ghost={hover}
                                                    focus={focus}
                                                    placeholder="Paste your resume here…"
                                                    vim={vim}
                                                    keymap={keymap}
                                                    onVimMode={setVimMode}
                                                    onUndo={undo}
                                                    onRedo={redo}
                                                    onChange={editText}
                                                />
                                            )}
                                        </>
                                    )}
                                    {panel === "pdf" &&
                                        (saved && isLatex(saved.text) ? (
                                            <Preview key={draft.id ?? "new"} text={saved.text} stale={dirty} />
                                        ) : (
                                            <>
                                                <div className="pane-bar pane-bar-plain">
                                                    <span className="pane-label">
                                                        <Eye size={14} />
                                                        Preview
                                                    </span>
                                                </div>
                                                <div className="pane-body pane-empty">
                                                    <span className="empty-badge" aria-hidden="true">
                                                        <FileText size={22} />
                                                    </span>
                                                    <p className="hint">{latex ? "Save to see the preview." : "Convert the text to LaTeX to see the preview."}</p>
                                                </div>
                                            </>
                                        ))}
                                    {panel === "review" && (
                                        <>
                                            <div className="pane-bar pane-bar-plain">
                                                <span className="pane-label review-label">
                                                    <Sparkles size={14} />
                                                    Review
                                                </span>
                                            </div>
                                            <div className="pane-body">
                                                <ReviewPanel
                                                    review={review}
                                                    busy={reviewing}
                                                    error={reviewError}
                                                    dirty={dirty}
                                                    saved={draft.id !== null}
                                                    provider={provider}
                                                    storedKey={storedKey}
                                                    account={email !== null}
                                                    onProvider={updateProvider}
                                                    onReview={() => void reviewCurrent()}
                                                    onApply={applyRewrite}
                                                    onRetry={(source) => void retryEdit(source)}
                                                    onDismiss={(source) => finish(source, true)}
                                                    onFocusLine={(quote) => setFocus((current) => ({ quote, n: (current?.n ?? 0) + 1 }))}
                                                    onHover={setHover}
                                                    suggestions={suggestions}
                                                />
                                            </div>
                                        </>
                                    )}
                                </section>
                            </Fragment>
                        );
                    })}
                </div>
                {compact && (
                    <nav className="mobile-nav" aria-label="Panes">
                        {PANELS.map((panel) => {
                            const on = tab === panel;
                            return (
                                <button key={panel} type="button" className={on ? "on" : ""} aria-pressed={on} onClick={() => togglePanel(panel)}>
                                    {panel === "editor" ? <Code size={18} /> : panel === "pdf" ? <Eye size={18} /> : <Sparkles size={18} />}
                                    <span>{PANEL_LABEL[panel]}</span>
                                </button>
                            );
                        })}
                    </nav>
                )}
                {compact && (
                    <span className="sr-only" role="status" aria-live="polite">
                        {status.label}
                    </span>
                )}
                <footer className="statusbar">
                    <span className="status-item" role="status" aria-live="polite">
                        <span className={`status-dot ${status.kind}`} aria-hidden="true" />
                        {status.label}
                    </span>
                    {vim && !compact && <span className={`status-item vim-badge vim-${vimMode}`}>{VIM_LABEL[vimMode]}</span>}
                    <span className="status-item">{latex ? "LaTeX" : "Plain text"}</span>
                    <span className="status-item">{draft.text.length.toLocaleString()} chars</span>
                    <span className="status-item">{words.toLocaleString()} words</span>
                    <span className="status-spacer" />
                    <span className="status-item status-shortcut">
                        <kbd>{MOD} S</kbd> Save
                    </span>
                    <span className="status-item status-shortcut">
                        <kbd>{MOD} K</kbd> Commands
                    </span>
                </footer>
            </main>
            <CommandPalette open={commandsOpen} commands={commands} onClose={() => setCommandsOpen(false)} />
            <VimKeymap open={keymapOpen} keymap={keymap} onChange={changeKeymap} onReset={resetKeymap} onClose={() => setKeymapOpen(false)} />
            <Settings
                open={settingsOpen}
                covered={keymapOpen}
                onClose={() => setSettingsOpen(false)}
                pref={theme}
                palette={palette}
                onModeChange={changeTheme}
                onPaletteChange={changePalette}
                vim={vim}
                onToggleVim={toggleVim}
                onEditKeymap={() => setKeymapOpen(true)}
                explorer={compact ? drawerOpen : explorerOpen}
                onToggleExplorer={toggleExplorer}
                onResetLayout={resetLayout}
                email={email}
                onSignIn={() => window.location.assign("/login")}
                onSignOut={signOut}
            />
        </div>
    );
}

function Preview({ text, stale }: { text: string; stale: boolean }) {
    const [pdf, setPdf] = useState<Uint8Array | null>(null);
    const [url, setUrl] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [zoom, setZoom] = useState(ZOOM_FIT);
    const [highlight, setHighlight] = useState(loadHighlight);
    const current = useRef<string | null>(null);
    const latest = useRef(0);
    const zoomBy = useCallback((dir: number) => setZoom((percent) => clampZoom(percent + dir * ZOOM_STEP)), []);
    const fit = useCallback(() => setZoom(ZOOM_FIT), []);
    const toggleHighlight = () =>
        setHighlight((on) => {
            const next = !on;
            try {
                localStorage.setItem(HIGHLIGHT_KEY, next ? "1" : "0");
            } catch {}
            return next;
        });

    const compile = useCallback(
        async (id: number) => {
            setBusy(true);
            setError(null);
            try {
                const blob = await compileLatex(text);
                const bytes = new Uint8Array(await blob.arrayBuffer());
                if (id !== latest.current) return;
                if (current.current) URL.revokeObjectURL(current.current);
                current.current = URL.createObjectURL(blob);
                setUrl(current.current);
                setPdf(bytes);
            } catch (problem) {
                if (id !== latest.current) return;
                setError(problem instanceof ApiError ? problem.message : "Could not compile this document.");
            } finally {
                if (id === latest.current) setBusy(false);
            }
        },
        [text],
    );

    useEffect(() => {
        void compile(++latest.current);
    }, [compile]);

    useEffect(
        () => () => {
            latest.current += 1;
            if (current.current) URL.revokeObjectURL(current.current);
        },
        [],
    );

    return (
        <>
            <div className="pane-bar">
                <span className="pane-label">
                    <Eye size={14} />
                    Preview
                </span>
                <button type="button" className="btn icon quiet highlight-toggle" aria-label="Highlight keywords" aria-pressed={highlight} title={HIGHLIGHT_HINT} onClick={toggleHighlight}>
                    <Highlight size={14} />
                </button>
                <div className="zoom">
                    <button type="button" className="btn quiet icon" aria-label="Zoom out" disabled={zoom <= ZOOM_MIN} onClick={() => zoomBy(-1)}>
                        <Minus size={14} />
                    </button>
                    <button type="button" className="btn quiet fit" aria-label={`Zoom ${zoom}%, fit to width`} onClick={fit}>
                        {zoom}%
                    </button>
                    <button type="button" className="btn quiet icon" aria-label="Zoom in" disabled={zoom >= ZOOM_MAX} onClick={() => zoomBy(1)}>
                        <Plus size={14} />
                    </button>
                </div>
                {(busy || error || !pdf || stale) && (
                    <span className="state" aria-live="polite">
                        <span className={`state-dot ${busy ? "busy" : error ? "error" : stale ? "stale" : "waiting"}`} aria-hidden="true" />
                        {busy ? "Compiling…" : error ? "Does not compile" : stale ? "Saved version" : "Waiting"}
                    </span>
                )}
                {url && !error && (
                    <a className="btn quiet end" href={url} target="_blank" rel="noreferrer">
                        <ExternalLink size={14} />
                        Open PDF
                    </a>
                )}
            </div>
            <div className="pane-body fill">
                {error ? (
                    <>
                        <pre className="log">{error}</pre>
                        <button type="button" className="btn" onClick={() => void compile(++latest.current)}>
                            Retry
                        </button>
                    </>
                ) : pdf ? (
                    <PdfView data={pdf} zoom={zoom} onZoom={zoomBy} onReset={fit} highlight={highlight} />
                ) : null}
            </div>
        </>
    );
}
