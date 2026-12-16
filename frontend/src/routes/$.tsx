import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import NotFound from "../pages/NotFound";

function NotFoundRoute() {
    useEffect(() => {
        document.title = "Page not found · sesume";
    }, []);
    return <NotFound />;
}

export const Route = createFileRoute("/$")({
    component: NotFoundRoute,
});
