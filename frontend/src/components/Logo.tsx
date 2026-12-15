export function Logo({ className = "" }: { className?: string }) {
    return (
        <svg className={`logo ${className}`.trim()} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
            <rect className="logo-tile" width="32" height="32" rx="8" />
            <rect className="logo-dot" x="8" y="8.5" width="4.6" height="15" rx="2.3" />
            <path className="logo-mark" d="M17.2 11.5H24M17.2 16H22.5M17.2 20.5H24" />
        </svg>
    );
}
