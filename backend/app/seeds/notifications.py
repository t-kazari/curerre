from sqlalchemy.orm import Session

from app import models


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
