"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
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
    const { status } = useSession();
    const [open, setOpen] = useState(false);
    const [showAuth, setShowAuth] = useState(false);
    const closeButton = useRef<HTMLButtonElement>(null);
    const loginLink = useRef<HTMLAnchorElement>(null);
    const hiddenPath = pathname === REGISTER_PATH || pathname.startsWith("/admin") || pathname === "/login" || pathname === "/signup";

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

    useEffect(() => {
        if (showAuth) loginLink.current?.focus();
    }, [showAuth]);

    function dismiss() {
        const state = readState();
        const closedCount = state.closedCount + 1;
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ closedCount, nextAt: Date.now() + (DELAYS_AFTER_CLOSE[closedCount - 1] ?? 0) })); } catch { }
        setOpen(false);
        setShowAuth(false);
    }

    if (!open || hiddenPath) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4" onClick={dismiss}>
            <div role="dialog" aria-modal="true" aria-labelledby="registration-popup-title" onClick={(event) => event.stopPropagation()} className="relative w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto border border-orange bg-background p-6 sm:p-8 text-center shadow-2xl">
                <button ref={closeButton} type="button" onClick={dismiss} aria-label="Close registration announcement" className="absolute right-3 top-3 p-2 text-muted hover:text-orange">
                    <X className="h-5 w-5" />
                </button>
                <p className="font-mono text-[10px] uppercase tracking-widest text-orange">DRC Ultimate Rider · 12–13 Dec 2026 · Bengaluru</p>
                {showAuth ? (
                    <>
                        <h2 id="registration-popup-title" className="mt-4 font-heading text-2xl font-bold uppercase">You&rsquo;re not logged in</h2>
                        <p className="mt-4 text-sm text-muted">Log in or create an account to register for DRC Ultimate Rider.</p>
                        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
                            <Link ref={loginLink} href={`/login?redirect=${encodeURIComponent(REGISTER_PATH)}`} onClick={dismiss} className="inline-flex items-center justify-center gap-2 bg-orange px-6 py-3 font-heading text-sm font-bold uppercase text-white hover:bg-orange-dark">Log in <ArrowRight className="h-4 w-4" /></Link>
                            <Link href={`/signup?redirect=${encodeURIComponent(REGISTER_PATH)}`} onClick={dismiss} className="inline-flex items-center justify-center border border-orange px-6 py-3 font-heading text-sm font-bold uppercase text-orange hover:bg-orange/10">Sign up</Link>
                        </div>
                    </>
                ) : (
                    <>
                        <h2 id="registration-popup-title" className="mt-4 font-heading text-4xl font-bold uppercase leading-none">Registration <span className="text-orange">now open</span></h2>
                        <p className="mt-4 text-sm text-muted">India&rsquo;s biggest multi-surface off-road race. ₹5+ Lakh prize pool. Secure your race entry today.</p>
                        {status === "authenticated" ? (
                            <Link href={REGISTER_PATH} onClick={dismiss} className="mt-8 inline-flex items-center justify-center gap-2 bg-orange px-8 py-3 font-heading text-sm font-bold uppercase tracking-widest text-white hover:bg-orange-dark">Register now <ArrowRight className="h-4 w-4" /></Link>
                        ) : (
                            <button type="button" disabled={status === "loading"} onClick={() => setShowAuth(true)} className="mt-8 inline-flex items-center justify-center gap-2 bg-orange px-8 py-3 font-heading text-sm font-bold uppercase tracking-widest text-white hover:bg-orange-dark disabled:opacity-50">Register now <ArrowRight className="h-4 w-4" /></button>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}
