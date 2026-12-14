from datetime import date, datetime, timedelta
from sqlalchemy.orm import Session
from .database import engine, Base, SessionLocal
from . import models, crud


def seed_database():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()

    # 既存データがあればLMSデータおよびCreatorユーザーを確認して終了
    if db.query(models.User).first():
        unhashed = db.query(models.User).filter((models.User.hashed_password == None) | (models.User.hashed_password == "")).all()
        if unhashed:
            from .auth import get_password_hash
            default_h = get_password_hash("password123")
            for u in unhashed:
                u.hashed_password = default_h
            db.commit()

        creator = db.query(models.User).filter(models.User.email == "creator@example.com").first()
        if not creator:
            from .auth import get_password_hash
            web_job = db.query(models.JobType).filter(models.JobType.name == "Webアプリケーションエンジニア").first()
            creator_user = models.User(
                name="小林 クリエイター",
                email="creator@example.com",
                role="creator",
                department="プロダクト開発部",
                target_job_type_id=web_job.id if web_job else None,
                target_career_notes="社内向け技術教材の作成やナレッジシェアリングを推進しています。",
                is_mentor=True,
                teams_id="creator@example.com",
                hashed_password=get_password_hash("password123"),
                onboarding_status="completed",
                onboarding_completed_at=datetime.utcnow(),
                login_count=1,
            )
            db.add(creator_user)
            db.commit()
            print("Added creator user (creator@example.com).")

        newcomer = db.query(models.User).filter(models.User.email == "newcomer@example.com").first()
        if not newcomer:
            from .auth import get_password_hash
            newcomer_user = models.User(
                name="新人 太郎",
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
            from .auth import get_password_hash
            sales_user = models.User(
                name="中村 営業",
                email="sales@example.com",
                role="sales",
                department="法人営業部",
                target_job_type_id=None,
                target_career_notes="案件マッチングおよびエンジニアのキャリア希望に沿ったアサイン提案を担当しています。",
                is_mentor=False,
                teams_id="sales@example.com",
                hashed_password=get_password_hash("password123"),
                onboarding_status="completed",
                onboarding_completed_at=datetime.utcnow(),
                login_count=1,
            )
            db.add(sales_user)
            db.commit()
            print("Added sales user (sales@example.com).")

        print("Basic database already seeded. Checking LMS data, Knowledge data, Notifications, Events, and Career Sheets...")
        seed_lms_data(db)
        seed_knowledge_data(db)
        seed_notification_data(db)
        seed_study_groups_and_events(db)
        seed_career_sheet_data(db)
        seed_projects(db)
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
    from .auth import get_password_hash
    default_pw_hash = get_password_hash("password123")
    now_dt = datetime.utcnow()

    users = [
        models.User(
            name="佐藤 健太",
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

    # LMS学習データ・業務経歴書サンプルの初期投入
    seed_lms_data(db)
    seed_career_sheet_data(db)
    seed_projects(db)

    db.close()
    print("Database seeding with new features completed successfully!")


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


def seed_notification_data(db: Session):
    if db.query(models.UserNotification).first():
        return

    yamada = db.query(models.User).filter(models.User.email == "yamada@example.com").first()
    suzuki = db.query(models.User).filter(models.User.email == "suzuki@example.com").first()
    sato = db.query(models.User).filter(models.User.email == "sato@example.com").first()
    tanaka = db.query(models.User).filter(models.User.email == "tanaka@example.com").first()
    creator = db.query(models.User).filter(models.User.email == "creator@example.com").first()

    if not yamada:
        return

    notifs = []
    if sato:
        notifs.append(
            models.UserNotification(
                user_id=yamada.id,
                sender_id=sato.id,
                notification_type="article_like",
                title="記事に「いいね！」がつきました",
                message=f"{sato.name} さんがあなたの記事「TypeScript 5.xにおけるモダン型システムの設計プラクティス」にいいね！しました。",
                link_url="/knowledge",
                is_read=False,
            )
        )
    if creator:
        notifs.append(
            models.UserNotification(
                user_id=yamada.id,
                sender_id=creator.id,
                notification_type="course_published",
                title="新着コースが公開されました",
                message="新しいコース「Docker & コンテナ実践入門」が公開されました。早速学習を始めてみましょう！",
                link_url="/courses",
                is_read=False,
            )
        )
    if tanaka:
        notifs.append(
            models.UserNotification(
                user_id=yamada.id,
                sender_id=tanaka.id,
                notification_type="mentor_gratitude",
                title="メンター感謝バッジを受け取りました",
                message=f"{tanaka.name} さんから「丁寧な指導者」バッジと感謝のメッセージが届きました。",
                link_url="/",
                is_read=True,
            )
        )

    if suzuki:
        notifs.append(
            models.UserNotification(
                user_id=suzuki.id,
                sender_id=yamada.id,
                notification_type="mentor_gratitude",
                title="メンター感謝バッジを受け取りました",
                message=f"{yamada.name} さんから「ゴールドメンター」バッジと感謝のメッセージが届きました。",
                link_url="/",
                is_read=False,
            )
        )

    db.add_all(notifs)
    db.commit()
    print("Seeded initial notifications successfully!")


def seed_study_groups_and_events(db: Session):
    """Step 2: 勉強会チームとサンプル直近イベントのシードデータ投入"""
    if db.query(models.StudyGroup).first():
        return

    admin = db.query(models.User).filter(models.User.email == "admin@example.com").first()
    yamada = db.query(models.User).filter(models.User.email == "yamada@example.com").first()
    sato = db.query(models.User).filter(models.User.email == "sato@example.com").first()
    tanaka = db.query(models.User).filter(models.User.email == "tanaka@example.com").first()
    suzuki = db.query(models.User).filter(models.User.email == "suzuki@example.com").first()

    if not (admin and yamada and sato):
        return

    cat_prog = db.query(models.SkillCategory).filter(models.SkillCategory.name == "プログラミング言語").first()
    cat_infra = db.query(models.SkillCategory).filter(models.SkillCategory.name == "クラウド & インフラ").first()
    cat_biz = db.query(models.SkillCategory).filter(models.SkillCategory.name == "上流 & ビジネス").first()

    skill_ts = db.query(models.Skill).filter(models.Skill.name == "TypeScript").first()
    skill_docker = db.query(models.Skill).filter(models.Skill.name == "Docker").first()
    skill_aws = db.query(models.Skill).filter(models.Skill.name == "AWS").first()

    # 1. チーム1: フロントエンド最新技術研究会
    group1 = models.StudyGroup(
        name="フロントエンド最新技術研究会",
        description="Next.js 16、React 19、TypeScript、Tailwind CSS等のモダンフロントエンド技術を調査・実践し、社内プロダクトのUI/UX向上を目指すコミュニティです。",
        category_id=cat_prog.id if cat_prog else None,
        leader_id=admin.id,
        icon_name="code",
        is_active=True,
    )
    db.add(group1)
    db.flush()

    db.add_all([
        models.StudyGroupMember(group_id=group1.id, user_id=admin.id, role="leader"),
        models.StudyGroupMember(group_id=group1.id, user_id=sato.id, role="member"),
        models.StudyGroupMember(group_id=group1.id, user_id=tanaka.id, role="member"),
    ])

    # 2. チーム2: クラウド＆SRE技術推進ギルド
    group2 = models.StudyGroup(
        name="クラウド＆SRE技術推進ギルド",
        description="AWSやGCP、Terraform、Kubernetes/Dockerを用いた堅牢なインフラ基盤構築とサイト信頼性エンジニアリング（SRE）のベストプラクティスを追求するギルドです。",
        category_id=cat_infra.id if cat_infra else None,
        leader_id=yamada.id,
        icon_name="cloud",
        is_active=True,
    )
    db.add(group2)
    db.flush()

    db.add_all([
        models.StudyGroupMember(group_id=group2.id, user_id=yamada.id, role="leader"),
        models.StudyGroupMember(group_id=group2.id, user_id=suzuki.id, role="member"),
        models.StudyGroupMember(group_id=group2.id, user_id=sato.id, role="member"),
    ])

    # 3. チーム3: IT資格取得＆キャリアアップもくもく会
    group3 = models.StudyGroup(
        name="IT資格取得＆キャリアアップもくもく会",
        description="基本情報・応用情報技術者試験やAWS認定試験の合格を目指し、毎週定期的に集まって勉強や情報交換を行うコミュニティです。初学者歓迎！",
        category_id=cat_biz.id if cat_biz else None,
        leader_id=sato.id,
        icon_name="book-open",
        is_active=True,
    )
    db.add(group3)
    db.flush()

    db.add_all([
        models.StudyGroupMember(group_id=group3.id, user_id=sato.id, role="leader"),
        models.StudyGroupMember(group_id=group3.id, user_id=tanaka.id, role="member"),
    ])

    db.commit()

    # 2. 直近イベントデータ
    now = datetime.utcnow()
    # イベント1: 3日後 19:00 - 20:30
    e1_start = (now + timedelta(days=3)).replace(hour=10, minute=0, second=0, microsecond=0)  # JST 19:00
    e1_end = e1_start + timedelta(hours=1, minutes=30)
    event1 = models.StudyEvent(
        group_id=group1.id,
        organizer_id=admin.id,
        title="Next.js 16 App Router実践ハンズオン勉強会",
        description="Next.js 16のTurbopack高速ビルドやServer Actionsの設計手法を、実際のコードを動かしながら体験するハンズオン勉強会です。事前準備: Node.js 20以上。",
        event_type="workshop",
        start_time=e1_start,
        end_time=e1_end,
        location_type="online",
        location_url="https://teams.microsoft.com/l/meetup-join/sample-front-hands-on",
        capacity=15,
        skill_id=skill_ts.id if skill_ts else None,
    )
    db.add(event1)
    db.flush()

    db.add_all([
        models.StudyEventParticipant(event_id=event1.id, user_id=admin.id, status="attending"),
        models.StudyEventParticipant(event_id=event1.id, user_id=sato.id, status="attending"),
        models.StudyEventParticipant(event_id=event1.id, user_id=tanaka.id, status="attending"),
    ])

    # イベント2: 7日後 18:30 - 20:00
    e2_start = (now + timedelta(days=7)).replace(hour=9, minute=30, second=0, microsecond=0)  # JST 18:30
    e2_end = e2_start + timedelta(hours=1, minutes=30)
    event2 = models.StudyEvent(
        group_id=group2.id,
        organizer_id=yamada.id,
        title="Dockerコンテナ軽量化＆セキュリティTips LT大会",
        description="各メンバーが現場で実践しているDockerコンテナのビルド時間短縮、マルチステージビルド、脆弱性スキャンTipsを1人5分で発表し合うLT（ライトニングトーク）大会です！",
        event_type="lt",
        start_time=e2_start,
        end_time=e2_end,
        location_type="hybrid",
        location_url="第2会議室 / Teams中継あり",
        capacity=20,
        skill_id=skill_docker.id if skill_docker else None,
    )
    db.add(event2)
    db.flush()

    db.add_all([
        models.StudyEventParticipant(event_id=event2.id, user_id=yamada.id, status="attending"),
        models.StudyEventParticipant(event_id=event2.id, user_id=suzuki.id, status="attending"),
    ])

    # イベント3: 12日後 13:00 - 16:00
    e3_start = (now + timedelta(days=12)).replace(hour=4, minute=0, second=0, microsecond=0)  # JST 13:00
    e3_end = e3_start + timedelta(hours=3)
    event3 = models.StudyEvent(
        group_id=group3.id,
        organizer_id=sato.id,
        title="AWS認定（SAA）集中もくもく会＆合格者アドバイス",
        description="AWSソリューションアーキテクト（SAA）のテキストや模擬試験を各自もくもくと進め、疑問点を合格者メンターに自由に質問・相談できる自習会です。",
        event_type="study",
        start_time=e3_start,
        end_time=e3_end,
        location_type="online",
        location_url="https://teams.microsoft.com/l/meetup-join/sample-aws-saa-mokumoku",
        capacity=10,
        skill_id=skill_aws.id if skill_aws else None,
    )
    db.add(event3)
    db.flush()

    db.add_all([
        models.StudyEventParticipant(event_id=event3.id, user_id=sato.id, status="attending"),
        models.StudyEventParticipant(event_id=event3.id, user_id=tanaka.id, status="attending"),
    ])

    db.commit()
    print("Seeded study groups and upcoming events successfully!")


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


def seed_projects(db: Session):
    """アカウント（1）-> 案件（N）-> アサイン（N）の初期シードデータ（完全架空）を冪等に投入"""
    import json

    # 既存レガシー行の account_id を冪等にバックフィル
    null_projects = (
        db.query(models.Project)
        .filter(models.Project.account_id == None)
        .order_by(models.Project.id.asc())
        .all()
    )
    if null_projects:
        for p in null_projects:
            acc_name = (p.client_name or "").strip() or "自社（社内）"
            acc = db.query(models.ClientAccount).filter(models.ClientAccount.name == acc_name).first()
            if not acc:
                is_inhouse = acc_name in ("自社プロダクト", "自社（社内）")
                acc = models.ClientAccount(
                    name=acc_name,
                    importance=p.importance if p.importance in ("S", "A", "B", "C") else "B",
                    industry=p.industry,
                    is_inhouse=is_inhouse,
                    sales_owner_id=p.sales_owner_id,
                )
                db.add(acc)
                db.flush()
            p.account_id = acc.id
            p.client_name = acc.name
        db.commit()

    sato = db.query(models.User).filter(models.User.email == "sato@example.com").first()
    suzuki = db.query(models.User).filter(models.User.email == "suzuki@example.com").first()
    yamada = db.query(models.User).filter(models.User.email == "yamada@example.com").first()
    creator = db.query(models.User).filter(models.User.email == "creator@example.com").first()
    sales_u = db.query(models.User).filter(models.User.email == "sales@example.com").first()

    skill_map = {s.name: s for s in db.query(models.Skill).all()}
    today = date.today()

    def attach_skills(project_obj: models.Project, skill_names: list):
        seen = set()
        for sk_name in skill_names:
            sk = skill_map.get(sk_name)
            if sk and sk.id not in seen:
                seen.add(sk.id)
                db.add(models.ProjectSkill(project_id=project_obj.id, skill_id=sk.id))

    def ensure_arc_pos_project(arc_account: models.ClientAccount):
        if db.query(models.Project).filter(models.Project.name == "店舗POSレジ・決済連携保守").first():
            return
        p1b = models.Project(
            account_id=arc_account.id,
            name="店舗POSレジ・決済連携保守",
            client_name=arc_account.name,
            industry="流通・EC",
            importance="B",
            status="planned",
            contract_type="ses",
            work_style="remote",
            location="フルリモート（定例時のみ出社）",
            start_date=today + timedelta(days=14),
            end_date=today + timedelta(days=194),
            contract_amount=None,
            sales_owner_id=sales_u.id if sales_u else None,
            manager_id=yamada.id if yamada else None,
            custom_technologies=json.dumps(["FastAPI", "TypeScript", "Stripe API"], ensure_ascii=False),
            environment="AWS / Python 3.12 / Next.js",
            description="既存店舗POSレジとEC決済基盤のリアルタイム在庫・売上連携APIの保守および機能改修。",
            internal_notes="アークリテール社からの追加保守相談案件。来月稼働予定。",
        )
        db.add(p1b)
        db.flush()
        attach_skills(p1b, ["Python", "TypeScript"])

        if creator:
            db.add(
                models.ProjectAssignment(
                    project_id=p1b.id,
                    user_id=creator.id,
                    status="planned",
                    allocation_percentage=20,
                    role_name="決済API保守担当",
                    phases=json.dumps(["基本設計", "詳細設計", "製造"], ensure_ascii=False),
                    start_date=today + timedelta(days=14),
                    end_date=today + timedelta(days=194),
                    billing_unit_price=800000,
                    cost_unit_price=500000,
                    work_memo="次期フェーズ向け決済API仕様調査を担当予定。",
                )
            )

    # 既存DBアップグレード時：株式会社アークリテール配下の2件目案件が未投入であれば補完
    if db.query(models.ClientAccount).count() > 0 or db.query(models.Project).count() > 0:
        arc_acc = db.query(models.ClientAccount).filter(models.ClientAccount.name == "株式会社アークリテール").first()
        has_ec = db.query(models.Project).filter(models.Project.name == "次世代ECクラウド基盤モダナイゼーション").first()
        if arc_acc and has_ec and not db.query(models.Project).filter(models.Project.name == "店舗POSレジ・決済連携保守").first():
            ensure_arc_pos_project(arc_acc)
            db.commit()
            print("Added 2nd project under 株式会社アークリテール.")
        return

    # 4アカウント作成
    acc1 = models.ClientAccount(
        name="株式会社アークリテール",
        importance="S",
        industry="流通・EC",
        is_inhouse=False,
        sales_owner_id=sales_u.id if sales_u else None,
        location="東京都千代田区",
        description="全国展開する大手リテール・ECグループ。基幹ECおよび店舗POS連携のモダナイゼーションを継続推進中。",
        internal_notes="最重点Sランク顧客。EC基盤とPOS保守の複数ラインが稼働・計画中。",
    )
    acc2 = models.ClientAccount(
        name="架空フィナンシャルシステムズ株式会社",
        importance="A",
        industry="金融・保険",
        is_inhouse=False,
        sales_owner_id=sales_u.id if sales_u else None,
        location="東京都港区",
        description="金融機関向けデータ分析基盤・BI連携システムのパートナー企業。",
        internal_notes="重要Aランク顧客。契約更新と追加要員提案を継続中。",
    )
    acc3 = models.ClientAccount(
        name="メトロロジスティクス株式会社",
        importance="B",
        industry="製造・物流",
        is_inhouse=False,
        sales_owner_id=sales_u.id if sales_u else None,
        location="千葉県船橋市",
        description="首都圏中心の倉庫管理・物流ネットワーク企業。",
        internal_notes="安定稼働アカウント。インフラ運用メンバーの負荷分散を注視。",
    )
    acc4 = models.ClientAccount(
        name="自社（社内）",
        importance="C",
        industry="情報通信・IT",
        is_inhouse=True,
        sales_owner_id=None,
        location="自社オフィス",
        description="自社プロダクトおよび社内ナレッジ基盤の開発・運用アカウント。",
        internal_notes="社内投資枠プロジェクト管理用アカウント。",
    )
    db.add_all([acc1, acc2, acc3, acc4])
    db.flush()

    # 1a. Account 1 - Project 1: 重要度 S / 請負 / ハイブリッド
    p1 = models.Project(
        account_id=acc1.id,
        name="次世代ECクラウド基盤モダナイゼーション",
        client_name=acc1.name,
        industry="流通・EC",
        importance="S",
        status="active",
        contract_type="contract",
        work_style="hybrid",
        location="東京都千代田区（週2日出社＋リモート）",
        start_date=today - timedelta(days=180),
        end_date=today + timedelta(days=180),
        contract_amount=48000000,
        sales_owner_id=sales_u.id if sales_u else None,
        manager_id=yamada.id if yamada else None,
        custom_technologies=json.dumps(["Spring Boot", "Next.js", "ECS Fargate", "GitHub Actions"], ensure_ascii=False),
        environment="AWS (ECS Fargate, Aurora PostgreSQL, CloudFront) / Linux",
        description="全国店舗・EC倉庫の在庫引当・注文処理をマイクロサービス化する全社戦略案件。",
        internal_notes="重要顧客向けフラッグシップ請負案件。次期フェーズ追加受注の見込みあり。",
    )
    db.add(p1)
    db.flush()
    attach_skills(p1, ["Java", "TypeScript", "AWS", "Docker"])

    if sato:
        db.add(
            models.ProjectAssignment(
                project_id=p1.id,
                user_id=sato.id,
                status="active",
                allocation_percentage=60,
                role_name="バックエンドSE / サブリーダー",
                phases=json.dumps(["基本設計", "詳細設計", "製造", "テスト"], ensure_ascii=False),
                start_date=today - timedelta(days=180),
                end_date=today + timedelta(days=180),
                billing_unit_price=None,
                cost_unit_price=580000,
                work_memo="在庫引当APIの設計と結合テスト自動化を担当。",
            )
        )
    if suzuki:
        db.add(
            models.ProjectAssignment(
                project_id=p1.id,
                user_id=suzuki.id,
                status="active",
                allocation_percentage=50,
                role_name="クラウドインフラリード",
                phases=json.dumps(["要件定義", "基本設計", "構築"], ensure_ascii=False),
                start_date=today - timedelta(days=150),
                end_date=today + timedelta(days=180),
                billing_unit_price=None,
                cost_unit_price=620000,
                work_memo="マルチAZ構成およびCI/CDパイプラインの標準化を実施。",
            )
        )
    if yamada:
        db.add(
            models.ProjectAssignment(
                project_id=p1.id,
                user_id=yamada.id,
                status="active",
                allocation_percentage=30,
                role_name="プロジェクトマネージャー",
                phases=json.dumps(["要件定義", "プロジェクト管理"], ensure_ascii=False),
                start_date=today - timedelta(days=180),
                end_date=today + timedelta(days=180),
                billing_unit_price=None,
                cost_unit_price=None,
                work_memo="全体QCD管理・顧客定例ファシリテーションを担当。",
            )
        )

    # 1b. Account 1 - Project 2: 重要度 B / SES / リモート（1アカウント配下に複数案件）
    ensure_arc_pos_project(acc1)

    # 2. Account 2: 重要度 A / SES / リモート（終了間近アラート対象）
    p2 = models.Project(
        account_id=acc2.id,
        name="金融向けデータ分析基盤構築支援",
        client_name=acc2.name,
        industry="金融・保険",
        importance="A",
        status="active",
        contract_type="ses",
        work_style="remote",
        location="フルリモート（月1回品川定例）",
        start_date=today - timedelta(days=120),
        end_date=today + timedelta(days=35),
        contract_amount=None,
        sales_owner_id=sales_u.id if sales_u else None,
        manager_id=yamada.id if yamada else None,
        custom_technologies=json.dumps(["FastAPI", "BigQuery", "dbt", "Terraform"], ensure_ascii=False),
        environment="Google Cloud (BigQuery, Cloud Run) / Python 3.12",
        description="取引データのDWH集計パイプラインおよび社内BI連携APIの構築支援。",
        internal_notes="35日後に契約期間満了。延長確認または次案件の提案準備が必要。",
    )
    db.add(p2)
    db.flush()
    attach_skills(p2, ["Python", "PostgreSQL", "Docker"])

    if sato:
        db.add(
            models.ProjectAssignment(
                project_id=p2.id,
                user_id=sato.id,
                status="active",
                allocation_percentage=40,
                role_name="データ連携APIエンジニア",
                phases=json.dumps(["詳細設計", "製造", "テスト"], ensure_ascii=False),
                start_date=today - timedelta(days=120),
                end_date=today + timedelta(days=35),
                billing_unit_price=850000,
                cost_unit_price=580000,
                work_memo="BI連携用FastAPIエンドポイントの改修とパフォーマンス改善を担当（40%兼務）。",
            )
        )

    # 3. Account 3: 重要度 B / 派遣 / 客先常駐（suzuki 50%+70%=120% 過負荷アラート確認用）
    p3 = models.Project(
        account_id=acc3.id,
        name="物流システム運用・自動化支援",
        client_name=acc3.name,
        industry="製造・物流",
        importance="B",
        status="active",
        contract_type="dispatch",
        work_style="onsite",
        location="千葉県船橋市（顧客先常駐）",
        start_date=today - timedelta(days=90),
        end_date=today + timedelta(days=90),
        contract_amount=None,
        sales_owner_id=sales_u.id if sales_u else None,
        manager_id=yamada.id if yamada else None,
        custom_technologies=json.dumps(["Ansible", "Prometheus", "Grafana"], ensure_ascii=False),
        environment="Linux (RHEL) / AWS / Terraform",
        description="倉庫管理システムの夜間バッチ監視自動化およびインフラ定常運用支援。",
        internal_notes="鈴木の稼働率が合計120%になっているため、来月以降の負荷分散を調整中。",
    )
    db.add(p3)
    db.flush()
    attach_skills(p3, ["Linux", "AWS", "Python"])

    if suzuki:
        db.add(
            models.ProjectAssignment(
                project_id=p3.id,
                user_id=suzuki.id,
                status="active",
                allocation_percentage=70,
                role_name="SRE / インフラ担当",
                phases=json.dumps(["構築", "運用保守"], ensure_ascii=False),
                start_date=today - timedelta(days=90),
                end_date=today + timedelta(days=90),
                billing_unit_price=780000,
                cost_unit_price=520000,
                work_memo="Ansibleによる監視設定自動化と障害一次対応手順整備。",
            )
        )

    # 4. Account 4: 重要度 C / 自社開発 / 社内受託
    p4 = models.Project(
        account_id=acc4.id,
        name="社内ナレッジハブ Currere 機能拡張プロジェクト",
        client_name=acc4.name,
        industry="情報通信・IT",
        importance="C",
        status="active",
        contract_type="inhouse",
        work_style="inhouse",
        location="自社オフィス / リモート",
        start_date=today - timedelta(days=60),
        end_date=today + timedelta(days=120),
        contract_amount=6000000,
        sales_owner_id=None,
        manager_id=yamada.id if yamada else None,
        custom_technologies=json.dumps(["React 19", "FastMCP", "Cloud Run"], ensure_ascii=False),
        environment="Google Cloud Run / PostgreSQL 16 / Docker",
        description="社内スキル・業務経歴書・学習コンテンツの統合拡充とAI連携推進。",
        internal_notes="社内投資枠。営業・バックオフィス展開用テンプレート整備を含む。",
    )
    db.add(p4)
    db.flush()
    attach_skills(p4, ["TypeScript", "Python", "Docker"])

    if creator:
        db.add(
            models.ProjectAssignment(
                project_id=p4.id,
                user_id=creator.id,
                status="active",
                allocation_percentage=50,
                role_name="コンテンツアーキテクト / FE開発",
                phases=json.dumps(["要件定義", "基本設計", "製造"], ensure_ascii=False),
                start_date=today - timedelta(days=60),
                end_date=today + timedelta(days=120),
                billing_unit_price=None,
                cost_unit_price=500000,
                work_memo="学習コース教材とオンボーディングUIの改善を担当。",
            )
        )

    db.commit()
    print("Seeded 4 fictional accounts, 5 projects, and N:N assignments.")


if __name__ == "__main__":
    seed_database()

