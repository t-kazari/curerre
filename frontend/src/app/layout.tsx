import type { Metadata } from "next";
import "./globals.css";
import { ThemeProvider } from "@/context/ThemeContext";
import { ToastProvider } from "@/context/ToastContext";
import { UserProvider } from "@/context/UserContext";
import AuthGuard from "@/components/AuthGuard";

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
        <ThemeProvider>
          <ToastProvider>
            <UserProvider>
              <AuthGuard>{children}</AuthGuard>
            </UserProvider>
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
