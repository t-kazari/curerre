"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useCurrentUser } from "@/context/UserContext";
import {
  NotificationItem,
  fetchNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
} from "@/lib/api";
import {
  Bell,
  Heart,
  Award,
  Sparkles,
  BookOpen,
  CheckCheck,
  ExternalLink,
  Clock,
} from "lucide-react";

export default function NotificationBell() {
  const router = useRouter();
  const { currentUser, isAuthenticated } = useCurrentUser();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [markingAll, setMarkingAll] = useState<boolean>(false);

  const containerRef = useRef<HTMLDivElement>(null);

  // 通知データの取得（手動再取得・エラー回復用）
  const loadNotifications = useCallback(async () => {
    if (!currentUser || !isAuthenticated) return;
    try {
      const res = await fetchNotifications(currentUser.id);
      setNotifications(res.notifications || []);
      setUnreadCount(res.unread_count || 0);
    } catch (err) {
      console.error("Failed to load notifications:", err);
    }
  }, [currentUser, isAuthenticated]);

  // 初回ロード・ドロップダウン開時リフレッシュ・30秒ごとのポーリング
  useEffect(() => {
    if (!currentUser || !isAuthenticated) return;
    let active = true;

    const syncNotifications = () => {
      fetchNotifications(currentUser.id)
        .then((res) => {
          if (!active) return;
          setNotifications(res.notifications || []);
          setUnreadCount(res.unread_count || 0);
        })
        .catch((err) => {
          console.error("Failed to load notifications:", err);
        });
    };

    syncNotifications();
    const timer = setInterval(syncNotifications, 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [currentUser, isAuthenticated, isOpen]);

  // 外側クリック ＆ Escキーでドロップダウンを閉じる
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  // 単一通知の既読化 ＆ 遷移
  const handleItemClick = async (item: NotificationItem) => {
    // 楽観的UI更新
    if (!item.is_read) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
      try {
        if (currentUser) {
          await markNotificationAsRead(item.id, currentUser.id);
        }
      } catch (err) {
        console.error("Failed to mark as read:", err);
      }
    }

    setIsOpen(false);

    if (item.link_url) {
      router.push(item.link_url);
    }
  };

  // すべて既読にする
  const handleMarkAllAsRead = async () => {
    if (!currentUser || unreadCount === 0 || markingAll) return;
    setMarkingAll(true);
    // 楽観的更新
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(0);
    try {
      await markAllNotificationsAsRead(currentUser.id);
    } catch (err) {
      console.error("Failed to mark all as read:", err);
      loadNotifications();
    } finally {
      setMarkingAll(false);
    }
  };

  if (!currentUser || !isAuthenticated) return null;

  // 通知タイプごとのアイコンとバッジカラー
  const renderNotificationIcon = (type: string) => {
    switch (type) {
      case "article_like":
        return (
          <div className="w-8 h-8 rounded-full bg-rose-100 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400 dark:border dark:border-rose-800/60 flex items-center justify-center shrink-0">
            <Heart className="w-4 h-4 fill-rose-500 text-rose-500 dark:fill-rose-400 dark:text-rose-400" />
          </div>
        );
      case "mentor_gratitude":
        return (
          <div className="w-8 h-8 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-400 dark:border dark:border-amber-800/60 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
        );
      case "badge_earned":
        return (
          <div className="w-8 h-8 rounded-full bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-400 dark:border dark:border-indigo-800/60 flex items-center justify-center shrink-0">
            <Award className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          </div>
        );
      case "course_published":
        return (
          <div className="w-8 h-8 rounded-full bg-sky-100 dark:bg-sky-950/70 text-sky-700 dark:text-sky-400 dark:border dark:border-sky-800/60 flex items-center justify-center shrink-0">
            <BookOpen className="w-4 h-4 text-sky-600 dark:text-sky-400" />
          </div>
        );
      default:
        return (
          <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 dark:border dark:border-slate-700 flex items-center justify-center shrink-0">
            <Bell className="w-4 h-4" />
          </div>
        );
    }
  };

  // 絵文字除去ヘルパー（エンタープライズUIに調和するクリーンな表記）
  const cleanText = (text: string) => {
    return text.replace(/[\u{1F300}-\u{1F9FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]/gu, "").trim();
  };

  // 相対時間フォーマット
  const formatTime = (dateStr: string) => {
    try {
      // SQLiteのUTCタイムスタンプを解釈
      const d = new Date(dateStr.endsWith("Z") ? dateStr : dateStr + "Z");
      const now = new Date();
      const diffSec = Math.floor((now.getTime() - d.getTime()) / 1000);

      if (isNaN(diffSec) || diffSec < 0) return "たった今";
      if (diffSec < 60) return "たった今";
      const diffMin = Math.floor(diffSec / 60);
      if (diffMin < 60) return `${diffMin}分前`;
      const diffHours = Math.floor(diffMin / 60);
      if (diffHours < 24) return `${diffHours}時間前`;
      const diffDays = Math.floor(diffHours / 24);
      if (diffDays < 7) return `${diffDays}日前`;
      return `${d.getMonth() + 1}/${d.getDate()}`;
    } catch {
      return "";
    }
  };

  return (
    <div className="relative" ref={containerRef}>
      {/* ベルアイコンボタン */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-label="通知"
        aria-expanded={isOpen}
        aria-haspopup="menu"
        className={`relative p-2 rounded-xl transition-all cursor-pointer ${
          isOpen
            ? "bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-inner"
            : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100/70 dark:hover:bg-slate-800/70"
        }`}
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 bg-rose-500 text-white text-[10px] font-extrabold rounded-full flex items-center justify-center ring-2 ring-white dark:ring-slate-900 shadow-xs">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {/* 通知ドロップダウンポップオーバー */}
      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white dark:bg-[#161d2d] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl z-50 overflow-hidden animate-fadeIn">
          {/* ヘッダー */}
          <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between bg-slate-50/70 dark:bg-[#121824]">
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">通知</h3>
              {unreadCount > 0 && (
                <span className="bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 dark:border dark:border-blue-800/50 text-[10px] font-bold px-2 py-0.5 rounded-full">
                  未読 {unreadCount}件
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllAsRead}
                disabled={markingAll}
                className="text-[11px] text-blue-600 dark:text-indigo-400 hover:text-blue-800 dark:hover:text-indigo-300 font-semibold flex items-center gap-1 cursor-pointer hover:underline disabled:opacity-50"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>すべて既読にする</span>
              </button>
            )}
          </div>

          {/* 通知一覧リスト */}
          <div className="max-h-[380px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
            {notifications.length === 0 ? (
              <div className="py-12 px-4 text-center">
                <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 flex items-center justify-center mx-auto mb-3">
                  <Bell className="w-6 h-6" />
                </div>
                <p className="text-xs font-bold text-slate-700 dark:text-slate-300">通知はありません</p>
                <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
                  新しい「いいね！」やバッジの獲得通知がここに表示されます。
                </p>
              </div>
            ) : (
              notifications.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void handleItemClick(item)}
                  className={`w-full text-left px-4 py-3 flex items-start gap-3 transition-colors cursor-pointer group ${
                    !item.is_read
                      ? "bg-blue-50/40 dark:bg-indigo-950/30 hover:bg-blue-50/70 dark:hover:bg-indigo-950/50"
                      : "hover:bg-slate-50 dark:hover:bg-slate-800/60 bg-white dark:bg-[#161d2d]"
                  }`}
                >
                  {/* アイコン */}
                  {renderNotificationIcon(item.notification_type)}

                  {/* 本文エリア */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <p
                        className={`text-xs truncate ${
                          !item.is_read
                            ? "font-bold text-slate-900 dark:text-slate-100"
                            : "font-medium text-slate-700 dark:text-slate-300"
                        }`}
                      >
                        {cleanText(item.title)}
                      </p>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500 whitespace-nowrap flex items-center gap-0.5 shrink-0">
                        <Clock className="w-2.5 h-2.5" />
                        {formatTime(item.created_at)}
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2 mt-0.5 leading-relaxed">
                      {cleanText(item.message)}
                    </p>

                    {item.link_url && (
                      <div className="mt-1.5 flex items-center gap-1 text-[10px] text-blue-600 dark:text-indigo-400 font-medium group-hover:underline">
                        <span>詳細を確認</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </div>
                    )}
                  </div>

                  {/* 未読ドット */}
                  {!item.is_read && (
                    <div className="w-2 h-2 rounded-full bg-blue-600 dark:bg-indigo-500 shrink-0 self-center" />
                  )}
                </button>
              ))
            )}
          </div>

          {/* フッター */}
          <div className="px-4 py-2 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-[#121824] text-center">
            <span className="text-[10px] text-slate-400 dark:text-slate-500">
              Currere 社内アクティビティ通知
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
