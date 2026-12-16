import { useId, useState } from "react";
import { PROVIDER_MAX, type Provider, type ResumeReview, type ReviewLevel } from "../lib/api";
import { wordDiff } from "../lib/diff";
import type { Suggestion } from "../lib/resumeText";
import { ChevronDown, RotateCw, Sparkles } from "./Icons";

const LEVEL_LABEL: Record<string, string> = { intern: "Intern", junior: "Junior", mid: "Mid-level", senior: "Senior", staff: "Staff", principal: "Principal" };
const CALL_LABEL: Record<string, string> = { passes: "Passes", close: "Close", fails: "Fails" };

interface ReviewPanelProps {
    review: ResumeReview | null;
    busy: boolean;
    error: string | null;
    dirty: boolean;
    saved: boolean;
    provider: Provider;
    storedKey: boolean;
    account: boolean;
    onProvider: (provider: Provider) => void;
    onReview: () => void;
    onApply: (source: string, rewrite: string) => boolean;
    onRetry: (source: string) => void;
    onDismiss: (source: string) => void;
    onFocusLine: (text: string) => void;
    onHover: (hover: Suggestion | null) => void;
    suggestions: Suggestion[];
}

export function ReviewPanel({ review, busy, error, dirty, saved, provider, storedKey, account, onProvider, onReview, onApply, onRetry, onDismiss, onFocusLine, onHover, suggestions }: ReviewPanelProps) {
    const open = suggestions;
    const helper = busy ? null : !saved ? "Save the resume first." : dirty ? "Save changes first." : null;
    const [applyError, setApplyError] = useState<string | null>(null);
    const fieldId = useId();

    return (
        <div className="review" aria-busy={busy}>
            <p className="sr-only" role="status" aria-live="polite">
                {busy ? "Reviewing…" : review ? review.verdict : ""}
            </p>
            <div className="review-head">
                <button type="button" className="btn primary review-go" disabled={!saved || busy || dirty} onClick={onReview}>
                    <Sparkles size={14} />
                    {busy ? "Reviewing…" : review ? "Re-review" : "Review resume"}
                </button>
                {helper && <p className="hint">{helper}</p>}
            </div>

            {error && (
                <p className="hint error" role="alert">
                    {error}
                </p>
            )}

            {review === null ? (
                <div className="empty">
                    <span className="empty-badge" aria-hidden="true">
                        <Sparkles size={16} />
                    </span>
                    <p className="empty-title">No review yet.</p>
                    <p className="hint">Get a verdict, level-by-level notes, and line rewrites.</p>
                </div>
            ) : (
                <>
                    {review.stale && <p className="stale-note">Read the version before your last save. Re-review to match the page.</p>}
                    <div className="verdict-card">
                        <p className="verdict">{review.verdict}</p>
                    </div>
                    <Ladder key={review.created_at} review={review} />

                    <section className="block">
                        <h3>Rewrites</h3>
                        {open.length === 0 ? (
                            <p className="hint">No rewrites open.</p>
                        ) : (
                            <ul className="edits">
                                {open.map((line) => (
                                    <li
                                        key={line.source}
                                        onMouseEnter={() => onHover(line)}
                                        onMouseLeave={() => onHover(null)}
                                        onFocus={() => onHover(line)}
                                        onBlur={(event) => {
                                            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) onHover(null);
                                        }}
                                    >
                                        <p className="diff">
                                            {wordDiff(line.source, line.rewrite).map((part, index) => (part.kind === "same" ? <span key={`${index}:${part.text}`}>{part.text}</span> : part.kind === "remove" ? <del key={`${index}:${part.text}`}>{part.text}</del> : <ins key={`${index}:${part.text}`}>{part.text}</ins>))}
                                        </p>
                                        <div className="actions">
                                            <button
                                                type="button"
                                                className="btn primary"
                                                disabled={busy || review.stale}
                                                onClick={() => {
                                                    if (onApply(line.source, line.rewrite)) {
                                                        setApplyError(null);
                                                        onDismiss(line.source);
                                                    } else {
                                                        setApplyError("Could not apply that rewrite. Re-review and try again.");
                                                    }
                                                }}
                                            >
                                                Apply
                                            </button>
                                            <button
                                                type="button"
                                                className="btn outline"
                                                disabled={busy || review.stale}
                                                onClick={() => {
                                                    setApplyError(null);
                                                    onRetry(line.source);
                                                }}
                                            >
                                                <RotateCw size={14} />
                                                Retry
                                            </button>
                                            <button
                                                type="button"
                                                className="btn quiet"
                                                disabled={busy || review.stale}
                                                onClick={() => {
                                                    setApplyError(null);
                                                    onDismiss(line.source);
                                                }}
                                            >
                                                Dismiss
                                            </button>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        )}
                        {applyError && (
                            <p className="hint error" role="alert">
                                {applyError}
                            </p>
                        )}
                    </section>

                    {review.lines.length > 0 && (
                        <section className="block">
                            <h3>Bullets</h3>
                            <ul className="audits">
                                {review.lines.map((line) => (
                                    <li key={`${line.call}:${line.text}`}>
                                        <button type="button" onClick={() => onFocusLine(line.text)}>
                                            <span className={`mark ${line.call}`}>{line.call}</span>
                                            {line.text}
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )}
                </>
            )}

            <details className="provider">
                <summary>
                    <span>
                        Reviewer provider <span className="hint">{storedKey ? "Key saved" : "No saved key"}</span>
                    </span>
                    <ChevronDown size={14} />
                </summary>
                <div className="provider-body">
                    <p className="hint">{account ? "The key is encrypted and stored on your account." : "The key stays in this tab and is gone on reload."}</p>
                    <label className="hint" htmlFor={`${fieldId}-base-url`}>
                        Base URL
                    </label>
                    <input id={`${fieldId}-base-url`} className="field" type="url" inputMode="url" name="base-url" placeholder="e.g. https://api.openai.com/v1" autoComplete="off" maxLength={PROVIDER_MAX.baseUrl} value={provider.baseUrl} onChange={(event) => onProvider({ ...provider, baseUrl: event.target.value })} />
                    <label className="hint" htmlFor={`${fieldId}-model`}>
                        Model
                    </label>
                    <input id={`${fieldId}-model`} className="field" name="model" placeholder="gpt-4o-mini…" autoComplete="off" maxLength={PROVIDER_MAX.model} value={provider.model} onChange={(event) => onProvider({ ...provider, model: event.target.value })} />
                    <label className="hint" htmlFor={`${fieldId}-api-key`}>
                        API key
                    </label>
                    <input
                        id={`${fieldId}-api-key`}
                        className="field"
                        type="password"
                        name="api-key"
                        placeholder={storedKey && !provider.key ? "Saved, type to replace" : "sk-…"}
                        autoComplete="off"
                        maxLength={PROVIDER_MAX.key}
                        value={provider.key}
                        onChange={(event) => onProvider({ ...provider, key: event.target.value })}
                    />
                </div>
            </details>
        </div>
    );
}

function Ladder({ review }: { review: ResumeReview }) {
    const [focus, setFocus] = useState<string | null>(null);
    const [all, setAll] = useState(false);
    const active = focus ?? review.reads_at ?? review.levels[0]?.level ?? null;
    const focused = review.levels.find((level) => level.level === active) ?? null;

    return (
        <>
            <div className="levels">
                {review.levels.map((level) => (
                    <button
                        key={level.level}
                        type="button"
                        aria-pressed={!all && level.level === active}
                        aria-label={`${LEVEL_LABEL[level.level] ?? level.level}: ${CALL_LABEL[level.call] ?? level.call}`}
                        className={!all && level.level === active ? `level ${level.call} on` : `level ${level.call}`}
                        onClick={() => {
                            setAll(false);
                            setFocus(level.level);
                        }}
                    >
                        <span className={`dot ${level.call}`} aria-hidden="true" />
                        {LEVEL_LABEL[level.level] ?? level.level}
                        <em>{CALL_LABEL[level.call] ?? level.call}</em>
                    </button>
                ))}
                <button type="button" className="btn link" onClick={() => setAll((value) => !value)}>
                    {all ? "One level" : "All levels"}
                </button>
            </div>
            {all ? (
                <div className="rungs">
                    {review.levels.map((level) => (
                        <Rung key={level.level} level={level} />
                    ))}
                </div>
            ) : (
                focused && <Rung level={focused} />
            )}
        </>
    );
}

function Rung({ level }: { level: ReviewLevel }) {
    return (
        <article className="rung">
            <header>
                <strong>{LEVEL_LABEL[level.level] ?? level.level}</strong>
                <span className={`level ${level.call}`}>
                    <span className={`dot ${level.call}`} aria-hidden="true" />
                    {CALL_LABEL[level.call] ?? level.call}
                </span>
            </header>
            <p>{level.thinks}</p>
            {level.move && <p className="move">{level.move}</p>}
        </article>
    );
}
