import csv
import io
from typing import Dict, List, Optional
from sqlalchemy.orm import Session, joinedload, selectinload

from app import models, schemas
from app.services.shared.audit import record_audit_log



def get_skill_matrix(
    db: Session,
    department: Optional[str] = None,
    job_type_id: Optional[int] = None,
) -> schemas.SkillMatrixResponse:
    # 1. 全カテゴリとスキルを取得
    categories_raw = (
        db.query(models.SkillCategory)
        .options(joinedload(models.SkillCategory.skills))
        .order_by(models.SkillCategory.sort_order.asc(), models.SkillCategory.id.asc())
        .all()
    )

    skill_headers: List[schemas.SkillMatrixSkillHeader] = []
    category_summaries: List[schemas.SkillCategorySummary] = []

    for cat in categories_raw:
        cat_skills = sorted(cat.skills, key=lambda s: s.id)
        category_summaries.append(
            schemas.SkillCategorySummary(
                id=cat.id,
                name=cat.name,
                skill_count=len(cat_skills),
            )
        )
        for s in cat_skills:
            skill_headers.append(
                schemas.SkillMatrixSkillHeader(
                    id=s.id,
                    name=s.name,
                    category_id=cat.id,
                    category_name=cat.name,
                )
            )

    # 2. 職種マスタ & 目標ベンチマークマップ
    job_types_raw = db.query(models.JobType).options(joinedload(models.JobType.benchmarks)).all()
    job_type_benchmark_map: Dict[int, Dict[int, int]] = {}
    job_type_list: List[schemas.JobTypeSimple] = []

    for jt in job_types_raw:
        job_type_list.append(schemas.JobTypeSimple(id=jt.id, name=jt.name))
        job_type_benchmark_map[jt.id] = {bm.skill_id: bm.target_level for bm in jt.benchmarks}

    # 3. 社員一覧のクエリ
    q = (
        db.query(models.User)
        .options(
            joinedload(models.User.user_skills),
            joinedload(models.User.target_job_type),
        )
    )

    # フィルター適用
    if department:
        q = q.filter(models.User.department == department)
    if job_type_id:
        q = q.filter(models.User.target_job_type_id == job_type_id)

    users = q.order_by(models.User.id.asc()).all()

    # 全部署一覧（フィルター前の全体から取得）
    all_depts_rows = db.query(models.User.department).distinct().filter(models.User.department != None).all()
    all_depts = sorted([r[0] for r in all_depts_rows if r[0]])

    # 4. マトリクス行の構築
    rows: List[schemas.SkillMatrixRow] = []

    for u in users:
        u_skill_map = {us.skill_id: us.level for us in u.user_skills}
        target_benchmarks = job_type_benchmark_map.get(u.target_job_type_id, {}) if u.target_job_type_id else {}

        cells: Dict[int, schemas.SkillMatrixCell] = {}
        total_level = 0

        for sk in skill_headers:
            lvl = u_skill_map.get(sk.id, 1)  # 未保有時はレベル1
            total_level += lvl
            tgt = target_benchmarks.get(sk.id)
            gap = (lvl - tgt) if tgt is not None else None

            cells[sk.id] = schemas.SkillMatrixCell(
                skill_id=sk.id,
                level=lvl,
                target_level=tgt,
                gap=gap,
            )

        avg_lvl = round(total_level / len(skill_headers), 2) if skill_headers else 1.0

        rows.append(
            schemas.SkillMatrixRow(
                user_id=u.id,
                user_name=u.name,
                email=u.email,
                role=u.role,
                department=u.department or "未配属",
                target_job_type_id=u.target_job_type_id,
                target_job_type_name=u.target_job_type.name if u.target_job_type else None,
                is_mentor=bool(u.is_mentor),
                avg_level=avg_lvl,
                cells=cells,
            )
        )

    return schemas.SkillMatrixResponse(
        skills=skill_headers,
        categories=category_summaries,
        rows=rows,
        departments=all_depts,
        job_types=job_type_list,
        total_users=len(rows),
    )


def get_department_skill_heatmap(db: Session) -> schemas.DepartmentHeatmapResponse:
    # 1. 全スキルヘッダー
    categories_raw = (
        db.query(models.SkillCategory)
        .options(joinedload(models.SkillCategory.skills))
        .order_by(models.SkillCategory.sort_order.asc(), models.SkillCategory.id.asc())
        .all()
    )

    skill_headers: List[schemas.SkillMatrixSkillHeader] = []
    for cat in categories_raw:
        cat_skills = sorted(cat.skills, key=lambda s: s.id)
        for s in cat_skills:
            skill_headers.append(
                schemas.SkillMatrixSkillHeader(
                    id=s.id,
                    name=s.name,
                    category_id=cat.id,
                    category_name=cat.name,
                )
            )

    # 2. 全ユーザー
    users = db.query(models.User).options(joinedload(models.User.user_skills)).all()
    departments_set = {u.department or "未配属" for u in users}
    departments = sorted(list(departments_set))

    # 部署ごとのユーザーマップ
    dept_users: Dict[str, List[models.User]] = {d: [] for d in departments}
    for u in users:
        d = u.department or "未配属"
        dept_users[d].append(u)

    # 3. 部署 × スキルの平均値算出
    cells: List[schemas.DepartmentHeatmapCell] = []
    for dept in departments:
        d_users = dept_users[dept]
        u_count = len(d_users)

        for sk in skill_headers:
            if u_count == 0:
                avg_val = 1.0
            else:
                total_sk_level = 0
                for u in d_users:
                    us = next((x for x in u.user_skills if x.skill_id == sk.id), None)
                    total_sk_level += us.level if us else 1
                avg_val = round(total_sk_level / u_count, 2)

            cells.append(
                schemas.DepartmentHeatmapCell(
                    department=dept,
                    skill_id=sk.id,
                    skill_name=sk.name,
                    category_name=sk.category_name,
                    avg_level=avg_val,
                    user_count=u_count,
                )
            )

    return schemas.DepartmentHeatmapResponse(
        departments=departments,
        skills=skill_headers,
        cells=cells,
    )


def export_skill_matrix_csv(
    db: Session,
    viewer_id: int,
    department: Optional[str] = None,
    job_type_id: Optional[int] = None,
) -> str:
    matrix_data = get_skill_matrix(db, department=department, job_type_id=job_type_id)

    output = io.StringIO()
    writer = csv.writer(output)

    header = ["社員ID", "氏名", "メールアドレス", "ロール", "部署", "希望職種", "メンター", "平均レベル"]
    for sk in matrix_data.skills:
        header.append(f"{sk.category_name} - {sk.name}")
    writer.writerow(header)

    for row in matrix_data.rows:
        line = [
            row.user_id,
            row.user_name,
            row.email,
            row.role,
            row.department,
            row.target_job_type_name or "未設定",
            "○" if row.is_mentor else "-",
            f"{row.avg_level:.2f}",
        ]
        for sk in matrix_data.skills:
            cell = row.cells.get(sk.id)
            lvl_str = str(cell.level) if cell else "1"
            if cell and cell.target_level is not None:
                lvl_str += f" (目標:{cell.target_level})"
            line.append(lvl_str)
        writer.writerow(line)

    csv_bytes = "\ufeff" + output.getvalue()
    record_audit_log(
        db,
        operator_id=viewer_id,
        action="EXPORT_SKILL_MATRIX_CSV",
        target_entity="skill_matrix",
        target_id=0,
        details=f"Exported matrix CSV for {len(matrix_data.rows)} employees (dept={department}, jt={job_type_id})",
    )
    return csv_bytes
