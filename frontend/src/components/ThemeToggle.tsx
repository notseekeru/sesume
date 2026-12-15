import { useEffect } from "react";
import { nextTheme, THEME_LABEL, type ThemePref, watchSystem } from "../lib/theme";
import { Monitor, Moon, Sun } from "./Icons";

export function ThemeToggle({ pref, onChange }: { pref: ThemePref; onChange: (pref: ThemePref) => void }) {
    useEffect(() => watchSystem(pref), [pref]);

    const label = THEME_LABEL[pref];
    const next = nextTheme(pref);
    const Icon = pref === "system" ? Monitor : pref === "light" ? Sun : Moon;

    return (
        <button type="button" className="switcher-row theme-toggle" aria-label={`Theme: ${label}. Switch to ${THEME_LABEL[next]}.`} title={`Theme: ${label}`} onClick={() => onChange(next)}>
            <Icon size={15} />
            <span>{label}</span>
        </button>
    );
}
