import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import LoginPage from "../pages/LoginPage";

function LoginRoute() {
    useEffect(() => {
        document.title = "Sign in · sesume";
    }, []);
    return <LoginPage />;
}

export const Route = createFileRoute("/login")({
    component: LoginRoute,
});
