export type CourseEditorTab = "settings" | "lessons" | "quiz" | "publish";

export type LessonEditorSubTab = "content" | "quiz";

export type DifficultyLevel = "beginner" | "intermediate" | "advanced";

export type BadgeTier = "bronze" | "silver" | "gold";

export type QuestionType = "single" | "multiple";

export const VALID_COURSE_EDITOR_TABS: readonly CourseEditorTab[] = [
  "settings",
  "lessons",
  "quiz",
  "publish",
];

export function parseCourseEditorTab(raw: string | null): CourseEditorTab {
  if (raw && (VALID_COURSE_EDITOR_TABS as readonly string[]).includes(raw)) {
    return raw as CourseEditorTab;
  }
  return "settings";
}

export interface QuizChoiceDraft {
  client_key: string;
  id?: number | null;
  choice_text: string;
  is_correct: boolean;
  sort_order: number;
}

export interface QuizQuestionDraft {
  client_key: string;
  id?: number | null;
  question_text: string;
  question_type: QuestionType;
  explanation: string;
  sort_order: number;
  choices: QuizChoiceDraft[];
}

export interface QuizEditorState {
  title: string;
  passing_percentage: number;
  is_required: boolean;
  questions: QuizQuestionDraft[];
}

let clientKeyCounter = 0;

export function createClientKey(prefix: string): string {
  clientKeyCounter += 1;
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${clientKeyCounter}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createEmptyChoiceDraft(
  sortOrder: number,
  isCorrect = false,
  choiceText = ""
): QuizChoiceDraft {
  return {
    client_key: createClientKey("ch"),
    id: undefined,
    choice_text: choiceText,
    is_correct: isCorrect,
    sort_order: sortOrder,
  };
}

export function createEmptyQuestionDraft(sortOrder: number): QuizQuestionDraft {
  return {
    client_key: createClientKey("q"),
    id: undefined,
    question_text: `新しい設問 ${sortOrder}`,
    question_type: "single",
    explanation: "",
    sort_order: sortOrder,
    choices: [
      createEmptyChoiceDraft(1, true, "選択肢 1（正解）"),
      createEmptyChoiceDraft(2, false, "選択肢 2"),
      createEmptyChoiceDraft(3, false, "選択肢 3"),
      createEmptyChoiceDraft(4, false, "選択肢 4"),
    ],
  };
}

export function createEmptyQuizEditorState(
  defaultTitle: string,
  isRequired = true
): QuizEditorState {
  return {
    title: defaultTitle,
    passing_percentage: 80,
    is_required: isRequired,
    questions: [],
  };
}

export function validateQuizEditorState(state: QuizEditorState): string[] {
  const errors: string[] = [];

  if (!state.title.trim()) {
    errors.push("テストタイトルを入力してください。");
  }

  if (
    !Number.isFinite(state.passing_percentage) ||
    !Number.isInteger(state.passing_percentage) ||
    state.passing_percentage < 1 ||
    state.passing_percentage > 100
  ) {
    errors.push("合格基準は 1〜100% の整数で入力してください。");
  }

  if (state.questions.length === 0) {
    errors.push(
      "設問を1件以上追加してください。テストが不要な場合は削除ボタンからテストを削除してください。"
    );
    return errors;
  }

  state.questions.forEach((q, qIdx) => {
    const label = `設問 ${qIdx + 1}`;
    if (!q.question_text.trim()) {
      errors.push(`${label}: 設問文を入力してください。`);
    }
    if (q.choices.length < 2) {
      errors.push(`${label}: 選択肢は2件以上登録してください。`);
    }
    q.choices.forEach((ch, chIdx) => {
      if (!ch.choice_text.trim()) {
        errors.push(`${label}（選択肢 ${chIdx + 1}）: 選択肢文を入力してください。`);
      }
    });
    const correctCount = q.choices.filter((ch) => ch.is_correct).length;
    if (q.question_type === "single" && correctCount !== 1) {
      errors.push(`${label}: 単一選択では正解をちょうど1件指定してください。`);
    }
    if (q.question_type === "multiple" && correctCount < 1) {
      errors.push(`${label}: 複数選択では正解を1件以上指定してください。`);
    }
  });

  return errors;
}

export function serializeQuizEditorState(state: QuizEditorState): string {
  return JSON.stringify({
    title: state.title,
    passing_percentage: state.passing_percentage,
    is_required: state.is_required,
    questions: state.questions.map((q, qIdx) => ({
      question_text: q.question_text,
      question_type: q.question_type,
      explanation: q.explanation,
      sort_order: qIdx + 1,
      choices: q.choices.map((ch, chIdx) => ({
        choice_text: ch.choice_text,
        is_correct: ch.is_correct,
        sort_order: chIdx + 1,
      })),
    })),
  });
}
