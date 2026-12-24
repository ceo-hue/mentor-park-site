"""2027년 창업지원사업 통합공고(중기부 공고 제2026-693호) PDF를 지원사업 목록에 넣는다.

  python -I scripts/import-notice-2027.py <통합공고.pdf> [--dry]

- 2026년 통합공고에 있던 같은 사업은 번호를 그대로 두고 내용만 2027년으로 바꾼다 (관심 등록이 끊기지 않게).
- 처음 나온 사업은 새 번호로 더한다. 기업을 모집하지 않는 회색 줄과 기관만 뽑는 공고는 넣지 않는다.
- 다시 돌려도 같은 결과가 나온다. 돌린 뒤에는 scripts/group-support.py 로 같은 사업을 잇고 운영기관 자리를 적는다.
"""
import collections, difflib, json, re, sys
from pathlib import Path
import pymupdf

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public/support/programs.json"
SOURCE = "2027 통합공고 p.{}"
NOTICE = "https://www.mss.go.kr/site/smba/ex/bbs/View.do?cbIdx=310&bcIdx=1073556"
REGIONS = {"서울특별시": "서울", "부산광역시": "부산", "대구광역시": "대구", "인천광역시": "인천", "대전광역시": "대전",
           "울산광역시": "울산", "세종특별자치시": "세종", "경기도": "경기", "강원특별자치도": "강원", "충청북도": "충북",
           "충청남도": "충남", "전북특별자치도": "전북", "경상북도": "경북", "경상남도": "경남", "제주특별자치도": "제주"}
FORMS = {"사업화": "사업화패키지", "시설": "보육·입주공간", "멘토링": "멘토링·교육", "행사": "행사·네트워크",
         "글로벌": "글로벌진출", "융자": "정책자금·보증", "기술개발": "R&D", "인력": "인력양성"}
WORD = r"[가-힣A-Za-z0-9]+"


def words():
    seen = collections.Counter()
    for name in ("institutions.json", "investors.json"):
        seen.update(re.findall(WORD, (ROOT / "public/support" / name).read_text(encoding="utf8")))
    return seen


def joiner(seen):
    """칸 안에서 줄이 바뀌며 끊긴 낱말을 다시 붙인다."""
    def join(lines):
        out = ""
        for line in lines:
            if not out:
                out = line
                continue
            left, right = re.search(WORD + r"$", out.rstrip()), re.match(WORD, line.lstrip())
            if re.match(r"\s*(?:이|가|은|는|을|를|의|에|로|으로|과|와|도|한|된|인)(?:\s|$)", line) and left:
                out = out.rstrip() + line.lstrip()
            elif out.endswith(" ") or line.startswith(" "):
                out = out.rstrip() + " " + line.lstrip()
            elif not left or not right:
                tight = out[-1:] in "(·･・-/~「『“‘" or line[:1] in ")」』”,.·･・~"
                out += ("" if tight else " ") + line
            else:
                a, b = left[0], right[0]
                both = seen[a + b]
                stick = (both > 0 and both * 6 >= min(seen[a], seen[b])) or not seen[a] or not seen[b]
                if len(a) > 2 and re.search(r"(?:하는|되는|있는|위한|통한|대한)$", a):
                    stick = False
                out += ("" if stick else " ") + line
        out = re.sub(r"\s+", " ", out).strip()
        out = re.sub(r"\(\s+", "(", out)
        out = re.sub(r"(?<=\d) (?=\d ?(?:세|개|월))|(?<=\d) (?=세|월)", "", out)
        out = re.sub(r"만 ?(\d) (\d)", r"만 \1\2", out)
        out = re.sub(r"수 시(?=$|[ (])", "수시", out)
        return re.sub(r"(?<=월) ?(?=’\d\d\.)", ", ", out)
    return join


