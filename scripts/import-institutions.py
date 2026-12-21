"""Build public/support/institutions.json from the 통합마스터 workbook (v3.2).

  python scripts/import-institutions.py <workbook.xlsx>

Sheets:
  기관·투자사      the 795 support institutions (투자사 rows are left to investors.json)
  기초지자체_230   every 시·군·구 with its 대표전화 and 창업지원 창구

Only office-level contacts are kept (대표·부서 전화, homepage, address). E-mail addresses and
mobile numbers are dropped: they can belong to a person rather than the office.
"""
import json
import re
import sys
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
BUILT = "2026-12-21"


def text(v):
    return re.sub(r"\s+", " ", str(v or "")).strip()


def office(s):
    """Cut e-mail addresses and mobile numbers, and the separators they leave behind."""
    s = re.sub(r"[\w.+-]+@[\w-]+(\.[\w-]+)+", "", text(s))
    s = re.sub(r"01[016789][-.\s]?\d{3,4}[-.\s]?\d{4}", "", s)
    s = re.sub(r"\(\s*\)", "", s)
    s = re.sub(r"\s*/\s*(?=/|$)", "", s)
    return re.sub(r"^\s*/\s*|\s{2,}", " ", s).strip(" /·,")


def url(v):
    v = text(v)
    if v and not v.startswith("http") and "." in v and " " not in v:
        v = "https://" + v
    return v if re.match(r"https?://[^\s]+\.[^\s]+", v) else ""


def split(v, sep=r"\s+·\s+"):
    return [p for p in re.split(sep, text(v)) if p]


def rows(ws):
    header = None
    for r in ws.iter_rows(values_only=True):
        if header is None:
            if r and r[0] == "No":
                header = [text(c) for c in r]
            continue
        if r[0] is not None:
            yield dict(zip(header, r))


def main(path):
    wb = openpyxl.load_workbook(path, read_only=True)
    inst = []
    for r in rows(wb["기관·투자사"]):
        if "투자사" in text(r["대분류"]):
            continue
        item = {"id": len(inst) + 1, "name": text(r["기관/회사명"]), "cat": text(r["대분류"]), "sub": text(r["세부분류"]),
                "forms": split(r["지원형태"]), "stages": split(r["성장단계(5구분)"]), "region": text(r["지역"]),
                "district": text(r["시군구"]), "rep": text(r["대표지원사업"]), "parent": text(r["상위 소관·전담기관"]),
                "place": text(r["시설·거점"]), "tel": office(r["전화"]), "home": url(r["홈페이지"]), "addr": text(r["주소"]),
                "programs": int(r["관련 사업 수"] or 0)}
        item = {k: office(v) if isinstance(v, str) and k not in ("home",) else v for k, v in item.items()}
        inst.append({k: v for k, v in item.items() if v not in ("", [], 0) or k == "id"})
    local = []
    for r in rows(wb["기초지자체_230"]):
        item = {"region": text(r["시·도"]), "district": text(r["시·군·구"]), "upper": text(r["상위 광역"]),
                "programs": int(r["자체 지원사업"] or 0), "tel": office(r["대표전화"]),
                "desk": office(r["창업지원 창구(담당부서·문의)"]), "home": url(r["홈페이지"]), "addr": text(r["주소"]),
                "hub": text(r["창업지원 거점"])}
        local.append({k: v for k, v in item.items() if v not in ("", 0)})
    out = ROOT / "public/support/institutions.json"
    out.write_text(json.dumps({"meta": {"built": BUILT, "source": "통합마스터 v3.2 (2026-12 전수 수집)"},
                               "institutions": inst, "local": local}, ensure_ascii=False, separators=(",", ":")),
                   encoding="utf-8")
    print(f"institutions {len(inst)} · local {len(local)} · {out.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main(sys.argv[1])
