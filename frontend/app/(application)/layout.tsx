"use client";

import { MODULES } from "@/modules";
import { Cadre } from "@/noyau/ecrans/Cadre";
import { SessionProvider } from "@/noyau/session";

export default function LayoutApplication({ children }: LayoutProps<"/">) {
  return (
    <SessionProvider modules={MODULES}>
      <Cadre>{children}</Cadre>
    </SessionProvider>
  );
}
