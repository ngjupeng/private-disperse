import "./globals.css";
import type { Metadata } from "next";
import { EB_Garamond, Libre_Bodoni } from "next/font/google";
import { Providers } from "./providers";

const garamond = EB_Garamond({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-body",
});

const bodoni = Libre_Bodoni({
  subsets: ["latin"],
  display: "swap",
  weight: ["400", "700"],
  variable: "--font-display",
});

export const metadata: Metadata = {
  title: "Private Disperse",
  description: "Distribute tokens to multiple addresses. Amounts stay private onchain.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${garamond.variable} ${bodoni.variable}`}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
