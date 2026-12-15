from typing import Optional
from sqlalchemy.orm import Session

from app import models


def record_audit_log(
    db: Session,
    operator_id: Optional[int],
    action: str,
    target_entity: str,
    target_id: Optional[int],
    details: Optional[str] = None,
):
    log = models.AuditLog(
        operator_id=operator_id,
        action=action,
        target_entity=target_entity,
        target_id=target_id,
        details=details,
    )
    db.add(log)
    db.commit()
