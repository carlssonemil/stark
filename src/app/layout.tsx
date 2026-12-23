import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";

const inter = Inter({ subsets: ["latin"], variable: "--font-sans" });

export const metadata: Metadata = {
  title: "Stark",
  description: "Track your workouts, monitor your progress.",
  manifest: "/manifest.webmanifest",
  // Has a gradient because iOS seems to turn flat backgrounds black in dark mode.
  // Made from apple-touch-icon.svg. Raise ?v= when it changes, as iPhones may cache it.
  icons: { apple: "/apple-touch-icon.png?v=3" },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Stark",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#0C0C0C",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={cn("font-sans", inter.variable)} suppressHydrationWarning>
      <body className="antialiased">
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem>
          {children}
          <Toaster richColors />
        </ThemeProvider>
        <script
          dangerouslySetInnerHTML={{
            // Android offers installing before setup asks about it, so the offer is kept
            __html: `if ('serviceWorker' in navigator) { navigator.serviceWorker.register('/sw.js'); }
addEventListener('beforeinstallprompt', function (e) { if (/Android/.test(navigator.userAgent)) { e.preventDefault(); window.__installPrompt = e; } });`,
          }}
        />
      </body>
    </html>
  );
}
