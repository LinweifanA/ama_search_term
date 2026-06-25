import type { Metadata } from "next";

import "./globals.css";
import { AppHeader } from "@/components/app-header";
import { AntdProvider } from "@/components/antd-provider";

export const metadata: Metadata = {
  title: "Amazon Search Terms",
  description: "Monthly Amazon search term volume importer and explorer.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body>
        <AntdProvider>
          <div className="min-h-screen">
            <AppHeader />
            <main className="mx-auto max-w-7xl px-5 py-6">{children}</main>
          </div>
        </AntdProvider>
      </body>
    </html>
  );
}