def extract(pdf):
    doc = pymupdf.open(pdf)
    seen = words()
    for page in doc:
        for line in page.get_text().split("\n"):
            seen.update(re.findall(WORD, line)[1:-1])
    join = joiner(seen)
    rows = []
    for number, page in enumerate(doc, 1):
        if number < 5:
            continue
        chars = [(c["c"], (c["bbox"][0] + c["bbox"][2]) / 2, (c["bbox"][1] + c["bbox"][3]) / 2, i, line["bbox"])
                 for i, line in enumerate(l for b in page.get_text("rawdict")["blocks"] for l in b.get("lines", []))
                 for span in line["spans"] for c in span["chars"]]

        def cell(box):
            if not box:
                return ""
            x0, y0, x1, y1 = box
            lines = {}
            for c, x, y, i, b in chars:
                if x0 <= x <= x1 and y0 <= y <= y1:
                    lines.setdefault(i, [round(b[1]), b[0], ""])[2] += c
            merged = []
            for y, _, text in sorted(l for l in lines.values() if l[2].strip()):
                if merged and abs(merged[-1][0] - y) < 4:
                    merged[-1][1] += text
                else:
                    merged.append([y, text])
            return join([text for _, text in merged])

        gray = [d["rect"] for d in page.get_drawings() if d.get("fill") and all(abs(c - .95) < .012 for c in d["fill"])
                and d["rect"].width > 10 and d["rect"].height > 14]
        for table in page.find_tables().tables:
            if table.col_count not in (11, 12):
                continue
            for row in table.rows:
                if not re.fullmatch(r"\d+", cell(row.cells[0])):
                    continue
                middle = (row.bbox[1] + row.bbox[3]) / 2
                if any(r.y0 < middle < r.y1 for r in gray):
                    continue
                values = [cell(c) for c in row.cells]
                if table.col_count == 11:
                    values.insert(1, "")
                rows.append((number, values))
    return rows


# 기관만 뽑거나 2027년 공고가 없는 줄
SKIP = re.compile(r"운영기관 모집|출자사업|창업교육 혁신 선도대학|실험실 특화형 창업선도대학 사업|대학 창업교육 고도화|과학기술기반 창업선도대학|정책자금 융자계획")
REST = re.compile(r"\s+(?:신규(?: 입주)?|입주자?|입주팀|입주창업자|입주 창업가|입점자|공개|참여 ?멘티|참여|상/하반기|상반기|하반기|희망|청년 \(예비\)창업자|스타트업)$")
TAIL = re.compile(r"\s*(?:\((?:안|예정)\)|사업 공고|시행계획 공고|시행 공고|(?:창업기업|참여기업|참가기업|지원기업|입주기업|창업팀|참여팀|참가팀|교육생|입교생|참여자|참가자|대상자|신청자|신규기업|기업|수강생|입주자)?\s*(?:신규|추가)?\s*(?:모집)?\s*(?:공고문?|모집))$")


def title(text):
    text = re.sub(r"\s*※.*?비수반", "", text).replace("◦", "").strip()
    depth, cut = 0, -1
    if text.endswith(")"):
        for i in range(len(text) - 1, -1, -1):
            depth += (text[i] == ")") - (text[i] == "(")
            if not depth:
                cut = i
                break
    head, project = (text[:cut].strip(), text[cut + 1:-1].strip()) if cut >= 0 else (text, "")
    if head in ("", "-"):
        head = project
    name = re.sub(r"^\(안\)\s*|(?:20|[‘’'])27\s?(?:년도|년|(?=\s))\s*|^제\d+회\s*", "", head).strip()
    for _ in range(5):
        shorter = REST.sub("", TAIL.sub("", name)).strip(" ,·-")
        if len(shorter) < 4 or shorter == name:
            break
        name = shorter
    if project and (len(name) > 60 or re.search(r"주관기관|통합$|공고|모집|①|ㅇ |[」 ]등$|_$|미정|이용안내|「.*」.*「|운영자금 등", name)):
        name = re.sub(r"\s*운영$", "", project)
    if len(name) < 5 or name in ("창업기업", "입주기업", "참여기업"):
        name = project or name
    name = re.sub(r"^(?:상/하반기|상\(하\)반기|2027)\s+|(?<=[가-힣)])입주(?:자|창업자)$", "", name)
    if name.count("『") == 1 and name.startswith("『") and name.endswith("』"):
        name = name[1:-1]
    return name, project


