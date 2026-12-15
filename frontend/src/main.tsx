import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import ErrorBoundary from "./components/ErrorBoundary";
import { watchFavicon } from "./lib/favicon";
import { applyTheme, loadPalette, loadTheme } from "./lib/theme";
import "@fontsource-variable/instrument-sans";
import "@fontsource-variable/jetbrains-mono";
import "./index.css";
import "./brand.css";
import "./explorer.css";
import "./components/vimKeymap.css";

const theme = loadTheme();
applyTheme(theme, loadPalette(theme));
watchFavicon();

const root = document.getElementById("root");
if (!root) throw new Error("root element missing");

createRoot(root).render(
    <StrictMode>
        <ErrorBoundary>
            <BrowserRouter>
                <App />
            </BrowserRouter>
        </ErrorBoundary>
    </StrictMode>,
);
