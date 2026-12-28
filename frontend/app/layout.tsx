import type { Metadata, Viewport } from "next";
import { Surveillance } from "@/noyau/ecrans/Surveillance";
import "./globals.css";

export const metadata: Metadata = {
  title: "AskiaPrint",
  description: "Gestion d'imprimerie : ventes, caisse et stock, même sans connexion.",
};

export const viewport: Viewport = { themeColor: "#1d4ed8" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr">
      <body>
        <Surveillance />
        {children}
      </body>
    </html>
  );
}
