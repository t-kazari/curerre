from datetime import date, datetime
from sqlalchemy.orm import Session

from app import crud, models
from app.core.database import Base, SessionLocal, engine
from app.core.time import utc_now
from app.seeds.career import seed_career_sheet_data
from app.seeds.events import seed_study_groups_and_events
from app.seeds.growth import seed_growth_data
from app.seeds.knowledge import seed_knowledge_data
from app.seeds.lms import seed_lesson_quiz_samples, seed_lms_data
from app.seeds.masters import seed_master_data
from app.seeds.notifications import seed_notification_data
from app.seeds.projects import seed_projects


def seed_database():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()

    # 既存データがあればLMSデータおよびCreatorユーザーを確認して終了
    if db.query(models.User).first():
        unhashed = db.query(models.User).filter((models.User.hashed_password == None) | (models.User.hashed_password == "")).all()
        if unhashed:
            from app.auth import get_password_hash
            default_h = get_password_hash("password123")
            for u in unhashed:
                u.hashed_password = default_h
            db.commit()

        creator = db.query(models.User).filter(models.User.email == "creator@example.com").first()
        if not creator:
            from app.auth import get_password_hash
            web_job = db.query(models.JobType).filter(models.JobType.name == "Webアプリケーションエンジニア").first()
            creator_user = models.User(
                name="小林 クリエイター",
                name_kana="コバヤシ クリエイター",
                email="creator@example.com",
                role="creator",
                department="プロダクト開発部",
                target_job_type_id=web_job.id if web_job else None,
                target_career_notes="社内向け技術教材の作成やナレッジシェアリングを推進しています。",
                is_mentor=True,
                teams_id="creator@example.com",
                hashed_password=get_password_hash("password123"),
                onboarding_status="completed",
                onboarding_completed_at=utc_now(),
                login_count=1,
            )
            db.add(creator_user)
            db.commit()
            print("Added creator user (creator@example.com).")

        newcomer = db.query(models.User).filter(models.User.email == "newcomer@example.com").first()
        if not newcomer:
            from app.auth import get_password_hash
            newcomer_user = models.User(
                name="新人 太郎",
                name_kana="シンジン タロウ",
                email="newcomer@example.com",
                role="general",
                department="プロダクト開発部",
                target_job_type_id=None,
                target_career_notes=None,
                is_mentor=False,
                teams_id=None,
                hashed_password=get_password_hash("password123"),
                onboarding_status="not_started",
                onboarding_completed_at=None,
                login_count=0,
                last_login_at=None,
            )
            db.add(newcomer_user)
            db.commit()
            print("Added newcomer user (newcomer@example.com).")

        sales_u = db.query(models.User).filter(models.User.email == "sales@example.com").first()
        if not sales_u:
            from app.auth import get_password_hash
            sales_user = models.User(
                name="中村 営業",
                name_kana="ナカムラ エイギョウ",
                email="sales@example.com",
                role="sales",
                department="法人営業部",
                target_job_type_id=None,
                target_career_notes="案件マッチングおよびエンジニアのキャリア希望に沿ったアサイン提案を担当しています。",
                is_mentor=False,
                teams_id="sales@example.com",
                hashed_password=get_password_hash("password123"),
                onboarding_status="completed",
                onboarding_completed_at=utc_now(),
                login_count=1,
            )
            db.add(sales_user)
            db.commit()
            print("Added sales user (sales@example.com).")

        seed_kana_map = {
            "sato@example.com": "サトウ ケンタ",
            "suzuki@example.com": "スズキ ヒナ",
            "tanaka@example.com": "タナカ マコト",
            "yamada@example.com": "ヤマダ カチョウ",
            "admin@example.com": "タカハシ カンリシャ",
            "creator@example.com": "コバヤシ クリエイター",
            "newcomer@example.com": "シンジン タロウ",
            "sales@example.com": "ナカムラ エイギョウ",
        }
        missing_kana = (
            db.query(models.User)
            .filter(
                models.User.email.in_(list(seed_kana_map.keys())),
                (models.User.name_kana == None) | (models.User.name_kana == ""),
            )
            .all()
        )
        if missing_kana:
            for u in missing_kana:
                u.name_kana = seed_kana_map.get(u.email)
            db.commit()

        print("Basic database already seeded. Checking LMS data, Knowledge data, Notifications, Events, and Career Sheets...")
        seed_lms_data(db)
        seed_lesson_quiz_samples(db)
        seed_knowledge_data(db)
        seed_notification_data(db)
        seed_study_groups_and_events(db)
        seed_career_sheet_data(db)
        seed_projects(db)
        seed_growth_data(db)
        seed_master_data(db)
        db.close()
        return

    print("Seeding database with updated schema (app_user, constraints, gratitude)...")

    # 1. 職種マスタ (job_type)
    job_types = [
        models.JobType(name="Webアプリケーションエンジニア", description="フロントエンドからバックエンドまでWebシステム全般の開発を牽引する"),
        models.JobType(name="クラウドインフラエンジニア", description="AWSやコンテナ技術を駆使し、堅牢で拡張性の高いインフラを構築・運用する"),
        models.JobType(name="プロジェクトマネージャー (PM)", description="プロジェクトのQCDを管理し、スコープ定義やステークホルダー調整を完遂する"),
    ]
    db.add_all(job_types)
    db.commit()

    # 2. カテゴリマスタ (skill_category)
    cat_prog = models.SkillCategory(name="プログラミング言語", sort_order=1)
    cat_infra = models.SkillCategory(name="クラウド & インフラ", sort_order=2)
    cat_biz = models.SkillCategory(name="上流 & ビジネス", sort_order=3)
    db.add_all([cat_prog, cat_infra, cat_biz])
    db.commit()

    # 3. スキルマスタ (skill)
    skills = [
        models.Skill(category_id=cat_prog.id, name="Java", description="Java言語でのサーバーサイド・業務システム開発スキル"),
        models.Skill(category_id=cat_prog.id, name="Python", description="データ処理、AI/ML、FastAPI等のWebバックエンド開発スキル"),
        models.Skill(category_id=cat_prog.id, name="TypeScript", description="型安全なフロントエンドおよびNode.js環境での開発スキル"),
        models.Skill(category_id=cat_infra.id, name="Linux", description="Linux OSの基本操作、シェルスクリプト、サーバー構築運用スキル"),
        models.Skill(category_id=cat_infra.id, name="AWS", description="EC2, S3, RDS, ECS等のクラウドアーキテクチャ設計・運用スキル"),
        models.Skill(category_id=cat_infra.id, name="Docker", description="コンテナイメージ作成、Dockerfile/docker-composeによる環境構築スキル"),
        models.Skill(category_id=cat_biz.id, name="スコープ定義", description="プロジェクト目標の明確化、やること・やらないことの線引きと合意形成スキル"),
        models.Skill(category_id=cat_biz.id, name="要件定義", description="ビジネス要件から機能・非機能要件を導き出し仕様書に落とし込むスキル"),
    ]
    db.add_all(skills)
    db.commit()

    # 4. スキルチェック項目マスタ (skill_item) & 閾値マスタ (skill_threshold)
    skill_map = {s.name: s for s in skills}

    items_data = {
        "Java": [
            ("基本文法（変数・制御構文）を理解している", 1),
            ("オブジェクト指向（カプセル化・継承・ポリモーフィズム）を理解している", 2),
            ("ラムダ式・Stream APIを活用できる", 3),
            ("SpringBootフレームワークの実務利用経験がある", 5),
            ("主要なJavaライブラリやエコシステムを10個以上知っている", 5),
            ("Java関連の公認資格（Oracle Certified Java Programmer等）を保有", 3),
            ("実務開発経験が3年以上ある", 4),
            ("JVMチューニング・ガベージコレクションの挙動を理解している", 6),
            ("マイクロサービスアーキテクチャの設計・実装経験がある", 8),
        ],
        "Python": [
            ("基本文法（リスト・辞書・内包表記・関数）を理解している", 1),
            ("仮想環境（venv, poetry等）の構築・パッケージ管理ができる", 2),
            ("FastAPI / Flask / Django などでのAPI・Web開発経験がある", 5),
            ("pandas / numpy 等を用いたデータ分析・加工ができる", 4),
            ("pytest等を用いた単体テストコードを記述できる", 3),
            ("非同期処理（asyncio）を理解して実装できる", 4),
            ("Python関連の公認資格を保有している", 3),
            ("実務開発経験が3年以上ある", 4),
        ],
        "TypeScript": [
            ("型アノテーション（interface, type, generics）を理解している", 2),
            ("React / Next.js を用いたフロントエンド開発ができる", 5),
            ("any型の乱用を避け、適切な型安全設計ができる", 3),
            ("Utility Types（Partial, Omit等）を自在に扱える", 3),
            ("状態管理ライブラリ（Zustand, Redux等）の設計ができる", 4),
            ("実務開発経験が2年以上ある", 3),
        ],
        "Linux": [
            ("基本コマンド（ls, cd, grep, find, chmod等）を自在に操作できる", 1),
            ("パーミッション・ユーザー管理の概念を理解している", 2),
            ("シェルスクリプト（Bash）を自作して自動化できる", 3),
            ("systemdを用いたサービスデーモンの設定・管理ができる", 4),
            ("ネットワーク設定（iptables, DNS, ルーティング）をトラブルシュートできる", 5),
            ("LPICまたはLinuC資格を保有している", 3),
            ("サーバー環境のパフォーマンス分析（vmstat, top, iostat）ができる", 4),
        ],
        "AWS": [
            ("AWSマネジメントコンソールで基本サービス（VPC, EC2, S3）を構築できる", 2),
            ("IAMのポリシー設計・最小権限の原則を理解している", 3),
            ("RDS / Auroraを用いた高可用性DB環境を構築できる", 4),
            ("Terraform / CloudFormationによるIaCでの構築経験がある", 5),
            ("AWS認定資格（Solutions Architect等）を保有している", 3),
            ("コスト最適化やセキュリティ監査（GuardDuty, Security Hub）の実践経験", 4),
        ],
        "Docker": [
            ("コンテナの基本概念・Dockerコマンド（run, build, ps, exec）が使える", 2),
            ("マルチステージビルドを意識した効率的なDockerfileを作成できる", 4),
            ("docker-composeを用いて複数サービスの開発環境を構築できる", 3),
            ("ボリュームマウントやコンテナ間ネットワーク設計ができる", 3),
            ("ECSやKubernetes等のコンテナオーケストレーションの利用経験がある", 5),
        ],
        "スコープ定義": [
            ("プロジェクトの背景・目的（Why）を関係者にヒアリングできる", 2),
            ("WBS（作業分解構成図）を作成し、スコープの境界を明確にできる", 3),
            ("「スコープ外（やらないこと）」を合意事項として文書化できる", 4),
            ("スコープクリープ（後からの際限ない要望追加）を防止・コントロールできる", 5),
            ("追加変更要求に対するトレードオフ（費用・納期・品質）をステークホルダーと交渉できる", 6),
        ],
        "要件定義": [
            ("業務フロー図・ユースケース図を作成できる", 3),
            ("機能要件と非機能要件（可用性・セキュリティ・性能）を明確に定義できる", 4),
            ("要件定義書を標準フォーマットで記述し、合意形成をリードできる", 5),
            ("顧客の「言われたこと」の裏にある本質的な課題を特定できる", 6),
            ("システム化要件の受入基準（Acceptance Criteria）を明文化できる", 4),
        ],
    }

    for skill_name, items in items_data.items():
        s = skill_map[skill_name]
        for title, pt in items:
            db.add(models.SkillItem(skill_id=s.id, title=title, point=pt))

        total_max = sum(pt for _, pt in items)
        th1 = models.SkillThreshold(skill_id=s.id, level=1, min_point=0, max_point=int(total_max * 0.15))
        th2 = models.SkillThreshold(skill_id=s.id, level=2, min_point=int(total_max * 0.15) + 1, max_point=int(total_max * 0.35))
        th3 = models.SkillThreshold(skill_id=s.id, level=3, min_point=int(total_max * 0.35) + 1, max_point=int(total_max * 0.60))
        th4 = models.SkillThreshold(skill_id=s.id, level=4, min_point=int(total_max * 0.60) + 1, max_point=int(total_max * 0.85))
        th5 = models.SkillThreshold(skill_id=s.id, level=5, min_point=int(total_max * 0.85) + 1, max_point=999)
        db.add_all([th1, th2, th3, th4, th5])

    db.commit()

    # 5. 職種ベンチマーク設定 (job_type_skill)
    web_job = job_types[0]
    cloud_job = job_types[1]
    pm_job = job_types[2]

    web_benchmarks = [
        (skill_map["Java"], 4),
        (skill_map["Python"], 3),
        (skill_map["TypeScript"], 4),
        (skill_map["Linux"], 3),
        (skill_map["AWS"], 3),
        (skill_map["Docker"], 4),
        (skill_map["スコープ定義"], 2),
        (skill_map["要件定義"], 3),
    ]
    for sk, lvl in web_benchmarks:
        db.add(models.JobTypeSkill(job_type_id=web_job.id, skill_id=sk.id, target_level=lvl))

    cloud_benchmarks = [
        (skill_map["Java"], 2),
        (skill_map["Python"], 3),
        (skill_map["TypeScript"], 2),
        (skill_map["Linux"], 5),
        (skill_map["AWS"], 5),
        (skill_map["Docker"], 5),
        (skill_map["スコープ定義"], 2),
        (skill_map["要件定義"], 3),
    ]
    for sk, lvl in cloud_benchmarks:
        db.add(models.JobTypeSkill(job_type_id=cloud_job.id, skill_id=sk.id, target_level=lvl))

    pm_benchmarks = [
        (skill_map["Java"], 2),
        (skill_map["Python"], 2),
        (skill_map["TypeScript"], 2),
        (skill_map["Linux"], 2),
        (skill_map["AWS"], 3),
        (skill_map["Docker"], 2),
        (skill_map["スコープ定義"], 5),
        (skill_map["要件定義"], 5),
    ]
    for sk, lvl in pm_benchmarks:
        db.add(models.JobTypeSkill(job_type_id=pm_job.id, skill_id=sk.id, target_level=lvl))

    db.commit()

    # 6. 資格マスタ (certification)
    certifications = [
        models.Certification(name="基本情報技術者試験", issuer="IPA"),
        models.Certification(name="応用情報技術者試験", issuer="IPA"),
        models.Certification(name="AWS Certified Solutions Architect - Associate", issuer="Amazon Web Services"),
        models.Certification(name="Oracle Certified Java Programmer (Gold)", issuer="Oracle"),
        models.Certification(name="Python 3 エンジニア認定実践試験", issuer="Pythonエンジニア育成推進協会"),
        models.Certification(name="LPIC-1", issuer="Linux Professional Institute"),
        models.Certification(name="Project Management Professional (PMP)", issuer="PMI"),
    ]
    db.add_all(certifications)
    db.commit()
    cert_map = {c.name: c for c in certifications}

    # 7. 初期ユーザー (app_user)
    from app.auth import get_password_hash
    default_pw_hash = get_password_hash("password123")
    now_dt = utc_now()

    users = [
        models.User(
            name="佐藤 健太",
            name_kana="サトウ ケンタ",
            email="sato@example.com",
            role="general",
            department="第一システム開発部",
            target_job_type_id=web_job.id,
            target_career_notes="フルスタックWebエンジニアを目指しています。現在はTypeScriptとJavaのバックエンドを重点的に強化中。",
            is_mentor=False,
            teams_id="sato.kenta@example.com",
            hashed_password=default_pw_hash,
            onboarding_status="completed",
            onboarding_completed_at=now_dt,
            login_count=1,
        ),
        models.User(
            name="鈴木 陽菜",
            name_kana="スズキ ヒナ",
            email="suzuki@example.com",
            role="general",
            department="クラウド推進部",
            target_job_type_id=cloud_job.id,
            target_career_notes="AWSとコンテナ技術を極め、IaCによる完全自動化アーキテクチャの設計を推進したい。",
            is_mentor=True,  # メンター受付中
            teams_id="suzuki.hina@example.com",
            hashed_password=default_pw_hash,
            onboarding_status="completed",
            onboarding_completed_at=now_dt,
            login_count=1,
        ),
        models.User(
            name="田中 誠",
            name_kana="タナカ マコト",
            email="tanaka@example.com",
            role="general",
            department="第一システム開発部",
            target_job_type_id=web_job.id,
            target_career_notes="テックリードとして若手育成とアーキテクチャ標準化に注力しています。",
            is_mentor=True,  # メンター受付中
            teams_id="tanaka.makoto@example.com",
            hashed_password=default_pw_hash,
            onboarding_status="completed",
            onboarding_completed_at=now_dt,
            login_count=1,
        ),
        models.User(
            name="山田 課長",
            name_kana="ヤマダ カチョウ",
            email="yamada@example.com",
            role="manager",
            department="システム開発本部",
            target_job_type_id=pm_job.id,
            target_career_notes="全社プロジェクトの品質管理および次世代リーダーの育成・最適アサイン。",
            is_mentor=False,
            teams_id="yamada.bucho@example.com",
            hashed_password=default_pw_hash,
            onboarding_status="completed",
            onboarding_completed_at=now_dt,
            login_count=1,
        ),
        models.User(
            name="高橋 管理者",
            name_kana="タカハシ カンリシャ",
            email="admin@example.com",
            role="admin",
            department="人事情報システム部",
            target_job_type_id=None,
            target_career_notes="社内学習・スキル基盤の安定運用と全社データ活用。",
            is_mentor=False,
            teams_id="admin@example.com",
            hashed_password=default_pw_hash,
            onboarding_status="skipped",
            onboarding_completed_at=None,
            login_count=1,
        ),
        models.User(
            name="小林 クリエイター",
            name_kana="コバヤシ クリエイター",
            email="creator@example.com",
            role="creator",
            department="プロダクト開発部",
            target_job_type_id=web_job.id,
            target_career_notes="社内向け技術教材の作成やナレッジシェアリングを推進しています。",
            is_mentor=True,
            teams_id="creator@example.com",
            hashed_password=default_pw_hash,
            onboarding_status="completed",
            onboarding_completed_at=now_dt,
            login_count=1,
        ),
        models.User(
            name="新人 太郎",
            name_kana="シンジン タロウ",
            email="newcomer@example.com",
            role="general",
            department="プロダクト開発部",
            target_job_type_id=None,
            target_career_notes=None,
            is_mentor=False,
            teams_id=None,
            hashed_password=default_pw_hash,
            onboarding_status="not_started",
            onboarding_completed_at=None,
            login_count=0,
            last_login_at=None,
        ),
        models.User(
            name="中村 営業",
            name_kana="ナカムラ エイギョウ",
            email="sales@example.com",
            role="sales",
            department="法人営業部",
            target_job_type_id=None,
            target_career_notes="案件マッチングおよびエンジニアのキャリア希望に沿ったアサイン提案を担当しています。",
            is_mentor=False,
            teams_id="sales@example.com",
            hashed_password=default_pw_hash,
            onboarding_status="completed",
            onboarding_completed_at=now_dt,
            login_count=1,
        ),
    ]
    db.add_all(users)
    db.commit()

    u_sato = users[0]
    u_suzuki = users[1]
    u_tanaka = users[2]
    u_yamada = users[3]

    # 8. 上司・部下関係 (user_supervisor) - N:N
    db.add(models.UserSupervisor(subordinate_id=u_sato.id, supervisor_id=u_tanaka.id))
    db.add(models.UserSupervisor(subordinate_id=u_sato.id, supervisor_id=u_yamada.id))
    db.add(models.UserSupervisor(subordinate_id=u_suzuki.id, supervisor_id=u_yamada.id))
    db.add(models.UserSupervisor(subordinate_id=u_tanaka.id, supervisor_id=u_yamada.id))
    db.commit()

    # 9. 資格保有サンプル (user_certification)
    db.add(models.UserCertification(user_id=u_sato.id, certification_id=cert_map["基本情報技術者試験"].id, acquired_date=date(2024, 4, 15)))
    db.add(models.UserCertification(user_id=u_suzuki.id, certification_id=cert_map["AWS Certified Solutions Architect - Associate"].id, acquired_date=date(2023, 10, 20)))
    db.add(models.UserCertification(user_id=u_suzuki.id, certification_id=cert_map["LPIC-1"].id, acquired_date=date(2022, 6, 10)))
    db.add(models.UserCertification(user_id=u_tanaka.id, certification_id=cert_map["応用情報技術者試験"].id, acquired_date=date(2021, 5, 20)))
    db.add(models.UserCertification(user_id=u_tanaka.id, certification_id=cert_map["Oracle Certified Java Programmer (Gold)"].id, acquired_date=date(2022, 9, 15)))
    db.add(models.UserCertification(user_id=u_yamada.id, certification_id=cert_map["Project Management Professional (PMP)"].id, acquired_date=date(2020, 11, 1)))
    db.commit()

    # 10. 初期スキルチェックサンプル (user_skill_item & user_skill)
    java_items = db.query(models.SkillItem).filter(models.SkillItem.skill_id == skill_map["Java"].id).all()
    for item in java_items[:4]:
        db.add(models.UserSkillItem(user_id=u_sato.id, skill_item_id=item.id))

    ts_items = db.query(models.SkillItem).filter(models.SkillItem.skill_id == skill_map["TypeScript"].id).all()
    for item in ts_items[:3]:
        db.add(models.UserSkillItem(user_id=u_sato.id, skill_item_id=item.id))

    linux_items = db.query(models.SkillItem).filter(models.SkillItem.skill_id == skill_map["Linux"].id).all()
    for item in linux_items[:6]:
        db.add(models.UserSkillItem(user_id=u_suzuki.id, skill_item_id=item.id))

    aws_items = db.query(models.SkillItem).filter(models.SkillItem.skill_id == skill_map["AWS"].id).all()
    for item in aws_items[:5]:
        db.add(models.UserSkillItem(user_id=u_suzuki.id, skill_item_id=item.id))

    for item in java_items:
        db.add(models.UserSkillItem(user_id=u_tanaka.id, skill_item_id=item.id))

    req_items = db.query(models.SkillItem).filter(models.SkillItem.skill_id == skill_map["要件定義"].id).all()
    for item in req_items[:4]:
        db.add(models.UserSkillItem(user_id=u_tanaka.id, skill_item_id=item.id))

    db.commit()

    # スコアとレベルの再計算
    for u in users:
        for s in skills:
            crud.calculate_and_save_user_skill(db, u.id, s.id)

    # 11. メンター感謝バッジ（ピアボーナス）初期データ
    db.add(
        models.MentorGratitude(
            sender_id=u_sato.id,
            mentor_id=u_suzuki.id,
            badge_type="expert",
            message="Docker環境の構築で詰まっていたところ、丁寧かつ的確に教えていただき本当に助かりました！",
        )
    )
    db.add(
        models.MentorGratitude(
            sender_id=u_sato.id,
            mentor_id=u_tanaka.id,
            badge_type="helpful",
            message="SpringBootの例外ハンドリング設計についてアドバイスいただき、設計の理解が一気に深まりました。",
        )
    )
    db.commit()

    # LMS学習データ・ナレッジ・通知・イベント・業務経歴書サンプルの初期投入
    seed_lms_data(db)
    seed_lesson_quiz_samples(db)
    seed_knowledge_data(db)
    seed_notification_data(db)
    seed_study_groups_and_events(db)
    seed_career_sheet_data(db)
    seed_projects(db)
    seed_growth_data(db)
    seed_master_data(db)

    db.close()
    print("Database seeding with new features completed successfully!")
