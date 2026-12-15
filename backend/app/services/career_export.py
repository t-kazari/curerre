"""
業務経歴書（キャリア＆ナレッジハブ -Currere-）
Excel (.xlsx / openpyxl) および PDF (.pdf / reportlab) エクスポートモジュール
"""

import io
import os
import re
from datetime import date
from typing import Dict, List, Optional, Tuple
from urllib.parse import quote
from xml.sax.saxutils import escape as xml_escape

from app import schemas


_REGISTERED_JP_FONT_NAME: Optional[str] = None


def _sanitize_ascii_token(raw: str, fallback: str) -> str:
    cleaned = re.sub(r"[^A-Za-z0-9._-]+", "", (raw or "").strip())
    cleaned = cleaned.strip(".")
    return cleaned if cleaned else fallback


def _sanitize_filename_token(raw: str, fallback: str) -> str:
    cleaned = re.sub(r'[\\/:*?"<>|\s]+', "", (raw or "").strip())
    cleaned = cleaned.strip(".")
    return cleaned if cleaned else fallback


def _format_experience_years(years: float) -> str:
    if years is None:
        return "-"
    if float(years).is_integer():
        return f"{int(years)}年"
    return f"{years:.1f}年"


def _format_ym_ja(ym: Optional[str]) -> str:
    if not ym:
        return "現在"
    return ym.replace("-", "/")


def _format_certifications_text(certifications: List[schemas.UserCertificationResponse]) -> str:
    if not certifications:
        return "特になし"
    parts = []
    for c in certifications:
        if c.acquired_date:
            parts.append(f"{c.name}（{c.acquired_date.strftime('%Y/%m')}）")
        else:
            parts.append(c.name)
    return " / ".join(parts)


def build_masked_view(sheet: schemas.CareerSheetResponse, masked: bool) -> Dict[str, str]:
    """実名 / イニシャルマスキング設定に応じて出力用テキスト群を構築"""
    p = sheet.profile
    age = p.age

    if masked:
        display_name = (p.initial or "").strip() or "非公開"
        display_kana = ""
        display_employee_code = ""
        display_birth_and_age = f"{age}歳" if age is not None else ""
        display_address = (p.address_prefecture or "").strip()
        display_education = (p.education or "").strip()  # 学歴はそのまま表示
        mode_label = "客先提出用（イニシャル）"
    else:
        display_name = (p.full_name or sheet.user_name or "").strip()
        display_kana = (p.full_name_kana or "").strip()
        display_employee_code = (p.employee_code or "").strip()
        if p.birth_date:
            b_str = p.birth_date.strftime("%Y/%m/%d")
            display_birth_and_age = f"{b_str}（{age}歳）" if age is not None else b_str
        elif age is not None:
            display_birth_and_age = f"{age}歳"
        else:
            display_birth_and_age = ""
        display_address = f"{(p.address_prefecture or '').strip()}{(p.address_detail or '').strip()}"
        display_education = (p.education or "").strip()
        mode_label = "社内用（実名）"

    return {
        "company_name": (p.company_name or "").strip(),
        "display_name": display_name,
        "display_kana": display_kana,
        "display_employee_code": display_employee_code,
        "gender": (p.gender or "").strip(),
        "display_birth_and_age": display_birth_and_age,
        "display_address": display_address,
        "nearest_station": (p.nearest_station or "").strip(),
        "display_education": display_education,
        "career_start_ym": _format_ym_ja(p.career_start_ym) if p.career_start_ym else "",
        "total_experience_label": (p.total_experience_label or "").strip(),
        "self_pr": (p.self_pr or "").strip(),
        "certifications_text": _format_certifications_text(sheet.certifications),
        "mode_label": mode_label,
    }


def build_content_disposition(sheet: schemas.CareerSheetResponse, masked: bool, ext: str) -> str:
    """RFC 5987 準拠の Content-Disposition ヘッダーを生成（マスク時は実名を一切含めない）"""
    today_str = date.today().strftime("%Y%m%d")
    if masked:
        raw_initial = (sheet.profile.initial or "").strip()
        token_utf8 = _sanitize_ascii_token(raw_initial, f"U{sheet.user_id}")
        token_ascii = token_utf8
    else:
        raw_name = (sheet.profile.full_name or sheet.user_name or "").strip()
        token_utf8 = _sanitize_filename_token(raw_name, f"U{sheet.user_id}")
        token_ascii = _sanitize_ascii_token(sheet.profile.initial or "", f"U{sheet.user_id}")

    utf8_filename = f"業務経歴書_{token_utf8}_{today_str}.{ext}"
    ascii_filename = f"career_sheet_{token_ascii}_{today_str}.{ext}"
    return f"attachment; filename=\"{ascii_filename}\"; filename*=UTF-8''{quote(utf8_filename)}"


