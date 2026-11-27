"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, X } from "lucide-react";

const STORAGE_KEY = "drc-registration-popup-v1";
const REGISTER_PATH = "/events/drc-ultimate-rider/register";
const MAX_CLOSES = 3;
const DELAYS_AFTER_CLOSE = [2 * 60 * 1000, 3 * 60 * 1000];

interface PopupState { closedCount: number; nextAt: number }

function readState(): PopupState {
    try {
        const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
        return { closedCount: Number(value.closedCount) || 0, nextAt: Number(value.nextAt) || 0 };
    } catch {
        return { closedCount: 0, nextAt: 0 };
    }
}

export function RegistrationOpenPopup() {
    const pathname = usePathname();
    const [open, setOpen] = useState(false);
    const closeButton = useRef<HTMLButtonElement>(null);
    const hiddenPath = pathname === REGISTER_PATH || pathname.startsWith("/admin");

    useEffect(() => {
        if (hiddenPath || open) return;
        const state = readState();
        if (state.closedCount >= MAX_CLOSES) return;
        const timer = window.setTimeout(() => setOpen(true), Math.max(0, state.nextAt - Date.now()));
        return () => window.clearTimeout(timer);
    }, [hiddenPath, open]);

    useEffect(() => {
        if (!open) return;
        closeButton.current?.focus();
        const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") dismiss(); };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [open]);

    function dismiss() {
        const state = readState();
        const closedCount = state.closedCount + 1;
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ closedCount, nextAt: Date.now() + (DELAYS_AFTER_CLOSE[closedCount - 1] ?? 0) }));
        setOpen(false);
    }

    if (!open || hiddenPath) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4" onClick={dismiss}>
            <div role="dialog" aria-modal="true" aria-labelledby="registration-popup-title" onClick={(event) => event.stopPropagation()} className="relative w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto border border-orange bg-background p-6 sm:p-8 text-center shadow-2xl">
                <button ref={closeButton} type="button" onClick={dismiss} aria-label="Close registration announcement" className="absolute right-3 top-3 p-2 text-muted hover:text-orange">
                    <X className="h-5 w-5" />
                </button>
                <p className="font-mono text-[10px] uppercase tracking-widest text-orange">DRC Ultimate Rider · 12–13 Dec 2026 · Bengaluru</p>
                <h2 id="registration-popup-title" className="mt-4 font-heading text-4xl font-bold uppercase leading-none">Registration <span className="text-orange">now open</span></h2>
                <p className="mt-4 text-sm text-muted">India&rsquo;s biggest multi-surface off-road race. ₹5+ Lakh prize pool. Secure your race entry today.</p>
                <Link href={REGISTER_PATH} onClick={dismiss} className="mt-8 inline-flex items-center justify-center gap-2 bg-orange px-8 py-3 font-heading text-sm font-bold uppercase tracking-widest text-white hover:bg-orange-dark">
                    Register now <ArrowRight className="h-4 w-4" />
                </Link>
            </div>
        </div>
    );
}
