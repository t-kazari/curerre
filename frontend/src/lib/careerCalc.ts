export const PREFECTURES: readonly string[] = [
  "北海道",
  "青森県",
  "岩手県",
  "宮城県",
  "秋田県",
  "山形県",
  "福島県",
  "茨城県",
  "栃木県",
  "群馬県",
  "埼玉県",
  "千葉県",
  "東京都",
  "神奈川県",
  "新潟県",
  "富山県",
  "石川県",
  "福井県",
  "山梨県",
  "長野県",
  "岐阜県",
  "静岡県",
  "愛知県",
  "三重県",
  "滋賀県",
  "京都府",
  "大阪府",
  "兵庫県",
  "奈良県",
  "和歌山県",
  "鳥取県",
  "島根県",
  "岡山県",
  "広島県",
  "山口県",
  "徳島県",
  "香川県",
  "愛媛県",
  "高知県",
  "福岡県",
  "佐賀県",
  "長崎県",
  "熊本県",
  "大分県",
  "宮崎県",
  "鹿児島県",
  "沖縄県",
  "海外",
] as const;

export const IT_PHASE_PRESETS: readonly string[] = [
  "要件定義",
  "基本設計",
  "詳細設計",
  "実装・開発",
  "単体テスト",
  "結合・総合テスト",
  "運用・保守",
  "PM",
  "PL",
  "SE",
  "PG",
] as const;

export const NON_IT_PHASE_PRESETS: readonly string[] = [
  "企画・立案",
  "営業提案",
  "顧客折衝",
  "プロジェクト推進",
  "マネジメント",
  "業務改善",
  "事務・バックオフィス",
  "研修・教育",
] as const;

/**
 * 生年月日 (YYYY-MM-DD) から満年齢を算出する
 */
export function calculateAge(
  birthDate?: string | null,
  baseDate: Date = new Date()
): number | null {
  if (!birthDate) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(birthDate.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return null;

  let age = baseDate.getFullYear() - year;
  const m = baseDate.getMonth() + 1 - month;
  if (m < 0 || (m === 0 && baseDate.getDate() < day)) {
    age -= 1;
  }
  return age >= 0 ? age : null;
}

/**
 * YYYY-MM 形式の開始年月〜終了年月から、両端含む稼働月数 (diff_months + 1) を算出する
 * endYm が空の場合は当月までとして算出
 */
export function calculateMonthsInclusive(
  startYm?: string | null,
  endYm?: string | null,
  baseDate: Date = new Date()
): number | null {
  if (!startYm) return null;
  const startMatch = /^(\d{4})-(\d{2})$/.exec(startYm.trim());
  if (!startMatch) return null;
  const sy = Number(startMatch[1]);
  const sm = Number(startMatch[2]);
  if (sm < 1 || sm > 12) return null;

  let ey = baseDate.getFullYear();
  let em = baseDate.getMonth() + 1;

  if (endYm && endYm.trim()) {
    const endMatch = /^(\d{4})-(\d{2})$/.exec(endYm.trim());
    if (!endMatch) return null;
    ey = Number(endMatch[1]);
    em = Number(endMatch[2]);
    if (em < 1 || em > 12) return null;
  }

  const diff = (ey - sy) * 12 + (em - sm) + 1;
  return diff > 0 ? diff : 0;
}

/**
 * 月数を「〇年〇ヶ月」形式へ整形する
 */
export function formatMonthsJa(totalMonths?: number | null): string {
  if (totalMonths === null || totalMonths === undefined || totalMonths <= 0) {
    return "-";
  }
  const years = Math.floor(totalMonths / 12);
  const months = totalMonths % 12;
  if (years > 0 && months > 0) return `${years}年${months}ヶ月`;
  if (years > 0) return `${years}年`;
  return `${months}ヶ月`;
}

/**
 * YYYY-MM を YYYY/MM 表示へ変換する
 */
export function formatYmJa(ym?: string | null): string {
  if (!ym || !ym.trim()) return "現在";
  const match = /^(\d{4})-(\d{2})$/.exec(ym.trim());
  if (!match) return ym;
  return `${match[1]}/${match[2]}`;
}

/**
 * 経験年数 (float) を自然な日本語表示にする（例: 1.5 -> "1.5年", 3 -> "3年"）
 */
export function formatExperienceYears(years?: number | null): string {
  if (years === null || years === undefined || Number.isNaN(years)) return "-";
  const rounded = Math.round(years * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(1)}年`;
}

/**
 * マスキングルールに従った表示氏名（マスクON時はイニシャル、未設定時は "非公開"）
 */
export function getMaskedDisplayName(
  fullName?: string | null,
  initial?: string | null,
  fallbackName?: string | null,
  masked = false
): string {
  if (masked) {
    if (initial && initial.trim()) return initial.trim();
    return "非公開";
  }
  if (fullName && fullName.trim()) return fullName.trim();
  if (fallbackName && fallbackName.trim()) return fallbackName.trim();
  return "-";
}

/**
 * マスキングルールに従った現住所（マスクON時は都道府県のみ）
 */
export function getDisplayAddress(
  prefecture?: string | null,
  detail?: string | null,
  masked = false
): string {
  const pref = (prefecture || "").trim();
  const det = (detail || "").trim();
  if (masked) {
    return pref || "-";
  }
  const combined = `${pref}${det}`.trim();
  return combined || "-";
}

/**
 * マスキングルールに従った生年月日・年齢（マスクON時は年齢のみ）
 */
export function getDisplayBirthAndAge(
  birthDate?: string | null,
  age?: number | null,
  masked = false
): string {
  const resolvedAge = age !== undefined && age !== null ? age : calculateAge(birthDate);
  if (masked) {
    return resolvedAge !== null ? `${resolvedAge}歳` : "-";
  }
  if (birthDate && resolvedAge !== null) {
    return `${birthDate}（${resolvedAge}歳）`;
  }
  if (birthDate) return birthDate;
  if (resolvedAge !== null) return `${resolvedAge}歳`;
  return "-";
}
