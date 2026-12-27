"""공식 명단에 있는 창업센터와, 공식 공고를 열어 확인한 사업을 지원사업 목록에 더한다.

  python -I scripts/add-centers.py
  python -I scripts/group-support.py && python -I scripts/build-roles.py

- scripts/support-roles/centers.json: 한국창업보육협회의 2026년 1인 창조기업 · 중장년 센터 명단 (이름 · 주소 · 전화 · 주관기관 · 협력기관)
- 이미 있는 센터는 HAVE 에 번호를 적어 다시 넣지 않는다. 새 센터는 마지막 번호 다음부터 새 번호를 받는다.
- 모집 시기는 센터마다 달라 "센터별 모집"으로 적는다. "수시"로 적으면 지금 접수 중인 것처럼 보인다.
- 다시 돌려도 같은 결과가 나온다 (이름 · 지역이 같은 사업은 내용만 고친다).
"""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA, RAW = ROOT / "public/support", Path(__file__).with_name("support-roles")
load = lambda p: json.loads(p.read_text(encoding="utf-8"))
line = lambda x: json.dumps(x, ensure_ascii=False, separators=(",", ":"))
LIST = "http://kobia.or.kr/kobia/kolocal.do"

# 명단의 센터 → 이미 있는 사업
HAVE = {("1인", "성북구 1인 창조기업 지원센터"): 268, ("1인", "마포구 1인 창조기업 지원센터"): 276, ("1인", "고양 창업 브릿지"): 339, ("1인", "용인시산업진흥원 창업보육센터"): 335,
        ("1인", "의왕시 1인 창조기업지원센터"): 1553, ("1인", "김해시 1인 창조기업 지원센터"): 376, ("1인", "창원시 1인 창조기업 지원센터"): 370,
        ("중장년", "성북구 중장년기술창업센터"): 270, ("중장년", "성남 중장년 기술창업센터"): 1611, ("중장년", "고양 창업 브릿지 (고양 중장년 기술창업센터)"): 340,
        ("중장년", "울주군 중장년 기술창업센터"): 320, ("중장년", "김해시 중장년 기술창업센터"): 375, ("중장년", "충북 중장년 기술창업센터"): 353,
        ("중장년", "전북특별자치도 중장년 기술창업센터"): 387}
NAMES = {"㈜오피스허브": "오피스허브 1인 창조기업 지원센터", "문경시 농업기술센터": "문경시 1인 창조기업 지원센터", "나노1인 창조기업 지원센터": "나노 1인 창조기업 지원센터",
         "강릉시 1인창조기업 지원센터": "강릉시 1인 창조기업 지원센터", "부산사하창업비즈니스센터": "부산 사하 창업비즈니스센터"}
GIVE = {"1인": ("(예비) 1인 창조기업", "사무공간 · 전문가 자문 · 교육과 멘토링 · 네트워킹 · 판로개척", {"reg": "both", "kind": "space", "q": ["base"], "get": "사무공간과 전문가 자문·판로개척"}),
        "중장년": ("기술창업을 준비하는 만 40세 이상 (예비)창업자", "사무공간 · 창업 교육 · 전문가 멘토링 · 창업 인프라 연계", {"reg": "both", "amin": 40, "who": ["middle"], "type": "tech", "kind": "space", "q": ["base", "any"], "get": "사무공간과 창업 교육·멘토링"}),
        "모두": ("(예비) 1인 창조기업, 만 40세 이상 (예비)창업자", "사무공간 · 창업 교육 · 전문가 멘토링 · 네트워킹 · 판로개척", {"reg": "both", "kind": "space", "q": ["base", "any"], "get": "사무공간과 창업 교육·멘토링"})}
LOCAL = re.compile(r"^\S*?(특별시|광역시|특별자치시|특별자치도|[가-힣]{2}(시|군|구|도))(청)?$|^\S+(시|도) \S+(시|군|구)$")

