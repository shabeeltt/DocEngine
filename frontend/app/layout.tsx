import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import NavigationProgressBar from "./components/NavigationProgressBar";
import Toaster from "./components/Toaster";
import TextSelectionGuard from "./components/TextSelectionGuard";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "DocEngine — Visual Template Designer & PDF Generation",
  description: "Design document templates with dynamic variables. Batch-generate PDFs by uploading Excel files or automate delivery with a single REST API call.",
  icons: {
    icon: "/icon.svg",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F1F1F0" },
    { media: "(prefers-color-scheme: dark)", color: "#0F1115" },
  ],
};

// root layout configuring html shell, fonts, and base styling
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      data-scroll-behavior="smooth"
      className={`scroll-smooth ${geistSans.variable} ${geistMono.variable}`}
    >
      <head>
        {/* script to prevent flash of wrong theme or sidebar width, and reset scroll on refresh */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              try {
                const saved = localStorage.getItem('docengine-theme');
                const dark = saved === 'dark' || (!saved && window.matchMedia('(prefers-color-scheme: dark)').matches);
                if (dark) document.documentElement.classList.add('dark');
                if (localStorage.getItem('docengine-sidebar') === 'collapsed') document.documentElement.dataset.sidebar = 'collapsed';
              } catch {}
              try {
                if ('scrollRestoration' in history) {
                  history.scrollRestoration = 'manual';
                }
                if (window.location.hash) {
                  history.replaceState(null, '', window.location.pathname + window.location.search);
                }
                window.scrollTo(0, 0);
              } catch {}
            `,
          }}
        />
      </head>
      <body className="min-h-screen antialiased bg-page text-primary">
        <Suspense fallback={null}>
          <NavigationProgressBar />
        </Suspense>
        {children}
        <Toaster />
        <TextSelectionGuard />
      </body>
    </html>
  );
}
