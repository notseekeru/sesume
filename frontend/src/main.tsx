import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { CrashScreen } from "./components/ErrorBoundary";
import { applyFavicon } from "./lib/favicon";
import { applyTheme, loadPalette, loadTheme, watchSystem } from "./lib/theme";
import "@fontsource-variable/instrument-sans";
import "@fontsource-variable/jetbrains-mono";
import "./index.css";
import "./brand.css";
import "./explorer.css";
import "./components/vimKeymap.css";
import { routeTree } from "./routeTree.gen";

const queryClient = new QueryClient({
    defaultOptions: {
        queries: {
            staleTime: 0,
            retry: false,
            refetchOnWindowFocus: false,
        },
    },
});

const router = createRouter({
    routeTree,
    defaultPreload: "intent",
    scrollRestoration: true,
    defaultErrorComponent: CrashScreen,
    defaultOnCatch: (error, info) => {
        console.error("unhandled render error", error, info.componentStack);
    },
});

declare module "@tanstack/react-router" {
    interface Register {
        router: typeof router;
    }
}

const theme = loadTheme();
const palette = loadPalette(theme);
applyTheme(theme, palette);
watchSystem(theme, palette);
applyFavicon();

const root = document.getElementById("root");
if (!root) throw new Error("root element missing");

createRoot(root).render(
    <StrictMode>
        <QueryClientProvider client={queryClient}>
            <RouterProvider router={router} />
        </QueryClientProvider>
    </StrictMode>,
);
