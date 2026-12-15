from datetime import date
from sqlalchemy.orm import Session

from app import models


def seed_career_sheet_data(db: Session):
    """業務経歴書（現場アサイン提出用）の架空サンプルデータを冪等に投入"""
    import json

    sato = db.query(models.User).filter(models.User.email == "sato@example.com").first()
    suzuki = db.query(models.User).filter(models.User.email == "suzuki@example.com").first()
    if not sato and not suzuki:
        return

    skill_map = {s.name: s for s in db.query(models.Skill).all()}

    if sato and not db.query(models.UserCareerProfile).filter(models.UserCareerProfile.user_id == sato.id).first():
        db.add(
            models.UserCareerProfile(
                user_id=sato.id,
                company_name="株式会社クレレテクノロジー",
                full_name="佐藤 健太",
                full_name_kana="サトウ ケンタ",
                initial="K.S.",
                employee_code="EMP-1001",
                gender="男性",
                birth_date=date(1996, 7, 15),
                address_prefecture="東京都",
                address_detail="港区架空町1-2-3 サンプルハイツ201",
                nearest_station="JR品川駅",
                education="架空理工科大学 情報工学部 卒業",
                career_start_ym="2020-04",
                self_pr=(
                    "Java（Spring Boot）および TypeScript（React / Next.js）を用いたWebアプリケーション開発に約6年従事してきました。\n"
                    "基本設計から実装・結合テスト・運用改善まで一貫して担当した経験があり、チーム内のコードレビューや自動テスト整備を通じて品質向上に貢献してきました。\n"
                    "顧客折衝や仕様調整にも積極的に取り組み、業務課題を技術で解決する推進力が強みです。"
                ),
            )
        )
        sato_skills = [
            ("Java", "プログラミング言語", 4.5, "Spring Boot / REST API 設計・開発"),
            ("TypeScript", "プログラミング言語", 3.0, "React / Next.js フロントエンド開発"),
            ("Docker", "クラウド & インフラ", 2.0, "開発環境構築・マルチステージビルド"),
            ("PostgreSQL", "データベース", 4.0, "スキーマ設計・インデックスチューニング"),
        ]
        for idx, (sk_name, cat_name, yrs, note) in enumerate(sato_skills):
            sk_obj = skill_map.get(sk_name)
            db.add(
                models.UserCareerSkill(
                    user_id=sato.id,
                    skill_id=sk_obj.id if sk_obj else None,
                    skill_name=sk_name,
                    category_name=cat_name,
                    experience_years=yrs,
                    note=note,
                    is_visible=True,
                    sort_order=idx,
                )
            )
        sato_projects = [
            dict(
                sort_order=0,
                start_ym="2023-04",
                end_ym=None,
                industry="流通・EC",
                project_title="大手小売向けオムニチャネル在庫管理基盤刷新",
                project_summary=(
                    "全国店舗・EC倉庫の在庫を一元管理するWeb基盤のリアーキテクチャプロジェクトにSEとして参画。\n"
                    "・在庫引当APIの設計・実装（Spring Boot）および管理画面（Next.js）の主要画面開発を担当\n"
                    "・単体/結合テスト自動化とCIパイプライン整備によりデプロイリードタイムを40%短縮"
                ),
                environment="AWS (ECS, RDS PostgreSQL, S3) / Linux / Docker",
                languages_tools="Java 17, Spring Boot, TypeScript, Next.js, GitHub Actions",
                role_name="SE / サブリーダー",
                team_size="8名",
                phases=json.dumps(["基本設計", "詳細設計", "製造", "テスト", "運用保守"], ensure_ascii=False),
            ),
            dict(
                sort_order=1,
                start_ym="2021-06",
                end_ym="2023-03",
                industry="金融・保険",
                project_title="法人向け契約管理ポータルサイト開発",
                project_summary=(
                    "法人顧客が契約情報や請求明細をオンラインで確認・変更できるWebポータルの新規開発に従事。\n"
                    "・認証認可モジュールおよび帳票CSV出力機能の詳細設計〜結合テストを担当\n"
                    "・障害調査およびパフォーマンス改善（SQL見直し）を実施"
                ),
                environment="Linux / PostgreSQL / Apache Tomcat",
                languages_tools="Java 11, Spring MVC, TypeScript, React, JUnit",
                role_name="PG / SE",
                team_size="12名",
                phases=json.dumps(["詳細設計", "製造", "テスト"], ensure_ascii=False),
            ),
            dict(
                sort_order=2,
                start_ym="2020-04",
                end_ym="2021-05",
                industry="製造・物流",
                project_title="生産管理システム保守・機能追加",
                project_summary=(
                    "既存生産管理Webシステムの保守開発および帳票レイアウト改修を担当。\n"
                    "・問い合わせ一次対応、バッチ処理の不具合改修、運用手順書整備を実施"
                ),
                environment="Windows Server / Oracle DB",
                languages_tools="Java 8, SQL, JavaScript, SVN",
                role_name="PG",
                team_size="5名",
                phases=json.dumps(["製造", "テスト", "運用保守"], ensure_ascii=False),
            ),
        ]
        for p in sato_projects:
            db.add(models.UserProjectHistory(user_id=sato.id, **p))
        db.commit()
        print("Seeded fictional career sheet for sato@example.com.")

    if suzuki and not db.query(models.UserCareerProfile).filter(models.UserCareerProfile.user_id == suzuki.id).first():
        db.add(
            models.UserCareerProfile(
                user_id=suzuki.id,
                company_name="株式会社クレレテクノロジー",
                full_name="鈴木 陽菜",
                full_name_kana="スズキ ハルナ",
                initial="H.S.",
                employee_code="EMP-1002",
                gender="女性",
                birth_date=date(1994, 11, 22),
                address_prefecture="神奈川県",
                address_detail="横浜市架空区港町4-5-6",
                nearest_station="JR横浜駅",
                education="架空総合大学 理工学部 卒業",
                career_start_ym="2018-04",
                self_pr=(
                    "AWSおよびコンテナ技術（Docker / ECS / Kubernetes）を中心としたクラウドインフラ設計・IaC推進に強みを持っています。\n"
                    "マルチアカウント環境におけるセキュリティ統制やCI/CD自動化を多数リードし、社内メンターとして後進育成にも注力しています。"
                ),
            )
        )
        suzuki_skills = [
            ("AWS", "クラウド & インフラ", 5.5, "VPC / ECS / RDS / IAM 設計・構築"),
            ("Linux", "クラウド & インフラ", 6.5, "RHEL / Ubuntu 構築・性能チューニング"),
            ("Docker", "クラウド & インフラ", 4.0, "コンテナ運用・最適化"),
            ("Terraform", "IaC / 自動化", 3.5, "モジュール設計・マルチ環境展開"),
        ]
        for idx, (sk_name, cat_name, yrs, note) in enumerate(suzuki_skills):
            sk_obj = skill_map.get(sk_name)
            db.add(
                models.UserCareerSkill(
                    user_id=suzuki.id,
                    skill_id=sk_obj.id if sk_obj else None,
                    skill_name=sk_name,
                    category_name=cat_name,
                    experience_years=yrs,
                    note=note,
                    is_visible=True,
                    sort_order=idx,
                )
            )
        db.add(
            models.UserProjectHistory(
                user_id=suzuki.id,
                sort_order=0,
                start_ym="2022-01",
                end_ym=None,
                industry="情報通信・SaaS",
                project_title="SaaS基盤のAWSマルチリージョン高可用化＆IaC刷新",
                project_summary=(
                    "BtoB SaaSプロダクトの本番インフラをTerraformで完全コード化し、ECS Fargate＋Aurora構成へ移行。\n"
                    "・インフラ要件定義、セキュリティ基準策定、監視アラート整備をリード"
                ),
                environment="AWS (ECS Fargate, Aurora PostgreSQL, CloudFront, WAF) / Linux",
                languages_tools="Terraform, Docker, Python, GitHub Actions, Datadog",
                role_name="インフラリーダー",
                team_size="6名",
                phases=json.dumps(["要件定義", "基本設計", "詳細設計", "構築", "運用保守"], ensure_ascii=False),
            )
        )
        db.commit()
        print("Seeded fictional career sheet for suzuki@example.com.")
