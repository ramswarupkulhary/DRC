export function safeAuthRedirect(value: string | null, fallback: string): string {
    if (!value || !value.startsWith("/") || value.startsWith("//") || /[\\\u0000-\u001f\u007f]/.test(value)) return fallback;
    try {
        const url = new URL(value, "https://drc.invalid");
        return url.origin === "https://drc.invalid" ? `${url.pathname}${url.search}${url.hash}` : fallback;
    } catch {
        return fallback;
    }
}