"use client";

import React, { useState, useEffect, useRef, use } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCurrentUser } from "@/context/UserContext";
import {
  fetchCmsCourseDetail,
  updateCmsCourse,
  toggleCmsCoursePublish,
  createCmsLesson,
  updateCmsLesson,
  deleteCmsLesson,
  reorderCmsLessons,
  upsertCmsQuiz,
  upsertCmsBadge,
  deleteCmsBadge,
  fetchSkillCategories,
  fetchCmsTracks,
  unarchiveCmsCourse,
  CourseAdminDetail,
  SkillCategory,
  LearningTrack,
  LessonDetail,
  QuizAdminUpsertInput,
  QuizQuestionAdmin,
  uploadImageApi,
} from "@/lib/api";
import CodeBlock from "@/components/CodeBlock";
import {
  ArrowLeft,
  Save,
  CheckCircle2,
  AlertCircle,
  Award,
  BookOpen,
  FileText,
  Video,
  Presentation,
  Plus,
  Trash2,
  MoveUp,
  MoveDown,
  ExternalLink,
  Sparkles,
  HelpCircle,
  Sliders,
  RotateCcw,
  Check,
  Code,
  Shield,
  Zap,
  Server,
  Layers,
  Clock,
  Eye,
  Edit3,
  Image as ImageIcon,
  Loader2,
  UploadCloud,
} from "lucide-react";

