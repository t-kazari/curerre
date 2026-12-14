"use client";

import React from "react";
import {
  CareerProfileData,
  CareerProjectItem,
  CareerSkillItem,
  UserCertification,
} from "@/lib/api";
import {
  calculateAge,
  calculateMonthsInclusive,
  formatExperienceYears,
  formatMonthsJa,
  formatYmJa,
  getDisplayAddress,
  getDisplayBirthAndAge,
  getMaskedDisplayName,
} from "@/lib/careerCalc";
import { EyeOff, ShieldCheck } from "lucide-react";

interface CareerSheetPreviewProps {
  profile: CareerProfileData;
  userName: string;
  careerSkills: CareerSkillItem[];
  certifications: UserCertification[];
  projects: CareerProjectItem[];
  masked: boolean;
}

export default function CareerSheetPreview({
  profile,
  userName,
  careerSkills,
  certifications,
  projects,
  masked,
}: CareerSheetPreviewProps) {
  const displayName = getMaskedDisplayName(
    profile.full_name,
    profile.initial,
    userName,
    masked
  );
  const age = calculateAge(profile.birth_date);
  const displayBirthAge = getDisplayBirthAndAge(profile.birth_date, age, masked);
  const displayAddress = getDisplayAddress(
    profile.address_prefecture,
    profile.address_detail,
    masked
  );
  const totalExpMonths = calculateMonthsInclusive(profile.career_start_ym, null);
  const visibleSkills = careerSkills.filter((s) => s.is_visible);

  const today = new Date();
  const baseDateLabel = `${today.getFullYear()}年${today.getMonth() + 1}月${today.getDate()}日現在`;

  return (
    <div className="space-y-6">
      {/* マスキング状態ステータスバー（印刷時は非表示） */}
      {masked ? (
        <div className="no-print p-3.5 rounded-xl bg-indigo-50/90 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 flex items-start gap-2.5 text-xs text-indigo-800 dark:text-indigo-200">
          <EyeOff className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div>
              <span className="font-bold">客先提出用イニシャルマスキング適用中：</span>
              <span>
                氏名→イニシャル / フリガナ・社員NO→非表示 / 生年月日→年齢のみ / 現住所→都道府県のみ（学歴はそのまま表示）
              </span>
            </div>
            {!profile.initial?.trim() && (
              <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                ※イニシャル未設定のため「非公開」と表示されています（編集モードの基本情報から設定できます）。
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="no-print p-3.5 rounded-xl bg-slate-100/80 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300">
          <ShieldCheck className="w-4 h-4 text-slate-500 shrink-0" />
          <span>
            現在は<strong>実名表示</strong>です。社外・客先へ提出する際は、上の「イニシャル（客先提出用）」スイッチをONにして出力してください。
          </span>
        </div>
      )}

      {/* =================================================
          シート1相当：アピール ＆ スキルセット（A4紙面風白カード）
          ================================================= */}
      <section className="career-print-sheet bg-white text-slate-900 rounded-2xl border border-slate-300 shadow-sm p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b-2 border-slate-900 pb-3">
          <div>
            <div className="text-[11px] font-bold tracking-widest text-indigo-700 uppercase">
              Sheet 1 / アピール・スキルシート
            </div>
            <h2 className="text-xl font-extrabold text-slate-900 tracking-tight mt-0.5">
              職務要約・スキルセット
            </h2>
          </div>
          <div className="text-right text-xs text-slate-600 space-y-0.5">
            <div>{baseDateLabel}</div>
            <div className="font-bold text-slate-900">
              {profile.company_name ? `${profile.company_name} / ` : ""}
              {displayName}
            </div>
          </div>
        </div>

        {/* 自己アピール */}
        <div className="space-y-2">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 bg-slate-100 border-l-4 border-indigo-600 px-3 py-1.5">
            自己アピール・強み
          </h3>
          <div className="p-4 rounded-lg border border-slate-200 bg-slate-50/40 text-xs leading-relaxed whitespace-pre-wrap text-slate-800 min-h-[72px]">
            {profile.self_pr?.trim() || "（自己アピールはまだ入力されていません）"}
          </div>
        </div>

        {/* スキルセット表 */}
        <div className="space-y-2">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 bg-slate-100 border-l-4 border-indigo-600 px-3 py-1.5">
            保有スキル・経験年数（{visibleSkills.length}件）
          </h3>

          {visibleSkills.length === 0 ? (
            <div className="p-4 rounded-lg border border-dashed border-slate-300 text-xs text-slate-500 text-center">
              出力対象のスキルが登録されていません
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-slate-300 text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-800">
                    <th className="border border-slate-300 px-3 py-2 text-left w-36">カテゴリ</th>
                    <th className="border border-slate-300 px-3 py-2 text-left">スキル名</th>
                    <th className="border border-slate-300 px-3 py-2 text-center w-24">経験年数</th>
                    <th className="border border-slate-300 px-3 py-2 text-center w-24">Currere評価</th>
                    <th className="border border-slate-300 px-3 py-2 text-left">補足・実務レベル</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleSkills.map((sk, idx) => (
                    <tr key={`${sk.skill_id ?? "c"}-${idx}`} className="even:bg-slate-50/50">
                      <td className="border border-slate-300 px-3 py-2 text-slate-600">
                        {sk.category_name || "-"}
                      </td>
                      <td className="border border-slate-300 px-3 py-2 font-bold text-slate-900">
                        {sk.skill_name}
                      </td>
                      <td className="border border-slate-300 px-3 py-2 text-center font-mono font-semibold text-slate-900">
                        {formatExperienceYears(sk.experience_years)}
                      </td>
                      <td className="border border-slate-300 px-3 py-2 text-center font-mono text-slate-700">
                        {sk.currere_level ? `Lv.${sk.currere_level}` : "-"}
                      </td>
                      <td className="border border-slate-300 px-3 py-2 text-slate-700">
                        {sk.note || "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* =================================================
          シート2相当：基本情報・資格・業務経歴一覧（A4紙面風白カード）
          ================================================= */}
      <section className="career-print-sheet bg-white text-slate-900 rounded-2xl border border-slate-300 shadow-sm p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b-2 border-slate-900 pb-3">
          <div>
            <div className="text-[11px] font-bold tracking-widest text-indigo-700 uppercase">
              Sheet 2 / 業務経歴書
            </div>
            <h2 className="text-xl font-extrabold text-slate-900 tracking-tight mt-0.5">
              業務経歴書
            </h2>
          </div>
          <div className="text-xs text-slate-600">{baseDateLabel}</div>
        </div>

        {/* 基本情報テーブル */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse border border-slate-300 text-xs">
            <tbody>
              <tr>
                <th className="border border-slate-300 bg-slate-100 px-3 py-2 text-left w-28 font-bold text-slate-700">
                  会社名
                </th>
                <td className="border border-slate-300 px-3 py-2 text-slate-900">
                  {profile.company_name || "-"}
                </td>
                <th className="border border-slate-300 bg-slate-100 px-3 py-2 text-left w-28 font-bold text-slate-700">
                  社員NO
                </th>
                <td className="border border-slate-300 px-3 py-2 font-mono text-slate-900">
                  {masked ? "-" : profile.employee_code || "-"}
                </td>
              </tr>

              <tr>
                <th className="border border-slate-300 bg-slate-100 px-3 py-2 text-left font-bold text-slate-700">
                  {masked ? "氏名（イニシャル）" : "氏名"}
                </th>
                <td className="border border-slate-300 px-3 py-2 font-bold text-sm text-slate-900">
                  {displayName}
                </td>
                <th className="border border-slate-300 bg-slate-100 px-3 py-2 text-left font-bold text-slate-700">
                  フリガナ
                </th>
                <td className="border border-slate-300 px-3 py-2 text-slate-900">
                  {masked ? "-" : profile.full_name_kana || "-"}
                </td>
              </tr>

              <tr>
                <th className="border border-slate-300 bg-slate-100 px-3 py-2 text-left font-bold text-slate-700">
                  {masked ? "年齢" : "生年月日・年齢"}
                </th>
                <td className="border border-slate-300 px-3 py-2 text-slate-900">
                  {displayBirthAge}
                </td>
                <th className="border border-slate-300 bg-slate-100 px-3 py-2 text-left font-bold text-slate-700">
                  性別
                </th>
                <td className="border border-slate-300 px-3 py-2 text-slate-900">
                  {profile.gender || "-"}
                </td>
              </tr>

              <tr>
                <th className="border border-slate-300 bg-slate-100 px-3 py-2 text-left font-bold text-slate-700">
                  現住所
                </th>
                <td className="border border-slate-300 px-3 py-2 text-slate-900">
                  {displayAddress}
                </td>
                <th className="border border-slate-300 bg-slate-100 px-3 py-2 text-left font-bold text-slate-700">
                  最寄り駅
                </th>
                <td className="border border-slate-300 px-3 py-2 text-slate-900">
                  {profile.nearest_station || "-"}
                </td>
              </tr>

              <tr>
                <th className="border border-slate-300 bg-slate-100 px-3 py-2 text-left font-bold text-slate-700">
                  最終学歴
                </th>
                <td className="border border-slate-300 px-3 py-2 text-slate-900">
                  {profile.education || "-"}
                </td>
                <th className="border border-slate-300 bg-slate-100 px-3 py-2 text-left font-bold text-slate-700">
                  総経験年数
                </th>
                <td className="border border-slate-300 px-3 py-2 font-semibold text-slate-900">
                  {totalExpMonths ? (
                    <span>
                      {formatMonthsJa(totalExpMonths)}
                      {profile.career_start_ym && (
                        <span className="text-[11px] font-normal text-slate-500 ml-1.5">
                          ({formatYmJa(profile.career_start_ym)}〜)
                        </span>
                      )}
                    </span>
                  ) : (
                    "-"
                  )}
                </td>
              </tr>

              <tr>
                <th className="border border-slate-300 bg-slate-100 px-3 py-2 text-left font-bold text-slate-700">
                  取得資格
                </th>
                <td colSpan={3} className="border border-slate-300 px-3 py-2 text-slate-900">
                  {certifications.length === 0 ? (
                    "-"
                  ) : (
                    <div className="flex flex-wrap gap-x-4 gap-y-1">
                      {certifications.map((c) => (
                        <span key={c.id} className="inline-block">
                          ・{c.name}
                          {c.acquired_date ? `（${c.acquired_date}）` : ""}
                        </span>
                      ))}
                    </div>
                  )}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* 業務経歴一覧テーブル */}
        <div className="space-y-2">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 bg-slate-100 border-l-4 border-indigo-600 px-3 py-1.5">
            業務経歴一覧（全 {projects.length} 件）
          </h3>

          {projects.length === 0 ? (
            <div className="p-6 rounded-lg border border-dashed border-slate-300 text-xs text-slate-500 text-center">
              業務経歴がまだ登録されていません
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-slate-300 text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-800">
                    <th className="border border-slate-300 px-2 py-2 text-center w-10">No.</th>
                    <th className="border border-slate-300 px-2.5 py-2 text-left w-28">期間 / 稼働</th>
                    <th className="border border-slate-300 px-2.5 py-2 text-left w-24">業種・領域</th>
                    <th className="border border-slate-300 px-3 py-2 text-left">業務内容・実績</th>
                    <th className="border border-slate-300 px-2.5 py-2 text-left w-36">
                      環境・ツール等
                    </th>
                    <th className="border border-slate-300 px-2.5 py-2 text-left w-32">
                      役割・担当工程
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {projects.map((proj, idx) => {
                    const duration = calculateMonthsInclusive(proj.start_ym, proj.end_ym);
                    return (
                      <tr key={proj.id ?? idx} className="align-top even:bg-slate-50/40">
                        <td className="border border-slate-300 px-2 py-2.5 text-center font-mono font-bold text-slate-700">
                          {idx + 1}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-2.5 font-mono text-[11px] text-slate-800 whitespace-nowrap">
                          <div>{formatYmJa(proj.start_ym)}</div>
                          <div>〜 {formatYmJa(proj.end_ym)}</div>
                          {duration !== null && duration > 0 && (
                            <div className="mt-1 font-sans font-bold text-indigo-700">
                              ({formatMonthsJa(duration)})
                            </div>
                          )}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-2.5 text-slate-800 font-medium">
                          {proj.industry || "-"}
                        </td>
                        <td className="border border-slate-300 px-3 py-2.5 text-slate-800 leading-relaxed">
                          {proj.project_title && (
                            <div className="font-bold text-slate-900 mb-1">
                              【{proj.project_title}】
                            </div>
                          )}
                          <div className="whitespace-pre-wrap">{proj.project_summary || "-"}</div>
                        </td>
                        <td className="border border-slate-300 px-2.5 py-2.5 text-slate-700 space-y-1.5 text-[11px]">
                          {proj.environment && (
                            <div>
                              <span className="font-bold text-slate-500 block">環境/DB:</span>
                              <span>{proj.environment}</span>
                            </div>
                          )}
                          {proj.languages_tools && (
                            <div>
                              <span className="font-bold text-slate-500 block">言語/ツール:</span>
                              <span>{proj.languages_tools}</span>
                            </div>
                          )}
                          {!proj.environment && !proj.languages_tools && <span>-</span>}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-2.5 text-slate-700 space-y-1 text-[11px]">
                          {proj.role_name && (
                            <div className="font-bold text-slate-900">{proj.role_name}</div>
                          )}
                          {proj.team_size && (
                            <div className="text-slate-500">規模: {proj.team_size}</div>
                          )}
                          {proj.phases && proj.phases.length > 0 ? (
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {proj.phases.map((p) => (
                                <span
                                  key={p}
                                  className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 text-[10px] font-semibold text-slate-800"
                                >
                                  {p}
                                </span>
                              ))}
                            </div>
                          ) : (
                            !proj.role_name && <span>-</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
