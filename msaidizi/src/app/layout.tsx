import type { Metadata, Viewport } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import "./globals.css";

export const metadata: Metadata = {
  title: "Msaidizi – tender assistant",
  description: "Find tenders, see if you qualify and what is missing. Tafuta zabuni na ujue kama unastahili.",
  applicationName: "Msaidizi",
  appleWebApp: { capable: true, title: "Msaidizi", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#0d6e4f",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();
  return (
    <html lang={locale} className="h-full antialiased">
      <body className="min-h-full">
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
