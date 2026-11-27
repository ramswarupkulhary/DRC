"use client";

import { SessionProvider } from "next-auth/react";
import { RegistrationOpenPopup } from "@/components/RegistrationOpenPopup";

export function Providers({ children }: { children: React.ReactNode }) {
  return <SessionProvider>{children}<RegistrationOpenPopup /></SessionProvider>;
}
