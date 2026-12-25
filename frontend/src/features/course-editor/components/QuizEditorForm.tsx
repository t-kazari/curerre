"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  MoveDown,
  MoveUp,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ui";
import { useToast } from "@/context/ToastContext";
import {
  createEmptyChoiceDraft,
  createEmptyQuestionDraft,
  validateQuizEditorState,
  type QuestionType,
  type QuizEditorState,
  type QuizQuestionDraft,
} from "../types";

export interface QuizEditorFormProps {
  mode: "course" | "lesson";
  value: QuizEditorState;
  onChange: (next: QuizEditorState) => void;
  onSave: () => void;
  onDelete?: () => void;
  canDelete?: boolean;
  saving: boolean;
  deleting?: boolean;
  hasUnsavedChanges?: boolean;
  defaultTitlePlaceholder?: string;
}

export function QuizEditorForm({
  mode,
  value,
  onChange,
  onSave,
  onDelete,
  canDelete = false,
  saving,
  deleting = false,
  hasUnsavedChanges = false,
  defaultTitlePlaceholder,
}: QuizEditorFormProps) {
  const { showToast } = useToast();
  const [showValidation, setShowValidation] = useState(false);
  const [deleteQuestionTarget, setDeleteQuestionTarget] = useState<{
    clientKey: string;
    index: number;
  } | null>(null);
  const [confirmDeleteQuizOpen, setConfirmDeleteQuizOpen] = useState(false);

  const validationErrors = useMemo(() => validateQuizEditorState(value), [value]);

  const isCourse = mode === "course";
  const headingTitle = isCourse ? "修了理解度チェックテスト" : "単元確認テスト";
  const headingDescription = isCourse
    ? "全単元修了後に受講生が受験する選択式テストの合格ラインと設問を設定します。"
    : "この単元の学習直後に受講生が取り組む確認テストを設定します。";
  const saveButtonLabel = isCourse ? "修了テストを保存" : "確認テストを保存";
  const deleteQuizLabel = isCourse ? "修了テストを削除" : "確認テストを削除";
  const titlePlaceholder =
    defaultTitlePlaceholder ??
    (isCourse ? "例: コース修了理解度チェック" : "例: 第1回 確認テスト");

  const updateQuestions = (nextQuestions: QuizQuestionDraft[]) => {
    const normalized = nextQuestions.map((q, qIdx) => ({
      ...q,
      sort_order: qIdx + 1,
      choices: q.choices.map((ch, chIdx) => ({
        ...ch,
        sort_order: chIdx + 1,
      })),
    }));
    onChange({ ...value, questions: normalized });
  };

  const handleSaveClick = () => {
    if (validationErrors.length > 0) {
      setShowValidation(true);
      showToast(validationErrors[0], "error");
      return;
    }
    setShowValidation(false);
    onSave();
  };

  const handleAddQuestion = () => {
    updateQuestions([
      ...value.questions,
      createEmptyQuestionDraft(value.questions.length + 1),
    ]);
  };

  const handleMoveQuestion = (index: number, direction: "up" | "down") => {
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= value.questions.length) return;
    const next = [...value.questions];
    const [moved] = next.splice(index, 1);
    next.splice(targetIndex, 0, moved);
    updateQuestions(next);
  };

  const handleConfirmDeleteQuestion = () => {
    if (!deleteQuestionTarget) return;
    updateQuestions(
      value.questions.filter((q) => q.client_key !== deleteQuestionTarget.clientKey)
    );
    setDeleteQuestionTarget(null);
  };

  const handleChangeQuestionType = (qKey: string, nextType: QuestionType) => {
    let trimmedMultipleCorrect = false;
    const nextQuestions = value.questions.map((q) => {
      if (q.client_key !== qKey || q.question_type === nextType) return q;
      if (nextType === "single") {
        const correctIndices = q.choices
          .map((ch, idx) => (ch.is_correct ? idx : -1))
          .filter((idx) => idx >= 0);
        if (correctIndices.length > 1) {
          trimmedMultipleCorrect = true;
          const keepIdx = correctIndices[0];
          return {
            ...q,
            question_type: nextType,
            choices: q.choices.map((ch, idx) => ({
              ...ch,
              is_correct: idx === keepIdx,
            })),
          };
        }
      }
      return { ...q, question_type: nextType };
    });

    updateQuestions(nextQuestions);
    if (trimmedMultipleCorrect) {
      showToast(
        "単一選択に切り替えたため、最初の正解1件のみを残しました",
        "info"
      );
    }
  };

  const handleAddChoice = (qKey: string) => {
    const nextQuestions = value.questions.map((q) => {
      if (q.client_key !== qKey) return q;
      return {
        ...q,
        choices: [
          ...q.choices,
          createEmptyChoiceDraft(q.choices.length + 1, false, ""),
        ],
      };
    });
    updateQuestions(nextQuestions);
  };

  const handleRemoveChoice = (qKey: string, chKey: string) => {
    const nextQuestions = value.questions.map((q) => {
      if (q.client_key !== qKey || q.choices.length <= 2) return q;
      return {
        ...q,
        choices: q.choices.filter((ch) => ch.client_key !== chKey),
      };
    });
    updateQuestions(nextQuestions);
  };

  const handleToggleChoiceCorrect = (qKey: string, chKey: string) => {
    const nextQuestions = value.questions.map((q) => {
      if (q.client_key !== qKey) return q;
      if (q.question_type === "single") {
        return {
          ...q,
          choices: q.choices.map((ch) => ({
            ...ch,
            is_correct: ch.client_key === chKey,
          })),
        };
      }
      return {
        ...q,
        choices: q.choices.map((ch) =>
          ch.client_key === chKey ? { ...ch, is_correct: !ch.is_correct } : ch
        ),
      };
    });
    updateQuestions(nextQuestions);
  };

  const handleConfirmDeleteQuiz = async () => {
    setConfirmDeleteQuizOpen(false);
    if (onDelete) {
      onDelete();
    }
  };

  const busy = saving || deleting;

  return (
    <div className="space-y-5">
      {/* ヘッダ設定カード */}
      <div className="bg-white dark:bg-[#121824] rounded-2xl p-5 sm:p-6 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {headingTitle}
              </h3>
              {hasUnsavedChanges && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60">
                  未保存の変更あり
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {headingDescription}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onDelete && canDelete && (
              <button
                type="button"
                onClick={() => setConfirmDeleteQuizOpen(true)}
                disabled={busy}
                className="px-3 py-2 text-xs font-bold rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/60 transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{deleting ? "削除中..." : deleteQuizLabel}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleSaveClick}
              disabled={busy}
              className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-bold px-4 py-2 rounded-xl shadow transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? "保存中..." : saveButtonLabel}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div className={isCourse ? "sm:col-span-8" : "sm:col-span-6"}>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              テストタイトル
            </label>
            <input
              type="text"
              value={value.title}
              onChange={(e) => onChange({ ...value, title: e.target.value })}
              placeholder={titlePlaceholder}
              className="w-full px-3 py-2 text-xs font-medium bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          <div className={isCourse ? "sm:col-span-4" : "sm:col-span-3"}>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              合格基準（1〜100%）
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={100}
                step={1}
                value={Number.isFinite(value.passing_percentage) ? value.passing_percentage : ""}
                onChange={(e) => {
                  const raw = e.target.value;
                  onChange({
                    ...value,
                    passing_percentage: raw === "" ? NaN : Number(raw),
                  });
                }}
                className="w-full px-3 py-2 text-xs font-bold bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl text-center focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 shrink-0">
                %以上
              </span>
            </div>
          </div>

          {!isCourse && (
            <div className="sm:col-span-3">
              <span className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                単元完了条件
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={value.is_required}
                onClick={() => onChange({ ...value, is_required: !value.is_required })}
                className={`w-full px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 transition cursor-pointer ${
                  value.is_required
                    ? "bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700/70 text-amber-800 dark:text-amber-300"
                    : "bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                }`}
              >
                <span className="truncate">
                  {value.is_required ? "完了必須" : "任意"}
                </span>
                <span
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                    value.is_required
                      ? "bg-amber-500 dark:bg-amber-600"
                      : "bg-slate-300 dark:bg-slate-600"
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                      value.is_required ? "translate-x-4.5" : "translate-x-1"
                    }`}
                  />
                </span>
              </button>
            </div>
          )}
        </div>

        {!isCourse && (
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {value.is_required
              ? "完了必須（合格必須）: 受講生はこの確認テストに合格するまで単元を手動完了できません。合格すると単元は自動で完了します。"
              : "任意（セルフチェック）: 受講生は未合格でも単元を完了できます。合格した場合も単元は自動で完了します。"}
          </p>
        )}
      </div>

      {/* バリデーションエラー表示 */}
      {showValidation && validationErrors.length > 0 && (
        <div
          role="alert"
          className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 rounded-2xl p-4 space-y-1.5"
        >
          <div className="flex items-center gap-2 text-xs font-bold text-rose-800 dark:text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>入力内容を確認してください（{validationErrors.length}件）</span>
          </div>
          <ul className="list-disc list-inside text-xs text-rose-700 dark:text-rose-300 space-y-0.5 pl-1">
            {validationErrors.map((err, idx) => (
              <li key={idx}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      {/* 設問リスト */}
      <div className="space-y-4">
        {value.questions.length === 0 ? (
          <div className="bg-white dark:bg-[#121824] rounded-2xl p-8 border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2">
            <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
              まだ設問が登録されていません
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              下のボタンから設問を追加して保存してください。
              {onDelete && canDelete
                ? ` テストを廃止する場合は右上の「${deleteQuizLabel}」ボタンを使用してください。`
                : ""}
            </p>
          </div>
        ) : (
          value.questions.map((q, qIdx) => {
            const correctCount = q.choices.filter((c) => c.is_correct).length;
            const hasCorrectError =
              showValidation &&
              ((q.question_type === "single" && correctCount !== 1) ||
                (q.question_type === "multiple" && correctCount < 1));

            return (
              <div
                key={q.client_key}
                className="bg-white dark:bg-[#121824] rounded-2xl p-5 sm:p-6 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-xs font-extrabold text-indigo-600 dark:text-indigo-400 tracking-wider">
                      Question {qIdx + 1}
                    </span>
                    <div
                      role="group"
                      aria-label={`Question ${qIdx + 1} 回答形式`}
                      className="inline-flex bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg border border-slate-200/70 dark:border-slate-700"
                    >
                      {(["single", "multiple"] as const).map((typeOption) => {
                        const active = q.question_type === typeOption;
                        return (
                          <button
                            key={typeOption}
                            type="button"
                            onClick={() =>
                              handleChangeQuestionType(q.client_key, typeOption)
                            }
                            className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition cursor-pointer ${
                              active
                                ? "bg-white dark:bg-slate-700 text-indigo-700 dark:text-indigo-300 shadow-xs"
                                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                            }`}
                          >
                            {typeOption === "single" ? "単一選択" : "複数選択"}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleMoveQuestion(qIdx, "up")}
                      disabled={qIdx === 0}
                      title="上へ移動"
                      aria-label={`設問 ${qIdx + 1} を上へ移動`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <MoveUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveQuestion(qIdx, "down")}
                      disabled={qIdx === value.questions.length - 1}
                      title="下へ移動"
                      aria-label={`設問 ${qIdx + 1} を下へ移動`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <MoveDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDeleteQuestionTarget({
                          clientKey: q.client_key,
                          index: qIdx,
                        })
                      }
                      className="ml-1 px-2 py-1 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-bold flex items-center gap-1 cursor-pointer transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>設問削除</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    設問文
                  </label>
                  <textarea
                    rows={2}
                    value={q.question_text}
                    onChange={(e) => {
                      const nextQuestions = value.questions.map((item) =>
                        item.client_key === q.client_key
                          ? { ...item, question_text: e.target.value }
                          : item
                      );
                      updateQuestions(nextQuestions);
                    }}
                    placeholder="受講生に問う内容を入力してください..."
                    className={`w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-medium ${
                      showValidation && !q.question_text.trim()
                        ? "border-rose-400 dark:border-rose-600"
                        : "border-slate-200 dark:border-slate-700"
                    }`}
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                      {q.question_type === "single"
                        ? "選択肢（ラジオボタンで正解を1つ指定）"
                        : "選択肢（チェックボックスで正解を1つ以上指定）"}
                    </label>
                    {hasCorrectError && (
                      <span className="text-[11px] font-bold text-rose-600 dark:text-rose-400">
                        {q.question_type === "single"
                          ? "正解をちょうど1件指定してください"
                          : "正解を1件以上指定してください"}
                      </span>
                    )}
                  </div>

                  {q.choices.map((ch, chIdx) => (
                    <div
                      key={ch.client_key}
                      className={`flex items-center gap-2.5 p-2.5 rounded-xl border transition-all ${
                        ch.is_correct
                          ? "bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700/60 ring-2 ring-emerald-500/20"
                          : "bg-slate-50/60 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700"
                      }`}
                    >
                      <input
                        type={q.question_type === "single" ? "radio" : "checkbox"}
                        name={
                          q.question_type === "single"
                            ? `correct-choice-${q.client_key}`
                            : undefined
                        }
                        checked={ch.is_correct}
                        onChange={() =>
                          handleToggleChoiceCorrect(q.client_key, ch.client_key)
                        }
                        aria-label={`設問 ${qIdx + 1} 選択肢 ${chIdx + 1} を正解にする`}
                        className="w-4 h-4 accent-emerald-600 focus:ring-emerald-500 cursor-pointer shrink-0"
                      />
                      <input
                        type="text"
                        value={ch.choice_text}
                        onChange={(e) => {
                          const nextQuestions = value.questions.map((item) => {
                            if (item.client_key !== q.client_key) return item;
                            return {
                              ...item,
                              choices: item.choices.map((choice) =>
                                choice.client_key === ch.client_key
                                  ? { ...choice, choice_text: e.target.value }
                                  : choice
                              ),
                            };
                          });
                          updateQuestions(nextQuestions);
                        }}
                        placeholder={`選択肢 ${chIdx + 1}`}
                        className={`flex-1 min-w-0 px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 font-medium ${
                          showValidation && !ch.choice_text.trim()
                            ? "border-rose-400 dark:border-rose-600"
                            : "border-slate-200 dark:border-slate-700"
                        }`}
                      />
                      {ch.is_correct && (
                        <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-900/60 px-2 py-0.5 rounded flex items-center gap-1 shrink-0">
                          <Check className="w-3 h-3" />
                          <span className="hidden sm:inline">正解</span>
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          handleRemoveChoice(q.client_key, ch.client_key)
                        }
                        disabled={q.choices.length <= 2}
                        title={
                          q.choices.length <= 2
                            ? "選択肢は最低2件必要です"
                            : "選択肢を削除"
                        }
                        aria-label={`設問 ${qIdx + 1} 選択肢 ${chIdx + 1} を削除`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={() => handleAddChoice(q.client_key)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-indigo-700 dark:text-indigo-400 bg-indigo-50/70 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-950/70 border border-indigo-200/70 dark:border-indigo-800/70 transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>選択肢を追加</span>
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    解説文（解答後に開示・任意）
                  </label>
                  <textarea
                    rows={2}
                    value={q.explanation}
                    onChange={(e) => {
                      const nextQuestions = value.questions.map((item) =>
                        item.client_key === q.client_key
                          ? { ...item, explanation: e.target.value }
                          : item
                      );
                      updateQuestions(nextQuestions);
                    }}
                    placeholder="なぜその正解になるのか、復習ポイントを記載..."
                    className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
            );
          })
        )}

        <button
          type="button"
          onClick={handleAddQuestion}
          className="w-full py-4 bg-white dark:bg-slate-800/40 border-2 border-dashed border-indigo-200 dark:border-indigo-800 hover:border-indigo-400 dark:hover:border-indigo-600 hover:bg-indigo-50/50 dark:hover:bg-indigo-950/40 rounded-2xl text-xs font-bold text-indigo-700 dark:text-indigo-400 transition flex items-center justify-center gap-2 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>新しい設問を追加する</span>
        </button>
      </div>

      {/* 設問削除確認ダイアログ */}
      <ConfirmDialog
        open={deleteQuestionTarget !== null}
        onClose={() => setDeleteQuestionTarget(null)}
        onConfirm={handleConfirmDeleteQuestion}
        title="設問の削除"
        description={
          deleteQuestionTarget
            ? `Question ${deleteQuestionTarget.index + 1} を削除してもよろしいですか？保存するまではサーバーに反映されません。`
            : undefined
        }
        confirmLabel="削除する"
        variant="danger"
      />

      {/* テスト削除確認ダイアログ */}
      <ConfirmDialog
        open={confirmDeleteQuizOpen}
        onClose={() => setConfirmDeleteQuizOpen(false)}
        onConfirm={handleConfirmDeleteQuiz}
        title={isCourse ? "修了テストの削除" : "単元確認テストの削除"}
        description={
          isCourse
            ? "このコースの修了テストを削除してもよろしいですか？既に修了済みの受講生の状態は維持されます。"
            : "この単元の確認テストを削除してもよろしいですか？既に完了済みの受講生の状態は維持されます。"
        }
        confirmLabel="削除する"
        variant="danger"
        loading={deleting}
      />
    </div>
  );
}
