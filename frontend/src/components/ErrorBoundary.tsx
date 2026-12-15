import { Component, type ErrorInfo, type ReactNode } from "react";
import { Logo } from "./Logo";

type Props = { children: ReactNode };
type State = { failed: boolean };

export default class ErrorBoundary extends Component<Props, State> {
    state: State = { failed: false };

    static getDerivedStateFromError(): State {
        return { failed: true };
    }

    componentDidCatch(error: Error, info: ErrorInfo) {
        console.error("[boundary]", error, info.componentStack);
    }

    render() {
        if (this.state.failed) {
            return (
                <main className="fallback">
                    <Logo />
                    <h1>Something broke</h1>
                    <p>Reload the page.</p>
                    <button type="button" className="btn primary" onClick={() => window.location.reload()}>
                        Reload
                    </button>
                </main>
            );
        }
        return this.props.children;
    }
}