# 공고나 안내를 직접 열어 확인한 사업: (사업, 자격, 운영사 명단의 이름)
MORE = [
    ({"name": "예비창업패키지", "region": "전국", "district": "", "stage": "예비", "form": "사업화패키지", "host": "중소벤처기업부", "agency": "창업진흥원", "contact": "1357",
      "target": "본인 이름의 사업자등록이 없고 법인 대표가 아닌 예비창업자", "benefit": "사업화 자금 평균 4천만원 · 창업 프로그램 | 개요: 1단계 2천만원을 먼저 지원하고, 중간 평가로 50% 내외를 뽑아 추가 지원",
      "period": "2026-03-06 ~ 2026-03-26 18:00", "url": "https://www.cku.ac.kr/bbs/startup/1136/363371/artclView.do", "source": "2026년 예비창업패키지 수정 공고(모집기간 연장)", "start": "202603060000", "end": "202603261800"},
     {"reg": "before", "kind": "cash", "q": ["any"], "get": "사업화 자금 평균 4천만원"}, "예비창업패키지"),
    ({"name": "서울 캠퍼스타운", "region": "서울", "district": "", "stage": "예비 · 초기 · 도약", "form": "보육·입주공간 · 멘토링·교육", "host": "서울특별시 (대학협력과)", "agency": "", "contact": "02-2133-4838",
      "target": "대표자가 만 39세 이하인 예비창업자, 창업 7년 이내 기업(신산업 10년 이내) · 대학마다 다름", "benefit": "창업공간 무상 제공 · 사업화 지원금 · 멘토링 · 투자 연계 | 개요: 서울 13개 대학이 대학별로 입주기업을 모집",
      "period": "대학별 모집", "url": "https://campustown.seoul.go.kr/", "source": "서울특별시 보도자료 2026-03-15"},
     {"reg": "both", "until": 7, "amax": 39, "who": ["youth"], "kind": "space", "q": ["base", "any"], "get": "무상 창업공간과 사업화 지원금"}, "서울 캠퍼스타운"),
    ({"name": "2027년 연세대학교 캠퍼스타운 에스큐브 입주기업 모집", "region": "서울", "district": "서대문구", "stage": "예비 · 초기 · 도약", "form": "보육·입주공간", "host": "서울특별시", "agency": "연세대학교 캠퍼스타운사업단", "contact": "",
      "target": "대표자가 만 39세 이하인 예비창업자, 창업 7년 이내 기업(신산업 10년 이내) · 연세대 학생, 교원, 동문은 나이 제한 없음", "benefit": "입주공간 무상 제공 · 사업화 자금 | 개요: AI와 기술 기반 창업기업 27개사 내외 · 2027년 3월부터 12개월, 최대 3년",
      "period": "2026-12-21 ~ 2027-01-14 23:59", "url": "https://campustown.seoul.go.kr/site/main/board/university_news/3418", "source": "서울캠퍼스타운 공고 2026-12-18", "start": "202612210000", "end": "202701142359"},
     {"reg": "both", "until": 7, "amax": 39, "who": ["youth"], "type": "tech", "kind": "space", "q": ["base"], "get": "무상 입주공간과 사업화 자금"},
     [{"org": "연세대학교", "lead": "서울특별시", "same": False, "place": "연세대학교 캠퍼스타운 에스큐브"}]),
    ({"name": "강북창업지원센터 입주기업 모집 (강북청년창업마루)", "region": "서울", "district": "강북구", "stage": "예비 · 초기", "form": "보육·입주공간", "host": "서울특별시 강북구", "agency": "광운대학교 산학협력단", "contact": "02-908-8247",
      "target": "서울에 살거나 생활권을 둔 만 15세 이상 예비창업자, 창업 5년 이내 창업자", "benefit": "공유사무실 · 임대료와 관리비 전액 지원 · 창업 프로그램 | 개요: 사업화 지원금과 판로개척은 따로 뽑힌 기업에 지원, 연장하면 최대 3년", "period": "2026-09-02 ~ 2026-10-05", "url": "https://gbmaru.com/startup/programs/21489", "source": "강북창업지원센터 2026년 하반기 모집 공고",
      "start": "202609020000", "end": "202610052359"},
     {"reg": "both", "until": 5, "kind": "space", "q": ["base"], "get": "무상 입주공간"}, "강북청년창업마루 운영"),
    ({"name": "홍릉강소특구 GRaND-K 창업학교", "region": "서울", "district": "", "stage": "예비 · 초기", "form": "멘토링·교육", "host": "서울홍릉강소특구사업단", "agency": "인포뱅크, 티비즈", "contact": "",
      "target": "바이오 · 헬스케어 예비창업자, 창업 3년 미만 기업", "benefit": "VC 멘토링 · 총상금 1.1억원 경진대회 · 특구 펀드와 TIPS R&D 연계", "period": "2026-04-27 ~ 2026-05-08", "url": "https://www.mt.co.kr/future/2026/04/27/2026042714133368633",
      "source": "머니투데이 2026-04-27 모집 기사", "start": "202604270000", "end": "202605082359"},
     {"reg": "both", "until": 3, "field": ["bio"], "type": "tech", "kind": "learn", "q": ["any", "expands"], "get": "VC 멘토링과 경진대회 상금"}, "GRaND-K 창업학교(서울홍릉강소특구)"),
]


def district(region, addr):
    if region == "세종": return ""
    for w in re.sub(r"[,()]", " ", addr).split()[:4]:
        if re.fullmatch(r"[가-힣]{1,4}(시|군|구)", w) and not re.fullmatch(r"(서울|부산|인천|대구|대전|광주|울산)(광역|특별)?시", w): return w
    raise SystemExit(f"시·군·구를 읽지 못함: {addr}")