export default function AdminCourseEditPage({ params }: { params: Promise<{ courseId: string }> }) {
  const resolvedParams = use(params);
  const courseId = Number(resolvedParams.courseId);

  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTab = (searchParams.get("tab") as "settings" | "lessons" | "quiz" | "publish") || "settings";

  const { currentUser } = useCurrentUser();

  const [course, setCourse] = useState<CourseAdminDetail | null>(null);
  const [categories, setCategories] = useState<SkillCategory[]>([]);
  const [tracks, setTracks] = useState<LearningTrack[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<"settings" | "lessons" | "quiz" | "publish">(initialTab);

  // トースト
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // --- タブ1: 基本設定 & バッジ ---
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [difficulty, setDifficulty] = useState("intermediate");
  const [estimatedMinutes, setEstimatedMinutes] = useState(45);
  const [trackId, setTrackId] = useState<number | undefined>(undefined);
  const [skillId, setSkillId] = useState<number | undefined>(undefined);
  const [linkedSkillItemId, setLinkedSkillItemId] = useState<number | undefined>(undefined);

  // バッジ設定
  const [hasBadge, setHasBadge] = useState(false);
  const [badgeName, setBadgeName] = useState("");
  const [badgeTier, setBadgeTier] = useState<"bronze" | "silver" | "gold">("bronze");
  const [badgeIcon, setBadgeIcon] = useState("code");
  const [badgeDesc, setBadgeDesc] = useState("");

  // --- タブ2: 単元 (Lessons) ---
  const [selectedLessonIndex, setSelectedLessonIndex] = useState<number>(0);
  const [editingLesson, setEditingLesson] = useState<LessonDetail | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const insertMarkdownSnippet = (prefix: string, suffix = "") => {
    if (!editingLesson) return;
    const textarea = textareaRef.current;
    const currentText = editingLesson.content_body || "";
    if (!textarea) {
      setEditingLesson({
        ...editingLesson,
        content_body: currentText + "\n" + prefix + suffix,
      });
      return;
    }
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selectedText = currentText.substring(start, end);
    const replacement = prefix + (selectedText || "テキスト") + suffix;
    const newContent = currentText.substring(0, start) + replacement + currentText.substring(end);

    setEditingLesson({
      ...editingLesson,
      content_body: newContent,
    });
    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + prefix.length, start + prefix.length + (selectedText ? selectedText.length : 4));
    }, 10);
  };

  const [isLessonUploading, setIsLessonUploading] = useState(false);
  const [isLessonDragging, setIsLessonDragging] = useState(false);
  const lessonFileInputRef = useRef<HTMLInputElement>(null);

  const handleUploadLessonImage = async (file: File) => {
    if (!editingLesson) return;
    if (!file.type.startsWith("image/")) {
      alert("画像ファイル（PNG, JPG, GIF, WebP等）を選択してください");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      alert(`画像サイズが上限（10MB）を超えています（${(file.size / (1024 * 1024)).toFixed(1)}MB）`);
      return;
    }

    const textarea = textareaRef.current;
    const currentText = editingLesson.content_body || "";
    const start = textarea ? textarea.selectionStart : currentText.length;
    const end = textarea ? textarea.selectionEnd : currentText.length;

    const safeName = file.name ? file.name.replace(/[\[\]]/g, "") : "image";
    const uploadToken = `__UPLOADING_${Date.now()}_${Math.random().toString(36).substring(2, 7)}__`;
    const placeholder = `\n\n![アップロード中: ${safeName}...](${uploadToken})\n\n`;
    const textBefore = currentText.substring(0, start);
    const textAfter = currentText.substring(end);
    setEditingLesson({
      ...editingLesson,
      content_body: textBefore + placeholder + textAfter,
    });

    setIsLessonUploading(true);

    try {
      const res = await uploadImageApi(file, currentUser?.id);
      const markdownImage = `\n\n![${safeName}](${res.url})\n\n`;
      setEditingLesson((prev) => {
        if (!prev) return prev;
        const body = prev.content_body || "";
        if (body.includes(uploadToken)) {
          return {
            ...prev,
            content_body: body.replace(new RegExp(`\\n*!\\[[^\\]]*\\]\\(${uploadToken}\\)\\n*`, "g"), markdownImage),
          };
        }
        return {
          ...prev,
          content_body: body + markdownImage,
        };
      });
    } catch (err: any) {
      setEditingLesson((prev) => {
        if (!prev) return prev;
        const body = prev.content_body || "";
        return {
          ...prev,
          content_body: body.replace(new RegExp(`\\n*!\\[[^\\]]*\\]\\(${uploadToken}\\)\\n*`, "g"), "\n"),
        };
      });
      alert(err.message || "画像のアップロードに失敗しました");
    } finally {
      setIsLessonUploading(false);
    }
  };

  const handleLessonPaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          handleUploadLessonImage(file);
          return;
        }
      }
    }
  };

  const handleLessonDragOver = (e: React.DragEvent<HTMLTextAreaElement>) => {
    e.preventDefault();
    setIsLessonDragging(true);
  };

  const handleLessonDragLeave = (e: React.DragEvent<HTMLTextAreaElement>) => {
    e.preventDefault();
    setIsLessonDragging(false);
  };

  const handleLessonDrop = (e: React.DragEvent<HTMLTextAreaElement>) => {
    e.preventDefault();
    setIsLessonDragging(false);
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      for (let i = 0; i < files.length; i++) {
        if (files[i].type.startsWith("image/")) {
          handleUploadLessonImage(files[i]);
          return;
        }
      }
    }
  };

  // --- タブ3: クイズ (Quiz) ---
  const [quizPassingPct, setQuizPassingPct] = useState(80);
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestionAdmin[]>([]);

  const loadData = async () => {
    if (!currentUser) return;
    setLoading(true);
    try {
      const [courseData, catData, trackData] = await Promise.all([
        fetchCmsCourseDetail(courseId, currentUser.id),
        fetchSkillCategories(),
        fetchCmsTracks(currentUser.id),
      ]);
      setCourse(courseData);
      setCategories(catData);
      setTracks(trackData);

      // フォームへ反映
      setTitle(courseData.title);
      setDescription(courseData.description || "");
      setDifficulty(courseData.difficulty_level);
      setEstimatedMinutes(courseData.estimated_minutes);
      setTrackId(courseData.track_id || undefined);
      setSkillId(courseData.skill_id || undefined);
      setLinkedSkillItemId(courseData.linked_skill_item_id || undefined);

      if (courseData.badge) {
        setHasBadge(true);
        setBadgeName(courseData.badge.name);
        setBadgeTier(courseData.badge.badge_tier as any);
        setBadgeIcon(courseData.badge.icon_type);
        setBadgeDesc(courseData.badge.description || "");
      } else {
        setHasBadge(false);
        setBadgeName(`${courseData.title} Certified Associate`);
        setBadgeTier("bronze");
        setBadgeIcon("code");
      }

      // 単元
      if (courseData.lessons.length > 0) {
        setEditingLesson({ ...courseData.lessons[0] });
        setSelectedLessonIndex(0);
      } else {
        setEditingLesson(null);
      }

      // クイズ
      if (courseData.quiz) {
        setQuizPassingPct(courseData.quiz.passing_percentage);
        setQuizQuestions(courseData.quiz.questions);
      } else {
        setQuizPassingPct(80);
        setQuizQuestions([]);
      }
    } catch (err: any) {
      alert(err.message || "コース詳細の取得に失敗しました");
      router.push("/admin/courses");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [courseId, currentUser?.id]);

  // 現在選択中のスキルの全チェック項目
  const currentSkillItems = categories
    .flatMap((c) => c.skills)
    .find((s) => s.id === skillId)?.items || [];

  // 基本設定の保存
  const handleSaveSettings = async () => {
    if (!currentUser) return;
    setSaving(true);
    try {
      await updateCmsCourse(
        courseId,
        {
          title: title.trim(),
          description: description.trim() || undefined,
          difficulty_level: difficulty,
          estimated_minutes: Number(estimatedMinutes),
          track_id: trackId || 0,
          skill_id: skillId || undefined,
          linked_skill_item_id: linkedSkillItemId || undefined,
        },
        currentUser.id
      );

      // バッジ
      if (hasBadge) {
        await upsertCmsBadge(
          courseId,
          {
            name: badgeName.trim() || `${title} 認定バッジ`,
            badge_tier: badgeTier,
            icon_type: badgeIcon,
            description: badgeDesc.trim() || undefined,
          },
          currentUser.id
        );
      } else if (course?.badge) {
        await deleteCmsBadge(courseId, currentUser.id);
      }

      showToast("基本設定とバッジ情報を保存しました");
      await loadData();
    } catch (err: any) {
      alert(err.message || "保存に失敗しました");
    } finally {
      setSaving(false);
    }
  };

  // 単元の作成
  const handleAddLesson = async () => {
    if (!currentUser) return;
    setSaving(true);
    try {
      const nextIndex = (course?.lessons.length || 0) + 1;
      const created = await createCmsLesson(
        courseId,
        {
          title: `第${nextIndex}回: 新しい単元`,
          content_type: "markdown",
          content_body: "# 新しい単元のタイトル\n\nここに解説や手順を入力してください。",
          sort_order: nextIndex,
        },
        currentUser.id
      );
      showToast("単元を追加しました");
      await loadData();
      setEditingLesson(created);
      setSelectedLessonIndex(course?.lessons.length || 0);
    } catch (err: any) {
      alert(err.message || "単元の追加に失敗しました");
    } finally {
      setSaving(false);
    }
  };

  // 単元保存
  const handleSaveLesson = async () => {
    if (!currentUser || !editingLesson) return;
    setSaving(true);
    try {
      await updateCmsLesson(
        editingLesson.id,
        {
          title: editingLesson.title,
          content_type: editingLesson.content_type,
          content_body: editingLesson.content_body,
          media_url: editingLesson.media_url,
          linked_skill_item_id: editingLesson.linked_skill_item_id || undefined,
        },
        currentUser.id
      );
      showToast("単元教材を保存しました");
      await loadData();
    } catch (err: any) {
      alert(err.message || "単元の保存に失敗しました");
    } finally {
      setSaving(false);
    }
  };

  // 単元削除
  const handleDeleteLesson = async (lessonId: number) => {
    if (!currentUser) return;
    if (!confirm("この単元を削除してもよろしいですか？")) return;
    setSaving(true);
    try {
      await deleteCmsLesson(lessonId, currentUser.id);
      showToast("単元を削除しました");
      await loadData();
    } catch (err: any) {
      alert(err.message || "単元の削除に失敗しました");
    } finally {
      setSaving(false);
    }
  };

  // 単元並び替え
  const handleMoveLesson = async (index: number, direction: "up" | "down") => {
    if (!course || !currentUser) return;
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= course.lessons.length) return;

    const newLessons = [...course.lessons];
    const [moved] = newLessons.splice(index, 1);
    newLessons.splice(targetIndex, 0, moved);

    try {
      await reorderCmsLessons(
        courseId,
        newLessons.map((l) => l.id),
        currentUser.id
      );
      await loadData();
      setSelectedLessonIndex(targetIndex);
      setEditingLesson(newLessons[targetIndex]);
    } catch (err: any) {
      alert(err.message || "並び替えに失敗しました");
    }
  };

  // クイズ設問追加
  const handleAddQuizQuestion = () => {
    const nextSort = quizQuestions.length + 1;
    const newQ: QuizQuestionAdmin = {
      question_text: `新しい設問 ${nextSort}`,
      explanation: "この設問の解説文を入力...",
      sort_order: nextSort,
      choices: [
        { choice_text: "選択肢 1 (正解)", is_correct: true, sort_order: 1 },
        { choice_text: "選択肢 2", is_correct: false, sort_order: 2 },
        { choice_text: "選択肢 3", is_correct: false, sort_order: 3 },
        { choice_text: "選択肢 4", is_correct: false, sort_order: 4 },
      ],
    };
    setQuizQuestions([...quizQuestions, newQ]);
  };

  // クイズ保存
  const handleSaveQuiz = async () => {
    if (!currentUser) return;
    setSaving(true);
    try {
      await upsertCmsQuiz(
        courseId,
        {
          title: `${title} 修了理解度チェック`,
          passing_percentage: quizPassingPct,
          questions: quizQuestions,
        },
        currentUser.id
      );
      showToast("修了クイズを保存しました");
      await loadData();
    } catch (err: any) {
      alert(err.message || "クイズの保存に失敗しました");
    } finally {
      setSaving(false);
    }
  };

  // 公開トグル
  const handleTogglePublish = async () => {
    if (!currentUser) return;
    try {
      const res = await toggleCmsCoursePublish(courseId, currentUser.id);
      showToast(res.is_published ? "コースを全体公開しました" : "コースを下書きに設定しました");
      await loadData();
    } catch (err: any) {
      alert(err.message || "公開ステータスの変更に失敗しました");
    }
  };

  // アーカイブ解除
  const handleUnarchive = async () => {
    if (!currentUser) return;
    try {
      await unarchiveCmsCourse(courseId, currentUser.id);
      showToast("コースのアーカイブを解除し、下書き状態に復元しました");
      await loadData();
    } catch (err: any) {
      alert(err.message || "アーカイブ解除に失敗しました");
    }
  };

  // インライン修飾（太字・インラインコード・インライン画像）
  const renderInlineText = (text: string) => {
    const parts: React.ReactNode[] = [];
    let key = 0;
    // regex for ![alt](url) or `code` or **bold**
    const regex = /(!\[(.*?)\]\((.*?)\)|`[^`]+`|\*\*[^*]+\*\*)/g;
    let match;
    let lastIndex = 0;

    while ((match = regex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        parts.push(text.substring(lastIndex, match.index));
      }
      const val = match[0];
      if (val.startsWith("![") && val.endsWith(")")) {
        const alt = match[2] || "教材画像";
        const src = match[3] || "";
        parts.push(
          <img
            key={key++}
            src={src}
            alt={alt}
            className="inline-block max-h-60 rounded-xl border border-slate-200 my-1 align-middle shadow-xs bg-slate-50 object-contain"
          />
        );
      } else if (val.startsWith("`") && val.endsWith("`")) {
        parts.push(
          <code
            key={key++}
            className="px-1.5 py-0.5 mx-0.5 bg-slate-100 dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 rounded-md font-mono text-[11px] border border-slate-200 dark:border-slate-700 font-semibold"
          >
            {val.slice(1, -1)}
          </code>
        );
      } else if (val.startsWith("**") && val.endsWith("**")) {
        parts.push(
          <strong key={key++} className="font-bold text-slate-900 dark:text-slate-100">
            {val.slice(2, -2)}
          </strong>
        );
      }
      lastIndex = regex.lastIndex;
    }

    if (lastIndex < text.length) {
      parts.push(text.substring(lastIndex));
    }

    return parts.length > 0 ? parts : text;
  };

  // 簡易Markdownレンダラー（プレビュー用・コードブロック完全対応）
  const renderMarkdownPreview = (text: string) => {
    if (!text) return <p className="text-slate-400 dark:text-slate-500 italic">本文が空です</p>;

    const lines = text.split("\n");
    const elements: React.ReactNode[] = [];
    let inCodeBlock = false;
    let codeBlockContent: string[] = [];
    let codeLanguage = "";
    let key = 0;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();

      if (trimmed.startsWith("```")) {
        if (inCodeBlock) {
          elements.push(
            <CodeBlock
              key={key++}
              code={codeBlockContent.join("\n")}
              language={codeLanguage}
            />
          );
          codeBlockContent = [];
          codeLanguage = "";
          inCodeBlock = false;
        } else {
          inCodeBlock = true;
          codeLanguage = trimmed.replace("```", "").trim();
        }
        continue;
      }

      if (inCodeBlock) {
        codeBlockContent.push(line);
        continue;
      }

      // 画像記法 ![alt](url) のパース
      const imgMatch = trimmed.match(/^!\[(.*?)\]\((.*?)\)$/);
      if (imgMatch) {
        const alt = imgMatch[1];
        const src = imgMatch[2];
        elements.push(
          <figure key={key++} className="my-4 flex flex-col items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt={alt || "教材画像"}
              className="max-h-60 max-w-full rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm object-contain bg-slate-50 dark:bg-slate-900"
            />
            {alt && (
              <figcaption className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 text-center font-medium">
                {alt}
              </figcaption>
            )}
          </figure>
        );
        continue;
      }

      // フォールバック: 画像URL単独行（例: (http://.../uploads/xxx.jpg) または http://.../uploads/xxx.jpg）
      const bareUrlMatch = trimmed.match(/^\(?https?:\/\/[^\s)]+\.(png|jpe?g|gif|webp)\)?$/i);
      if (bareUrlMatch) {
        const src = trimmed.replace(/^\(|\)$/g, "");
        elements.push(
          <figure key={key++} className="my-4 flex flex-col items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt="挿入画像"
              className="max-h-60 max-w-full rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm object-contain bg-slate-50 dark:bg-slate-900"
            />
          </figure>
        );
        continue;
      }

      if (line.startsWith("# ")) {
        elements.push(
          <h1 key={key++} className="text-xl font-extrabold text-slate-900 dark:text-slate-100 border-b border-slate-200 dark:border-slate-800 pb-2 mt-4">
            {line.replace("# ", "")}
          </h1>
        );
      } else if (line.startsWith("## ")) {
        elements.push(
          <h2 key={key++} className="text-lg font-bold text-slate-800 dark:text-slate-200 border-b border-slate-100 dark:border-slate-800 pb-1 mt-3">
            {line.replace("## ", "")}
          </h2>
        );
      } else if (line.startsWith("### ")) {
        elements.push(
          <h3 key={key++} className="text-base font-bold text-slate-800 dark:text-slate-200 mt-2">
            {line.replace("### ", "")}
          </h3>
        );
      } else if (line.startsWith("- ")) {
        elements.push(
          <li key={key++} className="text-slate-700 dark:text-slate-300 ml-4 list-disc">
            {renderInlineText(line.replace("- ", ""))}
          </li>
        );
      } else if (line.startsWith("> ")) {
        elements.push(
          <blockquote key={key++} className="border-l-4 border-indigo-400 pl-3 py-1 my-2 bg-indigo-50/50 dark:bg-indigo-950/30 text-slate-700 dark:text-slate-300 text-xs italic rounded-r">
            {renderInlineText(line.replace("> ", ""))}
          </blockquote>
        );
      } else if (line.trim() === "") {
        elements.push(<div key={key++} className="h-1.5" />);
      } else {
        elements.push(
          <p key={key++} className="text-slate-700 dark:text-slate-300 leading-relaxed text-xs">
            {renderInlineText(line)}
          </p>
        );
      }
    }

    // コードブロックが閉じられていない場合のフォールバック（執筆中にも綺麗に表示）
    if (inCodeBlock && codeBlockContent.length > 0) {
      elements.push(
        <CodeBlock
          key={key++}
          code={codeBlockContent.join("\n")}
          language={codeLanguage}
        />
      );
    }

    return <div className="space-y-2">{elements}</div>;
  };

  if (loading || !course) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#0b0f17] flex items-center justify-center p-4 text-slate-500 dark:text-slate-400">
        コースデータを読み込み中...
      </div>
    );
  }

  // バリデーションチェック（公開前判定）
  const hasLessons = (course.lessons.length || 0) > 0;
  const hasQuizData = quizQuestions.length > 0;
  const isReadyToPublish = hasLessons && hasQuizData;

  return (
    <div className="min-h-screen bg-slate-50/50 dark:bg-[#0b0f17] pb-16">
      {/* トースト通知 */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-5 py-3 rounded-xl shadow-xl flex items-center gap-3 border border-slate-700">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <span className="text-sm font-medium">{toastMessage}</span>
        </div>
      )}

      {/* トップサブヘッダー */}
      <div className="bg-white dark:bg-[#0e131f] border-b border-slate-200/80 dark:border-slate-800 sticky top-16 z-40 px-4 sm:px-8 py-3.5 shadow-xs">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/admin/courses"
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
              title="コース一覧へ戻る"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div>
              <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
                <span>コース管理 (CMS)</span>
                <span>/</span>
                <span className="text-slate-800 font-bold truncate max-w-xs">{course.title}</span>
              </div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100 truncate">{course.title}</h2>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* 公開トグルスイッチ / アーカイブ解除ボタン */}
            {course.is_archived ? (
              <button
                type="button"
                onClick={handleUnarchive}
                className="bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold px-3 py-1.5 rounded-xl text-xs flex items-center gap-1.5 transition border border-amber-300 cursor-pointer shadow-xs"
                title="アーカイブを解除して下書きに復元"
              >
                <RotateCcw className="w-3.5 h-3.5 text-amber-600" />
                <span>アーカイブ解除（復元）</span>
              </button>
            ) : (
              <div className="flex items-center gap-2 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200">
                <span className="text-xs font-bold text-slate-600">
                  {course.is_published ? "公開中" : "下書き"}
                </span>
                <button
                  type="button"
                  onClick={handleTogglePublish}
                  className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                    course.is_published ? "bg-emerald-500" : "bg-slate-300"
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                      course.is_published ? "translate-x-5" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>
            )}

            <Link
              href={`/courses/${course.id}`}
              target="_blank"
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-3 py-2 rounded-xl flex items-center gap-1.5 transition"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>受講プレビュー</span>
            </Link>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-8 pt-6 space-y-6">
        {/* タブセレクター */}
        <div className="flex items-center gap-2 border-b border-slate-200">
          <button
            onClick={() => setActiveTab("settings")}
            className={`pb-3 px-4 text-xs font-bold transition flex items-center gap-2 border-b-2 cursor-pointer ${
              activeTab === "settings"
                ? "border-indigo-600 text-indigo-600"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <Sliders className="w-4 h-4" />
            <span>1. 基本設定 ＆ 認定バッジ</span>
          </button>
          <button
            onClick={() => setActiveTab("lessons")}
            className={`pb-3 px-4 text-xs font-bold transition flex items-center gap-2 border-b-2 cursor-pointer ${
              activeTab === "lessons"
                ? "border-indigo-600 text-indigo-600"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>2. カリキュラム単元 ({course.lessons.length})</span>
          </button>
          <button
            onClick={() => setActiveTab("quiz")}
            className={`pb-3 px-4 text-xs font-bold transition flex items-center gap-2 border-b-2 cursor-pointer ${
              activeTab === "quiz"
                ? "border-indigo-600 text-indigo-600"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <HelpCircle className="w-4 h-4" />
            <span>3. 修了クイズ ({quizQuestions.length}問)</span>
          </button>
          <button
            onClick={() => setActiveTab("publish")}
            className={`pb-3 px-4 text-xs font-bold transition flex items-center gap-2 border-b-2 cursor-pointer ${
              activeTab === "publish"
                ? "border-indigo-600 text-indigo-600"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <Eye className="w-4 h-4" />
            <span>4. 公開前チェック ＆ 発行</span>
          </button>
        </div>

        {/* ======================================================== */}
        {/* タブ 1: 基本設定 & 認定バッジ (左右 6:4 スプリットビュー) */}
        {/* ======================================================== */}
        {activeTab === "settings" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* 左ペイン: 入力フォーム (7/12) */}
            <div className="lg:col-span-7 bg-white dark:bg-[#121824] rounded-2xl p-6 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-6">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">コース基本設定</h3>
                <button
                  type="button"
                  onClick={handleSaveSettings}
                  disabled={saving}
                  className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-bold px-4 py-2 rounded-xl shadow transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? "保存中..." : "保存する"}</span>
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">コースタイトル</label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">学習目標・概要</label>
                  <textarea
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">所属ラーニングトラック</label>
                    <select
                      value={trackId || ""}
                      onChange={(e) => setTrackId(e.target.value ? Number(e.target.value) : undefined)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    >
                      <option value="">トラック所属なし（単体スキルコースとして公開）</option>
                      {tracks.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">関連スキル (Skill)</label>
                    <select
                      value={skillId || ""}
                      onChange={(e) => {
                        const newSId = e.target.value ? Number(e.target.value) : undefined;
                        setSkillId(newSId);
                        setLinkedSkillItemId(undefined);
                      }}
                      className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    >
                      <option value="">未選択</option>
                      {categories.map((cat) => (
                        <optgroup key={cat.id} label={cat.name}>
                          {cat.skills.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">難易度</label>
                    <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-xl">
                      {(["beginner", "intermediate", "advanced"] as const).map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => setDifficulty(lvl)}
                          className={`py-1.5 text-xs font-bold rounded-lg transition cursor-pointer ${
                            difficulty === lvl
                              ? lvl === "beginner"
                                ? "bg-green-600 text-white shadow-xs"
                                : lvl === "intermediate"
                                ? "bg-blue-600 text-white shadow-xs"
                                : "bg-red-600 text-white shadow-xs"
                              : "text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          {lvl === "beginner" ? "初級" : lvl === "intermediate" ? "中級" : "上級"}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">想定所要時間 (分)</label>
                    <input
                      type="number"
                      min={5}
                      max={300}
                      step={5}
                      value={estimatedMinutes}
                      onChange={(e) => setEstimatedMinutes(Number(e.target.value))}
                      className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                {/* コース修了時スキル連動 */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    修了時自動チェック項目 (Linked Skill Item)
                  </label>
                  <select
                    value={linkedSkillItemId || ""}
                    onChange={(e) => setLinkedSkillItemId(e.target.value ? Number(e.target.value) : undefined)}
                    disabled={!skillId || currentSkillItems.length === 0}
                    className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 disabled:bg-slate-100 dark:disabled:bg-slate-800"
                  >
                    <option value="">連動なし (クイズ合格時のスキル加点なし)</option>
                    {currentSkillItems.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.title} (+{item.point}pt)
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-slate-400 mt-1">
                    受講生がクイズに合格してコースを修了した際、このスキル項目が自動でチェックされレベル昇格判定が実行されます。
                  </p>
                </div>
              </div>

              {/* 認定バッジ設定カード */}
              <div className="pt-4 border-t border-slate-100 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Award className="w-4 h-4 text-amber-500" />
                    <span className="text-xs font-bold text-slate-800">社内認定バッジの設定</span>
                  </div>
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hasBadge}
                      onChange={(e) => setHasBadge(e.target.checked)}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>修了時にバッジを授与する</span>
                  </label>
                </div>

                {hasBadge && (
                  <div className="bg-amber-50/50 border border-amber-200/70 rounded-2xl p-4 space-y-3 animate-in fade-in">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">バッジ名</label>
                      <input
                        type="text"
                        value={badgeName}
                        onChange={(e) => setBadgeName(e.target.value)}
                        placeholder="例: Next.js 16 Certified Pro"
                        className="w-full px-3 py-2 text-xs border border-amber-200 dark:border-amber-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">バッジTier (格付け)</label>
                        <select
                          value={badgeTier}
                          onChange={(e) => setBadgeTier(e.target.value as any)}
                          className="w-full px-3 py-2 text-xs border border-amber-200 dark:border-amber-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                        >
                          <option value="bronze">Bronze (基礎認定・銅)</option>
                          <option value="silver">Silver (実践認定・銀)</option>
                          <option value="gold">Gold (上級認定・金)</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">アイコン種別</label>
                        <select
                          value={badgeIcon}
                          onChange={(e) => setBadgeIcon(e.target.value)}
                          className="w-full px-3 py-2 text-xs border border-amber-200 dark:border-amber-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                        >
                          <option value="code">Code (開発・プログラミング)</option>
                          <option value="server">Server (サーバー・バックエンド)</option>
                          <option value="cloud">Cloud (クラウド・インフラ)</option>
                          <option value="zap">Zap (高速化・実践)</option>
                          <option value="award">Award (表彰・リーダーシップ)</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">認定基準・説明文</label>
                      <textarea
                        rows={2}
                        value={badgeDesc}
                        onChange={(e) => setBadgeDesc(e.target.value)}
                        placeholder="このバッジが証明する能力について記載..."
                        className="w-full px-3 py-2 text-xs border border-amber-200 dark:border-amber-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* 右ペイン: リアルタイム受講カードプレビュー (5/12) */}
            <div className="lg:col-span-5 sticky top-32 space-y-3">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500 px-1">
                <span className="flex items-center gap-1.5">
                  <Eye className="w-4 h-4 text-indigo-600" />
                  受講生画面カード・リアルタイムプレビュー
                </span>
                <span className="text-[10px] text-slate-400">（/courses での表示）</span>
              </div>

              {/* 受講カードモック */}
              <div className="bg-white dark:bg-[#121824] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-md p-6 space-y-4 hover:shadow-lg transition">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      difficulty === "beginner"
                        ? "bg-green-50 text-green-700 border border-green-200"
                        : difficulty === "intermediate"
                        ? "bg-blue-50 text-blue-700 border border-blue-200"
                        : "bg-red-50 text-red-700 border border-red-200"
                    }`}
                  >
                    {difficulty === "beginner" ? "初級" : difficulty === "intermediate" ? "中級" : "上級"}
                  </span>

                  <div className="flex items-center gap-1 text-slate-500 text-xs">
                    <Clock className="w-3.5 h-3.5" />
                    <span>約 {estimatedMinutes} 分</span>
                  </div>
                </div>

                <div>
                  <h4 className="text-base font-bold text-slate-900 leading-snug">{title || "コースタイトル"}</h4>
                  <p className="text-xs text-slate-500 line-clamp-2 mt-1.5 leading-relaxed">
                    {description || "コース概要がここに入ります。"}
                  </p>
                </div>

                {hasBadge && (
                  <div
                    className={`rounded-xl p-3 border flex items-center gap-3 ${
                      badgeTier === "gold"
                        ? "bg-gradient-to-r from-amber-50 to-yellow-50 border-amber-200"
                        : badgeTier === "silver"
                        ? "bg-gradient-to-r from-slate-50 to-gray-100 border-slate-200"
                        : "bg-gradient-to-r from-amber-50/50 to-orange-50 border-amber-200"
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shadow-xs text-white ${
                        badgeTier === "gold"
                          ? "bg-gradient-to-br from-yellow-400 to-amber-600"
                          : badgeTier === "silver"
                          ? "bg-gradient-to-br from-slate-400 to-slate-600"
                          : "bg-gradient-to-br from-amber-600 to-orange-700"
                      }`}
                    >
                      <Award className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] uppercase font-extrabold tracking-wider text-amber-800">
                        {badgeTier} Certified
                      </div>
                      <div className="text-xs font-bold text-slate-900 truncate">
                        {badgeName || "認定バッジ"}
                      </div>
                    </div>
                  </div>
                )}

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400">
                  <span>単元: {course.lessons.length} 件</span>
                  <span className="text-indigo-600 font-semibold">受講を開始する →</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* タブ 2: カリキュラム単元 (Lessons) エディタ */}
        {/* ======================================================== */}
        {activeTab === "lessons" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* 左側: 単元リスト (4/12) */}
            <div className="lg:col-span-4 bg-white dark:bg-[#121824] rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  単元シラバス ({course.lessons.length})
                </span>
                <button
                  type="button"
                  onClick={handleAddLesson}
                  disabled={saving}
                  className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold px-2.5 py-1.5 rounded-lg transition flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>追加</span>
                </button>
              </div>

              <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
                {course.lessons.map((lesson, idx) => {
                  const isSelected = selectedLessonIndex === idx;

                  return (
                    <div
                      key={lesson.id}
                      onClick={() => {
                        setSelectedLessonIndex(idx);
                        setEditingLesson({ ...lesson });
                      }}
                      className={`p-3 rounded-xl border text-xs cursor-pointer transition select-none ${
                        isSelected
                          ? "bg-indigo-50/70 border-indigo-300 ring-2 ring-indigo-500/20 shadow-xs"
                          : "bg-white dark:bg-[#161d2d] border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {lesson.content_type === "video" ? (
                            <Video className="w-4 h-4 text-rose-500 shrink-0" />
                          ) : lesson.content_type === "slide" ? (
                            <Presentation className="w-4 h-4 text-emerald-500 shrink-0" />
                          ) : (
                            <FileText className="w-4 h-4 text-blue-500 shrink-0" />
                          )}
                          <span className="font-bold text-slate-800 truncate">
                            {idx + 1}. {lesson.title}
                          </span>
                        </div>

                        <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => handleMoveLesson(idx, "up")}
                            disabled={idx === 0}
                            className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30"
                          >
                            <MoveUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveLesson(idx, "down")}
                            disabled={idx === course.lessons.length - 1}
                            className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30"
                          >
                            <MoveDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteLesson(lesson.id)}
                            className="p-1 text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 右側: 単元本文Markdownエディタ ＆ ライブプレビュー (8/12) */}
            {editingLesson ? (
              <div className="lg:col-span-8 bg-white dark:bg-[#121824] rounded-2xl p-6 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <Edit3 className="w-4 h-4 text-indigo-600" />
                    <span className="text-xs font-bold text-slate-800">
                      第 {selectedLessonIndex + 1} 回 単元教材の執筆
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveLesson}
                    disabled={saving}
                    className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-bold px-4 py-2 rounded-xl shadow transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{saving ? "保存中..." : "単元を保存"}</span>
                  </button>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">単元タイトル</label>
                    <input
                      type="text"
                      value={editingLesson.title}
                      onChange={(e) => setEditingLesson({ ...editingLesson, title: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-bold"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">教材形式</label>
                      <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-xl">
                        {(["markdown", "video", "slide"] as const).map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setEditingLesson({ ...editingLesson, content_type: t })}
                            className={`py-1 text-xs font-bold rounded-lg transition cursor-pointer ${
                              editingLesson.content_type === t
                                ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs"
                                : "text-slate-600 hover:text-slate-900"
                            }`}
                          >
                            {t === "markdown" ? "Markdown" : t === "video" ? "動画" : "スライド"}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        単元読了時スキル連動 (Skill Item)
                      </label>
                      <select
                        value={editingLesson.linked_skill_item_id || ""}
                        onChange={(e) =>
                          setEditingLesson({
                            ...editingLesson,
                            linked_skill_item_id: e.target.value ? Number(e.target.value) : undefined,
                          })
                        }
                        className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                      >
                        <option value="">連動なし</option>
                        {currentSkillItems.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.title} (+{item.point}pt)
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {editingLesson.content_type !== "markdown" && (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        外部動画/スライドURL (YouTube, Vimeo, SpeakerDeck等)
                      </label>
                      <input
                        type="text"
                        value={editingLesson.media_url || ""}
                        onChange={(e) => setEditingLesson({ ...editingLesson, media_url: e.target.value })}
                        placeholder="https://www.youtube.com/embed/..."
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-mono"
                      />
                    </div>
                  )}

                  {/* 左右 5:5 Markdownエディタ ＆ ライブプレビュー */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                    <div>
                      <div className="flex items-center justify-between mb-1.5 flex-wrap gap-1">
                        <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                          <FileText className="w-3.5 h-3.5 text-indigo-600" />
                          Markdown本文エディタ
                        </label>
                        {/* クイック挿入ツールバー */}
                        <div className="flex items-center gap-0.5 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                          <button
                            type="button"
                            onClick={() => insertMarkdownSnippet("## ")}
                            title="大見出し (##)"
                            className="px-1.5 py-0.5 text-[10px] font-bold text-slate-700 hover:bg-white dark:hover:bg-slate-700 dark:text-slate-300 hover:shadow-xs rounded transition-colors"
                          >
                            H2
                          </button>
                          <button
                            type="button"
                            onClick={() => insertMarkdownSnippet("### ")}
                            title="中見出し (###)"
                            className="px-1.5 py-0.5 text-[10px] font-bold text-slate-700 hover:bg-white dark:hover:bg-slate-700 dark:text-slate-300 hover:shadow-xs rounded transition-colors"
                          >
                            H3
                          </button>
                          <button
                            type="button"
                            onClick={() => insertMarkdownSnippet("**", "**")}
                            title="太字 (**bold**)"
                            className="px-1.5 py-0.5 text-[10px] font-bold text-slate-700 hover:bg-white dark:hover:bg-slate-700 dark:text-slate-300 hover:shadow-xs rounded transition-colors font-serif"
                          >
                            B
                          </button>
                          <button
                            type="button"
                            onClick={() => insertMarkdownSnippet("- ")}
                            title="箇条書き (- )"
                            className="px-1.5 py-0.5 text-[10px] text-slate-700 hover:bg-white dark:hover:bg-slate-700 dark:text-slate-300 hover:shadow-xs rounded transition-colors"
                          >
                            •リスト
                          </button>
                          <button
                            type="button"
                            onClick={() => insertMarkdownSnippet("```\n", "\n```")}
                            title="コードブロック (```)"
                            className="px-1.5 py-0.5 text-[10px] font-mono text-slate-700 hover:bg-white dark:hover:bg-slate-700 dark:text-slate-300 hover:shadow-xs rounded transition-colors"
                          >
                            &lt;/&gt;
                          </button>
                          <button
                            type="button"
                            onClick={() => insertMarkdownSnippet("> ")}
                            title="引用 (> )"
                            className="px-1.5 py-0.5 text-[10px] text-slate-700 hover:bg-white dark:hover:bg-slate-700 dark:text-slate-300 hover:shadow-xs rounded transition-colors"
                          >
                            &ldquo;引用
                          </button>
                          <button
                            type="button"
                            disabled={isLessonUploading}
                            onClick={() => lessonFileInputRef.current?.click()}
                            title="画像・スクリーンショットを挿入（ドラッグ＆ドロップ、Ctrl+V対応）"
                            className="px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded transition-colors flex items-center gap-1 cursor-pointer"
                          >
                            {isLessonUploading ? (
                              <Loader2 className="w-2.5 h-2.5 animate-spin" />
                            ) : (
                              <ImageIcon className="w-2.5 h-2.5" />
                            )}
                            <span>{isLessonUploading ? "..." : "画像"}</span>
                          </button>
                          <input
                            ref={lessonFileInputRef}
                            type="file"
                            accept="image/png,image/jpeg,image/gif,image/webp"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) {
                                handleUploadLessonImage(file);
                                e.target.value = "";
                              }
                            }}
                          />
                        </div>
                      </div>
                      <div className="relative flex flex-col">
                        <textarea
                          ref={textareaRef}
                          rows={16}
                          value={editingLesson.content_body || ""}
                          onChange={(e) => setEditingLesson({ ...editingLesson, content_body: e.target.value })}
                          onPaste={handleLessonPaste}
                          onDragOver={handleLessonDragOver}
                          onDragLeave={handleLessonDragLeave}
                          onDrop={handleLessonDrop}
                          style={{ color: "#f8fafc", backgroundColor: "#0f172a" }}
                          className="w-full p-3.5 text-xs font-mono border border-slate-700 rounded-2xl focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 bg-slate-900 text-slate-100 placeholder-slate-500 caret-white selection:bg-indigo-600 selection:text-white leading-relaxed"
                          placeholder="# 見出しや教材の内容をMarkdownで入力してください...（画像ドラッグ＆ドロップやCtrl+V貼り付け対応）"
                        />
                        {isLessonDragging && (
                          <div className="absolute inset-0 z-20 bg-indigo-950/90 backdrop-blur-xs border-2 border-dashed border-indigo-400 rounded-2xl flex flex-col items-center justify-center text-white pointer-events-none transition-all">
                            <UploadCloud className="w-10 h-10 text-indigo-300 animate-bounce mb-2" />
                            <p className="text-sm font-bold text-indigo-100">ここに画像をドロップしてアップロード</p>
                            <p className="text-[11px] text-indigo-300">PNG, JPG, GIF, WebP（最大10MB）</p>
                          </div>
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        リアルタイム・ライブプレビュー
                      </label>
                      <div className="h-[345px] overflow-y-auto p-4 border border-slate-200 dark:border-slate-700 rounded-2xl bg-white dark:bg-slate-900/60 shadow-inner">
                        {renderMarkdownPreview(editingLesson.content_body || "")}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="lg:col-span-8 bg-white dark:bg-[#121824] rounded-2xl p-12 text-center border border-slate-200 dark:border-slate-800 text-slate-400">
                単元を選択するか、「追加」ボタンから新しい単元を作成してください。
              </div>
            )}
          </div>
        )}

        {/* ======================================================== */}
        {/* タブ 3: 修了クイズ設問ビルダー (Quiz Builder) */}
        {/* ======================================================== */}
        {activeTab === "quiz" && (
          <div className="max-w-4xl mx-auto space-y-6">
            <div className="bg-white dark:bg-[#121824] rounded-2xl p-6 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">修了理解度チェッククイズ</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  全単元修了後に受講生が受験する選択式クイズの合格ラインと設問を設定します。
                </p>
              </div>

              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-700">合格基準点:</span>
                  <input
                    type="number"
                    min={50}
                    max={100}
                    step={5}
                    value={quizPassingPct}
                    onChange={(e) => setQuizPassingPct(Number(e.target.value))}
                    className="w-16 px-2 py-1 text-xs font-bold border border-slate-200 rounded-lg text-center"
                  />
                  <span className="text-xs font-bold text-slate-500">%以上</span>
                </div>

                <button
                  type="button"
                  onClick={handleSaveQuiz}
                  disabled={saving}
                  className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-bold px-4 py-2 rounded-xl shadow transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? "保存中..." : "クイズを保存"}</span>
                </button>
              </div>
            </div>

            {/* 設問カードリスト */}
            <div className="space-y-4">
              {quizQuestions.map((q, qIdx) => (
                <div key={qIdx} className="bg-white dark:bg-[#121824] rounded-2xl p-6 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-xs font-extrabold text-indigo-600 tracking-wider">
                      Question {qIdx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuizQuestions(quizQuestions.filter((_, idx) => idx !== qIdx))}
                      className="text-slate-400 hover:text-red-600 text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> 設問削除
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">設問文</label>
                    <textarea
                      rows={2}
                      value={q.question_text}
                      onChange={(e) => {
                        const next = [...quizQuestions];
                        next[qIdx].question_text = e.target.value;
                        setQuizQuestions(next);
                      }}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-medium"
                    />
                  </div>

                  {/* 選択肢リスト（正解エメラルド発光ハイライト仕様） */}
                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-slate-700">
                      選択肢（ラジオボタンで正解を1つ指定）
                    </label>
                    {q.choices.map((ch, chIdx) => (
                      <div
                        key={chIdx}
                        className={`flex items-center gap-3 p-2.5 rounded-xl border transition-all ${
                          ch.is_correct
                            ? "bg-emerald-50/80 border-emerald-300 ring-2 ring-emerald-500/20"
                            : "bg-slate-50/60 border-slate-200"
                        }`}
                      >
                        <input
                          type="radio"
                          name={`correct-choice-${qIdx}`}
                          checked={ch.is_correct}
                          onChange={() => {
                            const next = [...quizQuestions];
                            next[qIdx].choices = next[qIdx].choices.map((c, i) => ({
                              ...c,
                              is_correct: i === chIdx,
                            }));
                            setQuizQuestions(next);
                          }}
                          className="w-4 h-4 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                        />
                        <input
                          type="text"
                          value={ch.choice_text}
                          onChange={(e) => {
                            const next = [...quizQuestions];
                            next[qIdx].choices[chIdx].choice_text = e.target.value;
                            setQuizQuestions(next);
                          }}
                          className="flex-1 px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 font-medium"
                        />
                        {ch.is_correct && (
                          <span className="text-[11px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded flex items-center gap-1">
                            <Check className="w-3 h-3" /> 正解
                          </span>
                        )}
                      </div>
                    ))}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">解説文（解答後に開示）</label>
                    <textarea
                      rows={2}
                      value={q.explanation || ""}
                      onChange={(e) => {
                        const next = [...quizQuestions];
                        next[qIdx].explanation = e.target.value;
                        setQuizQuestions(next);
                      }}
                      placeholder="なぜその正解になるのか、復習ポイントを記載..."
                      className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
              ))}

              <button
                type="button"
                onClick={handleAddQuizQuestion}
                className="w-full py-4 bg-white dark:bg-slate-800/40 border-2 border-dashed border-indigo-200 dark:border-indigo-800 hover:border-indigo-400 dark:hover:border-indigo-600 hover:bg-indigo-50/50 dark:hover:bg-indigo-950/40 rounded-2xl text-xs font-bold text-indigo-700 dark:text-indigo-400 transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>新しい設問を追加する</span>
              </button>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* タブ 4: 公開前チェック & 発行 (Publish) */}
        {/* ======================================================== */}
        {activeTab === "publish" && (
          <div className="max-w-2xl mx-auto bg-white dark:bg-[#161d2d] rounded-3xl p-8 border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">コース公開前チェックリスト</h3>
              <p className="text-xs text-slate-500 mt-1">
                受講生が快適に学習を完走できるよう、コースの不備を自動検証します。
              </p>
            </div>

            <div className="space-y-3">
              <div
                className={`p-4 rounded-2xl border flex items-center gap-3.5 ${
                  hasLessons ? "bg-emerald-50/50 border-emerald-200 text-emerald-900" : "bg-red-50/50 border-red-200 text-red-900"
                }`}
              >
                {hasLessons ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
                )}
                <div className="text-xs">
                  <div className="font-bold">単元教材の登録: {course.lessons.length} 件</div>
                  <div className="text-slate-500 mt-0.5">
                    {hasLessons ? "教材が正しく登録されています" : "単元が1つも登録されていません"}
                  </div>
                </div>
              </div>

              <div
                className={`p-4 rounded-2xl border flex items-center gap-3.5 ${
                  hasQuizData ? "bg-emerald-50/50 border-emerald-200 text-emerald-900" : "bg-red-50/50 border-red-200 text-red-900"
                }`}
              >
                {hasQuizData ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
                )}
                <div className="text-xs">
                  <div className="font-bold">修了クイズ設問: {quizQuestions.length} 問</div>
                  <div className="text-slate-500 mt-0.5">
                    {hasQuizData ? "理解度チェッククイズが正しく設定されています" : "クイズ設問が未設定です"}
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-2xl border bg-slate-50/60 border-slate-200 text-slate-900 flex items-center gap-3.5">
                <Award className="w-5 h-5 text-amber-500 shrink-0" />
                <div className="text-xs">
                  <div className="font-bold">
                    認定バッジ: {hasBadge ? `${badgeName} (${badgeTier})` : "設定なし"}
                  </div>
                  <div className="text-slate-500 mt-0.5">
                    {hasBadge ? "修了時に自動で認定バッジが授与されます" : "バッジなしコースとして運用されます"}
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="text-xs text-slate-500">
                現在のステータス:{" "}
                <span className={`font-bold ${course.is_archived ? "text-slate-600" : course.is_published ? "text-emerald-600" : "text-amber-600"}`}>
                  {course.is_archived ? "アーカイブ済み (非公開)" : course.is_published ? "全体公開中" : "下書き (受講生非表示)"}
                </span>
              </div>

              {course.is_archived ? (
                <button
                  type="button"
                  onClick={handleUnarchive}
                  className="px-6 py-3 rounded-xl font-bold text-xs shadow-md transition flex items-center gap-2 cursor-pointer bg-amber-600 hover:bg-amber-700 text-white"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>アーカイブを解除して下書きに復元する</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleTogglePublish}
                  className={`px-6 py-3 rounded-xl font-bold text-xs shadow-md transition flex items-center gap-2 cursor-pointer ${
                    course.is_published
                      ? "bg-slate-800 hover:bg-slate-900 text-white"
                      : "bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white"
                  }`}
                >
                  {course.is_published ? (
                    <>
                      <AlertCircle className="w-4 h-4" />
                      <span>コースを下書きに戻す</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>今すぐコースを全体公開する</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
