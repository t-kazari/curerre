from datetime import date, timedelta
from sqlalchemy.orm import Session

from app import models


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
