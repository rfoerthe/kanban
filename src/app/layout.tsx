import { cookies, headers } from "next/headers";
import { LocaleProvider } from "@/features/i18n/locale";
import type { Metadata } from "next";
import "@fontsource-variable/inter/index.css";
import "@fontsource-variable/jetbrains-mono/index.css";
import { ThemeProvider } from "next-themes";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kanban Board",
  description: "A professional Kanban board application",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const pref = (await cookies()).get("kanban_language")?.value;
  const language =
    pref === "de" || pref === "en"
      ? pref
      : /^de\b/i.test((await headers()).get("accept-language") ?? "")
        ? "de"
        : "en";
  return (
    <html lang={language} className="h-full antialiased" suppressHydrationWarning>
      <body className="h-full">
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <LocaleProvider language={language}>
            <TooltipProvider>{children}</TooltipProvider>
          </LocaleProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