def stage(text):
    t = re.sub(r"\d+년이상(?=경력|근무)", "", re.sub(r"\s", "", text))
    out = []
    pre = re.search(r"예비|창업을희망|창업하고자|창업희망|전국민|누구나|일반시민|대학생|대학\(원\)생|학생", t)
    limits = [int(n) for n in re.findall(r"(\d+)년(?:이내|미만|이하|내|차)", t)]
    floor = [int(n) for n in re.findall(r"(\d+)년(?:초과|이상)", t)]
    start = re.search(r"초기|창업기업|창업자|스타트업|입주기업|벤처", re.sub(r"예비\)?창업(?:자|기업|팀)", "", t.replace("(예비)", "")))
    if pre:
        out.append("예비")
    grown = re.search(r"[3-9]년(?:초과|이상)\d*년?|도약기", t) and not re.search(r"초기|[1-5]년이내.*또는", t)
    if (limits or start) and not grown:
        out.append("초기")
    if any(n > 3 for n in limits) or floor or "성장기업" in t or (start and not limits and "초기" not in t):
        out.append("도약")
    if re.search(r"(?<!소)재창업|재도전|(?<!소)재기|폐업", t):
        out.append("재도전")
        if not re.search(r"예비창업|창업기업|초기", t) and "이종" not in t:
            out = [s for s in out if s in ("재도전",)] + (["예비"] if re.search(r"예비", t) else [])
    order = ["예비", "초기", "도약", "재도전"]
    return " · ".join(s for s in order if s in out) or "공통·전단계"


def place(area, host):
    if not area:
        return "전국", ""
    parts = re.sub(r"\(.*", "", host).split()
    head = parts[0] if parts else ""
    district = next((p for p in parts[1:] if re.fullmatch(r"[가-힣]+[시군구]", p)), "")
    if "전남광주" in head or area.replace(" ", "") == "전남광주":
        if not district:
            return "광주 · 전남", ""
        return ("광주" if district in ("동구", "서구", "남구", "북구", "광산구") else "전남"), district
    return REGIONS.get(head, area.replace(" ", "")), district


def program(page, v):
    _, area, kind, name, about, support, target, _, period, host, agency, note = v
    if SKIP.search(name) or "공고 없음" in note or re.search(r"년 ?없음", period):
        return None
    name, project = title(name)
    region, district = place(area, host)
    helped = re.search(r"\(수혜대상\)\s*(.+)$", target)
    target = helped[1] if helped else target
    if target.startswith("(주관기관)"):
        return None
    # 공고문 표기 오류(’26.2월, ’26.4월)도 날짜로 쓰지 않는다
    if period in ("-", "", "미정", "’26.2월", "’26.4월"):
        period = "2027년 일정 미정"
    form = next((label for key, label in FORMS.items() if kind.startswith(key)), "사업화패키지")
    benefit = re.sub(r"\s*\((\d[\d,.]*)\)$", "", support) if support not in ("", "-") else form
    name = {"팁스(TIPS) 창업기업 지원계획": "팁스(TIPS)" if form == "R&D" else "팁스(TIPS) 창업사업화·해외마케팅"}.get(name, name)
    return {"name": name, "region": region, "district": district, "stage": stage(target + (" " + name if re.search("재도전|재창업|예비", name) else "")),
            "form": form, "host": host, "agency": "" if agency == "-" else agency, "contact": "",
            "target": target, "benefit": benefit + (f" | 개요: {about}" if about not in ("", "-") else ""),
            "period": period, "url": NOTICE, "source": SOURCE.format(page), "project": project}


LOAN = {"period": "2027.1.4 ~ 예산 소진 시까지", "start": "202701040000", "contact": "중진공 누리집 온라인 / ☎1811-3655",
        "url": "https://www.mss.go.kr/site/smba/ex/bbs/View.do?cbIdx=310&bcIdx=1073534", "source": "2027년 중소기업 정책자금 융자계획(중기부 공고 제2026-686호)"}
