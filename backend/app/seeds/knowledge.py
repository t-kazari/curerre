from sqlalchemy.orm import Session

from app import models


def seed_knowledge_data(db: Session):
    """Phase 4: ナレッジプラットフォーム（技術記事 ＆ プログラムストレージ）の初期データ投入"""
    existing_articles = db.query(models.Article).all()
    if existing_articles:
        # 既存記事のtagsが空の場合はサンプルタグを補完
        for a in existing_articles:
            if not a.tags:
                if "Docker" in a.title:
                    a.tags = "Docker,インフラ,CI/CD,コンテナ"
                elif "TypeScript" in a.title:
                    a.tags = "TypeScript,フロントエンド,Next.js,型安全"
                elif "FastAPI" in a.title or "SQLAlchemy" in a.title:
                    a.tags = "FastAPI,Python,SQLAlchemy,バックエンド,パフォーマンス"
                else:
                    a.tags = "Tips,開発ノウハウ"
        db.commit()
        return

    print("Seeding Phase 4 Knowledge Platform data (articles & code snippets)...")

    # ユーザー取得
    tanaka = db.query(models.User).filter(models.User.name == "田中 太郎").first()
    sato = db.query(models.User).filter(models.User.name == "佐藤 次郎").first()
    yamada = db.query(models.User).filter(models.User.name == "山田 課長").first()
    creator = db.query(models.User).filter(models.User.name == "小林 クリエイター").first()

    # スキル取得
    skill_docker = db.query(models.Skill).filter(models.Skill.name == "Docker").first()
    skill_ts = db.query(models.Skill).filter(models.Skill.name == "TypeScript").first()
    skill_python = db.query(models.Skill).filter(models.Skill.name == "Python").first()
    skill_scope = db.query(models.Skill).filter(models.Skill.name == "スコープ定義").first()

    # 1. 技術記事
    article1 = models.Article(
        title="Dockerコンテナで構築する実践的ローカル開発環境のベストプラクティス",
        content="""# Dockerコンテナで構築する実践的ローカル開発環境のベストプラクティス

現代のWebシステム開発において、開発者間で「自分の環境では動く」問題を撲滅するためにDockerは不可欠です。本記事では現場で培った知見を共有します。

## 1. マルチステージビルドでイメージサイズを90%削減する

ビルド環境と実行環境を分けることで、不要なコンパイラや開発用依存関係を本番イメージから排除できます。

```dockerfile
# ビルドステージ
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# 実行ステージ（極小イメージ）
FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/package*.json ./
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
RUN npm ci --only=production

EXPOSE 3000
CMD ["npm", "start"]
```

## 2. compose.yamlのボリュームマウントとホットリロード

開発環境ではコード変更を即座にコンテナ内に反映させるため、ボリュームマウントを活用します。

- 依存ライブラリ（`node_modules`）は匿名ボリュームにしてホスト側で上書きされないよう保護する。
- `.dockerignore` で不要なキャッシュを除外する。

快適なコンテナライフを！
""",
        author_id=creator.id if creator else 1,
        skill_id=skill_docker.id if skill_docker else None,
        is_published=True,
        tags="Docker,インフラ,CI/CD,コンテナ",
        likes_count=15,
        views_count=124,
    )

    article2 = models.Article(
        title="TypeScript型安全プログラミング：GenericsとMapped TypesでAPI通信を堅牢にする",
        content="""# TypeScript型安全プログラミング：GenericsとMapped Types

APIとの通信において、any型を使わずにサーバーからのレスポンスを厳格に型定義する手法を解説します。

## 1. 共通APIレスポンスラッパー

どのようなAPIでも一貫したレスポンス構造（`data`, `error`, `status`）を持つ場合、Genericsが極めて有効です。

```typescript
export interface ApiResponse<T> {
  data: T | null;
  error: {
    code: string;
    message: string;
  } | null;
  timestamp: string;
}

// 具体的な型に適用
export async function fetchUser(userId: number): Promise<ApiResponse<UserProfile>> {
  const res = await fetch(`/api/users/${userId}`);
  return await res.json();
}
```

## 2. Mapped Types でDTOからフォーム初期値を自動生成する

手動で型を二重管理するのをやめ、TypeScriptの型推論エンジンを味方に付けましょう！
""",
        author_id=tanaka.id if tanaka else 1,
        skill_id=skill_ts.id if skill_ts else None,
        is_published=True,
        tags="TypeScript,フロントエンド,Next.js,型安全",
        likes_count=22,
        views_count=180,
    )

    article3 = models.Article(
        title="FastAPI + SQLAlchemy 2.0 で実践するN+1問題の撲滅とクエリチューニング",
        content="""# FastAPI + SQLAlchemy 2.0 で実践するN+1問題の撲滅

リレーションを含むエンティティを安易に取得すると、背後で数十〜数百回のSQLが発行されてパフォーマンスが激減します。

## 解決策：Eager Loading の使い分け

SQLAlchemy 2.0 では以下の2つの戦略を適切に選択します。

1. **`joinedload` (LEFT OUTER JOIN)**:
   - 1対1、または多対1（親テーブルの取得）に最適。1回のクエリで結合して取得。
2. **`selectinload` (IN句による2回クエリ)**:
   - 1対多（子レコードのコレクション）に最適。直積による巨大データ膨張を防ぐ。

```python
# 最適化されたクエリ例
courses = (
    db.query(models.Course)
    .options(
        joinedload(models.Course.skill),            # 1:1 は joinedload
        selectinload(models.Course.lessons),        # 1:N は selectinload
    )
    .all()
)
```

このチューニングだけで、APIのレスポンスタイムが 850ms ➔ 45ms に短縮されました。
""",
        author_id=yamada.id if yamada else 1,
        skill_id=skill_python.id if skill_python else None,
        is_published=True,
        tags="FastAPI,Python,SQLAlchemy,バックエンド,パフォーマンス",
        likes_count=31,
        views_count=290,
    )

    db.add_all([article1, article2, article3])
    db.commit()

    # いいねサンプル
    if sato:
        db.add_all([
            models.ArticleLike(article_id=article1.id, user_id=sato.id),
            models.ArticleLike(article_id=article2.id, user_id=sato.id),
            models.ArticleLike(article_id=article3.id, user_id=sato.id),
        ])
    if tanaka:
        db.add(models.ArticleLike(article_id=article3.id, user_id=tanaka.id))
    db.commit()

    # 2. コードスニペット（プログラムストレージ）
    snippet1 = models.CodeSnippet(
        title="FastAPI + SQLAlchemy セッション取得 Dependency",
        description="リクエストスコープでDBセッションを安全に開閉するFastAPI用ジェネレーター依存関数です。",
        filename="get_db.py",
        language="python",
        code_content="""from typing import Generator
from sqlalchemy.orm import Session
from .database import SessionLocal

def get_db() -> Generator[Session, None, None]:
    \"\"\"リクエストごとに独立したDBセッションを払い出し、終了時に確実にクローズする\"\"\"
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
""",
        author_id=yamada.id if yamada else 1,
        skill_id=skill_python.id if skill_python else None,
        is_public=True,
    )

    snippet2 = models.CodeSnippet(
        title="React 19 / Next.js 入力遅延フック (useDebounce)",
        description="インクリメンタル検索やリアルタイム入力でAPI負荷を低減するための汎用デバウンスフックです。",
        filename="useDebounce.ts",
        language="typescript",
        code_content="""import { useState, useEffect } from "react";

export function useDebounce<T>(value: T, delayMs: number = 300): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedValue(value);
    }, delayMs);

    return () => {
      clearTimeout(timer);
    };
  }, [value, delayMs]);

  return debouncedValue;
}
""",
        author_id=creator.id if creator else 1,
        skill_id=skill_ts.id if skill_ts else None,
        is_public=True,
    )

    snippet3 = models.CodeSnippet(
        title="開発用 Docker Compose (PostgreSQL + Redis)",
        description="ローカル開発でよく使うPostgreSQLとRedisのコンテナ一括起動設定テンプレートです。",
        filename="docker-compose.dev.yml",
        language="yaml",
        code_content="""version: '3.8'

services:
  db:
    image: postgres:16-alpine
    restart: unless-stopped
    environment:
      POSTGRES_USER: dev_user
      POSTGRES_PASSWORD: dev_password
      POSTGRES_DB: skill_platform
    ports:
      - "5432:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data

  cache:
    image: redis:7-alpine
    restart: unless-stopped
    ports:
      - "6379:6379"

volumes:
  pgdata:
""",
        author_id=creator.id if creator else 1,
        skill_id=skill_docker.id if skill_docker else None,
        is_public=True,
    )

    snippet4 = models.CodeSnippet(
        title="PostgreSQL インデックス使用率・未使用検知クエリ",
        description="本番DBで不要なオーバーヘッドとなっている未使用インデックスを特定するための診断SQLです。",
        filename="unused_indexes.sql",
        language="sql",
        code_content="""-- 未使用インデックスの抽出（読み取り回数がゼロのインデックス）
SELECT
    schemaname,
    relname AS table_name,
    indexrelname AS index_name,
    pg_size_pretty(pg_relation_size(i.indexrelid)) AS index_size,
    idx_scan as number_of_scans
FROM pg_stat_user_indexes i
JOIN pg_index USING (indexrelid)
WHERE indisunique IS FALSE
  AND idx_scan = 0
ORDER BY pg_relation_size(i.indexrelid) DESC;
""",
        author_id=tanaka.id if tanaka else 1,
        skill_id=skill_docker.id if skill_docker else None,
        is_public=True,
    )

    db.add_all([snippet1, snippet2, snippet3, snippet4])
    db.commit()

    print("Phase 4 Knowledge Platform seeding completed successfully!")
