from datetime import date, timedelta
import json

from sqlalchemy.orm import Session

from app import models
from app.core.time import utc_now


def seed_growth_data(db: Session):
    """1on1ログ・OKR目標・スキル公認申請のサンプルデータを冪等に投入"""
    sato = db.query(models.User).filter(models.User.email == "sato@example.com").first()
    yamada = db.query(models.User).filter(models.User.email == "yamada@example.com").first()
    if not sato or not yamada:
        return

    today = date.today()
    now_dt = utc_now()

    java_skill = db.query(models.Skill).filter(models.Skill.name == "Java").first()
    ts_skill = db.query(models.Skill).filter(models.Skill.name == "TypeScript").first()
    aws_skill = db.query(models.Skill).filter(models.Skill.name == "AWS").first()
    sample_course = (
        db.query(models.Course)
        .filter(models.Course.is_published == True, models.Course.is_archived == False)
        .order_by(models.Course.id.asc())
        .first()
    )

    if db.query(models.UserGoal).count() == 0:
        goals = [
            models.UserGoal(
                user_id=sato.id,
                period_label="2026-Q4",
                title="Webバックエンド設計力とクラウド実践力の強化",
                description="次世代ECクラウド基盤案件でサブリーダーとして自律的に設計・レビューをリードできる水準を目指す。",
                category="skill",
                target_skill_id=java_skill.id if java_skill else None,
                target_course_id=sample_course.id if sample_course else None,
                key_results=json.dumps(
                    [
                        {"title": "在庫引当APIの設計レビュー完了", "current": 4, "target": 5, "unit": "件", "done": False},
                        {"title": "結合テスト自動化カバレッジ", "current": 80, "target": 80, "unit": "%", "done": True},
                        {"title": "関連学習コース修了", "current": 1, "target": 2, "unit": "コース", "done": False},
                    ],
                    ensure_ascii=False,
                ),
                progress_pct=70,
                status="in_progress",
                due_date=today + timedelta(days=45),
                created_by_id=sato.id,
            ),
            models.UserGoal(
                user_id=sato.id,
                period_label="2026-Q4",
                title="TypeScript フロントエンド連携と社内ナレッジ発信",
                description="バックエンドとフロントエンドの境界設計をスムーズにし、チームの知見を記事化する。",
                category="career",
                target_skill_id=ts_skill.id if ts_skill else None,
                target_course_id=None,
                key_results=json.dumps(
                    [
                        {"title": "Next.js/API連携画面の実装担当", "current": 2, "target": 3, "unit": "機能", "done": False},
                        {"title": "社内ナレッジ記事の公開", "current": 1, "target": 1, "unit": "本", "done": True},
                    ],
                    ensure_ascii=False,
                ),
                progress_pct=75,
                status="in_progress",
                due_date=today + timedelta(days=60),
                created_by_id=yamada.id,
            ),
        ]
        db.add_all(goals)
        db.commit()

    if db.query(models.OneOnOneLog).count() == 0:
        logs = [
            models.OneOnOneLog(
                member_id=sato.id,
                supervisor_id=yamada.id,
                meeting_date=today - timedelta(days=21),
                agenda="今期のOKR進捗確認、在庫引当APIのパフォーマンス改善課題、稼働負荷の相談",
                summary="兼務案件とのバランスは安定している。在庫引当APIの設計レビューを通じて上流工程の理解が深まった。次回までにAWS基礎の学習とスキル公認申請を進めることで合意。",
                action_items=json.dumps(
                    [
                        {"title": "Java スキル公認申請を提出する", "owner": "佐藤 健太", "due_date": (today - timedelta(days=14)).isoformat(), "done": True},
                        {"title": "兼務案件の負荷状況を週次で共有する", "owner": "山田 課長", "due_date": (today - timedelta(days=7)).isoformat(), "done": True},
                    ],
                    ensure_ascii=False,
                ),
                condition_score=4,
                next_meeting_date=today - timedelta(days=7),
                created_by_id=yamada.id,
            ),
            models.OneOnOneLog(
                member_id=sato.id,
                supervisor_id=yamada.id,
                meeting_date=today - timedelta(days=7),
                agenda="2026-Q4 目標の中間振り返り・次期サブリーダー役割に向けたスキルギャップ確認",
                summary="結合テスト自動化が完了し、チームのリリース安定性が向上。TypeScript連携スキルについて上長公認へ向けた証跡整理を進め、次回1on1で設計レビュー観点をすり合わせる。",
                action_items=json.dumps(
                    [
                        {"title": "TypeScript の実務証跡をまとめて公認申請する", "owner": "佐藤 健太", "due_date": (today + timedelta(days=7)).isoformat(), "done": False},
                        {"title": "次期案件でのサブリーダー役割範囲を整理する", "owner": "山田 課長", "due_date": (today + timedelta(days=7)).isoformat(), "done": False},
                    ],
                    ensure_ascii=False,
                ),
                condition_score=5,
                next_meeting_date=today + timedelta(days=7),
                created_by_id=yamada.id,
            ),
        ]
        db.add_all(logs)
        db.commit()

    if db.query(models.SkillEndorsementRequest).count() == 0:
        sato_assignment = (
            db.query(models.ProjectAssignment)
            .filter(models.ProjectAssignment.user_id == sato.id)
            .order_by(models.ProjectAssignment.id.asc())
            .first()
        )
        approved_skill = java_skill or aws_skill or ts_skill
        pending_skill = ts_skill if (ts_skill and ts_skill != approved_skill) else (aws_skill if aws_skill != approved_skill else None)

        if approved_skill:
            sato_us = (
                db.query(models.UserSkill)
                .filter(models.UserSkill.user_id == sato.id, models.UserSkill.skill_id == approved_skill.id)
                .first()
            )
            approved_level = max(2, sato_us.level if sato_us else 2)
            req_approved = models.SkillEndorsementRequest(
                user_id=sato.id,
                skill_id=approved_skill.id,
                requested_level=approved_level,
                evidence_note="次世代ECクラウド基盤案件にて在庫引当APIの設計・結合テスト自動化を主導し、コードレビューを通過。",
                evidence_url=None,
                assignment_id=sato_assignment.id if sato_assignment else None,
                status="approved",
                reviewer_id=yamada.id,
                review_comment="設計書の網羅性と結合テスト自動化の品質を高く評価します。サブリーダー水準として公認します。",
                reviewed_at=now_dt - timedelta(days=10),
            )
            db.add(req_approved)

            if not sato_us:
                sato_us = models.UserSkill(
                    user_id=sato.id,
                    skill_id=approved_skill.id,
                    total_point=0,
                    level=1,
                )
                db.add(sato_us)
            sato_us.endorsed_level = approved_level
            sato_us.endorsed_by_id = yamada.id
            sato_us.endorsed_at = now_dt - timedelta(days=10)
            sato_us.endorsement_note = req_approved.review_comment

        if pending_skill:
            sato_pending_us = (
                db.query(models.UserSkill)
                .filter(models.UserSkill.user_id == sato.id, models.UserSkill.skill_id == pending_skill.id)
                .first()
            )
            pending_level = max(2, sato_pending_us.level if sato_pending_us else 2)
            req_pending = models.SkillEndorsementRequest(
                user_id=sato.id,
                skill_id=pending_skill.id,
                requested_level=pending_level,
                evidence_note="EC管理画面向け型定義とAPIクライアント実装を担当。PRレビュー完了済み。",
                evidence_url=None,
                assignment_id=sato_assignment.id if sato_assignment else None,
                status="pending",
            )
            db.add(req_pending)

        db.commit()
