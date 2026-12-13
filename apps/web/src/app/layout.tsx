import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Space_Grotesk } from "next/font/google";
import "./globals.css";
import { Web3Provider } from "@/providers/Web3Provider";
import { ToastProvider } from "@/contexts/ToastContext";
import { SettingsProvider } from "@/contexts/SettingsContext";
import { ToastContainer } from "@/components/organisms/ToastContainer";
import { BottomNav } from "@/components/organisms/BottomNav";
import { ErrorBoundary } from "@/components/atoms/ErrorBoundary";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  title: "QuickLend",
  description: "Non-custodial lending that shows your liquidation risk in plain words.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${inter.variable} ${spaceGrotesk.variable} ${jetbrainsMono.variable} antialiased min-h-screen bg-paper text-ink`}
      >
        <ErrorBoundary>
          <Web3Provider>
            <SettingsProvider>
              <ToastProvider>
                <div className="flex min-h-screen pb-16 md:pb-0">
                  {children}
                </div>
                <ToastContainer />
                <BottomNav />
              </ToastProvider>
            </SettingsProvider>
          </Web3Provider>
        </ErrorBoundary>
      </body>
    </html>
  );
}