def main():
    programs, fits, links = load(DATA / "programs.json"), load(DATA / "fits.json"), load(RAW / "links.json")
    ids = {(p["name"], p["region"], p["district"]): p["id"] for p in programs}
    by = {p["id"]: n for n, p in enumerate(programs)}
    norm = lambda s: re.sub(r"\(재\)|\(사\)|㈜|사단법인|산학협력단|국립|[\s()]", "", s)

    def put(p, fit):
        k = (p["name"], p["region"], p["district"])
        i = ids.get(k) or max(by) + 1
        p = {"id": i, **p}
        if i in by: programs[by[i]] = {**p, **{x: programs[by[i]][x] for x in ("series", "seat") if x in programs[by[i]]}}
        else: by[i] = len(programs); programs.append(p); ids[k] = i
        fits[str(i)] = fit
        return i

    def tie(i, org, lead, same, name, region, place, year, url, one, part=""):
        links[:] = [l for l in links if not (l["ids"] == [i] and norm(l["org"]) == norm(org))]
        links.append({"org": org, "lead": lead, "same": same, "ids": [i], "name": name, "region": region, "place": place, "year": year, "url": url, "part": part, "one": one})

    centers = {}
    for c in load(RAW / "centers.json"):
        same = centers.setdefault((c["name"], c["region"]), {**c, "kinds": set()})
        same["kinds"].add(c["kind"])
    added = 0
    for c in centers.values():
        have = next((HAVE[k, c["name"]] for k in c["kinds"] if (k, c["name"]) in HAVE), None)
        # 협력기관이 지자체나 시설이면 주관기관이 직접 운영한다
        coop = "" if c["coop"] == "-" or LOCAL.match(c["coop"].split(",")[0]) or c["coop"].endswith("창업통합지원센터") else c["coop"]
        coop = coop.replace("진흥협회조합", "진흥협동조합")      # 명단의 오타
        lead = c["lead"].replace("문경시농업기술센터", "문경시"); org = coop or lead
        if have and have != 1553: continue      # 의왕만 운영사가 비어 있다
        name = NAMES.get(c["name"], c["name"])
        if have: i = have
        else:
            target, give, fit = GIVE["모두" if len(c["kinds"]) > 1 or "중장년" in name and "1인" in name else c["kind"]]
            i = put({"name": name, "region": c["region"], "district": district(c["region"], c["addr"]), "stage": "예비 · 초기", "form": "보육·입주공간 · 멘토링·교육", "host": lead, "agency": org, "contact": c["tel"],
                     "target": target, "benefit": f"{give} | 개요: 위치 {c['addr']}", "period": "센터별 모집", "url": LIST, "source": "한국창업보육협회 2026년 센터 명단"}, fit)
            added += 1
        links[:] = [l for l in links if l["ids"] or not (l["region"] == c["region"] and norm(l["org"])[:5] == norm(org)[:5] and re.search("1인|중장년|창업보육센터|창업센터|비즈니스센터", l["name"]))]
        tie(i, org, "" if org == lead else lead, org == lead, name, c["region"], name, "2026", LIST, True)
    for p, fit, runs in MORE:
        i = put(p, fit)
        if isinstance(runs, str):
            for l in links:
                if l["name"] == runs and not l["ids"]:
                    l["ids"] = [i]
                    if "k-startup" not in l["url"] and runs != "서울 캠퍼스타운": l["url"] = p["url"]
                if l["ids"] == [i] and l["name"] == "서울 캠퍼스타운": l["same"] = False; l["lead"] = "서울특별시"
            if runs == "서울 캠퍼스타운": tie(i, "서울대학교", "서울특별시", False, runs, "서울", "", "2026", "https://www.seoul.go.kr/news/news_report.do?nttNo=454098", False)
        else:
            for r in runs: tie(i, r["org"], r["lead"], r["same"], p["name"], p["region"], r["place"], p["start"][:4], p["url"], True)

    book = load(DATA / "institutions.json"); names = {x["name"] for x in book["institutions"]}
    for x in load(RAW / "institutions.json"):
        if x["name"] not in names: book["institutions"].append({"id": max(y["id"] for y in book["institutions"]) + 1, **x})
    (DATA / "institutions.json").write_text(line(book), encoding="utf-8", newline="\n")
    (DATA / "programs.json").write_text("[\n" + ",\n".join(map(line, programs)) + "\n]\n", encoding="utf-8", newline="\n")
    (DATA / "fits.json").write_text("{\n" + ",\n".join(f"{json.dumps(k)}:{line(v)}" for k, v in fits.items()) + "\n}\n", encoding="utf-8", newline="\n")
    (RAW / "links.json").write_text("[\n" + ",\n".join(map(line, links)) + "\n]\n", encoding="utf-8", newline="\n")
    print(f"명단의 센터 {len(centers)}곳 · 새 사업 {added + len(MORE)}개 · 전체 {len(programs)} · 기관 {len(book['institutions'])}")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
