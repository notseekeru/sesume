import { type KeyboardEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Search } from "./Icons";

export interface Command {
    id: string;
    label: string;
    group: string;
    hint?: string;
    keywords?: string;
    icon?: ReactNode;
    disabled?: boolean;
    run: () => void;
}

interface CommandPaletteProps {
    open: boolean;
    commands: Command[];
    onClose: () => void;
}

const termsOf = (query: string) => query.toLowerCase().split(/\s+/).filter(Boolean);

const matches = (command: Command, terms: string[]) => {
    const haystack = `${command.label} ${command.group} ${command.keywords ?? ""}`.toLowerCase();
    return terms.every((term) => haystack.includes(term));
};

export function CommandPalette({ open, commands, onClose }: CommandPaletteProps) {
    const [query, setQuery] = useState("");
    const [active, setActive] = useState(-1);
    const panel = useRef<HTMLDivElement>(null);
    const backdrop = useRef<HTMLDivElement>(null);
    const input = useRef<HTMLInputElement>(null);
    const previous = useRef<HTMLElement | null>(null);

    if (open && previous.current === null) previous.current = document.activeElement as HTMLElement | null;

    useLayoutEffect(() => {
        if (!open) return;
        setQuery("");
        setActive(-1);
        input.current?.focus();
        return () => {
            previous.current?.focus();
            previous.current = null;
        };
    }, [open]);

    useEffect(() => {
        if (!open) return;
        const close = (event: MouseEvent) => {
            if (event.target === backdrop.current) {
                event.preventDefault();
                onClose();
            }
        };
        const onEscape = (event: globalThis.KeyboardEvent) => {
            if (event.key === "Escape") {
                event.preventDefault();
                onClose();
            }
        };
        document.addEventListener("mousedown", close);
        document.addEventListener("keydown", onEscape);
        return () => {
            document.removeEventListener("mousedown", close);
            document.removeEventListener("keydown", onEscape);
        };
    }, [open, onClose]);

    const filtered = commands.filter((command) => matches(command, termsOf(query)));
    const computed = active >= 0 && filtered[active] && !filtered[active].disabled ? active : filtered.findIndex((command) => !command.disabled);
    const groups: { name: string; items: { command: Command; index: number }[] }[] = [];
    filtered.forEach((command, index) => {
        let group = groups.find((item) => item.name === command.group);
        if (!group) {
            group = { name: command.group, items: [] };
            groups.push(group);
        }
        group.items.push({ command, index });
    });
    const activeId = computed >= 0 ? `palette-item-${filtered[computed].id}` : undefined;

    useEffect(() => {
        if (!open || !activeId) return;
        document.getElementById(activeId)?.scrollIntoView({ block: "nearest" });
    }, [activeId, open]);

    if (!open) return null;

    const execute = (command: Command) => {
        if (command.disabled) return;
        onClose();
        command.run();
    };

    const move = (delta: number) => {
        if (!filtered.length) return;
        let next = computed;
        for (let step = 0; step < filtered.length; step += 1) {
            next = (next + delta + filtered.length) % filtered.length;
            if (!filtered[next].disabled) {
                setActive(next);
                return;
            }
        }
    };

    const changeQuery = (value: string) => {
        const terms = termsOf(value);
        const next = commands.filter((command) => matches(command, terms));
        setQuery(value);
        setActive(next.findIndex((command) => !command.disabled));
    };

    const listId = "palette-list";

    const key = (event: KeyboardEvent<HTMLDivElement>) => {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            move(event.key === "ArrowDown" ? 1 : -1);
            return;
        }
        if (event.key === "Enter") {
            event.preventDefault();
            const command = computed >= 0 ? filtered[computed] : null;
            if (command) execute(command);
            return;
        }
        if (event.key === "Tab") {
            const node = panel.current;
            if (!node) return;
            const focusable = node.querySelectorAll<HTMLElement>('input, button:not(:disabled), [href], [tabindex]:not([tabindex="-1"])');
            if (!focusable.length) return;
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
            }
        }
    };

    return (
        <div className="palette-backdrop" ref={backdrop}>
            <div className="palette" role="dialog" aria-modal="true" aria-label="Command palette" ref={panel} onKeyDown={key}>
                <div className="palette-head">
                    <Search size={16} />
                    <input
                        ref={input}
                        className="palette-input"
                        name="command"
                        value={query}
                        onChange={(event) => changeQuery(event.target.value)}
                        placeholder="Type a command…"
                        aria-label="Search commands"
                        autoComplete="off"
                        role="combobox"
                        aria-expanded={groups.length > 0}
                        aria-autocomplete="list"
                        aria-controls={groups.length === 0 ? undefined : listId}
                        aria-activedescendant={activeId}
                    />
                    <kbd>Esc</kbd>
                </div>
                {groups.length === 0 ? (
                    <p className="palette-empty">No commands match.</p>
                ) : (
                    <div className="palette-list" id={listId} role="listbox" aria-label="Commands">
                        {groups.map((group) => (
                            <div className="palette-group" key={group.name}>
                                <div className="palette-group-label" aria-hidden="true">
                                    {group.name}
                                </div>
                                {group.items.map(({ command, index }) => (
                                    <button
                                        key={command.id}
                                        id={`palette-item-${command.id}`}
                                        type="button"
                                        role="option"
                                        aria-selected={index === computed}
                                        className={index === computed ? "palette-item active" : "palette-item"}
                                        disabled={command.disabled}
                                        onMouseMove={() => {
                                            if (!command.disabled) setActive(index);
                                        }}
                                        onFocus={() => {
                                            if (!command.disabled) setActive(index);
                                        }}
                                        onClick={() => execute(command)}
                                    >
                                        <span className="palette-icon">{command.icon}</span>
                                        <span className="palette-label">{command.label}</span>
                                        {command.hint && <span className="palette-hint">{command.hint}</span>}
                                    </button>
                                ))}
                            </div>
                        ))}
                    </div>
                )}
                <div className="palette-foot">
                    <span>
                        <kbd>↑</kbd>
                        <kbd>↓</kbd> Move
                    </span>
                    <span>
                        <kbd>Enter</kbd> Run
                    </span>
                    <span>
                        <kbd>Esc</kbd> Close
                    </span>
                </div>
            </div>
        </div>
    );
}
