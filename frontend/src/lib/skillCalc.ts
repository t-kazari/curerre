import { JobType, Skill, SkillCategory, UserSkillSummary } from "@/lib/api";

export interface CalculatedSkillResult {
  checkedItemIds: number[];
  totalPoint: number;
  level: number;
}

/**
 * スキルマスタとチェック済み項目IDから、合計ポイントとスキルレベルを即時計算する
 */
export function calculateSkillPointAndLevel(
  skill: Skill,
  checkedItemIds: number[],
  fallbackLevel = 1
): CalculatedSkillResult {
  const checkedSet = new Set(checkedItemIds);
  const totalPoint = skill.items
    .filter((item) => checkedSet.has(item.id))
    .reduce((sum, item) => sum + item.point, 0);

  let level = fallbackLevel;
  const matchedTh = skill.thresholds
    .filter((th) => th.min_point <= totalPoint)
    .sort((a, b) => b.level - a.level)[0];

  if (matchedTh) {
    level = matchedTh.level;
  } else if (skill.thresholds.length > 0) {
    const minTh = [...skill.thresholds].sort((a, b) => a.level - b.level)[0];
    level = minTh.level;
  }

  return {
    checkedItemIds: Array.from(checkedSet),
    totalPoint,
    level,
  };
}

/**
 * 指定スキルIDの1項目をトグルした際の新しいスキル配列・レベル変化を返す
 */
export function toggleSkillItemLocally(
  categories: SkillCategory[],
  userSkills: UserSkillSummary[],
  skillId: number,
  itemId: number
): {
  updatedSkills: UserSkillSummary[];
  oldLevel: number;
  newLevel: number;
  newCheckedIds: number[];
} {
  const targetSkillMaster = categories
    .flatMap((c) => c.skills)
    .find((s) => s.id === skillId);
  const parentCategory = categories.find((c) => c.skills.some((s) => s.id === skillId));

  const existing = userSkills.find((s) => s.skill_id === skillId);
  const oldLevel = existing?.level ?? 1;
  const prevChecked = existing?.checked_item_ids ?? [];
  const isChecked = prevChecked.includes(itemId);
  const newCheckedIds = isChecked
    ? prevChecked.filter((id) => id !== itemId)
    : [...prevChecked, itemId];

  let newTotalPoint = existing?.total_point ?? 0;
  let newLevel = oldLevel;

  if (targetSkillMaster) {
    const calc = calculateSkillPointAndLevel(targetSkillMaster, newCheckedIds, 1);
    newTotalPoint = calc.totalPoint;
    newLevel = calc.level;
  }

  let updatedSkills: UserSkillSummary[];
  if (existing) {
    updatedSkills = userSkills.map((s) =>
      s.skill_id === skillId
        ? { ...s, checked_item_ids: newCheckedIds, total_point: newTotalPoint, level: newLevel }
        : s
    );
  } else if (targetSkillMaster) {
    updatedSkills = [
      ...userSkills,
      {
        skill_id: skillId,
        skill_name: targetSkillMaster.name,
        category_id: parentCategory?.id ?? targetSkillMaster.category_id,
        category_name: parentCategory?.name ?? "",
        level: newLevel,
        total_point: newTotalPoint,
        checked_item_ids: newCheckedIds,
      },
    ];
  } else {
    updatedSkills = userSkills;
  }

  return {
    updatedSkills,
    oldLevel,
    newLevel,
    newCheckedIds,
  };
}

/**
 * 選択した目標職種に対するスキル適合率 (%) を算出する
 */
export function calculateJobReadiness(
  userSkills: UserSkillSummary[],
  jobType?: JobType | null
): number | null {
  if (!jobType || !jobType.benchmarks) {
    return null;
  }

  const validBenchmarks = jobType.benchmarks.filter((b) => b.target_level > 0);
  if (validBenchmarks.length === 0) {
    return null;
  }

  let achievedScore = 0;
  for (const benchmark of validBenchmarks) {
    const userSk = userSkills.find((s) => s.skill_id === benchmark.skill_id);
    const currentLvl = userSk?.level ?? 1;
    achievedScore += Math.min(1.0, currentLvl / benchmark.target_level);
  }

  return Math.round((achievedScore / validBenchmarks.length) * 100);
}

/**
 * 保有・習得スキル数（レベル2以上 または 1pt以上獲得）を算出する
 */
export function countActiveSkills(userSkills: UserSkillSummary[]): number {
  return userSkills.filter((s) => s.level > 1 || (s.total_point || 0) > 0).length;
}
