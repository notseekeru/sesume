import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import ResumePage from "../pages/ResumePage";

function ResumeRoute() {
    useEffect(() => {
        document.title = "sesume";
    }, []);
    return <ResumePage />;
}

export const Route = createFileRoute("/")({
    component: ResumeRoute,
});