MSS = "https://www.mss.go.kr/site/smba/ex/bbs/View.do?cbIdx=310&bcIdx="
TERM = "시설 10년(거치 담보 4년·신용 3년) / 운전 5년(거치 2년)"
# 따로 나온 공고에서 확인한 조건. 번호가 있으면 그 줄을 고치고, 이름이면 통합공고 줄에 덧붙인다.
DETAIL = {
    "모두의 창업 프로젝트": {"stage": "예비", "form": "사업화패키지 · 멘토링·교육",
        "benefit": "라운드별 창업활동자금·사업화자금 · 책임멘토링 · GPU·기술 지원 · 최종 상금과 후속 사업화 | 개요: 연 2회 전국 창업 오디션. 1라운드 1만 명에서 시작해 1천 명, 2백 명으로 좁혀집니다(변동 가능)."},
    "초기창업패키지": {"benefit": "사업화 자금 일반형 최대 1억원 · 마일스톤형 최대 1억 5천만원, 시장진입·투자유치 프로그램 | 개요: 유망한 창업 아이템과 기술을 보유한 초기 기업의 시장진입과 성장을 지원. 520개사 내외(안)"},
    "창업도약패키지": {"benefit": "사업화 자금 일반형 최대 2억원 · 스케일업형 최대 3억 5천만원, 시장진입·투자유치 프로그램 | 개요: 도약기 창업기업의 비즈니스 모델 혁신과 제품·서비스 고도화를 지원. 340개사 내외(안)"},
    "프리팁스 (Pre-TIPS)": {"target": "투자를 받은 비수도권 소재 창업기업 (업력 3년 이내)"},
    "권역별 성장엔진 기반 제조창업 스케일업": {"period": "주관기관 선정 후 창업기업 모집"},
    "제품화 All-in-One팩": {"period": "주관기관 선정 후 창업기업 모집"},
    519: {"name": "창업기업지원융자 (일반)", "benefit": "연 60억원 이내(운전자금 연 5억원 이내) · 정책자금 기준금리 - 0.3%p(변동) · " + TERM, **LOAN},
    520: {"name": "청년전용창업자금", "stage": "예비 · 초기 · 도약", "target": "대표자 만 39세 이하, 업력 7년 미만 중소기업 또는 중소기업을 창업하는 자",
          "benefit": "시설 10억원·운전 2억원 이내(제조업·중점지원분야 시설 15억원·운전 3억원) · 2.5% 고정금리 · 시설 10년 / 운전 6년(거치 3년)", **LOAN},
    521: {"name": "기술혁신개발융자", "benefit": "연 30억원 이내(운전 5억원), 혁신성장분야의 R&D 성공·특허·인증기술 등은 연 60억원(운전 10억원) 이내 · 정책자금 기준금리(변동) · " + TERM, **LOAN},
    524: {"name": "제조혁신·생산고도화융자 – 혁신성장지원(일반)", "stage": "도약", "target": "업력 7년 이상 중소기업(창업자에 해당하지 않는 업력 7년 미만 기업 포함)", **LOAN},
    525: {"name": "제조혁신·생산고도화융자 – 협동화", **LOAN},
    526: {"name": "제조혁신·생산고도화융자 – 제조현장스마트화", "benefit": "연 100억원 이내(운전 10억원, 시설자금의 50% 이내) · 정책자금 기준금리 + 0.5%p(변동) · " + TERM, **LOAN},
    527: {"name": "제조혁신·생산고도화융자 – Net-Zero 유망기업", "benefit": "연 60억원 이내(운전 5억원) · 정책자금 기준금리 + 0.5%p(변동) · " + TERM, **LOAN},
    528: {"name": "성장기업회사채발행지원금융(P-CBO)", "target": "회사채 신용평가 B+등급 이상의 외부감사 대상 중기업", "benefit": "회사채를 유동화해 대규모 자금 조달 지원 · 조건과 절차는 추후 공고", **{k: v for k, v in LOAN.items() if k != "start"}, "period": "’27.3월 이내 별도 공고"},
    529: {"name": "사업전환융자 (일반)", "benefit": "연 100억원 이내(운전 5억원) · 정책자금 기준금리(변동) · 시설 10년(거치 담보 5년·신용 4년) / 운전 6년(거치 3년)", **LOAN},
    530: {"name": "사업전환융자 (사업재편·통상변화대응)", **LOAN},
    531: {"name": "구조개선융자", "benefit": "일반 운전 3년간 10억원 이내 · 정책자금 기준금리 / 선제적 자율구조개선 연 60억원(운전 3년간 15억원) 이내 · 2.5% 고정금리", **LOAN},
    532: {"name": "재창업융자", "stage": "예비 · 재도전", "benefit": "연 60억원 이내(운전 5억원, 성실경영 심층평가 통과 시 10억원) · 정책자금 기준금리(변동), 심층평가 통과 시 - 0.3%p · 시설 10년(거치 4년) / 운전 6년(거치 3년)", **LOAN},
    479: {"name": "혁신 소상공인 투자연계 (LIPS Ⅱ)", "stage": "초기 · 도약", "target": "업력 1년 이상으로 민간 투자를 받은 소상공인"},
    509: {"stage": "초기 · 도약"},
    566: {"name": "스마트공장 구축 – 정부일반형", "target": "국내 중소·중견 제조기업(공급기업과 컨소시엄)", "benefit": "428개 과제 · 최대 2억원 · 총사업비 50~70% · 9개월"},
    568: {"name": "스마트공장 구축 – 제조AI특화", "target": "국내 중소·중견 제조기업(공급기업과 컨소시엄)", "benefit": "500개 과제 · 최대 2억원 · 총사업비 50~70% · 9개월"},
    573: {"name": "로봇활용 제조혁신 지원", "target": "국내 중소·중견 제조기업(로봇 공급기업과 컨소시엄)", "benefit": "191개 내외 · 최대 2억 5천만원 · 총사업비 50% · 로봇 자동화 설치, 엔지니어링·안전 컨설팅",
          "period": "2026.12.11 ~ 2027.1.21 17:00", "start": "202612110000", "end": "202701211700", "url": MSS + "1073236", "source": "중기부 공고 제2026-662호"},
}
for i in (566, 568):
    DETAIL[i].update(period="2026.12.7 ~ 2027.1.6 17:00", start="202612070000", end="202701061700", url=MSS + "1072666", source="중기부 공고 제2026-637호")
