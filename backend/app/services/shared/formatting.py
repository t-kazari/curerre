from datetime import date
import json
import re
from typing import List, Optional
from fastapi import HTTPException


def parse_tags_str(tags_str: Optional[str]) -> List[str]:
    if not tags_str:
        return []
    return [t.strip() for t in tags_str.split(",") if t.strip()]


def serialize_tags_list(tags_list: Optional[List[str]]) -> str:
    if not tags_list:
        return ""
    clean_tags = []
    for t in tags_list:
        tag = t.strip().lstrip("#").strip()
        if tag and tag not in clean_tags:
            clean_tags.append(tag)
    return ",".join(clean_tags)


def calculate_age(birth_date: Optional[date], ref_date: Optional[date] = None) -> Optional[int]:
    """生年月日から基準日時点の満年齢を算出"""
    if not birth_date:
        return None
    ref = ref_date or date.today()
    age = ref.year - birth_date.year
    if (ref.month, ref.day) < (birth_date.month, birth_date.day):
        age -= 1
    return max(0, age)


def _parse_ym(ym: Optional[str]) -> Optional[tuple]:
    if not ym:
        return None
    m = re.match(r"^\s*(\d{4})[-/](\d{1,2})\s*$", ym)
    if not m:
        return None
    year, month = int(m.group(1)), int(m.group(2))
    if not (1 <= month <= 12):
        return None
    return (year, month)


def calculate_months_inclusive(
    start_ym: Optional[str],
    end_ym: Optional[str] = None,
    ref_date: Optional[date] = None,
) -> Optional[int]:
    """期間（YYYY-MM〜YYYY-MM / None=当月）の稼働月数を両端含む (diff + 1) で算出"""
    start_parsed = _parse_ym(start_ym)
    if not start_parsed:
        return None
    sy, sm = start_parsed
    if end_ym:
        end_parsed = _parse_ym(end_ym)
        if not end_parsed:
            return None
        ey, em = end_parsed
    else:
        ref = ref_date or date.today()
        ey, em = ref.year, ref.month

    months = (ey - sy) * 12 + (em - sm) + 1
    return max(0, months)


def format_duration_ja(months: Optional[int]) -> str:
    """月数を '〇年〇ヶ月' 形式へ変換"""
    if months is None:
        return ""
    if months <= 0:
        return "0ヶ月"
    years, rem = divmod(months, 12)
    if years > 0:
        return f"{years}年{rem}ヶ月"
    return f"{rem}ヶ月"


def _parse_phases(raw: Optional[str]) -> List[str]:
    if not raw:
        return []
    raw_s = raw.strip()
    if raw_s.startswith("["):
        try:
            parsed = json.loads(raw_s)
            if isinstance(parsed, list):
                return [str(x).strip() for x in parsed if str(x).strip()]
        except Exception:
            pass
    return [p.strip() for p in raw_s.split(",") if p.strip()]


def _serialize_phases(phases: List[str]) -> str:
    cleaned = [p.strip() for p in (phases or []) if p and p.strip()]
    return json.dumps(cleaned, ensure_ascii=False)


def _normalize_ym_or_raise(ym: Optional[str], field_label: str, required: bool = False) -> Optional[str]:
    if ym is None or not str(ym).strip():
        if required:
            raise HTTPException(status_code=400, detail=f"{field_label}は YYYY-MM 形式で入力してください")
        return None
    parsed = _parse_ym(str(ym))
    if not parsed:
        raise HTTPException(status_code=400, detail=f"{field_label}の形式が不正です（YYYY-MM 形式で入力してください）")
    return f"{parsed[0]:04d}-{parsed[1]:02d}"


def _parse_json_str_list(raw: Optional[str]) -> List[str]:
    if not raw:
        return []
    raw_s = raw.strip()
    if raw_s.startswith("["):
        try:
            parsed = json.loads(raw_s)
            if isinstance(parsed, list):
                return [str(x).strip() for x in parsed if str(x).strip()]
        except Exception:
            pass
    return [x.strip() for x in raw_s.split(",") if x.strip()]


def _serialize_json_str_list(items: Optional[List[str]]) -> str:
    seen = set()
    cleaned: List[str] = []
    for item in items or []:
        s = str(item).strip()
        if s and s not in seen:
            seen.add(s)
            cleaned.append(s)
    return json.dumps(cleaned, ensure_ascii=False)


def _validate_date_range(start_d: Optional[date], end_d: Optional[date], label: str):
    if start_d and end_d and end_d < start_d:
        raise HTTPException(status_code=400, detail=f"{label}の終了日は開始日以降を指定してください。")
