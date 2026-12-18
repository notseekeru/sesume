import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { PROVIDER_MAX, type Provider } from "../lib/api";
import { PALETTES, type PaletteId, paletteById, THEME_LABEL, type ThemePref } from "../lib/theme";
import { Check, Keyboard, LogOut, Monitor, Moon, RotateCw, Sun, User, X } from "./Icons";
import "../settings.css";

const MODES: ThemePref[] = ["system", "light", "dark"];
const MODE_ICONS: Record<ThemePref, typeof Monitor> = { system: Monitor, light: Sun, dark: Moon };

interface SettingsProps {
    open: boolean;
    covered: boolean;
    onClose: () => void;
    pref: ThemePref;
    palette: PaletteId;
    onModeChange: (pref: ThemePref) => void;
    onPaletteChange: (palette: PaletteId) => void;
    vim: boolean;
    onToggleVim: () => void;
    onEditKeymap: () => void;
    explorer: boolean;
    onToggleExplorer: () => void;
    onResetLayout: () => void;
    provider: Provider;
    storedKey: boolean;
    providerError: string | null;
    onProvider: (provider: Provider) => void;
    email: string | null;
    onSignIn: () => void;
    onSignOut: () => void;
}

export function Settings({ open, covered, onClose, pref, palette, onModeChange, onPaletteChange, vim, onToggleVim, onEditKeymap, explorer, onToggleExplorer, onResetLayout, provider, storedKey, providerError, onProvider, email, onSignIn, onSignOut }: SettingsProps) {
    const panel = useRef<HTMLDivElement>(null);
    const backdrop = useRef<HTMLDivElement>(null);
    const baseId = useId();
    const [resetDone, setResetDone] = useState(false);

    useLayoutEffect(() => {
        if (!open) return;
        setResetDone(false);
        const prior = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        panel.current?.focus({ preventScroll: true });
        return () => {
            prior?.focus();
        };
    }, [open]);

    useEffect(() => {
        if (!open || covered) return;
        const onMouseDown = (event: MouseEvent) => {
            if (event.target !== backdrop.current) return;
            event.preventDefault();
            onClose();
        };
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                onClose();
                return;
            }
            if (event.key !== "Tab") return;
            const node = panel.current;
            if (!node) return;
            const focusable = node.querySelectorAll<HTMLElement>('button:not(:disabled), [href], input:not(:disabled), [tabindex]:not([tabindex="-1"])');
            if (!focusable.length) return;
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            const active = document.activeElement;
            if (!node.contains(active)) {
                event.preventDefault();
                (event.shiftKey ? last : first).focus();
                return;
            }
            if (event.shiftKey && (active === first || active === node)) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && active === last) {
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
    }, [open, covered, onClose]);

    if (!open) return null;

    const paletteInfo = paletteById(palette);
    const modeLabel = THEME_LABEL[pref];
    const CurrentModeIcon = MODE_ICONS[pref];
    const titleId = `${baseId}-title`;
    const appearanceId = `${baseId}-appearance`;
    const editorId = `${baseId}-editor`;
    const workspaceId = `${baseId}-workspace`;
    const providerId = `${baseId}-provider`;
    const accountId = `${baseId}-account`;
    const vimLabelId = `${baseId}-vim`;
    const explorerLabelId = `${baseId}-explorer`;

    return createPortal(
        <div className="settings-backdrop" ref={backdrop}>
            <div ref={panel} className="settings-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
                <header className="settings-head">
                    <h2 id={titleId} className="settings-title">
                        Settings
                    </h2>
                    <button type="button" className="settings-close" aria-label="Close settings" onClick={onClose}>
                        <X size={16} />
                    </button>
                </header>
                <div className="settings-body">
                    <section className="settings-section" aria-labelledby={appearanceId}>
                        <h3 id={appearanceId} className="settings-section-title">
                            Appearance
                        </h3>
                        <div className="settings-current">
                            <span className="settings-swatches" aria-hidden="true">
                                {paletteInfo.swatches.map((color, index) => (
                                    <span key={index} style={{ background: color }} />
                                ))}
                            </span>
                            <span className="settings-current-copy">
                                <CurrentModeIcon size={13} />
                                <span>{modeLabel}</span>
                                <span className="settings-current-sep" aria-hidden="true">
                                    ·
                                </span>
                                <span className="settings-current-palette">{paletteInfo.label}</span>
                            </span>
                        </div>
                        <fieldset className="theme-modes">
                            <legend className="sr">Theme mode</legend>
                            {MODES.map((mode) => {
                                const ModeIcon = MODE_ICONS[mode];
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
                        <fieldset className="settings-palettes">
                            <legend className="sr">Palette</legend>
                            {PALETTES.map((item) => {
                                const active = item.id === palette;
                                return (
                                    <button key={item.id} type="button" className="theme-card" title={item.label} aria-pressed={active} onClick={() => onPaletteChange(item.id)}>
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
                    </section>
                    <section className="settings-section" aria-labelledby={editorId}>
                        <h3 id={editorId} className="settings-section-title">
                            Editor
                        </h3>
                        <div className="settings-row">
                            <div className="settings-row-copy">
                                <span id={vimLabelId} className="settings-row-label">
                                    Vim mode
                                </span>
                                <span className="settings-row-hint">Normal, insert and visual editing in the editor.</span>
                            </div>
                            <button type="button" className="settings-switch" role="switch" aria-checked={vim} aria-labelledby={vimLabelId} onClick={onToggleVim} />
                        </div>
                        <div className="settings-row">
                            <div className="settings-row-copy">
                                <span className="settings-row-label">Keymap</span>
                            </div>
                            <button type="button" className="btn outline" onClick={onEditKeymap}>
                                <Keyboard size={14} />
                                Edit Vim keymap
                            </button>
                        </div>
                    </section>
                    <section className="settings-section" aria-labelledby={workspaceId}>
                        <h3 id={workspaceId} className="settings-section-title">
                            Workspace
                        </h3>
                        <div className="settings-row">
                            <div className="settings-row-copy">
                                <span id={explorerLabelId} className="settings-row-label">
                                    File explorer
                                </span>
                            </div>
                            <button type="button" className="settings-switch" role="switch" aria-checked={explorer} aria-labelledby={explorerLabelId} onClick={onToggleExplorer} />
                        </div>
                        <div className="settings-row">
                            <div className="settings-row-copy">
                                <span className="settings-row-label">Pane layout</span>
                                {resetDone && (
                                    <span className="settings-row-hint" role="status">
                                        Pane layout reset.
                                    </span>
                                )}
                            </div>
                            <button
                                type="button"
                                className="btn outline"
                                onClick={() => {
                                    onResetLayout();
                                    setResetDone(true);
                                }}
                            >
                                <RotateCw size={14} />
                                Reset pane layout
                            </button>
                        </div>
                    </section>
                    <section className="settings-section" aria-labelledby={providerId}>
                        <h3 id={providerId} className="settings-section-title">
                            Reviewer provider
                        </h3>
                        <div className="settings-provider">
                            <p className="settings-row-hint">
                                {storedKey ? "Key saved" : "No saved key"}. {email ? "The key is encrypted and stored on your account." : "The key stays in this tab and is gone on reload."}
                            </p>
                            <label className="hint" htmlFor={`${baseId}-base-url`}>
                                Base URL
                            </label>
                            <input
                                id={`${baseId}-base-url`}
                                className="field"
                                type="url"
                                inputMode="url"
                                name="base-url"
                                placeholder="e.g. https://api.openai.com/v1"
                                autoComplete="off"
                                maxLength={PROVIDER_MAX.baseUrl}
                                value={provider.baseUrl}
                                onChange={(event) => onProvider({ ...provider, baseUrl: event.target.value })}
                            />
                            <label className="hint" htmlFor={`${baseId}-model`}>
                                Model
                            </label>
                            <input id={`${baseId}-model`} className="field" name="model" placeholder="gpt-4o-mini…" autoComplete="off" maxLength={PROVIDER_MAX.model} value={provider.model} onChange={(event) => onProvider({ ...provider, model: event.target.value })} />
                            <label className="hint" htmlFor={`${baseId}-api-key`}>
                                API key
                            </label>
                            <input
                                id={`${baseId}-api-key`}
                                className="field"
                                type="password"
                                name="api-key"
                                placeholder={storedKey && !provider.key ? "Saved, type to replace" : "sk-…"}
                                autoComplete="off"
                                maxLength={PROVIDER_MAX.key}
                                value={provider.key}
                                onChange={(event) => onProvider({ ...provider, key: event.target.value })}
                            />
                            {providerError && (
                                <p className="hint error" role="alert">
                                    {providerError}
                                </p>
                            )}
                        </div>
                    </section>
                    <section className="settings-section" aria-labelledby={accountId}>
                        <h3 id={accountId} className="settings-section-title">
                            Account
                        </h3>
                        <div className="settings-account">
                            <span className="settings-account-avatar" aria-hidden="true">
                                <User size={16} />
                            </span>
                            <div className="settings-account-copy">
                                <span className="settings-account-name" title={email ?? undefined}>
                                    {email ?? "Guest"}
                                </span>
                                <span className="settings-row-hint">{email ? "Signed in" : "Resumes stay in this browser."}</span>
                            </div>
                            {email ? (
                                <button type="button" className="btn outline" onClick={onSignOut}>
                                    <LogOut size={14} />
                                    Sign out
                                </button>
                            ) : (
                                <button type="button" className="btn primary" onClick={onSignIn}>
                                    Sign in
                                </button>
                            )}
                        </div>
                    </section>
                </div>
            </div>
        </div>,
        document.body,
    );
}
