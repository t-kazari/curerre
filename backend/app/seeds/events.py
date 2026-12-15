from datetime import timedelta
from sqlalchemy.orm import Session

from app import models
from app.core.time import utc_now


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
    now = utc_now()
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
