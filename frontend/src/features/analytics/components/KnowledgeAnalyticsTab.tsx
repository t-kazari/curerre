"use client";

import React from "react";
import Link from "next/link";
import {
  Crown,
  Flame,
  Code,
  Trophy,
  Medal,
  Award,
  Heart,
  Eye,
  ExternalLink,
} from "lucide-react";
import { RoleBadge } from "@/components/ui/RoleBadge";
import type { KnowledgeAnalytics } from "@/lib/api";

interface KnowledgeAnalyticsTabProps {
  knw: KnowledgeAnalytics;
}

export function KnowledgeAnalyticsTab({ knw }: KnowledgeAnalyticsTabProps) {
  const top1 = knw.top_contributors[0];
  const top2 = knw.top_contributors[1];
  const top3 = knw.top_contributors[2];

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* 部門別 MVP ハイライトカード */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* MVP 1: 最多投稿 */}
        <div className="bg-gradient-to-br from-indigo-50 to-purple-50 dark:from-indigo-950/60 dark:to-purple-950/50 p-5 rounded-2xl border border-indigo-100 dark:border-indigo-800/60 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-indigo-700 dark:text-indigo-300 bg-white/80 dark:bg-slate-800/80 px-2.5 py-0.5 rounded-full border border-indigo-200 dark:border-indigo-800">
              ナレッジ最多投稿 MVP
            </span>
            <Crown className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div className="text-lg font-black text-slate-900 dark:text-slate-100">
            {knw.mvp_author_name || "該当なし"}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            技術ナレッジ記事を最も多く社内に発信し、学習の循環を牽引
          </p>
        </div>

        {/* MVP 2: 最多いいね */}
        <div className="bg-gradient-to-br from-rose-50 to-pink-50 dark:from-rose-950/60 dark:to-pink-950/50 p-5 rounded-2xl border border-rose-100 dark:border-rose-800/60 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-rose-700 dark:text-rose-300 bg-white/80 dark:bg-slate-800/80 px-2.5 py-0.5 rounded-full border border-rose-200 dark:border-rose-800">
              最多いいね賞（高品質発信）
            </span>
            <Flame className="w-5 h-5 text-rose-500 dark:text-rose-400" />
          </div>
          <div className="text-lg font-black text-slate-900 dark:text-slate-100">
            {knw.mvp_likes_name || "該当なし"}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            同僚から最も多くの共感といいねを獲得した高品質な発信者
          </p>
        </div>

        {/* MVP 3: スニペット職人 */}
        <div className="bg-gradient-to-br from-amber-50 to-yellow-50 dark:from-amber-950/60 dark:to-yellow-950/40 p-5 rounded-2xl border border-amber-100 dark:border-amber-800/60 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-amber-700 dark:text-amber-300 bg-white/80 dark:bg-slate-800/80 px-2.5 py-0.5 rounded-full border border-amber-200 dark:border-amber-800">
              コードスニペット貢献 MVP
            </span>
            <Code className="w-5 h-5 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="text-lg font-black text-slate-900 dark:text-slate-100">
            {knw.mvp_snippet_name || "該当なし"}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            再利用性の高い実践コードスニペットを数多く共有
          </p>
        </div>
      </div>

      {/* 表彰台グラフィック演出 (Podium UI) */}
      <div className="bg-gradient-to-b from-slate-900 to-indigo-950 rounded-3xl p-6 sm:p-8 text-white shadow-lg relative overflow-hidden">
        <div className="text-center max-w-md mx-auto mb-8">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/20 text-amber-300 text-xs font-bold mb-2 border border-amber-400/30">
            <Trophy className="w-3.5 h-3.5" />
            Knowledge Contribution Awards
          </div>
          <h2 className="text-2xl font-black tracking-tight">
            社内ナレッジ貢献 表彰台
          </h2>
          <p className="text-xs text-slate-300 mt-1">
            記事投稿（10pt）+ いいね獲得（2pt）+ スニペット共有（5pt）の総合スコア
          </p>
        </div>

        {/* 表彰台 3本柱 */}
        <div className="grid grid-cols-3 gap-2 sm:gap-6 items-end max-w-2xl mx-auto pt-6">
          {/* 第2位 (Silver - 左) */}
          <div className="flex flex-col items-center">
            {top2 ? (
              <div className="text-center mb-3 space-y-1">
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-slate-300 text-slate-800 font-extrabold flex items-center justify-center mx-auto border-2 border-slate-200 shadow-md text-base sm:text-lg">
                  {top2.name.charAt(0)}
                </div>
                <div className="font-bold text-xs sm:text-sm text-slate-100">
                  {top2.name}
                </div>
                <div className="text-[10px] text-slate-400">
                  {top2.department || "社内"}
                </div>
                <div className="inline-block bg-slate-700/80 px-2 py-0.5 rounded text-[11px] font-black text-slate-200 border border-slate-600">
                  {top2.contribution_score} pt
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-500 mb-3">-</div>
            )}
            <div className="w-full bg-gradient-to-t from-slate-700 to-slate-500 rounded-t-2xl h-28 sm:h-36 flex flex-col items-center justify-center border-t-2 border-slate-300 shadow-lg">
              <Medal className="w-6 h-6 text-slate-200 mb-1" />
              <span className="text-xl sm:text-2xl font-black text-slate-100">
                2nd
              </span>
              <span className="text-[10px] text-slate-300 font-semibold">
                SILVER
              </span>
            </div>
          </div>

          {/* 第1位 (Gold - 中央・最高峰) */}
          <div className="flex flex-col items-center">
            {top1 ? (
              <div className="text-center mb-3 space-y-1">
                <Crown className="w-6 h-6 text-amber-400 mx-auto animate-bounce" />
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-gradient-to-tr from-amber-400 to-yellow-300 text-amber-950 font-black flex items-center justify-center mx-auto border-3 border-amber-200 shadow-lg text-lg sm:text-xl">
                  {top1.name.charAt(0)}
                </div>
                <div className="font-extrabold text-sm sm:text-base text-amber-300">
                  {top1.name}
                </div>
                <div className="text-[10px] text-slate-300">
                  {top1.department || "社内"}
                </div>
                <div className="inline-block bg-amber-500/30 px-3 py-0.5 rounded text-xs font-black text-amber-200 border border-amber-400/40">
                  {top1.contribution_score} pt
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-500 mb-3">-</div>
            )}
            <div className="w-full bg-gradient-to-t from-amber-600 to-amber-400 rounded-t-2xl h-36 sm:h-48 flex flex-col items-center justify-center border-t-4 border-yellow-200 shadow-2xl">
              <Trophy className="w-8 h-8 text-amber-950 mb-1" />
              <span className="text-2xl sm:text-3xl font-black text-amber-950">
                1st
              </span>
              <span className="text-[11px] text-amber-950 font-black tracking-wider">
                CHAMPION
              </span>
            </div>
          </div>

          {/* 第3位 (Bronze - 右) */}
          <div className="flex flex-col items-center">
            {top3 ? (
              <div className="text-center mb-3 space-y-1">
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-amber-800 text-amber-100 font-extrabold flex items-center justify-center mx-auto border-2 border-amber-700 shadow-md text-base sm:text-lg">
                  {top3.name.charAt(0)}
                </div>
                <div className="font-bold text-xs sm:text-sm text-slate-100">
                  {top3.name}
                </div>
                <div className="text-[10px] text-slate-400">
                  {top3.department || "社内"}
                </div>
                <div className="inline-block bg-slate-700/80 px-2 py-0.5 rounded text-[11px] font-black text-amber-300 border border-amber-900/60">
                  {top3.contribution_score} pt
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-500 mb-3">-</div>
            )}
            <div className="w-full bg-gradient-to-t from-amber-900 to-amber-700 rounded-t-2xl h-20 sm:h-28 flex flex-col items-center justify-center border-t-2 border-amber-600 shadow-lg">
              <Award className="w-5 h-5 text-amber-300 mb-0.5" />
              <span className="text-lg sm:text-xl font-black text-amber-200">
                3rd
              </span>
              <span className="text-[10px] text-amber-300 font-semibold">
                BRONZE
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 総合貢献度ランキングテーブル */}
      <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Trophy className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <span>全社ナレッジ貢献度ランキング</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            全社員の投稿実績、スニペット共有数、同僚からのいいね数および総合貢献スコア一覧（※同点時は獲得いいね数・記事投稿数・総閲覧数の順で順位を決定）
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-700/80 text-slate-500 dark:text-slate-400 bg-slate-50/80 dark:bg-slate-800/70">
                <th className="py-3 px-3 font-bold w-14">順位</th>
                <th className="py-3 px-3 font-bold">社員名</th>
                <th className="py-3 px-3 font-bold">部署 / 役職</th>
                <th className="py-3 px-3 font-bold">記事投稿</th>
                <th className="py-3 px-3 font-bold">スニペット</th>
                <th className="py-3 px-3 font-bold">獲得いいね</th>
                <th className="py-3 px-3 font-bold">総閲覧数</th>
                <th className="py-3 px-3 font-bold text-right">貢献スコア</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {knw.top_contributors.map((c) => (
                <tr
                  key={c.user_id}
                  className="hover:bg-slate-50/60 dark:hover:bg-slate-800/50 transition-colors"
                >
                  <td className="py-3.5 px-3">
                    {c.rank === 1 ? (
                      <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 font-black text-xs border border-amber-300 dark:border-amber-700/70">
                        1
                      </span>
                    ) : c.rank === 2 ? (
                      <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 font-black text-xs border border-slate-300 dark:border-slate-600">
                        2
                      </span>
                    ) : c.rank === 3 ? (
                      <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-amber-800/20 dark:bg-amber-900/50 text-amber-900 dark:text-amber-300 font-black text-xs border border-amber-700/30 dark:border-amber-700/60">
                        3
                      </span>
                    ) : (
                      <span className="font-bold text-slate-500 dark:text-slate-400 ml-1.5">
                        {c.rank}
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 px-3">
                    <div className="font-extrabold text-slate-900 dark:text-slate-100">
                      {c.name}
                    </div>
                  </td>
                  <td className="py-3.5 px-3 text-slate-600 dark:text-slate-300">
                    <div>{c.department || "未配属"}</div>
                    <RoleBadge
                      role={c.role}
                      short
                      className="mt-0.5 text-[10px] px-1.5 py-0"
                    />
                  </td>
                  <td className="py-3.5 px-3 font-bold text-slate-800 dark:text-slate-200">
                    {c.articles_count}{" "}
                    <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                      本
                    </span>
                  </td>
                  <td className="py-3.5 px-3 font-bold text-slate-800 dark:text-slate-200">
                    {c.snippets_count}{" "}
                    <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                      個
                    </span>
                  </td>
                  <td className="py-3.5 px-3 font-bold text-rose-600 dark:text-rose-400">
                    {c.likes_received}{" "}
                    <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                      件
                    </span>
                  </td>
                  <td className="py-3.5 px-3 text-slate-600 dark:text-slate-300">
                    {c.views_received}{" "}
                    <span className="text-[10px] text-slate-400">views</span>
                  </td>
                  <td className="py-3.5 px-3 text-right">
                    <span className="inline-block bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-black px-3 py-1 rounded-lg border border-indigo-100 dark:border-indigo-800/60 text-sm">
                      {c.contribution_score}{" "}
                      <span className="text-[10px] font-normal">pt</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 人気記事ランキング Top 10 */}
      <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Flame className="w-5 h-5 text-rose-500" />
              <span>社内人気技術記事 Top 10</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              いいね数・閲覧数が高く、社内エンジニアから支持を集めている記事
            </p>
          </div>
          <Link
            href="/knowledge"
            className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 flex items-center gap-1"
          >
            <span>ナレッジ広場へ</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="space-y-3">
          {knw.popular_articles.map((art, idx) => (
            <div
              key={art.id}
              className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 hover:border-slate-300 dark:hover:border-slate-600 transition-all text-xs"
            >
              <div className="flex items-center gap-3">
                <span className="w-6 text-center font-black text-slate-400 text-sm">
                  #{idx + 1}
                </span>
                <div>
                  <Link
                    href={`/knowledge/articles/${art.id}`}
                    className="font-bold text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 text-sm line-clamp-1 transition-colors"
                  >
                    {art.title}
                  </Link>
                  <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    <span>執筆者: {art.author_name}</span>
                    {art.skill_name && (
                      <>
                        <span>•</span>
                        <span className="text-indigo-600 dark:text-indigo-400 font-medium">
                          #{art.skill_name}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <div className="flex items-center gap-1 text-rose-600 dark:text-rose-400 font-bold">
                  <Heart className="w-3.5 h-3.5 fill-rose-500 text-rose-500" />
                  <span>{art.likes_count}</span>
                </div>
                <div className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
                  <Eye className="w-3.5 h-3.5" />
                  <span>{art.views_count}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
