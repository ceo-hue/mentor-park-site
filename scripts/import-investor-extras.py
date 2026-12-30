"""Build public/support/investor-extras.json and public/support/glossary.json from the
통합마스터 workbook (정부지원사업-기관-투자사-통합마스터.xlsx, v3.2).

  python scripts/import-investor-extras.py <workbook.xlsx>

Reads three sheets:
  투자사_IR직통        IR 직통 접수 URL · 요약 · 특징 태그 · 자체 서비스 (공식 페이지에서 직접 확인한 곳만)
  투자사_무료서비스·툴  창업자가 바로 쓰는 투자사 무료 서비스와 글로벌 VC 공개 툴
  스타트업_용어사전     초보 창업자용 용어 113개

Like import-investors.py, phone numbers and e-mail addresses are never written out:
they are cut from the IR summaries (the IR page itself is linked instead).
"""
import json
import re
import sys
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
BUILT = "2026-12-21"
CATS = [("invest", "투자·밸류에이션"), ("growth", "사업·성장·지표"), ("gov", "정부지원·협약·정산"), ("legal", "법인·지식재산·계약")]


def key(name):
    """Same company key as import-investors.py, so the site can match firms by name."""
    name = re.sub(r"\(주\)|㈜|주식회사|\(유\)|유한회사|유한책임회사|\(재\)|재단법인|\(사\)|사단법인", "", name)
    return re.sub(r"[\s·.,()\-]", "", name).lower()


def text(v):
    return re.sub(r"\s+", " ", str(v or "")).strip()


def private_cut(s):
    """Drop e-mail addresses, phone numbers and the brackets or separators left around them."""
    s = re.sub(r"[\w.+-]+@[\w-]+(\.[\w-]+)+", "", s)
    s = re.sub(r"(\+?82[-\s]?)?0\d{1,2}[-.\s)]\d{3,4}[-.\s]\d{4}", "", s)
    s = re.sub(r"\(\s*[/·,]*\s*\)|\[\s*\]", "", s)
    s = re.sub(r"(문의처?|연락처|이메일|전화)\s*[:：]?\s*(?=[.,)·]|$)", "", s)
    s = re.sub(r"\s*[/·,]\s*(?=[/·,.)]|$)", "", s)
    # 연락처가 빠져 끊긴 말을 잇는다: "제출하며 문의는." → "제출한다." / "투자 문의는." 은 문장째 / "대표번호 으로" → "대표번호로"
    s = re.sub(r"하며 문의는\.", "한다.", s)
    s = re.sub(r"(^|(?<=\.))[^.]*문의는\.", "", s)
    s = re.sub(r"\s+으로 문의", "로 문의", s)
    return re.sub(r"\s{2,}", " ", s).strip(" ·,/")


def polite(s):
    """안내 문장의 끝을 사이트의 말투로: 회신한다. → 회신합니다. / 받는다. → 받습니다."""
    def end(m):
        prev, last = m[1], m[2]
        code = ord(last) - 0xAC00
        if last == "는" and (ord(prev) - 0xAC00) % 28:
            return prev + "습니다"
        if code % 28 == 4:
            return prev + chr(ord(last) + 13) + "니다"
        return prev + last + "습니다" if last != "니" else m[0]
    return re.sub(r"([가-힣\s])([가-힣])다(?=[.(]|$)", end, s)


def url(v):
    v = text(v)
    return v if re.match(r"https?://[^\s]+\.[^\s]+", v) else ""


def rows(ws, first):
    header = None
    for r in ws.iter_rows(values_only=True):
        if header is None:
            if r and r[0] == "No":
                header = [text(c) for c in r]
            continue
        if r[0] is None or not text(r[first]):
            continue
        yield dict(zip(header, r))


def main(path):
    wb = openpyxl.load_workbook(path, read_only=True)
    ir = {}
    for r in rows(wb["투자사_IR직통"], 1):
        entry = {"name": text(r["기관/회사명"]), "url": url(r["IR 직통 접수 URL"]),
                 "summary": polite(private_cut(text(r["IR 요약(특징·절차)"]))),
                 "tags": [t for t in text(r["IR 특징 태그"]).split() if t.startswith("#")]}
        if text(r["자체 서비스"]):
            entry["service"] = {"name": text(r["자체 서비스"]), "url": url(r["자체 서비스 URL"])}
        if entry["url"] or entry.get("service", {}).get("url"):
            ir[key(entry["name"])] = entry
    tools = []
    for r in rows(wb["투자사_무료서비스·툴"], 2):
        tools.append({"group": "global" if "글로벌" in text(r["구분"]) else "domestic", "name": text(r["이름"]),
                      "org": text(r["운영"]), "url": url(r["URL"]), "free": text(r["무료 여부"]) == "무료",
                      "tags": [t for t in text(r["태그"]).split() if t.startswith("#")],
                      "desc": polite(private_cut(text(r["설명"])))})
    cat_id = {name: cid for cid, name in CATS}
    terms = []
    for r in rows(wb["스타트업_용어사전"], 1):
        terms.append({"term": text(r["용어"]), "en": text(r["영문/약어"]), "cat": cat_id[text(r["카테고리"])],
                      "summary": text(r["한 줄 요약"]), "desc": text(r["쉬운 설명"]), "tip": text(r["실전 팁·주의할 점"]),
                      "rel": [t.strip() for t in text(r["연관 용어"]).split(",") if t.strip()]})
    source = "통합마스터 v3.2 · IR 링크는 2026-12-21 공식 홈페이지에서 직접 확인"
    out = ROOT / "public/support"
    (out / "investor-extras.json").write_text(json.dumps(
        {"meta": {"built": BUILT, "source": source}, "ir": ir, "tools": tools},
        ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (out / "glossary.json").write_text(json.dumps(
        {"meta": {"built": BUILT, "note": "일반적인 업계 관행을 초보 창업자 눈높이로 풀어 쓴 설명이에요. 실제 조건·금액은 공고문과 계약서를 확인하세요."},
         "categories": [{"id": cid, "name": name} for cid, name in CATS], "terms": terms},
        ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"IR {len(ir)} · tools {len(tools)} · terms {len(terms)}")


if __name__ == "__main__":
    main(sys.argv[1])
