import { Link } from "@tanstack/react-router";
import { Logo } from "../components/Logo";

export default function NotFound() {
    return (
        <main className="fallback">
            <Logo />
            <p className="fallback-code">404</p>
            <h1>Not found</h1>
            <p>That page does not exist.</p>
            <Link to="/" className="btn primary">
                Back to the editor
            </Link>
        </main>
    );
}
