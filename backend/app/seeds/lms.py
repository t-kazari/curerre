from sqlalchemy.orm import Session

from app import models


def seed_lms_data(db: Session):
    # すでにトラックデータがあればスキップ
    if db.query(models.LearningTrack).first():
        print("LMS tracks already seeded.")
        return

    print("Seeding Phase 2 LMS tracks, courses, lessons, quizzes, and badges...")

    job_web = db.query(models.JobType).filter(models.JobType.name == "Webアプリケーションエンジニア").first()
    job_infra = db.query(models.JobType).filter(models.JobType.name == "クラウドインフラエンジニア").first()

    skill_ts = db.query(models.Skill).filter(models.Skill.name == "TypeScript").first()
    skill_docker = db.query(models.Skill).filter(models.Skill.name == "Docker").first()
    skill_req = db.query(models.Skill).filter(models.Skill.name == "要件定義").first()

    # スキル項目
    ts_item_basic = db.query(models.SkillItem).filter(models.SkillItem.skill_id == skill_ts.id).first() if skill_ts else None
    ts_item_adv = db.query(models.SkillItem).filter(models.SkillItem.skill_id == skill_ts.id, models.SkillItem.point >= 3).first() if skill_ts else None

    docker_item_basic = db.query(models.SkillItem).filter(models.SkillItem.skill_id == skill_docker.id).first() if skill_docker else None
    docker_item_adv = db.query(models.SkillItem).filter(models.SkillItem.skill_id == skill_docker.id, models.SkillItem.point >= 3).first() if skill_docker else None

    req_item_basic = db.query(models.SkillItem).filter(models.SkillItem.skill_id == skill_req.id).first() if skill_req else None
    req_item_adv = db.query(models.SkillItem).filter(models.SkillItem.skill_id == skill_req.id, models.SkillItem.point >= 2).first() if skill_req else None

    # 1. 大コース (Tracks)
    track_web = models.LearningTrack(
        title="フルスタックWebエンジニア育成トラック",
        description="モダンフロントエンドからAPIバックエンド、コンテナ化まで、現代のWeb開発で即戦力となるフルスタックスキルを網羅的に習得する総合ロードマップです。",
        icon_name="code",
        target_job_type_id=job_web.id if job_web else None,
        sort_order=1,
    )
    track_cloud = models.LearningTrack(
        title="クラウドネイティブ＆DevOps実践トラック",
        description="コンテナ基盤からクラウド構築、CI/CDの自動化まで、DevOpsを推進するインフラエンジニアを目指す実践ロードマップです。",
        icon_name="cloud",
        target_job_type_id=job_infra.id if job_infra else None,
        sort_order=2,
    )
    db.add_all([track_web, track_cloud])
    db.commit()

    # 2. コース 1: TypeScript 入門＆実践開発
    course_ts = models.Course(
        title="TypeScript 入門＆実践開発",
        description="JavaScriptの基礎からTypeScript独自の静的型付け、Generics、Next.jsでの実践的な型安全コンポーネント設計までを体系的にマスターします。",
        skill_id=skill_ts.id if skill_ts else None,
        difficulty_level="beginner",
        estimated_minutes=45,
        sort_order=1,
        linked_skill_item_id=ts_item_adv.id if ts_item_adv else None,
    )
    db.add(course_ts)
    db.commit()

    # コース 1 のバッジ
    badge_ts = models.Badge(
        course_id=course_ts.id,
        name="TypeScript Certified Associate",
        badge_tier="bronze",
        icon_type="code",
        description="TypeScriptの基本文法、型システム、Genericsを活用した実践開発スキルを証明する公式バッジです。",
    )
    db.add(badge_ts)

    # コース 1 の単元群
    lesson_ts1 = models.Lesson(
        course_id=course_ts.id,
        title="1. なぜTypeScriptを使うのか？静的型付けの威力",
        sort_order=1,
        content_type="markdown",
        content_body="""# なぜTypeScriptを使うのか？静的型付けの威力

Webフロントエンドおよびバックエンド開発において、**TypeScript**はデファクトスタンダードとなりました。
本単元では、JavaScriptとTypeScriptの違い、および静的型付けがもたらす開発効率の向上について学びます。

---

## 1. 静的型付けが防ぐ実行時エラー
JavaScriptは動的型付け言語であるため、プロパティのタイポや型の不一致はブラウザ上でコードを実行して初めて発覚します。

```typescript
// JavaScriptの場合（実行時まで気づけない）
function getUserFullName(user) {
  return user.firstName + " " + user.lasstName; // undefined
}

// TypeScriptの場合（エディタ上で即座にエラー検知）
interface User {
  firstName: string;
  lastName: string;
}

function getUserFullName(user: User): string {
  // エディタが補完候補を提示し、タイポはコンパイルエラーになる
  return `${user.firstName} ${user.lastName}`;
}
```

---

## 2. 開発体験（DX）の向上
- **IntelliSense（型補完）**: オブジェクトのキーや関数の引数型を即座にサジェスト。
- **安心なリファクタリング**: 関数定義やモデルの変更時、影響を受ける箇所が瞬時に赤線で表示されます。
- **コードが自己文書化**: 型定義そのものがドキュメントの役割を果たします。
""",
        linked_skill_item_id=ts_item_basic.id if ts_item_basic else None,
    )

    lesson_ts2 = models.Lesson(
        course_id=course_ts.id,
        title="2. GenericsとUtility Typesで柔軟な型を設計する",
        sort_order=2,
        content_type="markdown",
        content_body="""# GenericsとUtility Typesで柔軟な型を設計する

TypeScriptの真価は、柔軟性と型安全性を両立する**Generics（総称型）**と**組み込みUtility Types**にあります。

---

## 1. Generics の基本
型を引数のように受け取ることで、様々なデータ構造に対応できる関数を型安全に定義できます。

```typescript
// APIレスポンスラッパーの例
interface ApiResponse<T> {
  status: "success" | "error";
  data: T;
  timestamp: number;
}

interface UserProfile {
  id: number;
  name: string;
}

// レスポンスの型が確定する！
const response: ApiResponse<UserProfile> = {
  status: "success",
  data: { id: 1, name: "佐藤 健一" },
  timestamp: Date.now(),
};
```

---

## 2. 実務で必須の Utility Types
| Utility Type | 役割 | 使用例 |
|---|---|---|
| `Partial<T>` | 全プロパティをオプショナル（`?`）化 | 部分更新APIのPayload |
| `Pick<T, K>` | 特定のプロパティのみを抽出 | 一覧表示用軽量DTO |
| `Omit<T, K>` | 特定のプロパティを除外 | パスワード等を除いたレスポンス型 |
| `Readonly<T>` | 全プロパティを再代入不可にする | イミュータブルな状態管理 |
""",
    )

    lesson_ts3 = models.Lesson(
        course_id=course_ts.id,
        title="3. Next.js App Routerでの型安全なコンポーネント設計",
        sort_order=3,
        content_type="video",
        media_url="https://www.youtube.com/embed/dQw4w9WgXcQ",
        content_body="""# Next.js App Routerでの型安全なコンポーネント設計

動画教材で紹介されたポイントのまとめ：
- `Server Components` と `Client Components` 間でシリアライズ可能な型を受け渡すベストプラクティス。
- URL検索パラメータ（`searchParams`）やパスパラメータ（`params`）の非同期型定義（Next.js 15+対応）。
- バックエンドAPIスキーマからTypeScript型定義を自動生成するエコシステム。
""",
    )
    db.add_all([lesson_ts1, lesson_ts2, lesson_ts3])
    db.commit()

    # コース 1 のクイズ
    quiz_ts = models.CourseQuiz(
        course_id=course_ts.id,
        title="TypeScript 実践理解度チェック",
        passing_percentage=80,
    )
    db.add(quiz_ts)
    db.commit()

    q_ts1 = models.QuizQuestion(
        quiz_id=quiz_ts.id,
        question_text="TypeScriptにおいて、あるオブジェクトのすべてのプロパティをオプショナル（省略可能）にする組み込みUtility Typeはどれですか？",
        explanation="Partial<T> は型 T のすべてのプロパティに '?' を付与して optional に変換します。更新APIのリクエスト型等で頻繁に利用されます。",
        sort_order=1,
    )
    q_ts2 = models.QuizQuestion(
        quiz_id=quiz_ts.id,
        question_text="Generics（総称型）を利用する最大のメリットとして最も適切なものはどれですか？",
        explanation="Genericsは型情報を失わずに、多様な型に対して同一のロジックやデータ構造を安全に再利用できる機能です。",
        sort_order=2,
    )
    q_ts3 = models.QuizQuestion(
        quiz_id=quiz_ts.id,
        question_text="type Status = 'draft' | 'published' | 'archived'; のように、特定のリテラル値のいずれかを取る型を何と呼びますか？",
        explanation="特定の値そのものを型として扱い、パイプ記号で結合した型を「文字列リテラル型のユニオン（Union）型」と呼びます。",
        sort_order=3,
    )
    db.add_all([q_ts1, q_ts2, q_ts3])
    db.commit()

    db.add_all([
        models.QuizChoice(question_id=q_ts1.id, choice_text="Required<T>", is_correct=False, sort_order=1),
        models.QuizChoice(question_id=q_ts1.id, choice_text="Partial<T>", is_correct=True, sort_order=2),
        models.QuizChoice(question_id=q_ts1.id, choice_text="Readonly<T>", is_correct=False, sort_order=3),
        models.QuizChoice(question_id=q_ts1.id, choice_text="Pick<T>", is_correct=False, sort_order=4),

        models.QuizChoice(question_id=q_ts2.id, choice_text="コンパイル後のJavaScriptコードのファイルサイズを圧縮できる", is_correct=False, sort_order=1),
        models.QuizChoice(question_id=q_ts2.id, choice_text="コードの型安全性を保ちながら、様々な型に対して再利用可能な関数やクラスを定義できる", is_correct=True, sort_order=2),
        models.QuizChoice(question_id=q_ts2.id, choice_text="実行時のメモリ消費量を半減させることができる", is_correct=False, sort_order=3),
        models.QuizChoice(question_id=q_ts2.id, choice_text="JavaScriptの動的型付けを強制的に無効化する唯一の方法である", is_correct=False, sort_order=4),

        models.QuizChoice(question_id=q_ts3.id, choice_text="インターフェース型", is_correct=False, sort_order=1),
        models.QuizChoice(question_id=q_ts3.id, choice_text="文字列リテラル型のユニオン型", is_correct=True, sort_order=2),
        models.QuizChoice(question_id=q_ts3.id, choice_text="タプル（Tuple）型", is_correct=False, sort_order=3),
        models.QuizChoice(question_id=q_ts3.id, choice_text="ジェネリッククラス型", is_correct=False, sort_order=4),
    ])
    db.commit()

    # 3. コース 2: Docker & コンテナ基礎マスター
    course_docker = models.Course(
        title="Docker & コンテナ基礎マスター",
        description="コンテナ技術の原理から、Dockerfileの書き方、docker-composeによるWeb+DB連携のローカル環境構築までを実践します。",
        skill_id=skill_docker.id if skill_docker else None,
        difficulty_level="intermediate",
        estimated_minutes=60,
        sort_order=2,
        linked_skill_item_id=docker_item_adv.id if docker_item_adv else None,
    )
    db.add(course_docker)
    db.commit()

    badge_docker = models.Badge(
        course_id=course_docker.id,
        name="Docker Container Specialist",
        badge_tier="silver",
        icon_type="server",
        description="コンテナ仮想化とマルチコンテナ連携環境の構築・運用スキルを証明する公式バッジです。",
    )
    db.add(badge_docker)

    lesson_dk1 = models.Lesson(
        course_id=course_docker.id,
        title="1. コンテナ技術の基礎と仮想マシンとの違い",
        sort_order=1,
        content_type="markdown",
        content_body="""# コンテナ技術の基礎と仮想マシンとの違い

現代のクラウドネイティブ開発において、**Docker**に代表されるコンテナ技術は必須インフラです。

---

## 1. 仮想マシン (VM) vs コンテナ
- **仮想マシン**: ハイパーバイザ上でゲストOS全体を稼働させるため、起動に数十秒〜数分かかり、リソース消費も大きくなります。
- **コンテナ**: ホストOSのカーネルを共有し、プロセス単位でネームスペースとcgroupsを用いて隔離。ミリ秒単位で超軽量に起動します。

---

## 2. 基本的な Dockerfile の記述例
```dockerfile
# ベースイメージの指定
FROM node:20-alpine

# 作業ディレクトリの設定
WORKDIR /app

# 依存関係のインストール（レイヤーキャッシュの活用）
COPY package*.json ./
RUN npm ci --omit=dev

# アプリケーションコードの配置
COPY . .

# 公開ポートと起動コマンド
EXPOSE 3000
CMD ["node", "server.js"]
```
""",
        linked_skill_item_id=docker_item_basic.id if docker_item_basic else None,
    )

    lesson_dk2 = models.Lesson(
        course_id=course_docker.id,
        title="2. docker-composeによるWeb+DB連携の実践",
        sort_order=2,
        content_type="markdown",
        content_body="""# docker-composeによるWeb+DB連携の実践

複数のコンテナ（FastAPI + PostgreSQL 等）を一括管理するためのツールが **docker-compose** です。

---

## 1. docker-compose.yml の基本構造
```yaml
services:
  web:
    build: .
    ports:
      - "8000:8000"
    environment:
      - DATABASE_URL=postgresql://user:pass@db:5432/mydb
    depends_on:
      - db

  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: user
      POSTGRES_PASSWORD: pass
      POSTGRES_DB: mydb
    volumes:
      - pgdata:/var/lib/postgresql/data

volumes:
  pgdata:
```

### ポイント
- `depends_on`: コンテナの起動順序を制御。
- `volumes`: コンテナが破棄されてもデータベースのデータをホスト側に永続化。
""",
    )
    db.add_all([lesson_dk1, lesson_dk2])
    db.commit()

    quiz_docker = models.CourseQuiz(
        course_id=course_docker.id,
        title="Docker コンテナ理解度テスト",
        passing_percentage=80,
    )
    db.add(quiz_docker)
    db.commit()

    q_dk1 = models.QuizQuestion(
        quiz_id=quiz_docker.id,
        question_text="Dockerfileにおいて、コンテナ起動時に実行されるデフォルトコマンドを指定する命令はどれですか？",
        explanation="CMD命令はコンテナ起動時に実行されるコマンドを指定します。RUNはイメージ作成時にパッケージのインストール等のために実行されます。",
        sort_order=1,
    )
    q_dk2 = models.QuizQuestion(
        quiz_id=quiz_docker.id,
        question_text="Dockerコンテナが削除された後もデータベース等のデータを安全に永続化するために利用する推奨機能はどれですか？",
        explanation="データを永続化するにはDockerのNamed Volume（またはBind Mount）を利用します。コンテナレイヤー内のデータはコンテナ破棄時に消失します。",
        sort_order=2,
    )
    db.add_all([q_dk1, q_dk2])
    db.commit()

    db.add_all([
        models.QuizChoice(question_id=q_dk1.id, choice_text="RUN", is_correct=False, sort_order=1),
        models.QuizChoice(question_id=q_dk1.id, choice_text="CMD", is_correct=True, sort_order=2),
        models.QuizChoice(question_id=q_dk1.id, choice_text="ENV", is_correct=False, sort_order=3),
        models.QuizChoice(question_id=q_dk1.id, choice_text="COPY", is_correct=False, sort_order=4),

        models.QuizChoice(question_id=q_dk2.id, choice_text="Docker Cache", is_correct=False, sort_order=1),
        models.QuizChoice(question_id=q_dk2.id, choice_text="Named Volume (Docker Volume)", is_correct=True, sort_order=2),
        models.QuizChoice(question_id=q_dk2.id, choice_text="Temporary FS (tmpfs)", is_correct=False, sort_order=3),
        models.QuizChoice(question_id=q_dk2.id, choice_text="Container Read-Write Layer", is_correct=False, sort_order=4),
    ])
    db.commit()

    # 4. コース 3: 要件定義＆スコープ設計の極意（テストなし・読了型）
    course_req = models.Course(
        title="要件定義＆スコープ設計の極意",
        description="顧客の『言っていること』から『本質的な課題』を見極め、開発スコープの境界線を合意形成する上流ビジネススキルを学びます。",
        skill_id=skill_req.id if skill_req else None,
        difficulty_level="intermediate",
        estimated_minutes=30,
        sort_order=3,
        linked_skill_item_id=req_item_adv.id if req_item_adv else None,
    )
    db.add(course_req)
    db.commit()

    badge_req = models.Badge(
        course_id=course_req.id,
        name="Requirements & Scope Practitioner",
        badge_tier="bronze",
        icon_type="zap",
        description="要求ヒアリングから業務要件・スコープ定義を論理的に合意形成できるスキルを証明する公式バッジです。",
    )
    db.add(badge_req)

    lesson_rq1 = models.Lesson(
        course_id=course_req.id,
        title="1. 顧客の『欲しいもの』と『必要なもの』を見極めるヒアリング術",
        sort_order=1,
        content_type="markdown",
        content_body="""# 顧客の『欲しいもの』と『必要なもの』を見極めるヒアリング術

「ボタンを赤くしてほしい」「AIを導入したい」という顧客の表面的な要望（Want）の裏には、必ず本質的なビジネス課題（Need）が存在します。

---

## 1. 5Why分析とWhy問いかけの技法
- 顧客が「この機能がほしい」と言った時、すぐに要件定義書に書かない。
- 「なぜその機能が必要なのですか？」「どのような業務フローで困っているのですか？」を掘り下げる。

---

## 2. ユーザーストーリー形式で価値を言語化する
```text
【誰が (As a)】営業担当者が
【何のために (I want)】外出先から商談ログを30秒で音声入力したい
【どのような価値を得るか (So that)】帰社後の日報作成業務をゼロにし、営業活動に専念するため
```
""",
        linked_skill_item_id=req_item_basic.id if req_item_basic else None,
    )

    lesson_rq2 = models.Lesson(
        course_id=course_req.id,
        title="2. スコープの境界線（In-Scope / Out-of-Scope）を合意する技術",
        sort_order=2,
        content_type="slide",
        media_url="https://docs.google.com/presentation/d/e/2PACX-1vTexample/embed",
        content_body="""# スコープの境界線（In-Scope / Out-of-Scope）を合意する技術

スライド資料の要約：
- プロジェクトの遅延・炎上の8割は「スコープの肥大化（スコープクリープ）」が原因。
- 要件定義書には「やること（In-Scope）」だけでなく、**「やらないこと（Out-of-Scope）」を必ず明記してサインをもらう**。
- フェーズ1でやらない機能は「フェーズ2の検討課題リストに退避させることで、顧客の安心感とプロジェクト進行を両立する。
""",
    )
    db.add_all([lesson_rq1, lesson_rq2])
    db.commit()

    # 5. トラックとコースの紐づけ
    db.add_all([
        models.LearningTrackCourse(track_id=track_web.id, course_id=course_ts.id, sort_order=1),
        models.LearningTrackCourse(track_id=track_web.id, course_id=course_docker.id, sort_order=2),
        models.LearningTrackCourse(track_id=track_web.id, course_id=course_req.id, sort_order=3),
        models.LearningTrackCourse(track_id=track_cloud.id, course_id=course_docker.id, sort_order=1),
    ])
    db.commit()

    print("Phase 2 LMS seeding completed successfully!")


