import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { PALETTES, type PaletteId, paletteById, THEME_LABEL, type ThemePref, watchSystem } from "../lib/theme";
import { Check, Monitor, Moon, Sun, X } from "./Icons";

const MODES: ThemePref[] = ["system", "light", "dark"];

interface ThemeToggleProps {
    pref: ThemePref;
    palette: PaletteId;
    onModeChange: (pref: ThemePref) => void;
    onPaletteChange: (palette: PaletteId) => void;
}

export function ThemeToggle({ pref, palette, onModeChange, onPaletteChange }: ThemeToggleProps) {
    const [open, setOpen] = useState(false);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);
    const headingId = useId();
    const panelId = useId();
    const paletteInfo = paletteById(palette);
    const modeLabel = THEME_LABEL[pref];
    const Icon = pref === "system" ? Monitor : pref === "light" ? Sun : Moon;

    useEffect(() => watchSystem(pref, palette), [pref, palette]);

    useEffect(() => {
        if (!open) return;
        panelRef.current?.focus({ preventScroll: true });
        function down(event: globalThis.PointerEvent) {
            const target = event.target as Node | null;
            if (panelRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
            setOpen(false);
        }
        function key(event: globalThis.KeyboardEvent) {
            if (event.key === "Escape") {
                event.preventDefault();
                setOpen(false);
                triggerRef.current?.focus();
                return;
            }
            if (event.key !== "Tab") return;
            const node = panelRef.current;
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
        }
        window.addEventListener("pointerdown", down);
        window.addEventListener("keydown", key);
        return () => {
            window.removeEventListener("pointerdown", down);
            window.removeEventListener("keydown", key);
        };
    }, [open]);

    const panel = (
        <div ref={panelRef} id={panelId} className="theme-picker" role="dialog" aria-modal="true" aria-labelledby={headingId} tabIndex={-1}>
            <div className="theme-picker-head">
                <span id={headingId} className="theme-picker-title">
                    Appearance
                </span>
                <button
                    type="button"
                    className="theme-picker-close"
                    aria-label="Close appearance"
                    onClick={() => {
                        setOpen(false);
                        triggerRef.current?.focus();
                    }}
                >
                    <X size={14} />
                </button>
            </div>
            <fieldset className="theme-modes">
                <legend className="sr">Theme mode</legend>
                {MODES.map((mode) => {
                    const ModeIcon = mode === "system" ? Monitor : mode === "light" ? Sun : Moon;
                    return (
                        <button
                            key={mode}
                            type="button"
                            className={mode === pref ? "on" : ""}
                            aria-pressed={mode === pref}
                            onClick={() => {
                                if (mode !== pref) onModeChange(mode);
                            }}
                        >
                            <ModeIcon size={14} />
                            <span>{THEME_LABEL[mode]}</span>
                        </button>
                    );
                })}
            </fieldset>
            <fieldset className="theme-palettes">
                <legend className="sr">Palette</legend>
                {PALETTES.map((item) => {
                    const active = item.id === palette;
                    return (
                        <button key={item.id} type="button" className="theme-card" aria-pressed={active} onClick={() => onPaletteChange(item.id)}>
                            <span className="theme-swatches" aria-hidden="true">
                                {item.swatches.map((color, index) => (
                                    <span key={index} style={{ background: color }} />
                                ))}
                            </span>
                            <span className="theme-card-foot">
                                <span className="theme-card-label">{item.label}</span>
                                {active && <Check size={13} className="theme-card-check" />}
                            </span>
                        </button>
                    );
                })}
            </fieldset>
        </div>
    );

    return (
        <>
            <button
                ref={triggerRef}
                type="button"
                className="switcher-row theme-toggle"
                aria-label={`Theme: ${modeLabel}, ${paletteInfo.label}. ${open ? "Close" : "Open"} appearance picker.`}
                title={`Theme: ${modeLabel} · ${paletteInfo.label}`}
                aria-haspopup="dialog"
                aria-expanded={open}
                aria-controls={open ? panelId : undefined}
                onClick={() => setOpen((value) => !value)}
            >
                <Icon size={15} />
                <span>Theme · {paletteInfo.label}</span>
            </button>
            {open && createPortal(panel, document.body)}
        </>
    );
}