# 통합공고에 없는 사업
EXTRA = [
    {"name": "신성장 분야 혁신기업 육성", "region": "전국", "district": "", "stage": "초기 · 도약", "form": "멘토링·교육 · 사업화패키지", "host": "중소벤처기업부",
     "agency": "중소벤처기업진흥공단", "contact": "055-751-9277", "target": "신안보·제약바이오·기후테크·K-소비재 분야 중소기업 중 최근 3년 매출 또는 고용이 연평균 5% 이상 늘었거나 성장잠재력 기준을 충족한 기업",
     "benefit": "약 3천만원 상당 전문 컨설팅 · 사업화·금융·수출·인력·R&D 지원사업 배정과 우대 · 기본 2년, 최대 5년 | 개요: 300개사를 선정해 글로벌 선도기업으로 육성",
     "period": "2026.12.7 ~ 2026.12.30 18:00", "url": MSS + "1073062", "source": "중기부 공고 제2026-655호", "start": "202612070000", "end": "202612301800"},
    {"name": "5극3특 성장엔진 사업화 지원", "region": "전국", "district": "", "stage": "초기 · 도약", "form": "사업화패키지", "host": "중소벤처기업부 (지역혁신정책과)",
     "agency": "중소기업기술정보진흥원 (지역특화사업실)", "contact": "1357", "target": "비수도권 7개 권역의 지역주력산업 중소기업 2개사 이상 컨소시엄",
     "benefit": "컨소시엄당 연 최대 5억원, 최대 2년간 10억원 · 자기부담 20% 이상 | 개요: 권역별 지역주력산업의 공동 사업화를 지원",
     "period": "2027.1.11 09:00 ~ 2027.1.22 18:00", "url": MSS + "1073477", "source": "중기부 공고 제2026-682호", "start": "202701110900", "end": "202701221800"},
    {"name": "제조기반기업 공정자동화 구축 지원", "region": "전국", "district": "", "stage": "초기 · 도약", "form": "사업화패키지", "host": "중소벤처기업부",
     "agency": "국가뿌리산업진흥센터", "contact": "02-2183-1624", "target": "국내 중소 제조기업(자동화 공급기업과 컨소시엄)",
     "benefit": "127개 내외 · 최대 9,500만원 · 총사업비 50% 이내 · 신규 자동화 설비 구축, 기존 설비 고도화",
     "period": "2026.12.11 ~ 2027.1.21 17:00", "url": MSS + "1073326", "source": "중기부 공고 제2026-677호", "start": "202612110000", "end": "202701211700"},
]