def seed_lesson_quiz_samples(db: Session):
    """単元確認テスト（必須・任意／単一・複数選択）のサンプルを冪等投入する。
    ※ test_lms_api.py が lessons[0] を手動完了テストするため、lessons[0] には必須テストを置かない。
    """
    if db.query(models.LessonQuiz).first():
        return

    course_ts = (
        db.query(models.Course)
        .filter(models.Course.title.like("%TypeScript%"))
        .order_by(models.Course.id.asc())
        .first()
    )
    if not course_ts:
        return

    lessons = (
        db.query(models.Lesson)
        .filter(models.Lesson.course_id == course_ts.id)
        .order_by(models.Lesson.sort_order.asc(), models.Lesson.id.asc())
        .all()
    )
    if len(lessons) < 3:
        return

    # lessons[1]: 必須確認テスト（単一選択1問 + 複数選択1問）
    lesson_2 = lessons[1]
    quiz_2 = models.LessonQuiz(
        lesson_id=lesson_2.id,
        title="Generics・Utility Types 確認テスト（必須）",
        passing_percentage=80,
        is_required=True,
    )
    db.add(quiz_2)
    db.flush()

    q2_1 = models.LessonQuizQuestion(
        quiz_id=quiz_2.id,
        question_text="型の全プロパティをオプショナル（?）に変換する Utility Type はどれですか？",
        question_type="single",
        explanation="Partial<T> は全プロパティを任意（オプショナル）にするため、部分更新APIの型定義などでよく使われます。",
        sort_order=1,
    )
    db.add(q2_1)
    db.flush()
    db.add_all([
        models.LessonQuizChoice(question_id=q2_1.id, choice_text="Partial<T>", is_correct=True, sort_order=1),
        models.LessonQuizChoice(question_id=q2_1.id, choice_text="Readonly<T>", is_correct=False, sort_order=2),
        models.LessonQuizChoice(question_id=q2_1.id, choice_text="Required<T>", is_correct=False, sort_order=3),
    ])

    q2_2 = models.LessonQuizQuestion(
        quiz_id=quiz_2.id,
        question_text="オブジェクト型からプロパティを抽出または除外するために使う Utility Type をすべて選んでください。",
        question_type="multiple",
        explanation="Pick<T, K> は指定キーの抽出、Omit<T, K> は指定キーの除外を行う代表的な Utility Type です。",
        sort_order=2,
    )
    db.add(q2_2)
    db.flush()
    db.add_all([
        models.LessonQuizChoice(question_id=q2_2.id, choice_text="Pick<T, K>", is_correct=True, sort_order=1),
        models.LessonQuizChoice(question_id=q2_2.id, choice_text="Omit<T, K>", is_correct=True, sort_order=2),
        models.LessonQuizChoice(question_id=q2_2.id, choice_text="Readonly<T>", is_correct=False, sort_order=3),
        models.LessonQuizChoice(question_id=q2_2.id, choice_text="Awaited<T>", is_correct=False, sort_order=4),
    ])

    # lessons[2]: 任意確認テスト（単一選択1問 + 複数選択1問）
    lesson_3 = lessons[2]
    quiz_3 = models.LessonQuiz(
        lesson_id=lesson_3.id,
        title="Next.js App Router セルフチェック（任意）",
        passing_percentage=50,
        is_required=False,
    )
    db.add(quiz_3)
    db.flush()

    q3_1 = models.LessonQuizQuestion(
        quiz_id=quiz_3.id,
        question_text="Server Components から Client Components へ props を渡す際に必要な条件はどれですか？",
        question_type="single",
        explanation="Server/Client 境界を越える props はシリアライズ可能である必要があります（関数やクラスインスタンスは直接渡せません）。",
        sort_order=1,
    )
    db.add(q3_1)
    db.flush()
    db.add_all([
        models.LessonQuizChoice(question_id=q3_1.id, choice_text="シリアライズ可能なデータであること", is_correct=True, sort_order=1),
        models.LessonQuizChoice(question_id=q3_1.id, choice_text="必ず any 型で宣言すること", is_correct=False, sort_order=2),
        models.LessonQuizChoice(question_id=q3_1.id, choice_text="DOM要素そのものを渡すこと", is_correct=False, sort_order=3),
    ])

    q3_2 = models.LessonQuizQuestion(
        quiz_id=quiz_3.id,
        question_text="Next.js App Router で型安全に扱うべき対象として教材で触れられたものをすべて選んでください。",
        question_type="multiple",
        explanation="searchParams・params の型定義や、バックエンドAPIスキーマからの型自動生成が型安全運用のポイントです。",
        sort_order=2,
    )
    db.add(q3_2)
    db.flush()
    db.add_all([
        models.LessonQuizChoice(question_id=q3_2.id, choice_text="searchParams / params の型定義", is_correct=True, sort_order=1),
        models.LessonQuizChoice(question_id=q3_2.id, choice_text="バックエンドAPIスキーマからの型生成", is_correct=True, sort_order=2),
        models.LessonQuizChoice(question_id=q3_2.id, choice_text="CSSの背景色グラデーション名", is_correct=False, sort_order=3),
    ])

    db.commit()
    print("Seeded sample lesson quizzes (required + optional, single + multiple choice).")
