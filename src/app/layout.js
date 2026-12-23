import { Archivo, Reddit_Mono } from "next/font/google";
import DeferredGoogleAnalytics from "@/shared/components/DeferredGoogleAnalytics";
import "./globals.css";
import { ThemeProvider } from "@/shared/components/ThemeProvider";
import { Toaster } from "@/shared/components/ui/sonner";
import "@/lib/network/initOutboundProxy"; // Auto-initialize outbound proxy env
import "@/shared/services/bootstrap"; // Auto-run server startup services
import { initConsoleLogCapture } from "@/lib/consoleLogBuffer";
import { RuntimeI18nProvider } from "@/i18n/RuntimeI18nProvider";

// Hook console immediately at module load time (server-side only, runs once)
initConsoleLogCapture();

// One family, three widths: Archivo's `wdth` axis gives the UI its text cut, its
// expanded display figures and its narrow column heads (see globals.css).
const archivo = Archivo({
  subsets: ["latin", "latin-ext", "vietnamese"],
  axes: ["wdth"],
  variable: "--font-archivo",
  display: "swap",
});

// Code, terminal blocks and identifiers only.
const code = Reddit_Mono({
  subsets: ["latin"],
  variable: "--font-code",
  display: "swap",
});

export const metadata = {
  title: "Router2k - Universal AI Gateway",
  description:
    "One endpoint for all your AI providers. Manage keys, monitor usage, and scale effortlessly.",
  icons: {
    icon: "/favicon.svg",
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f0f6f3" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1714" },
  ],
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Apply persisted theme before first paint so a reload does not flash the
            default (light) theme before the client store hydrates. Mirrors the
            zustand-persist "theme" key and the `dark` class applyTheme() sets. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var s=localStorage.getItem('theme');var t=s?(JSON.parse(s).state||{}).theme:'system';t=t||'system';var m=window.matchMedia('(prefers-color-scheme: dark)').matches;if(t==='dark'||(t==='system'&&m)){document.documentElement.classList.add('dark')}}catch(e){}})();`,
          }}
        />
      </head>
      <body className={`${archivo.variable} ${code.variable} font-sans antialiased`}>
        <ThemeProvider>
          <RuntimeI18nProvider>{children}</RuntimeI18nProvider>
          {/* One toast surface for the whole app; notificationStore feeds it. */}
          <Toaster />
        </ThemeProvider>
        <DeferredGoogleAnalytics gaId={"G-LC959F603F"} />
      </body>
    </html>
  );
}