def detail(catalog):
    """통합공고 뒤에 확인한 세부 조건을 얹는다."""
    names = {p["name"]: p for p in catalog}
    national = {p["name"]: p for p in catalog if p["region"] == "전국"}
    ids = {p["id"]: p for p in catalog}
    for key, change in DETAIL.items():
        (ids[key] if isinstance(key, int) else national[key]).update(change)
    for extra in EXTRA:
        if extra["name"] in names:
            names[extra["name"]].update(extra)
        else:
            catalog.append({"id": max(p["id"] for p in catalog) + 1, **extra})
    return catalog


def separate(fresh):
    """한 공고 아래 사업이 여럿이면 사업 이름으로 구분한다."""
    groups = collections.defaultdict(list)
    for p in fresh:
        groups[p["region"], p["district"], p["name"]].append(p)
    for group in groups.values():
        if len(group) > 1 and len({p["project"] for p in group}) == len(group):
            for p in group:
                p["name"] = p["project"]
    return fresh


def plain(text):
    return re.sub(r"20\d\d년도?|[‘’']\d\d년?|모집|공고|참여|창업기업|지원사업|사업|[^가-힣A-Za-z0-9]", "", text)


def alike(new, old):
    if new["region"] != old["region"] and old["region"] not in new["region"].split(" · "):
        return 0
    if (new["district"] or "") != (old["district"] or ""):
        return 0
    b = plain(old["name"])
    return max((difflib.SequenceMatcher(None, plain(a), b).ratio() for a in (new["name"], new["project"]) if plain(a) and b), default=0)


def merge(catalog, fresh):
    past = [p for p in catalog if re.match(r"202[67] 통합공고", p["source"])]
    pairs = sorted(((alike(n, p), i, p["id"]) for i, n in enumerate(fresh) for p in past), key=lambda x: (-x[0], x[1], x[2]))
    match, used = {}, set()
    for score, i, pid in pairs:
        if score < .8:
            break
        if i not in match and pid not in used:
            match[i] = pid
            used.add(pid)
    by_id = {p["id"]: p for p in catalog}
    following = max(by_id) + 1
    office = lambda s: re.sub(r"\(.*|\s|㈜|주식회사|재단법인", "", re.sub(r"^\((?:재|주|사)\)", "", s))
    for i, new in enumerate(fresh):
        new = {k: v for k, v in new.items() if k != "project"}
        if i in match:
            old = by_id[match[i]]
            same = office(old["agency"]) == office(new["agency"])
            private = re.search(r"@|01[016789]-\d{3,4}-\d{4}", old["contact"])
            new["contact"] = old["contact"] if same and not private else ""
            new["url"] = old["url"] if same and old["url"] else new["url"]
            by_id[old["id"]] = {"id": old["id"], **new}
        else:
            by_id[following] = {"id": following, **new}
            following += 1
    return list(by_id.values()), match


def write(catalog):
    rows = [json.dumps(p, ensure_ascii=False, separators=(",", ":")) for p in catalog]
    OUT.write_text("[\n" + ",\n".join(rows) + "\n]\n", encoding="utf8", newline="\n")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf8")
    catalog = json.loads(OUT.read_text(encoding="utf8"))
    fresh = separate([p for p in (program(*row) for row in extract(sys.argv[1])) if p])
    merged, match = merge(catalog, fresh)
    merged = detail(merged)
    print("2027년 사업", len(fresh), "· 이어 붙임", len(match), "· 새로 추가", len(merged) - len(catalog))
    if "--dry" in sys.argv:
        by_id = {p["id"]: p for p in catalog}
        for i, p in enumerate(fresh):
            print(i, p["region"], p["district"], "|", p["name"], "|", p["stage"], "|", p["period"], "|", by_id[match[i]]["name"] if i in match else "+")
    else:
        write(merged)