def _estimate_row_height(texts: List[str], col_widths: List[float], min_height: float = 20.0, line_height: float = 15.0) -> float:
    max_lines = 1
    for txt, width in zip(texts, col_widths):
        if not txt:
            continue
        # 日本語全角文字は幅2文字分相当として概算
        chars_per_line = max(8, int(width * 0.55))
        lines = 0
        for raw_line in str(txt).splitlines() or [""]:
            if not raw_line:
                lines += 1
            else:
                lines += max(1, (len(raw_line) + chars_per_line - 1) // chars_per_line)
        max_lines = max(max_lines, lines)
    return max(min_height, max_lines * line_height + 8.0)


def build_career_sheet_xlsx(sheet: schemas.CareerSheetResponse, masked: bool = True) -> bytes:
    """2シート構成（アピール・スキルセット / 業務経歴書）の Excel (.xlsx) バイナリを生成"""
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Border, Font, PatternFill, Side

    view = build_masked_view(sheet, masked=masked)
    today_ja = date.today().strftime("%Y/%m/%d")
    visible_skills = [s for s in sheet.career_skills if s.is_visible]

    wb = Workbook()

    # 共通スタイル
    font_family = "Meiryo UI"
    font_title = Font(name=font_family, size=14, bold=True, color="FFFFFF")
    font_subtitle = Font(name=font_family, size=9, color="E0E7FF")
    font_section = Font(name=font_family, size=11, bold=True, color="1E3A8A")
    font_th = Font(name=font_family, size=9, bold=True, color="FFFFFF")
    font_label = Font(name=font_family, size=9, bold=True, color="1E293B")
    font_body = Font(name=font_family, size=9, color="0F172A")

    fill_navy = PatternFill(start_color="1E3A8A", end_color="1E3A8A", fill_type="solid")
    fill_th = PatternFill(start_color="334155", end_color="334155", fill_type="solid")
    fill_label = PatternFill(start_color="EEF2FF", end_color="EEF2FF", fill_type="solid")
    fill_stripe = PatternFill(start_color="F8FAFC", end_color="F8FAFC", fill_type="solid")
    fill_section = PatternFill(start_color="E0E7FF", end_color="E0E7FF", fill_type="solid")

    thin_side = Side(border_style="thin", color="CBD5E1")
    border_thin = Border(left=thin_side, right=thin_side, top=thin_side, bottom=thin_side)

    align_left = Alignment(horizontal="left", vertical="top", wrap_text=True)
    align_left_mid = Alignment(horizontal="left", vertical="center", wrap_text=True)
    align_center = Alignment(horizontal="center", vertical="center", wrap_text=True)
    align_right = Alignment(horizontal="right", vertical="center", wrap_text=True)

    # ==========================================================
    # シート1: アピール・スキルセット
    # ==========================================================
    ws1 = wb.active
    ws1.title = "アピール・スキルセット"
    ws1.views.sheetView[0].showGridLines = True

    s1_widths = [6, 20, 26, 12, 12, 34]
    for idx, w in enumerate(s1_widths, start=1):
        col_letter = chr(ord("A") + idx - 1)
        ws1.column_dimensions[col_letter].width = w

    # タイトル帯
    ws1.merge_cells("A1:F1")
    ws1["A1"] = "業務経歴書（自己アピール・スキルセット）"
    ws1["A1"].font = font_title
    ws1["A1"].fill = fill_navy
    ws1["A1"].alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws1.row_dimensions[1].height = 28

    ws1.merge_cells("A2:F2")
    ws1["A2"] = f"キャリア＆ナレッジハブ -Currere-  |  出力日: {today_ja}  |  {view['mode_label']}"
    ws1["A2"].font = font_subtitle
    ws1["A2"].fill = fill_navy
    ws1["A2"].alignment = Alignment(horizontal="right", vertical="center")
    ws1.row_dimensions[2].height = 18

    # メタ情報
    ws1["A4"] = "氏名" if not masked else "イニシャル"
    ws1["A4"].font = font_label
    ws1["A4"].fill = fill_label
    ws1["A4"].alignment = align_center
    ws1.merge_cells("A4:B4")

    ws1.merge_cells("C4:D4")
    ws1["C4"] = view["display_name"]
    ws1["C4"].font = Font(name=font_family, size=10, bold=True, color="0F172A")
    ws1["C4"].alignment = align_left_mid

    ws1["E4"] = "総経験年数"
    ws1["E4"].font = font_label
    ws1["E4"].fill = fill_label
    ws1["E4"].alignment = align_center

    ws1["F4"] = view["total_experience_label"] or "-"
    ws1["F4"].font = font_body
    ws1["F4"].alignment = align_left_mid
    ws1.row_dimensions[4].height = 22
    for col in range(1, 7):
        ws1.cell(row=4, column=col).border = border_thin

    # 自己アピール
    ws1.merge_cells("A6:F6")
    ws1["A6"] = "■ 自己アピール"
    ws1["A6"].font = font_section
    ws1["A6"].fill = fill_section
    ws1["A6"].alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws1.row_dimensions[6].height = 22

    ws1.merge_cells("A7:F7")
    pr_text = view["self_pr"] or "（未記入）"
    ws1["A7"] = pr_text
    ws1["A7"].font = font_body
    ws1["A7"].alignment = align_left
    ws1.row_dimensions[7].height = _estimate_row_height([pr_text], [sum(s1_widths)], min_height=72.0, line_height=15.0)
    for col in range(1, 7):
        ws1.cell(row=6, column=col).border = border_thin
        ws1.cell(row=7, column=col).border = border_thin

    # スキルセット一覧
    ws1.merge_cells("A9:F9")
    ws1["A9"] = "■ スキルセット一覧"
    ws1["A9"].font = font_section
    ws1["A9"].fill = fill_section
    ws1["A9"].alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws1.row_dimensions[9].height = 22
    for col in range(1, 7):
        ws1.cell(row=9, column=col).border = border_thin

    skill_headers = ["No.", "カテゴリ", "スキル名", "経験年数", "評価Lv", "補足・備考"]
    for idx, h in enumerate(skill_headers, start=1):
        cell = ws1.cell(row=10, column=idx, value=h)
        cell.font = font_th
        cell.fill = fill_th
        cell.alignment = align_center
        cell.border = border_thin
    ws1.row_dimensions[10].height = 22

    row_cursor = 11
    if visible_skills:
        for idx, sk in enumerate(visible_skills, start=1):
            lv_str = f"Lv.{sk.currere_level}" if sk.currere_level else "-"
            vals = [
                idx,
                sk.category_name or "その他",
                sk.skill_name,
                _format_experience_years(sk.experience_years),
                lv_str,
                sk.note or "",
            ]
            for c_idx, val in enumerate(vals, start=1):
                cell = ws1.cell(row=row_cursor, column=c_idx, value=val)
                cell.font = font_body
                cell.border = border_thin
                if idx % 2 == 0:
                    cell.fill = fill_stripe
                if c_idx in (1, 5):
                    cell.alignment = align_center
                elif c_idx == 4:
                    cell.alignment = align_right
                else:
                    cell.alignment = align_left_mid
            ws1.row_dimensions[row_cursor].height = _estimate_row_height(
                [str(v) for v in vals], s1_widths, min_height=20.0
            )
            row_cursor += 1
    else:
        ws1.merge_cells(f"A{row_cursor}:F{row_cursor}")
        ws1.cell(row=row_cursor, column=1, value="（スキル未登録）").font = font_body
        ws1.cell(row=row_cursor, column=1).alignment = align_center
        for col in range(1, 7):
            ws1.cell(row=row_cursor, column=col).border = border_thin
        ws1.row_dimensions[row_cursor].height = 22

    ws1.page_setup.orientation = ws1.ORIENTATION_PORTRAIT
    ws1.page_setup.paperSize = ws1.PAPERSIZE_A4
    ws1.sheet_properties.pageSetUpPr.fitToPage = True
    ws1.page_setup.fitToWidth = 1
    ws1.page_setup.fitToHeight = 0

    # ==========================================================
    # シート2: 業務経歴書
    # ==========================================================
    ws2 = wb.create_sheet(title="業務経歴書")
    ws2.views.sheetView[0].showGridLines = True

    s2_widths = [5, 16, 15, 42, 22, 22, 20]
    for idx, w in enumerate(s2_widths, start=1):
        col_letter = chr(ord("A") + idx - 1)
        ws2.column_dimensions[col_letter].width = w

    ws2.merge_cells("A1:G1")
    ws2["A1"] = "業 務 経 歴 書"
    ws2["A1"].font = font_title
    ws2["A1"].fill = fill_navy
    ws2["A1"].alignment = Alignment(horizontal="center", vertical="center")
    ws2.row_dimensions[1].height = 28

    ws2.merge_cells("A2:G2")
    ws2["A2"] = f"出力日: {today_ja}  |  {view['mode_label']}"
    ws2["A2"].font = font_subtitle
    ws2["A2"].fill = fill_navy
    ws2["A2"].alignment = Alignment(horizontal="right", vertical="center")
    ws2.row_dimensions[2].height = 18

    # 基本情報テーブル（行4〜9）
    basic_rows = [
        ("会社名", view["company_name"] or "-", "社員NO", view["display_employee_code"] or "-"),
        ("氏名" if not masked else "イニシャル", view["display_name"], "フリガナ", view["display_kana"] or "-"),
        ("性別", view["gender"] or "-", "生年月日 / 年齢" if not masked else "年齢", view["display_birth_and_age"] or "-"),
        ("現住所" if not masked else "現住所（都道府県）", view["display_address"] or "-", "最寄り駅", view["nearest_station"] or "-"),
        ("最終学歴", view["display_education"] or "-", "業務開始 / 総経験", f"{view['career_start_ym']}（{view['total_experience_label']}）" if view["career_start_ym"] else (view["total_experience_label"] or "-")),
    ]

    r = 4
    for l1, v1, l2, v2 in basic_rows:
        ws2.merge_cells(start_row=r, start_column=1, end_row=r, end_column=2)
        ws2.merge_cells(start_row=r, start_column=3, end_row=r, end_column=4)
        ws2.merge_cells(start_row=r, start_column=6, end_row=r, end_column=7)

        ws2.cell(row=r, column=1, value=l1).font = font_label
        ws2.cell(row=r, column=1).fill = fill_label
        ws2.cell(row=r, column=1).alignment = align_center

        ws2.cell(row=r, column=3, value=v1).font = font_body
        ws2.cell(row=r, column=3).alignment = align_left_mid

        ws2.cell(row=r, column=5, value=l2).font = font_label
        ws2.cell(row=r, column=5).fill = fill_label
        ws2.cell(row=r, column=5).alignment = align_center

        ws2.cell(row=r, column=6, value=v2).font = font_body
        ws2.cell(row=r, column=6).alignment = align_left_mid

        for col in range(1, 8):
            ws2.cell(row=r, column=col).border = border_thin
        ws2.row_dimensions[r].height = 22
        r += 1

    # 取得資格行
    ws2.merge_cells(start_row=r, start_column=1, end_row=r, end_column=2)
    ws2.merge_cells(start_row=r, start_column=3, end_row=r, end_column=7)
    ws2.cell(row=r, column=1, value="保有資格").font = font_label
    ws2.cell(row=r, column=1).fill = fill_label
    ws2.cell(row=r, column=1).alignment = align_center
    ws2.cell(row=r, column=3, value=view["certifications_text"]).font = font_body
    ws2.cell(row=r, column=3).alignment = align_left_mid
    for col in range(1, 8):
        ws2.cell(row=r, column=col).border = border_thin
    ws2.row_dimensions[r].height = _estimate_row_height([view["certifications_text"]], [sum(s2_widths[2:])], min_height=24.0)

    # 業務経歴明細テーブル
    r += 2
    ws2.merge_cells(start_row=r, start_column=1, end_row=r, end_column=7)
    ws2.cell(row=r, column=1, value="■ 業務経歴明細").font = font_section
    ws2.cell(row=r, column=1).fill = fill_section
    ws2.cell(row=r, column=1).alignment = Alignment(horizontal="left", vertical="center", indent=1)
    for col in range(1, 8):
        ws2.cell(row=r, column=col).border = border_thin
    ws2.row_dimensions[r].height = 22

    r += 1
    header_row_idx = r
    proj_headers = [
        "No.",
        "期間 / 稼働",
        "業種・領域",
        "案件名・業務内容",
        "環境・プラットフォーム・DB",
        "言語・ツール・技術",
        "役割・担当工程",
    ]
    for idx, h in enumerate(proj_headers, start=1):
        cell = ws2.cell(row=r, column=idx, value=h)
        cell.font = font_th
        cell.fill = fill_th
        cell.alignment = align_center
        cell.border = border_thin
    ws2.row_dimensions[r].height = 24

    r += 1
    if sheet.projects:
        for idx, proj in enumerate(sheet.projects, start=1):
            period_str = f"{_format_ym_ja(proj.start_ym)} 〜 {_format_ym_ja(proj.end_ym)}"
            if proj.duration_label:
                period_str += f"\n（{proj.duration_label}）"

            summary_parts = []
            if proj.project_title:
                summary_parts.append(f"【{proj.project_title}】")
            if proj.project_summary:
                summary_parts.append(proj.project_summary)
            summary_str = "\n".join(summary_parts)

            role_parts = []
            if proj.role_name:
                role_parts.append(f"役割: {proj.role_name}")
            if proj.team_size:
                role_parts.append(f"規模: {proj.team_size}")
            if proj.phases:
                role_parts.append("工程: " + " / ".join(proj.phases))
            role_str = "\n".join(role_parts)

            row_vals = [
                idx,
                period_str,
                proj.industry or "",
                summary_str,
                proj.environment or "",
                proj.languages_tools or "",
                role_str,
            ]
            for c_idx, val in enumerate(row_vals, start=1):
                cell = ws2.cell(row=r, column=c_idx, value=val)
                cell.font = font_body
                cell.border = border_thin
                if idx % 2 == 0:
                    cell.fill = fill_stripe
                cell.alignment = align_center if c_idx == 1 else align_left

            ws2.row_dimensions[r].height = _estimate_row_height(
                [str(v) for v in row_vals], s2_widths, min_height=42.0, line_height=14.5
            )
            r += 1
    else:
        ws2.merge_cells(start_row=r, start_column=1, end_row=r, end_column=7)
        ws2.cell(row=r, column=1, value="（業務経歴未登録）").font = font_body
        ws2.cell(row=r, column=1).alignment = align_center
        for col in range(1, 8):
            ws2.cell(row=r, column=col).border = border_thin
        ws2.row_dimensions[r].height = 24

    ws2.print_title_rows = f"{header_row_idx}:{header_row_idx}"
    ws2.page_setup.orientation = ws2.ORIENTATION_LANDSCAPE
    ws2.page_setup.paperSize = ws2.PAPERSIZE_A4
    ws2.sheet_properties.pageSetUpPr.fitToPage = True
    ws2.page_setup.fitToWidth = 1
    ws2.page_setup.fitToHeight = 0

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def _register_japanese_font() -> str:
    """
    日本語フォントを安全フォールバック順で登録してフォント名を返す:
    1. Linux (Cloud Run / Debian fonts-ipafont-gothic)
    2. Windows (Meiryo / Yu Gothic / MS Gothic)
    3. ReportLab 標準 CID フォント (HeiseiKakuGo-W5)
    """
    global _REGISTERED_JP_FONT_NAME
    if _REGISTERED_JP_FONT_NAME:
        return _REGISTERED_JP_FONT_NAME

    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.cidfonts import UnicodeCIDFont
    from reportlab.pdfbase.ttfonts import TTFont

    linux_candidates = [
        "/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf",
        "/usr/share/fonts/truetype/ipafont-gothic/ipag.ttf",
        "/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf",
        "/usr/share/fonts/truetype/ipafont-gothic/ipagp.ttf",
    ]
    for path in linux_candidates:
        if os.path.isfile(path):
            try:
                pdfmetrics.registerFont(TTFont("CurrereJP", path))
                _REGISTERED_JP_FONT_NAME = "CurrereJP"
                return _REGISTERED_JP_FONT_NAME
            except Exception:
                continue

    windows_candidates = [
        r"C:\Windows\Fonts\meiryo.ttc",
        r"C:\Windows\Fonts\YuGothM.ttc",
        r"C:\Windows\Fonts\msgothic.ttc",
    ]
    for path in windows_candidates:
        if os.path.isfile(path):
            try:
                pdfmetrics.registerFont(TTFont("CurrereJP", path, subfontIndex=0))
                _REGISTERED_JP_FONT_NAME = "CurrereJP"
                return _REGISTERED_JP_FONT_NAME
            except Exception:
                continue

    pdfmetrics.registerFont(UnicodeCIDFont("HeiseiKakuGo-W5"))
    _REGISTERED_JP_FONT_NAME = "HeiseiKakuGo-W5"
    return _REGISTERED_JP_FONT_NAME


def _p_text(text: str) -> str:
    return xml_escape(str(text or "")).replace("\n", "<br/>")


def build_career_sheet_pdf(sheet: schemas.CareerSheetResponse, masked: bool = True) -> bytes:
    """A4 2ページ相当構成（1ページ目: アピール＆スキルセット / 2ページ目以降: 基本情報・資格・業務経歴明細）の PDF を生成"""
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4, landscape
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.lib.units import mm
    from reportlab.platypus import PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

    font_name = _register_japanese_font()
    view = build_masked_view(sheet, masked=masked)
    today_ja = date.today().strftime("%Y/%m/%d")
    visible_skills = [s for s in sheet.career_skills if s.is_visible]

    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=landscape(A4),
        leftMargin=12 * mm,
        rightMargin=12 * mm,
        topMargin=12 * mm,
        bottomMargin=12 * mm,
        title="業務経歴書 - キャリア＆ナレッジハブ Currere",
    )

    navy = colors.HexColor("#1E3A8A")
    slate_header = colors.HexColor("#334155")
    indigo_soft = colors.HexColor("#EEF2FF")
    section_bg = colors.HexColor("#E0E7FF")
    stripe_bg = colors.HexColor("#F8FAFC")
    border_color = colors.HexColor("#CBD5E1")
    text_dark = colors.HexColor("#0F172A")

    style_title = ParagraphStyle(
        "CurrereTitle",
        fontName=font_name,
        fontSize=13,
        leading=17,
        textColor=colors.white,
        wordWrap="CJK",
    )
    style_meta = ParagraphStyle(
        "CurrereMeta",
        fontName=font_name,
        fontSize=8,
        leading=11,
        textColor=colors.HexColor("#E0E7FF"),
        alignment=2,  # right
        wordWrap="CJK",
    )
    style_section = ParagraphStyle(
        "CurrereSection",
        fontName=font_name,
        fontSize=10,
        leading=14,
        textColor=navy,
        wordWrap="CJK",
    )
    style_th = ParagraphStyle(
        "CurrereTH",
        fontName=font_name,
        fontSize=8,
        leading=11,
        textColor=colors.white,
        alignment=1,
        wordWrap="CJK",
    )
    style_label = ParagraphStyle(
        "CurrereLabel",
        fontName=font_name,
        fontSize=8,
        leading=11,
        textColor=text_dark,
        alignment=1,
        wordWrap="CJK",
    )
    style_body = ParagraphStyle(
        "CurrereBody",
        fontName=font_name,
        fontSize=8,
        leading=11.5,
        textColor=text_dark,
        wordWrap="CJK",
    )
    style_body_center = ParagraphStyle(
        "CurrereBodyCenter",
        parent=style_body,
        alignment=1,
    )

    usable_w = landscape(A4)[0] - 24 * mm  # 273mm
    story = []

    # ==========================================================
    # ページ1: 自己アピール・スキルセット
    # ==========================================================
    banner1 = Table(
        [[
            Paragraph(_p_text("業務経歴書（自己アピール・スキルセット）"), style_title),
            Paragraph(_p_text(f"キャリア＆ナレッジハブ -Currere-  |  出力日: {today_ja}  |  {view['mode_label']}"), style_meta),
        ]],
        colWidths=[usable_w * 0.55, usable_w * 0.45],
    )
    banner1.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), navy),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ("RIGHTPADDING", (0, 0), (-1, -1), 8),
        ("TOPPADDING", (0, 0), (-1, -1), 7),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
    ]))
    story.append(banner1)
    story.append(Spacer(1, 4 * mm))

    name_label = "氏名" if not masked else "イニシャル"
    summary_bar = Table(
        [[
            Paragraph(_p_text(name_label), style_label),
            Paragraph(_p_text(view["display_name"]), style_body),
            Paragraph(_p_text("総経験年数"), style_label),
            Paragraph(_p_text(view["total_experience_label"] or "-"), style_body),
            Paragraph(_p_text("保有資格数"), style_label),
            Paragraph(_p_text(f"{len(sheet.certifications)}件"), style_body_center),
        ]],
        colWidths=[28 * mm, 75 * mm, 28 * mm, 65 * mm, 28 * mm, usable_w - 224 * mm],
    )
    summary_bar.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, 0), indigo_soft),
        ("BACKGROUND", (2, 0), (2, 0), indigo_soft),
        ("BACKGROUND", (4, 0), (4, 0), indigo_soft),
        ("GRID", (0, 0), (-1, -1), 0.5, border_color),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 5),
        ("RIGHTPADDING", (0, 0), (-1, -1), 5),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]))
    story.append(summary_bar)
    story.append(Spacer(1, 4 * mm))

    # 自己アピール
    pr_table = Table(
        [
            [Paragraph(_p_text("■ 自己アピール"), style_section)],
            [Paragraph(_p_text(view["self_pr"] or "（未記入）"), style_body)],
        ],
        colWidths=[usable_w],
    )
    pr_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, 0), section_bg),
        ("GRID", (0, 0), (-1, -1), 0.5, border_color),
        ("LEFTPADDING", (0, 0), (-1, -1), 7),
        ("RIGHTPADDING", (0, 0), (-1, -1), 7),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
    ]))
    story.append(pr_table)
    story.append(Spacer(1, 4 * mm))

    # スキルセット一覧
    sk_sec = Table([[Paragraph(_p_text("■ スキルセット一覧"), style_section)]], colWidths=[usable_w])
    sk_sec.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), section_bg),
        ("BOX", (0, 0), (-1, -1), 0.5, border_color),
        ("LEFTPADDING", (0, 0), (-1, -1), 7),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]))
    story.append(sk_sec)

    skill_rows = [[
        Paragraph(_p_text("No."), style_th),
        Paragraph(_p_text("カテゴリ"), style_th),
        Paragraph(_p_text("スキル名"), style_th),
        Paragraph(_p_text("経験年数"), style_th),
        Paragraph(_p_text("評価Lv"), style_th),
        Paragraph(_p_text("補足・備考"), style_th),
    ]]
    if visible_skills:
        for idx, sk in enumerate(visible_skills, start=1):
            skill_rows.append([
                Paragraph(str(idx), style_body_center),
                Paragraph(_p_text(sk.category_name or "その他"), style_body),
                Paragraph(_p_text(sk.skill_name), style_body),
                Paragraph(_p_text(_format_experience_years(sk.experience_years)), style_body_center),
                Paragraph(_p_text(f"Lv.{sk.currere_level}" if sk.currere_level else "-"), style_body_center),
                Paragraph(_p_text(sk.note or ""), style_body),
            ])
    else:
        skill_rows.append([Paragraph(_p_text("（スキル未登録）"), style_body_center), "", "", "", "", ""])

    sk_table = Table(
        skill_rows,
        colWidths=[12 * mm, 45 * mm, 55 * mm, 24 * mm, 22 * mm, usable_w - 158 * mm],
        repeatRows=1,
    )
    sk_style = [
        ("BACKGROUND", (0, 0), (-1, 0), slate_header),
        ("GRID", (0, 0), (-1, -1), 0.5, border_color),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 4),
        ("RIGHTPADDING", (0, 0), (-1, -1), 4),
        ("TOPPADDING", (0, 0), (-1, -1), 3.5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 3.5),
    ]
    if not visible_skills:
        sk_style.append(("SPAN", (0, 1), (-1, 1)))
    else:
        for row_i in range(2, len(skill_rows), 2):
            sk_style.append(("BACKGROUND", (0, row_i), (-1, row_i), stripe_bg))
    sk_table.setStyle(TableStyle(sk_style))
    story.append(sk_table)

    # ==========================================================
    # ページ2以降: 基本情報・取得資格・業務経歴明細
    # ==========================================================
    story.append(PageBreak())

    banner2 = Table(
        [[
            Paragraph(_p_text("業 務 経 歴 書"), style_title),
            Paragraph(_p_text(f"出力日: {today_ja}  |  {view['mode_label']}"), style_meta),
        ]],
        colWidths=[usable_w * 0.55, usable_w * 0.45],
    )
    banner2.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), navy),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ("RIGHTPADDING", (0, 0), (-1, -1), 8),
        ("TOPPADDING", (0, 0), (-1, -1), 7),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
    ]))
    story.append(banner2)
    story.append(Spacer(1, 3 * mm))

    basic_data = [
        [
            Paragraph(_p_text("会社名"), style_label),
            Paragraph(_p_text(view["company_name"] or "-"), style_body),
            Paragraph(_p_text("社員NO"), style_label),
            Paragraph(_p_text(view["display_employee_code"] or "-"), style_body),
        ],
        [
            Paragraph(_p_text(name_label), style_label),
            Paragraph(_p_text(view["display_name"]), style_body),
            Paragraph(_p_text("フリガナ"), style_label),
            Paragraph(_p_text(view["display_kana"] or "-"), style_body),
        ],
        [
            Paragraph(_p_text("性別"), style_label),
            Paragraph(_p_text(view["gender"] or "-"), style_body),
            Paragraph(_p_text("生年月日 / 年齢" if not masked else "年齢"), style_label),
            Paragraph(_p_text(view["display_birth_and_age"] or "-"), style_body),
        ],
        [
            Paragraph(_p_text("現住所" if not masked else "現住所（都道府県）"), style_label),
            Paragraph(_p_text(view["display_address"] or "-"), style_body),
            Paragraph(_p_text("最寄り駅"), style_label),
            Paragraph(_p_text(view["nearest_station"] or "-"), style_body),
        ],
        [
            Paragraph(_p_text("最終学歴"), style_label),
            Paragraph(_p_text(view["display_education"] or "-"), style_body),
            Paragraph(_p_text("業務開始 / 総経験"), style_label),
            Paragraph(
                _p_text(
                    f"{view['career_start_ym']}（{view['total_experience_label']}）"
                    if view["career_start_ym"]
                    else (view["total_experience_label"] or "-")
                ),
                style_body,
            ),
        ],
        [
            Paragraph(_p_text("保有資格"), style_label),
            Paragraph(_p_text(view["certifications_text"]), style_body),
            "",
            "",
        ],
    ]
    basic_table = Table(
        basic_data,
        colWidths=[34 * mm, usable_w * 0.5 - 34 * mm, 34 * mm, usable_w * 0.5 - 34 * mm],
    )
    basic_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, -1), indigo_soft),
        ("BACKGROUND", (2, 0), (2, 4), indigo_soft),
        ("SPAN", (1, 5), (3, 5)),
        ("GRID", (0, 0), (-1, -1), 0.5, border_color),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 5),
        ("RIGHTPADDING", (0, 0), (-1, -1), 5),
        ("TOPPADDING", (0, 0), (-1, -1), 3.5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 3.5),
    ]))
    story.append(basic_table)
    story.append(Spacer(1, 4 * mm))

    proj_sec = Table([[Paragraph(_p_text("■ 業務経歴明細"), style_section)]], colWidths=[usable_w])
    proj_sec.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), section_bg),
        ("BOX", (0, 0), (-1, -1), 0.5, border_color),
        ("LEFTPADDING", (0, 0), (-1, -1), 7),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]))
    story.append(proj_sec)

    proj_rows = [[
        Paragraph(_p_text("No."), style_th),
        Paragraph(_p_text("期間 / 稼働"), style_th),
        Paragraph(_p_text("業種・領域"), style_th),
        Paragraph(_p_text("案件名・業務内容"), style_th),
        Paragraph(_p_text("環境・OS・DB"), style_th),
        Paragraph(_p_text("言語・ツール"), style_th),
        Paragraph(_p_text("役割・担当工程"), style_th),
    ]]

    if sheet.projects:
        for idx, proj in enumerate(sheet.projects, start=1):
            period_str = f"{_format_ym_ja(proj.start_ym)} 〜 {_format_ym_ja(proj.end_ym)}"
            if proj.duration_label:
                period_str += f"\n（{proj.duration_label}）"

            summary_parts = []
            if proj.project_title:
                summary_parts.append(f"【{proj.project_title}】")
            if proj.project_summary:
                summary_parts.append(proj.project_summary)

            role_parts = []
            if proj.role_name:
                role_parts.append(f"役割: {proj.role_name}")
            if proj.team_size:
                role_parts.append(f"規模: {proj.team_size}")
            if proj.phases:
                role_parts.append("工程: " + " / ".join(proj.phases))

            proj_rows.append([
                Paragraph(str(idx), style_body_center),
                Paragraph(_p_text(period_str), style_body),
                Paragraph(_p_text(proj.industry or ""), style_body),
                Paragraph(_p_text("\n".join(summary_parts)), style_body),
                Paragraph(_p_text(proj.environment or ""), style_body),
                Paragraph(_p_text(proj.languages_tools or ""), style_body),
                Paragraph(_p_text("\n".join(role_parts)), style_body),
            ])
    else:
        proj_rows.append([Paragraph(_p_text("（業務経歴未登録）"), style_body_center), "", "", "", "", "", ""])

    proj_col_widths = [10 * mm, 29 * mm, 24 * mm, 88 * mm, 41 * mm, 41 * mm, usable_w - 233 * mm]
    proj_table = Table(proj_rows, colWidths=proj_col_widths, repeatRows=1, splitByRow=1)
    proj_style = [
        ("BACKGROUND", (0, 0), (-1, 0), slate_header),
        ("GRID", (0, 0), (-1, -1), 0.5, border_color),
        ("VALIGN", (0, 0), (-1, 0), "MIDDLE"),
        ("VALIGN", (0, 1), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 4),
        ("RIGHTPADDING", (0, 0), (-1, -1), 4),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]
    if not sheet.projects:
        proj_style.append(("SPAN", (0, 1), (-1, 1)))
    else:
        for row_i in range(2, len(proj_rows), 2):
            proj_style.append(("BACKGROUND", (0, row_i), (-1, row_i), stripe_bg))
    proj_table.setStyle(TableStyle(proj_style))
    story.append(proj_table)

    doc.build(story)
    return buf.getvalue()
