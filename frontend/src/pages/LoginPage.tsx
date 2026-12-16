import { Link } from "@tanstack/react-router";
import { type FormEvent, useRef, useState } from "react";
import { Logo } from "../components/Logo";
import { ApiError, login, register } from "../lib/api";

export default function LoginPage() {
    const [creating, setCreating] = useState(false);
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [invalid, setInvalid] = useState(false);
    const [busy, setBusy] = useState(false);
    const emailRef = useRef<HTMLInputElement>(null);

    async function submit(event: FormEvent) {
        event.preventDefault();
        setBusy(true);
        setError(null);
        setInvalid(false);
        try {
            await (creating ? register(email, password) : login(email, password));
            window.location.assign("/");
        } catch (problem) {
            setError(problem instanceof ApiError ? problem.message : "Could not reach the server. Check your connection, then try again.");
            setInvalid(problem instanceof ApiError && (problem.status === 401 || problem.status === 409 || problem.status === 422));
            setBusy(false);
            emailRef.current?.focus();
        }
    }

    return (
        <main className="auth-shell">
            <section className="auth-art">
                <div className="brand auth-brand">
                    <Logo />
                    <span className="brand-name" translate="no">
                        sesume
                    </span>
                </div>
                <div className="auth-hero">
                    <p className="auth-hero-title">Write the resume you would hire.</p>
                    <p className="auth-sub">A calm desk for the draft, the preview, and the review. Your words stay yours.</p>
                    <div className="auth-sheet" aria-hidden="true">
                        <span className="sheet-bar strong" />
                        <span className="sheet-bar" />
                        <span className="sheet-bar short" />
                        <span className="sheet-bar" />
                        <span className="sheet-bar accent" />
                        <span className="sheet-bar short" />
                        <span className="sheet-ticks" />
                    </div>
                </div>
                <p className="auth-foot">LaTeX in, PDF out. A second read before you send.</p>
            </section>
            <section className="auth-panel">
                <Link to="/" className="auth-brand-inline">
                    <Logo />
                    <span className="brand-name" translate="no">
                        sesume
                    </span>
                </Link>
                <form className="auth-card" aria-busy={busy} onSubmit={(event) => void submit(event)}>
                    <h1>{creating ? "Create an account" : "Sign in"}</h1>
                    <label className="hint" htmlFor="email">
                        Email
                    </label>
                    <input id="email" ref={emailRef} name="email" className="field" type="email" autoComplete="email" spellCheck={false} aria-invalid={invalid} aria-describedby={error ? "auth-error" : undefined} required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} />
                    <label className="hint" htmlFor="password">
                        Password
                    </label>
                    <input
                        id="password"
                        name="password"
                        className="field"
                        type="password"
                        autoComplete={creating ? "new-password" : "current-password"}
                        aria-invalid={invalid}
                        aria-describedby={error ? "auth-error" : undefined}
                        required
                        minLength={creating ? 8 : undefined}
                        maxLength={200}
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                    />
                    {error && (
                        <p className="alert" id="auth-error" role="alert">
                            {error}
                        </p>
                    )}
                    <button type="submit" className="btn primary" disabled={busy}>
                        {busy ? (creating ? "Creating account…" : "Signing in…") : creating ? "Create account" : "Sign in"}
                    </button>
                    <button
                        type="button"
                        className="btn link"
                        disabled={busy}
                        onClick={() => {
                            setCreating(!creating);
                            setError(null);
                            setInvalid(false);
                        }}
                    >
                        {creating ? "I already have an account" : "Create an account"}
                    </button>
                </form>
                <Link to="/" className="btn quiet auth-back">
                    Back to the editor
                </Link>
            </section>
        </main>
    );
}
