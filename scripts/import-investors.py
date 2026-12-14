"""Build public/support/investors.json from public investor registries.

Sources (download them first, then pass the local paths):
  --ac    K-Startup 창업기획자(액셀러레이터) 등록현황 page, saved as HTML
          https://www.k-startup.go.kr/web/module/getFndPlnrList.ajax
  --tips  공공데이터포털 15048987 창업진흥원_TIPS 프로그램 운영사 정보 (CSV, CP949)
  --funds 공공데이터포털 15168082 한국벤처투자_벤처투자조합 기본현황 및 투자특성 정보 (CSV, CP949)
  --gps   공공데이터포털 3060708 한국벤처투자_모태펀드 자조합 운용사정보 (CSV, UTF-8)

Only company-level facts are kept: name, region, stated fields, homepage, registration
and fund facts. Representative names, phone numbers and e-mail addresses are never read
into the output.
"""
import argparse
import csv
import html
import json
import re
from datetime import date
from pathlib import Path
from urllib.parse import urlsplit

FIELDS = [
    ("AI·소프트웨어", r"AI|인공지능|SW|S/W|소프트웨어|ICT|(?<![A-Za-z])IT(?![A-Za-z])|플랫폼|SaaS|빅데이터|데이터|디지털|메타버스|정보통신|클라우드|블록체인|딥테크|테크|핀테크|웹3|Web3"),
    ("바이오·헬스", r"바이오|헬스|의료|제약|메디|신약|진단|디지털치료|Bio|Pharma|라이프사이언스"),
    ("제조·소재·부품", r"제조|소재|부품|장비|소부장|하드웨어|반도체|로봇|로보틱스|기계|첨단|스마트팩토리|IoT|전기전자|전자"),
    ("에너지·환경", r"에너지|환경|기후|탄소|그린|친환경|수소|클린|순환|ESG|넷제로|Climate"),
    ("콘텐츠·문화", r"콘텐츠|컨텐츠|문화|영상|영화|드라마|게임|엔터|미디어|애니|음악|관광|스포츠|K-|예술|웹툰"),
    ("모빌리티·우주", r"모빌리티|자동차|드론|우주|항공|물류|UAM|자율주행"),
    ("농식품·해양", r"농|식품|푸드|축산|수산|해양|애그|Agri|Food"),
    ("소비재·커머스", r"소비재|커머스|뷰티|패션|유통|리테일|라이프스타일|브랜드|D2C"),
    ("소셜임팩트", r"소셜|임팩트|사회적|여성|로컬|지역"),
]
ALL_FIELDS = r"전분야|전 분야|全분야|분야 무관|제한 없음|전산업|산업 전반|업종 무관"
REGIONS = ["서울", "경기", "인천", "강원", "대전", "세종", "충북", "충남", "광주", "전북", "전남",
           "대구", "경북", "부산", "울산", "경남", "제주"]
LONG_REGIONS = {"충청북도": "충북", "충청남도": "충남", "전라북도": "전북", "전북특별자치도": "전북",
                "전라남도": "전남", "경상북도": "경북", "경상남도": "경남", "강원도": "강원",
                "강원특별자치도": "강원", "제주도": "제주", "제주특별자치도": "제주", "세종특별자치시": "세종"}


def key(name):
    """Match one company across sources despite spacing and legal-form marks."""
    name = re.sub(r"\(주\)|㈜|주식회사|\(유\)|유한회사|유한책임회사|\(재\)|재단법인|\(사\)|사단법인", "", name)
    return re.sub(r"[\s·.,()\-]", "", name).lower()


def clean(text):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", text))).strip()


def region_of(text):
    text = text.strip()
    for long, short in LONG_REGIONS.items():
        if text.startswith(long):
            return short
    for name in REGIONS:
        if text.startswith(name):
            return name
    return ""


def fields_of(*texts):
    text = " ".join(t for t in texts if t)
    found = [label for label, pattern in FIELDS if re.search(pattern, text, re.I)]
    if re.search(ALL_FIELDS, text):
        found.append("전분야")
    return found


def homepage(link):
    link = (link or "").strip()
    if link and not re.match(r"https?://", link) and "." in link:
        link = "https://" + link
    parts = urlsplit(link)
    return link if parts.scheme in ("http", "https") and parts.hostname and "." in parts.hostname else ""


def read_ac(path):
    page = path.read_text(encoding="utf-8")
    out = []
    for row in re.findall(r"<tr[^>]*>(.*?)</tr>", page, re.S)[1:]:
        cells = re.findall(r"<td[^>]*>(.*?)</td>", row, re.S)
        if len(cells) < 6:
            continue
        # cells: 번호, 법인명(+homepage link), 대표자명 (not kept), 본사소재지, 전문분야, 등록번호
        link = re.search(r'href="([^"]*)"', cells[1])
        name = clean(re.sub(r"<a.*", "", cells[1], flags=re.S))
        number = clean(cells[5])
        if not name:
            continue
        out.append({"name": name, "region": region_of(clean(cells[3])), "focus": clean(cells[4]),
                    "home": homepage(link.group(1) if link else ""), "number": number})
    return out


def read_csv(path, encoding):
    with path.open(encoding=encoding, newline="") as source:
        return [{k.strip(): (v or "").strip() for k, v in row.items()} for row in csv.DictReader(source)]


