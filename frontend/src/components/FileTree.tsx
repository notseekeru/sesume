import { Fragment, type ReactNode, useEffect, useId, useMemo, useRef, useState } from "react";
import { FOLDER_NAME_MAX, type Folder, type ResumeSummary } from "../lib/api";
import { ChevronRight, FilePlus, FileText, Folder as FolderIcon, FolderPlus, Plus } from "./Icons";

interface FileTreeProps {
    folders: Folder[];
    rows: ResumeSummary[];
    activeId: string | null;
    dirty: boolean;
    expanded: Set<string>;
    onToggle: (id: string) => void;
    onOpen: (id: string) => void;
    onNewFile: (folderId: string | null) => void;
    onCreateFolder: (name: string, parentId: string | null) => Promise<string | null>;
    onClose: () => void;
}

function pushInto<T>(map: Map<string | null, T[]>, key: string | null, value: T): void {
    const list = map.get(key);
    if (list) list.push(value);
    else map.set(key, [value]);
}

function byName(a: { name: string }, b: { name: string }): number {
    return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
}

export function FileTree({ folders, rows, activeId, dirty, expanded, onToggle, onOpen, onNewFile, onCreateFolder, onClose }: FileTreeProps) {
    const [folderDraft, setFolderDraft] = useState<{ parentId: string | null } | null>(null);
    const [folderName, setFolderName] = useState("");
    const [folderError, setFolderError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);
    const folderVersion = useRef(0);
    const errorId = useId();

    const tree = useMemo(() => {
        const ids = new Set(folders.map((folder) => folder.id));
        const foldersByParent = new Map<string | null, Folder[]>();
        const filesByFolder = new Map<string | null, ResumeSummary[]>();
        for (const folder of folders) pushInto(foldersByParent, folder.parent_id !== null && ids.has(folder.parent_id) ? folder.parent_id : null, folder);
        for (const row of rows) pushInto(filesByFolder, row.folder_id !== null && ids.has(row.folder_id) ? row.folder_id : null, row);
        for (const list of foldersByParent.values()) list.sort(byName);
        for (const list of filesByFolder.values()) list.sort(byName);
        return { foldersByParent, filesByFolder };
    }, [folders, rows]);

    useEffect(() => {
        if (folderDraft === null) return;
        const input = inputRef.current;
        input?.focus();
        input?.select();
    }, [folderDraft]);

    function closeFolderInput() {
        folderVersion.current += 1;
        setFolderDraft(null);
        setFolderName("");
        setFolderError(null);
        setSubmitting(false);
    }

    function openFolderInput(parentId: string | null) {
        if (parentId !== null && !expanded.has(parentId)) onToggle(parentId);
        folderVersion.current += 1;
        setFolderDraft({ parentId });
        setFolderName("");
        setFolderError(null);
        setSubmitting(false);
    }

    function validateName(name: string, parentId: string | null): string | null {
        const trimmed = name.trim();
        const length = [...trimmed].length;
        if (length < 1 || length > FOLDER_NAME_MAX) return `A folder name needs 1 to ${FOLDER_NAME_MAX} characters.`;
        if (folders.some((folder) => folder.parent_id === parentId && folder.name.toLowerCase() === trimmed.toLowerCase())) return "A folder with that name already exists here.";
        return null;
    }

    async function submitFolder() {
        if (folderDraft === null || submitting) return;
        const name = folderName.trim();
        const problem = validateName(name, folderDraft.parentId);
        if (problem) {
            setFolderError(problem);
            return;
        }
        const version = folderVersion.current;
        setSubmitting(true);
        const failure = await onCreateFolder(name, folderDraft.parentId);
        if (version !== folderVersion.current) return;
        setSubmitting(false);
        if (failure === null) closeFolderInput();
        else setFolderError(failure);
    }

    function newFile(folderId: string | null) {
        onNewFile(folderId);
        onClose();
    }

    function renderFolderInput(depth: number, entryKey: string): ReactNode {
        return (
            <div key={entryKey} className="tree-input-row" style={{ paddingLeft: 8 + depth * 14 }}>
                <FolderIcon size={14} />
                <div className="tree-input-wrap">
                    <input
                        ref={inputRef}
                        className="tree-folder-input"
                        name="folder-name"
                        value={folderName}
                        placeholder="Folder name…"
                        aria-label="Folder name"
                        autoComplete="off"
                        aria-invalid={folderError ? true : undefined}
                        aria-describedby={folderError ? errorId : undefined}
                        onChange={(event) => {
                            setFolderName(event.target.value);
                            if (folderError) setFolderError(null);
                        }}
                        onKeyDown={(event) => {
                            if (event.key === "Escape") {
                                event.preventDefault();
                                event.stopPropagation();
                                closeFolderInput();
                                return;
                            }
                            if (event.key === "Enter") {
                                event.preventDefault();
                                event.stopPropagation();
                                void submitFolder();
                            }
                        }}
                    />
                    {folderError && (
                        <span className="tree-input-error" id={errorId} role="alert">
                            {folderError}
                        </span>
                    )}
                </div>
            </div>
        );
    }

    function renderEntries(parentId: string | null, depth: number): ReactNode[] {
        const folderList = tree.foldersByParent.get(parentId) ?? [];
        const fileList = tree.filesByFolder.get(parentId) ?? [];
        const entries: ReactNode[] = [];
        if (folderDraft !== null && folderDraft.parentId === parentId) entries.push(renderFolderInput(depth, `folder-input:${parentId ?? "root"}`));
        for (const folder of folderList) {
            const open = expanded.has(folder.id);
            const count = (tree.foldersByParent.get(folder.id)?.length ?? 0) + (tree.filesByFolder.get(folder.id)?.length ?? 0);
            entries.push(
                <Fragment key={`folder:${folder.id}`}>
                    <div className="tree-row tree-folder-row">
                        <button type="button" className="resume-row tree-folder-toggle" aria-expanded={open} style={{ paddingLeft: 8 + depth * 14 }} onClick={() => onToggle(folder.id)}>
                            <ChevronRight size={14} className={open ? "tree-chevron open" : "tree-chevron"} />
                            <FolderIcon size={15} />
                            <span className="resume-name">{folder.name}</span>
                            <span className="tree-count">{count}</span>
                        </button>
                        <span className="tree-actions">
                            <button type="button" className="btn icon quiet tree-action" aria-label={`New file in ${folder.name}`} title={`New file in ${folder.name}`} onClick={() => newFile(folder.id)}>
                                <FilePlus size={15} />
                            </button>
                            <button type="button" className="btn icon quiet tree-action" aria-label={`New folder in ${folder.name}`} title={`New folder in ${folder.name}`} onClick={() => openFolderInput(folder.id)}>
                                <FolderPlus size={15} />
                            </button>
                        </span>
                    </div>
                    {open && <div className="tree-children">{renderEntries(folder.id, depth + 1)}</div>}
                </Fragment>,
            );
        }
        for (const row of fileList) {
            entries.push(
                <button
                    key={`file:${row.id}`}
                    type="button"
                    className="resume-row tree-file"
                    aria-current={row.id === activeId ? "true" : undefined}
                    style={{ paddingLeft: 8 + depth * 14, contentVisibility: "auto", containIntrinsicSize: "auto 26px" }}
                    onClick={() => {
                        onOpen(row.id);
                        onClose();
                    }}
                >
                    <FileText size={14} />
                    <span className="resume-name">{row.name}</span>
                    {row.id === activeId && dirty && (
                        <>
                            <span className="resume-dot" title="Unsaved changes" aria-hidden="true" />
                            <span className="sr-only">Unsaved changes</span>
                        </>
                    )}
                </button>,
            );
        }
        return entries;
    }

    const empty = folders.length === 0 && rows.length === 0;

    return (
        <>
            <div className="tree-root-actions">
                {activeId !== null && (
                    <button type="button" className="resume-new" onClick={() => newFile(null)}>
                        <Plus size={14} />
                        New
                    </button>
                )}
                <button type="button" className="btn icon quiet tree-action tree-root-new-folder" aria-label="New folder" title="New folder" onClick={() => openFolderInput(null)}>
                    <FolderPlus size={15} />
                </button>
            </div>
            <nav className="resume-list" aria-label="Resumes">
                {empty ? (
                    <>
                        {folderDraft !== null && folderDraft.parentId === null && renderFolderInput(0, "folder-input:root")}
                        <p className="resume-empty">No saved resumes.</p>
                    </>
                ) : (
                    renderEntries(null, 0)
                )}
            </nav>
        </>
    );
}
