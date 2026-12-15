from fastapi import FastAPI

from . import (
    admin,
    analytics,
    auth,
    bookmarks,
    career,
    cms,
    events,
    growth,
    knowledge,
    lms,
    master,
    matrix,
    mcp,
    notifications,
    onboarding,
    projects,
    skill_cms,
    skills,
    uploads,
    users,
)


def register_routers(app: FastAPI) -> None:
    """全ドメインルーターを静的パス優先順を保って FastAPI アプリへ登録する。"""
    app.include_router(uploads.router)
    app.include_router(auth.router)
    app.include_router(onboarding.router)
    app.include_router(notifications.router)
    app.include_router(bookmarks.router)
    app.include_router(users.router)
    app.include_router(analytics.router)
    app.include_router(skills.router)
    app.include_router(lms.router)
    app.include_router(cms.router)
    app.include_router(knowledge.router)
    app.include_router(skill_cms.router)
    app.include_router(matrix.router)
    app.include_router(events.router)
    app.include_router(career.router)
    app.include_router(mcp.router)
    app.include_router(projects.router)
    app.include_router(admin.router)
    app.include_router(master.router)
    app.include_router(growth.router)
