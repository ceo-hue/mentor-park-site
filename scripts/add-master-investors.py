"""Add the investors that the public registries behind import-investors.py do not list,
from the 통합마스터 workbook (정부지원사업-기관-투자사-통합마스터.xlsx, v3.2).

  python scripts/add-master-investors.py <workbook.xlsx>

Run it after import-investors.py. It is idempotent: firms it added before (src "master") are
removed and added again with the same ids. Like import-investors.py, only company-level facts
are kept (name, kind, region, homepage, stated fields); no people, phones or e-mails.
"""
import importlib.util
import json
import re
import sys
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public/support/investors.json"
spec = importlib.util.spec_from_file_location("base", Path(__file__).with_name("import-investors.py"))
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)
SOURCE = {"kind": "ac", "name": "통합마스터 v3.2 · 공개 명단에 없는 투자사 보완 (등록 AC · 공시 VC · TIPS·LIPS 운영사)",
          "date": "2026-12-21", "url": ""}


def text(v):
    return re.sub(r"\s+", " ", str(v or "")).strip()


def display(name):
    return re.sub(r"^주식회사\s*|\s*(주식회사|유한책임회사)$", "", name).strip()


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
    data = json.loads(OUT.read_text(encoding="utf-8"))
    ids = {f["name"]: f["id"] for f in data["firms"] if f.get("src") == "master"}
    firms = [f for f in data["firms"] if f.get("src") != "master"]
    known = {base.key(f["name"]) for f in firms}
    near = lambda k: k in known or any(len(o) > 2 and (k in o or o in k) for o in known)
    next_id = max(f["id"] for f in firms) + 1
    added = []
    wb = openpyxl.load_workbook(path, read_only=True)
    for r in rows(wb["기관·투자사"]):
        if "투자사" not in text(r["대분류"]) or near(base.key(text(r["기관/회사명"]))):
            continue
        kind_text = text(r["세부분류"]) + " " + text(r["투자분류"])
        kinds = [k for k, pat in (("tips", r"TIPS"), ("ac", r"\bAC\b|액셀러레이터"), ("vc", r"\bVC\b|벤처캐피탈")) if re.search(pat, kind_text)]
        rep = text(r["대표지원사업"])
        focus = rep.split("—", 1)[1].strip() if "—" in rep else ""
        name = display(text(r["기관/회사명"]))
        firm = {"name": name, "kinds": kinds, "region": base.region_of(text(r["지역"])), "home": base.homepage(text(r["홈페이지"])),
                "focus": focus, "fields": base.fields_of(focus), "early": "시드" in kind_text, "src": "master"}
        if "LIPS" in kind_text:
            firm["lips"] = True
        if not focus and "임팩트" in rep:
            firm["focus"], firm["fields"] = rep, base.fields_of(rep)
        added.append({k: v for k, v in firm.items() if k == "kinds" or v not in ("", [], None)})
    for f in sorted(added, key=lambda f: f["name"]):
        f["id"] = ids.get(f["name"]) or next_id
        next_id = max(next_id, f["id"] + 1)
    data["firms"] = firms + [{"id": f.pop("id"), **f} for f in sorted(added, key=lambda f: f["name"])]
    data["meta"]["sources"] = [s for s in data["meta"]["sources"] if not s["name"].startswith("통합마스터")] + [SOURCE]
    count = lambda k: sum(1 for f in data["firms"] if k in f["kinds"])
    data["meta"]["counts"].update({"all": len(data["firms"]), "ac": count("ac"), "tips": count("tips"), "vc": count("vc")})
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"added {len(added)}", json.dumps(data["meta"]["counts"], ensure_ascii=False))


if __name__ == "__main__":
    main(sys.argv[1])
