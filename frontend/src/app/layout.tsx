import type { Metadata } from "next";
import "./globals.css";
import { UserProvider } from "@/context/UserContext";
import Navbar from "@/components/Navbar";

export const metadata: Metadata = {
  title: "キャリア＆ナレッジハブ -Currere-",
  description: "学習・ナレッジ共有・勉強会イベント・スキル＆キャリア管理を統合したキャリア＆ナレッジハブ -Currere-",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ja" className="h-full">
      <body className="min-h-full flex flex-col bg-[#f8fafc] dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 transition-colors">
        <UserProvider>
          <Navbar />
          <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
            {children}
          </main>
        </UserProvider>
      </body>
    </html>
  );
}
