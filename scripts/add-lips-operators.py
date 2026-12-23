"""LIPS(립스) 운영사 현황(.hwpx) → public/support/investors.json 에 운영사 표시와 립스 투자 분야를 넣는다. 다시 실행해도 결과가 같다.

    python scripts/add-lips-operators.py <운영사 현황.hwpx> [--dry]

이메일 · 전화 · 사람 이름은 읽지 않는다. 이름이 같아도 홈페이지가 다르면 화면에 알려 준다.
"""
import html, json, re, sys, zipfile
from pathlib import Path
from urllib.parse import urlparse

OUT = Path(__file__).parent.parent / "public/support/investors.json"
SOURCE = {"kind": "ac", "name": "소상공인시장진흥공단 2026년 립스(LIPS) 운영사 현황", "date": "2026-03-30",
          "url": "https://www.k-aia.or.kr/program/04_v/?uid=91"}
# 명단의 이름 → 우리 자료의 이름 (사명 변경), None 은 이름만 같은 다른 회사라 새로 넣는다
ALIAS = {"글리처파트너스(엔피프틴파트너스)": "주식회사 글리처파트너스", "비전웍스": None, "스타벤처스": None}
NEW = {"비전웍스": ("비전웍스벤처스", "서울"), "스타벤처스": ("스타벤처스", "서울")}


def key(name):
    name = re.sub(r"\(주\)|㈜|주식회사|\(유\)|유한회사|유한책임회사|\(재\)|재단법인|\(사\)|사단법인", "", name)
    return re.sub(r"[\s·.,()\-]", "", name).lower()


def host(url):
    url = url.strip()
    return re.sub(r"^www\.", "", urlparse(url if "//" in url else "http://" + url).netloc.lower())


def rows(path):
    xml = zipfile.ZipFile(path).read("Contents/section0.xml").decode("utf8")
    for tr in re.findall(r"<hp:tr\b.*?</hp:tr>", xml, re.S):
        cells = [" ".join(re.findall(r"<hp:t(?: [^>]*)?>(.*?)</hp:t>", c, re.S)) for c in re.findall(r"<hp:tc\b.*?</hp:tc>", tr, re.S)]
        yield [re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", c))).strip() for c in cells]


def operators(path):
    found, last = [], ""
    for r in rows(path):
        head = re.match(r"^\d+\. (.+)$", r[0]) if len(r) == 1 else None
        if head and len(r[0]) < 60:
            found.append({"name": head[1].strip(), "home": "", "focus": ""})
        elif found and last.startswith("주소"):
            found[-1]["home"] = r[-1] if "." in r[-1] else ""
        elif found and last.startswith("주요 투자분야"):
            found[-1]["focus"] = re.sub(r"\s*운영사$", "", r[0])
        last = r[0]
    return found


def main(path, dry):
    data = json.loads(OUT.read_text(encoding="utf-8"))
    firms = [f for f in data["firms"] if f.get("src") != "lips"]
    ids = {f["name"]: f["id"] for f in data["firms"] if f.get("src") == "lips"}
    for f in firms:
        f.pop("lips", None), f.pop("lipsFocus", None)
    known = {key(f["name"]): f for f in firms}
    next_id = max(f["id"] for f in data["firms"]) + 1
    ops = operators(path)
    for o in ops:
        name = ALIAS.get(o["name"], o["name"])
        firm = known.get(key(name)) if name else None
        if firm and firm.get("home") and o["home"] and host(firm["home"]) != host(o["home"]):
            print("홈페이지 다름:", firm["name"], host(firm["home"]), "/", host(o["home"]))
        if not firm:
            if o["name"] not in NEW:
                sys.exit(f"우리 자료에 없음: {o['name']}")
            title, region = NEW[o["name"]]
            firm = {"id": ids.get(title) or next_id, "name": title, "kinds": ["ac"], "home": "https://" + host(o["home"]), "early": True, "src": "lips"}
            if region:
                firm["region"] = region
            next_id = max(next_id, firm["id"] + 1)
            firms.append(firm)
        firm["lips"], firm["lipsFocus"] = True, o["focus"]
    data["firms"] = firms
    data["meta"]["sources"] = [s for s in data["meta"]["sources"] if s["name"] != SOURCE["name"]] + [SOURCE]
    count = lambda k: sum(k in f["kinds"] for f in firms)
    data["meta"]["counts"].update({"all": len(firms), "ac": count("ac"), "tips": count("tips"), "vc": count("vc"), "lips": sum(bool(f.get("lips")) for f in firms)})
    print(len(ops), json.dumps(data["meta"]["counts"], ensure_ascii=False))
    if not dry:
        OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


if __name__ == "__main__":
    main(sys.argv[1], "--dry" in sys.argv)