def build(ac_path, tips_path, funds_path, gps_path, today):
    firms = {}

    def firm(name):
        k = key(name)
        if k not in firms:
            firms[k] = {"name": name.strip(), "kinds": [], "region": "", "focus": [], "home": ""}
        return firms[k]

    for row in read_ac(ac_path):
        f = firm(row["name"])
        f["kinds"].append("ac")
        f["region"] = f["region"] or row["region"]
        f["home"] = f["home"] or row["home"]
        if row["focus"]:
            f["focus"].append(row["focus"])
        f["ac"] = row["number"]

    tips = read_csv(tips_path, "cp949")
    for row in tips:
        f = firm(row["운영사"])
        f["kinds"].append("tips")
        f["region"] = f["region"] or region_of(row["지역"])
        if row["전문투자분야"]:
            f["focus"].append(row["전문투자분야"])
    tips_date = max((row.get("데이터 기준일", "") for row in tips), default="")

    gp_kind = {}
    for row in read_csv(gps_path, "utf-8-sig"):
        name = row.get("펀드운용사명(대표 펀드운용사)", "")
        if name:
            gp_kind[key(name)] = row.get("펀드운용사 구분", "")

    funds = read_csv(funds_path, "cp949")
    by_firm = {}
    for row in funds:
        # A fund run jointly ("A/B") counts for each partner, marked as co-managed.
        partners = [p.strip() for p in row["회사명"].split("/") if p.strip()]
        for partner in partners:
            by_firm.setdefault(partner, []).append({**row, "joint": len(partners) > 1})
    funds_date = max((row["등록일"] for row in funds), default="")
    for name, rows in by_firm.items():
        f = firm(name)
        live = [r for r in rows if (r["만기일"] or "9999") >= today]
        size = lambda rs: round(sum(int(re.sub(r"\D", "", r["결성총액"]) or 0) for r in rs) / 1e8)
        recent = sorted(rows, key=lambda r: r["등록일"], reverse=True)
        f["kinds"].append("vc")
        f["vc"] = {
            "type": gp_kind.get(key(name), ""),
            "live": len(live), "total": len(rows), "liveSize": size(live),
            "latest": recent[0]["등록일"][:7],
            "early": any(r["지원구분"] == "창업초기" for r in live),
            "local": any(r["지원구분"] == "지방" for r in live),
            "women": any(r["지원구분"] == "여성" for r in live),
            "recent": [{"name": r["조합명"], "date": r["등록일"][:7], "size": size([r]),
                        **({"joint": True} if r["joint"] else {})} for r in recent[:3]],
        }
        fund_words = " ".join(r["조합명"] + " " + r["투자분야구분"].split("/")[-1] for r in live or rows)
        f["fundFields"] = fields_of(fund_words)

    out = []
    for f in firms.values():
        focus = " / ".join(dict.fromkeys(f.pop("focus")))
        fields = fields_of(focus)
        for extra in f.pop("fundFields", []):
            if extra not in fields:
                fields.append(extra)
        item = {"id": len(out) + 1, **f, "kinds": sorted(set(f["kinds"]), key=["tips", "ac", "vc"].index),
                "focus": focus, "fields": fields,
                "early": "ac" in f["kinds"] or "tips" in f["kinds"] or bool(f.get("vc", {}).get("early"))}
        out.append({k: v for k, v in item.items() if v not in ("", [], None)})
    out.sort(key=lambda f: f["name"])
    for i, f in enumerate(out, 1):
        f["id"] = i
    return out, tips_date, funds_date


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--ac", type=Path, required=True)
    parser.add_argument("--tips", type=Path, required=True)
    parser.add_argument("--funds", type=Path, required=True)
    parser.add_argument("--gps", type=Path, required=True)
    parser.add_argument("--ac-date", required=True, help="date the AC page was saved, YYYY-MM-DD")
    parser.add_argument("--out", type=Path, default=Path("public/support/investors.json"))
    args = parser.parse_args()
    today = date.today().isoformat()
    firms, tips_date, funds_date = build(args.ac, args.tips, args.funds, args.gps, today)
    if len(firms) < 500:
        raise ValueError(f"Expected hundreds of investors, got {len(firms)}")
    count = lambda kind: sum(kind in f["kinds"] for f in firms)
    meta = {
        "built": today,
        "counts": {"all": len(firms), "ac": count("ac"), "tips": count("tips"), "vc": count("vc"),
                   "vcLive": sum(f.get("vc", {}).get("live", 0) > 0 for f in firms)},
        "sources": [
            {"kind": "ac", "name": "창업진흥원 K-Startup 창업기획자(액셀러레이터) 등록현황", "date": args.ac_date,
             "url": "https://www.k-startup.go.kr/web/module/getFndPlnrList.ajax"},
            {"kind": "tips", "name": "창업진흥원 TIPS 프로그램 운영사 정보 (공공데이터포털)", "date": tips_date,
             "url": "https://www.data.go.kr/data/15048987/fileData.do"},
            {"kind": "vc", "name": "한국벤처투자 벤처투자조합 기본현황 및 투자특성 정보 (공공데이터포털)", "date": funds_date,
             "url": "https://www.data.go.kr/data/15168082/fileData.do"},
            {"kind": "vc", "name": "한국벤처투자 모태펀드 자조합 운용사정보 (공공데이터포털)", "date": "",
             "url": "https://www.data.go.kr/data/3060708/fileData.do"},
        ],
    }
    args.out.write_text(json.dumps({"meta": meta, "firms": firms}, ensure_ascii=False, separators=(",", ":")),
                        encoding="utf-8")
    print(json.dumps(meta["counts"], ensure_ascii=False), f"{args.out.stat().st_size // 1024} KB")
