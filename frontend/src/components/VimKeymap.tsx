import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { DEFAULT_VIM_KEYMAP, findKeymapConflict, isValidBinding, VIM_ACTIONS, type VimActionDef, type VimActionId, type VimKeymap as VimKeymapConfig, vimEventToken } from "../lib/vimKeymap";

interface VimKeymapProps {
    open: boolean;
    keymap: VimKeymapConfig;
    onChange: (keymap: VimKeymapConfig) => void;
    onReset: () => void;
    onClose: () => void;
}

interface Conflict {
    actionId: VimActionId;
    otherId: VimActionId;
    reset: boolean;
}

const GROUPS: { name: string; actions: VimActionDef[] }[] = [];
for (const def of VIM_ACTIONS) {
    let group = GROUPS.find((item) => item.name === def.group);
    if (!group) {
        group = { name: def.group, actions: [] };
        GROUPS.push(group);
    }
    group.actions.push(def);
}

const LABELS = new Map(VIM_ACTIONS.map((def) => [def.id, def.label]));

export function VimKeymap({ open, keymap, onChange, onReset, onClose }: VimKeymapProps) {
    const [capturing, setCapturing] = useState<VimActionId | null>(null);
    const [conflict, setConflict] = useState<Conflict | null>(null);
    const panel = useRef<HTMLDivElement>(null);
    const backdrop = useRef<HTMLDivElement>(null);
    const previous = useRef<HTMLElement | null>(null);

    useLayoutEffect(() => {
        if (!open) return;
        previous.current = document.activeElement as HTMLElement | null;
        setCapturing(null);
        setConflict(null);
        panel.current?.focus();
        return () => {
            previous.current?.focus();
            previous.current = null;
        };
    }, [open]);

    useEffect(() => {
        if (!open) return;
        const onMouseDown = (event: MouseEvent) => {
            if (event.target !== backdrop.current) return;
            event.preventDefault();
            setCapturing(null);
            setConflict(null);
            onClose();
        };
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                if (capturing) {
                    setCapturing(null);
                    setConflict(null);
                    return;
                }
                onClose();
                return;
            }
            if (capturing) {
                if (event.key === "Shift" || event.key === "Control" || event.key === "Alt" || event.key === "Meta") return;
                event.preventDefault();
                event.stopPropagation();
                if (event.key === "Tab") {
                    setCapturing(null);
                    setConflict(null);
                    return;
                }
                const plainCtrl = event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey;
                const plain = !event.ctrlKey && !event.metaKey && !event.altKey;
                if (!plainCtrl && !plain) return;
                const token = vimEventToken(event.key, plainCtrl);
                if (!token || !isValidBinding(token)) return;
                const otherId = findKeymapConflict(keymap, capturing, token);
                if (otherId) {
                    setConflict({ actionId: capturing, otherId, reset: false });
                    return;
                }
                onChange({ ...keymap, [capturing]: token });
                setCapturing(null);
                setConflict(null);
                return;
            }
            if (event.key !== "Tab") return;
            const node = panel.current;
            if (!node) return;
            const focusable = node.querySelectorAll<HTMLElement>('button:not(:disabled), [href], input, [tabindex]:not([tabindex="-1"])');
            if (!focusable.length) {
                event.preventDefault();
                return;
            }
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            if (event.shiftKey && (document.activeElement === first || document.activeElement === node)) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
            } else if (!node.contains(document.activeElement)) {
                event.preventDefault();
                first.focus();
            }
        };
        document.addEventListener("mousedown", onMouseDown);
        document.addEventListener("keydown", onKeyDown);
        return () => {
            document.removeEventListener("mousedown", onMouseDown);
            document.removeEventListener("keydown", onKeyDown);
        };
    }, [capturing, keymap, onChange, onClose, open]);

    if (!open) return null;

    function close() {
        setCapturing(null);
        setConflict(null);
        onClose();
    }

    function startCapture(actionId: VimActionId) {
        setCapturing(actionId);
        setConflict(null);
    }

    function resetAction(actionId: VimActionId) {
        const binding = DEFAULT_VIM_KEYMAP[actionId];
        setCapturing(null);
        const otherId = findKeymapConflict(keymap, actionId, binding);
        if (otherId) {
            setConflict({ actionId, otherId, reset: true });
            return;
        }
        setConflict(null);
        onChange({ ...keymap, [actionId]: binding });
    }

    function resetAll() {
        setCapturing(null);
        setConflict(null);
        onReset();
    }

    const atDefaults = VIM_ACTIONS.every((def) => keymap[def.id] === DEFAULT_VIM_KEYMAP[def.id]);

    return (
        <div className="keymap-backdrop" ref={backdrop}>
            <div ref={panel} className="keymap-dialog" role="dialog" aria-modal="true" aria-labelledby="vim-keymap-title" tabIndex={-1}>
                <header className="keymap-head">
                    <div>
                        <h2 id="vim-keymap-title" className="keymap-title">
                            Vim keybindings
                        </h2>
                        <p className="keymap-hint">Select Change, then press a key or Ctrl combo. Escape cancels.</p>
                    </div>
                    <button type="button" className="keymap-action" onClick={close}>
                        Close
                    </button>
                </header>
                <div className="keymap-list">
                    {GROUPS.map((group) => (
                        <section className="keymap-group" key={group.name} aria-label={group.name}>
                            <h3 className="keymap-group-label">{group.name}</h3>
                            {group.actions.map((def) => {
                                const binding = keymap[def.id] ?? def.binding;
                                const capturingThis = capturing === def.id;
                                const conflictHere = conflict?.actionId === def.id ? conflict : null;
                                const isDefault = binding === DEFAULT_VIM_KEYMAP[def.id];
                                return (
                                    <div className="keymap-item" key={def.id}>
                                        <div className="keymap-row">
                                            <span className="keymap-label" title={def.label}>
                                                {def.label}
                                            </span>
                                            <kbd className="keymap-chip" translate="no">
                                                {binding}
                                            </kbd>
                                            <button type="button" className={capturingThis ? "keymap-action capture" : "keymap-action"} onClick={() => startCapture(def.id)} aria-label={capturingThis ? `Waiting for key for ${def.label}` : `Change ${def.label} binding`} aria-pressed={capturingThis}>
                                                {capturingThis ? "Press key" : "Change"}
                                            </button>
                                            <button type="button" className="keymap-action reset" onClick={() => resetAction(def.id)} disabled={isDefault} aria-label={`Reset ${def.label} to default`}>
                                                Reset
                                            </button>
                                        </div>
                                        {capturingThis && !conflictHere && (
                                            <p className="keymap-prompt" role="status">
                                                Press a key or Ctrl combo
                                            </p>
                                        )}
                                        {conflictHere && (
                                            <p className="keymap-error" role="alert">
                                                {conflictHere.reset
                                                    ? `Default is already used by ${LABELS.get(conflictHere.otherId) ?? conflictHere.otherId}. Change that binding first, or use Reset all.`
                                                    : `Conflicts with ${LABELS.get(conflictHere.otherId) ?? conflictHere.otherId}. Pick another key, or reset to defaults.`}
                                            </p>
                                        )}
                                    </div>
                                );
                            })}
                        </section>
                    ))}
                </div>
                <footer className="keymap-foot">
                    <span className="keymap-foot-hint">
                        <kbd translate="no">Esc</kbd> Close
                    </span>
                    <button type="button" className="keymap-action reset" onClick={resetAll} disabled={atDefaults}>
                        Reset all
                    </button>
                </footer>
            </div>
        </div>
    );
}
