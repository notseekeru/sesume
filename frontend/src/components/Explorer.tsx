import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { FOLDER_NAME_MAX, type Folder, type ResumeSummary } from "../lib/api";
import { FileTree } from "./FileTree";
import { Check, CollapseAll, FilePlus, Folder as FolderIcon, FolderPlus, X } from "./Icons";

interface ExplorerProps {
    folders: Folder[];
    rows: ResumeSummary[];
    activeId: string | null;
    dirty: boolean;
    expanded: Set<string>;
    onCreateFolder: (name: string, parentId: string | null) => Promise<string | null>;
    onNewFile: (folderId: string | null) => void;
    onToggleFolder: (id: string) => void;
    onOpen: (id: string) => void;
    onClose: () => void;
    onCollapseAll: () => void;
    compact: boolean;
    footer?: ReactNode;
}

export function Explorer({ folders, rows, activeId, dirty, expanded, onCreateFolder, onNewFile, onToggleFolder, onOpen, onClose, onCollapseAll, compact, footer }: ExplorerProps) {
    const [draftOpen, setDraftOpen] = useState(false);
    const [folderName, setFolderName] = useState("");
    const [folderError, setFolderError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);
    const draftVersion = useRef(0);
    const errorId = useId();

    useEffect(() => {
        if (!draftOpen) return;
        inputRef.current?.focus();
        inputRef.current?.select();
    }, [draftOpen]);

    function openDraft() {
        draftVersion.current += 1;
        setDraftOpen(true);
        setFolderName("");
        setFolderError(null);
        setSubmitting(false);
    }

    function closeDraft() {
        draftVersion.current += 1;
        setDraftOpen(false);
        setFolderName("");
        setFolderError(null);
        setSubmitting(false);
    }

    function validateName(name: string): string | null {
        const trimmed = name.trim();
        const length = [...trimmed].length;
        if (length < 1 || length > FOLDER_NAME_MAX) return `A folder name needs 1 to ${FOLDER_NAME_MAX} characters.`;
        const ids = new Set(folders.map((folder) => folder.id));
        const duplicate = folders.some((folder) => (folder.parent_id === null || !ids.has(folder.parent_id)) && folder.name.toLowerCase() === trimmed.toLowerCase());
        if (duplicate) return "A folder with that name already exists here.";
        return null;
    }

    async function submitFolder() {
        if (submitting) return;
        const name = folderName.trim();
        const problem = validateName(name);
        if (problem) {
            setFolderError(problem);
            return;
        }
        const version = draftVersion.current;
        setSubmitting(true);
        const failure = await onCreateFolder(name, null);
        if (version !== draftVersion.current) return;
        setSubmitting(false);
        if (failure === null) closeDraft();
        else setFolderError(failure);
    }

    function newFile() {
        onNewFile(null);
        if (compact) onClose();
    }

    return (
        <aside className={compact ? "explorer explorer-compact" : "explorer"} aria-label="File explorer">
            <header className="explorer-head">
                <h2 className="explorer-title">Explorer</h2>
                <div className="explorer-actions">
                    <button type="button" className="btn icon quiet explorer-action" aria-label="New file" title="New file" onClick={newFile}>
                        <FilePlus size={15} />
                    </button>
                    <button type="button" className="btn icon quiet explorer-action" aria-label="New folder" title="New folder" onClick={openDraft}>
                        <FolderPlus size={15} />
                    </button>
                    <button type="button" className="btn icon quiet explorer-action" aria-label="Collapse all folders" title="Collapse all" onClick={onCollapseAll}>
                        <CollapseAll size={15} />
                    </button>
                </div>
                <button type="button" className="btn icon quiet explorer-action explorer-close" aria-label="Close explorer" title="Close explorer" onClick={onClose}>
                    <X size={15} />
                </button>
            </header>
            <div className="explorer-body">
                {draftOpen && (
                    <div className="explorer-draft">
                        <FolderIcon size={14} />
                        <div className="explorer-draft-wrap">
                            <input
                                ref={inputRef}
                                className="explorer-input"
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
                                        closeDraft();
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
                                <span className="explorer-error" id={errorId} role="alert">
                                    {folderError}
                                </span>
                            )}
                        </div>
                        <button type="button" className="btn icon quiet explorer-draft-action" aria-label="Create folder" title="Create folder" disabled={submitting} onClick={() => void submitFolder()}>
                            <Check size={14} />
                        </button>
                        <button type="button" className="btn icon quiet explorer-draft-action" aria-label="Cancel" title="Cancel" onClick={closeDraft}>
                            <X size={14} />
                        </button>
                    </div>
                )}
                <FileTree folders={folders} rows={rows} activeId={activeId} dirty={dirty} expanded={expanded} onToggle={onToggleFolder} onOpen={onOpen} onNewFile={onNewFile} onCreateFolder={onCreateFolder} onClose={compact ? onClose : () => undefined} />
            </div>
            {footer && <footer className="explorer-foot">{footer}</footer>}
        </aside>
    );
}
