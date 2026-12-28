import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { ErrorBoundary } from "@/components/ErrorBoundary";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Void Ledger - Warframe Relic Planner",
  description:
    "Plan Void Relic runs, Prime part ducats and Baro Ki'Teer visits from your own Warframe inventory, with live fissures and market prices",
  keywords: ["Warframe", "Void Relics", "Relics", "Prime", "Ducats", "Baro", "Fissures"],
  authors: [{ name: "McCal-Codes", url: "https://github.com/McCal-Codes" }],
  openGraph: {
    title: "Void Ledger - Warframe Relic Planner",
    description: "Plan Void Relic runs, Prime part ducats and Baro Ki'Teer visits",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      suppressHydrationWarning
    >
      <body>
        <ErrorBoundary>{children}</ErrorBoundary>
      </body>
    </html>
  );
}
