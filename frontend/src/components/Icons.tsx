import type { ReactNode } from "react";

interface IconProps {
    size?: number;
    className?: string;
}

function Icon({ size = 16, className, children }: IconProps & { children: ReactNode }) {
    return (
        <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
            {children}
        </svg>
    );
}

export function Save(props: IconProps) {
    return (
        <Icon {...props}>
            <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z" />
            <path d="M17 21v-8H7v8" />
            <path d="M7 3v5h8" />
        </Icon>
    );
}

export function Undo(props: IconProps) {
    return (
        <Icon {...props}>
            <path d="M9 14 4 9l5-5" />
            <path d="M4 9h10a6 6 0 0 1 0 12h-3" />
        </Icon>
    );
}

export function Redo(props: IconProps) {
    return (
        <Icon {...props}>
            <path d="m15 14 5-5-5-5" />
            <path d="M20 9H10a6 6 0 0 0 0 12h3" />
        </Icon>
    );
}

export function Search(props: IconProps) {
    return (
        <Icon {...props}>
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
        </Icon>
    );
}

export function Sun(props: IconProps) {
    return (
        <Icon {...props}>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2" />
            <path d="M12 20v2" />
            <path d="m4.9 4.9 1.4 1.4" />
            <path d="m17.7 17.7 1.4 1.4" />
            <path d="M2 12h2" />
            <path d="M20 12h2" />
            <path d="m19.1 4.9-1.4 1.4" />
            <path d="m6.3 17.7-1.4 1.4" />
        </Icon>
    );
}

export function Moon(props: IconProps) {
    return (
        <Icon {...props}>
            <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
        </Icon>
    );
}

export function Monitor(props: IconProps) {
    return (
        <Icon {...props}>
            <rect x="3" y="4" width="18" height="12" rx="2" />
            <path d="M8 20h8" />
            <path d="M12 16v4" />
        </Icon>
    );
}

export function Sparkles(props: IconProps) {
    return (
        <Icon {...props}>
            <g transform="translate(-1.5 0)">
                <path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z" />
                <path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z" />
            </g>
        </Icon>
    );
}

export function Code(props: IconProps) {
    return (
        <Icon {...props}>
            <path d="m8 7-5 5 5 5" />
            <path d="m16 7 5 5-5 5" />
            <path d="m14 4-4 16" />
        </Icon>
    );
}

export function Eye(props: IconProps) {
    return (
        <Icon {...props}>
            <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
            <circle cx="12" cy="12" r="3" />
        </Icon>
    );
}

export function Highlight(props: IconProps) {
    return (
        <Icon {...props}>
            <path d="m9 11-6 6v3h9l3-3" />
            <path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4" />
        </Icon>
    );
}

export function FileText(props: IconProps) {
    return (
        <Icon {...props}>
            <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z" />
            <path d="M14 3v6h6" />
            <path d="M8 13h8" />
            <path d="M8 17h6" />
        </Icon>
    );
}

export function FilePlus(props: IconProps) {
    return (
        <Icon {...props}>
            <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z" />
            <path d="M14 3v6h6" />
            <path d="M12 13v6" />
            <path d="M9 16h6" />
        </Icon>
    );
}

export function Folder(props: IconProps) {
    return (
        <Icon {...props}>
            <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />
        </Icon>
    );
}

export function FolderPlus(props: IconProps) {
    return (
        <Icon {...props}>
            <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />
            <path d="M12 10v6" />
            <path d="M9 13h6" />
        </Icon>
    );
}

export function Plus(props: IconProps) {
    return (
        <Icon {...props}>
            <path d="M12 5v14" />
            <path d="M5 12h14" />
        </Icon>
    );
}

export function Minus(props: IconProps) {
    return (
        <Icon {...props}>
            <path d="M5 12h14" />
        </Icon>
    );
}

export function Trash(props: IconProps) {
    return (
        <Icon {...props}>
            <path d="M4 7h16" />
            <path d="M9 7V4h6v3" />
            <path d="m6 7 1 13h10l1-13" />
            <path d="M10 11v6" />
            <path d="M14 11v6" />
        </Icon>
    );
}

export function ExternalLink(props: IconProps) {
    return (
        <Icon {...props}>
            <path d="M14 4h6v6" />
            <path d="M20 4 10 14" />
            <path d="M9 6H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" />
        </Icon>
    );
}

export function Upload(props: IconProps) {
    return (
        <Icon {...props}>
            <path d="M12 16V4" />
            <path d="m7 9 5-5 5 5" />
            <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
        </Icon>
    );
}

export function Wand(props: IconProps) {
    return (
        <Icon {...props}>
            <path d="m4 20 11-11" />
            <path d="m14 4 1 2 2 1-2 1-1 2-1-2-2-1 2-1 1-2Z" />
            <path d="m19 12 .7 1.3L21 14l-1.3.7L19 16l-.7-1.3L17 14l1.3-.7L19 12Z" />
        </Icon>
    );
}

export function RotateCw(props: IconProps) {
    return (
        <Icon {...props}>
            <path d="M21 12a9 9 0 1 1-2.6-6.4" />
            <path d="M21 4v5h-5" />
        </Icon>
    );
}

export function LogOut(props: IconProps) {
    return (
        <Icon {...props}>
            <path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4" />
            <path d="m16 16 4-4-4-4" />
            <path d="M20 12H9" />
        </Icon>
    );
}

export function User(props: IconProps) {
    return (
        <Icon {...props}>
            <circle cx="12" cy="8" r="4" />
            <path d="M4 21a8 8 0 0 1 16 0" />
        </Icon>
    );
}

export function AlertTriangle(props: IconProps) {
    return (
        <Icon {...props}>
            <path d="M12 3 2.5 20h19L12 3Z" />
            <path d="M12 9v5" />
            <path d="M12 17h.01" />
        </Icon>
    );
}

export function Info(props: IconProps) {
    return (
        <Icon {...props}>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 11v5" />
            <path d="M12 8h.01" />
        </Icon>
    );
}

export function ChevronDown(props: IconProps) {
    return (
        <Icon {...props}>
            <path d="m6 9 6 6 6-6" />
        </Icon>
    );
}

export function ChevronRight(props: IconProps) {
    return (
        <Icon {...props}>
            <path d="m9 6 6 6-6 6" />
        </Icon>
    );
}

export function CollapseAll(props: IconProps) {
    return (
        <Icon {...props}>
            <path d="m6 5 6 6 6-6" />
            <path d="m6 19 6-6 6 6" />
        </Icon>
    );
}

export function Menu(props: IconProps) {
    return (
        <Icon {...props}>
            <path d="M4 7h16" />
            <path d="M4 12h16" />
            <path d="M4 17h16" />
        </Icon>
    );
}

export function Gear(props: IconProps) {
    return (
        <Icon {...props}>
            <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
            <circle cx="12" cy="12" r="3" />
        </Icon>
    );
}

export function Keyboard(props: IconProps) {
    return (
        <Icon {...props}>
            <rect x="2" y="6" width="20" height="12" rx="2" />
            <path d="M6 10h.01" />
            <path d="M10 10h.01" />
            <path d="M14 10h.01" />
            <path d="M18 10h.01" />
            <path d="M8 14h8" />
        </Icon>
    );
}

export function Check(props: IconProps) {
    return (
        <Icon {...props}>
            <path d="m5 12 4.5 4.5L19 7" />
        </Icon>
    );
}

export function X(props: IconProps) {
    return (
        <Icon {...props}>
            <path d="M6 6l12 12" />
            <path d="M18 6 6 18" />
        </Icon>
    );
}
