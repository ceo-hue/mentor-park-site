"""사업마다 주관기관과 운영사를 정리한다 (public/support/roles.json). 검색과 상세 화면이 읽는다 (src/app/support/relations.ts).

  python -I scripts/build-roles.py

- 원자료는 scripts/support-roles/: links.json 통합마스터.xlsx의 운영사 연결, notices.json 공고문에서 읽은 것

- 주관기관: 사업을 맡은 곳(부처 · 지자체 · 공모에 뽑힌 기관). 운영사: 창업자를 실제로 만나는 곳. 모든 사업에 두 칸을 둔다.
- 지역마다 맡은 곳이 다른 사업(중장년센터 · 창업패키지 · 팁스)은 runs에 한 곳씩 적고, 주관기관이 다르면 줄마다 lead를 둔다.
- by: 어떻게 알았나. notice 공고에 적힘 · read 공고문을 읽음 · contact 문의처 · list 발표 명단 · self 주관기관이 직접 하는 사업 · past 지난 공고
- 운영사를 모르면 runs를 비워 둔다. 짐작으로 채우지 않는다.
- 같은 것으로 알아듣는 이름(줄임말 · 옛 이름)은 scripts/support-names.json에 적는다: 기관은 orgs[].alias, 사업은 names.
"""
import collections, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "public/support"
load = lambda p: json.loads(Path(p).read_text(encoding="utf-8"))

SIDO = {"서울특별시": "서울", "서울시": "서울", "부산광역시": "부산", "부산시": "부산", "대구광역시": "대구", "인천광역시": "인천", "광주광역시": "광주", "대전광역시": "대전",
        "울산광역시": "울산", "세종특별자치시": "세종", "세종시": "세종", "경기도": "경기", "강원특별자치도": "강원", "강원도": "강원", "충청북도": "충북", "충청남도": "충남",
        "전북특별자치도": "전북", "전라북도": "전북", "전라남도": "전남", "전남광주통합특별시": "전남", "경상북도": "경북", "경상남도": "경남", "제주특별자치도": "제주"}
FULL = {"서울": "서울특별시", "부산": "부산광역시", "대구": "대구광역시", "인천": "인천광역시", "광주": "전남광주통합특별시", "전남": "전남광주통합특별시", "대전": "대전광역시", "울산": "울산광역시",
        "세종": "세종특별자치시", "경기": "경기도", "강원": "강원특별자치도", "충북": "충청북도", "충남": "충청남도", "전북": "전북특별자치도", "경북": "경상북도", "경남": "경상남도", "제주": "제주특별자치도"}
# 줄여 쓴 이름과 옛 이름
ALIAS = {"중기부": "중소벤처기업부", "과기정통부": "과학기술정보통신부", "산업통상자원부": "산업통상부", "여성가족부": "성평등가족부", "중진공": "중소벤처기업진흥공단", "소진공": "소상공인시장진흥공단",
         "신보": "신용보증기금", "기보": "기술보증기금", "지역신보": "지역신용보증재단", "NIPA": "정보통신산업진흥원", "SEN": "소셜엔터프라이즈네트워크", "MYSC": "엠와이소셜컴퍼니", "농정원": "농림수산식품교육문화정보원",
         "포항대": "포항대학교", "전북대": "전북대학교", "홍익대": "홍익대학교", "한성대": "한성대학교", "한국기술교육대직업능력심사평가원": "직업능력심사평가원", "인제대": "인제대학교", "키스트이노베이션": "키스트이노베이션",
         "소진공지역센터": "소상공인시장진흥공단", "중진공지역본": "중소벤처기업진흥공단", "중진공지역본지부": "중소벤처기업진흥공단", "성북구상공회": "서울상공회의소 성북구상공회", "서울상공회의소성북구상공회": "서울상공회의소 성북구상공회",
         "전북경제통상진흥원": "전북특별자치도경제통상진흥원", "충북과학기술혁신원": "충북과학기술혁신원", "국립경국대학교": "경국대학교", "국립군산대학교": "군산대학교", "국립창원대학교": "창원대학교",
         "엔피프틴파트너스": "글리처파트너스", "글리처파트너스엔피프틴파트너스": "글리처파트너스", "지스트기술지주": "광주과학기술원", "포항공과대학교산학협력단": "포항공과대학교", "KAIST창업원": "한국과학기술원", "KTR": "한국화학융합시험연구원", "KOICA": "한국국제협력단", "창업보육협회": "한국창업보육협회", "KOTRA경기북부지원본부": "대한무역투자진흥공사", "KOTRA경기북부지원": "대한무역투자진흥공사", "농협중앙회제주지역": "농협중앙회", "KOTRA": "대한무역투자진흥공사", "농협중앙회제주지역본부": "농협중앙회",
         "대덕이노폴리스벤처협회": "이노폴리스벤처협회", "제주경제통상진흥원": "제주특별자치도경제통상진흥원", "성남산업진흥재단": "성남산업진흥원", "MYSC등운영파트너": "엠와이소셜컴퍼니", "여성기업종합지원센터": "여성기업종합지원센터",
         "인제대": "인제대학교", "경기도기업전시센터": "킨텍스", "경기도기업전시지원센터": "킨텍스", "고용센터": "고용노동부", "고용24": "고용노동부", "지방병무청": "병무청"}
BROKEN = [("국민체육 진흥공단", "국민체육진흥공단"), ("부산경남패션 봉제산업", "부산경남패션봉제산업"), ("충북광역여성 새로일하기", "충북광역여성새로일하기"), ("강원 창조경제혁신센터", "강원창조경제혁신센터"),
          ("소셜 엔터프라이즈 네트워크", "소셜엔터프라이즈네트워크"), ("전남 바이오진흥원", "전남바이오진흥원")]
GOV = re.compile(r"^(중소벤처기업부|농림축산식품부|문화체육관광부|방위사업청|통일부|해양수산부|과학기술정보통신부|국토교통부|교육부|기후에너지환경부|금융위원회|법무부|보건복지부|지식재산처|고용노동부|병무청|국세청|산업통상부|방송미디어통신위원회|산림청|농촌진흥청|국가보훈부|성평등가족부|행정안전부|\S+지방중소벤처기업청)$")
# 시설 이름인데 센터로 끝나지 않는 곳
SPOT = re.compile(r"서초창업스테|the꿈|청년창업취업지원센터|창업디딤터|창업카페|DDM청년|성동벤처밸리|스테이지나인|스퀘어브릿지", re.I)
# 공고의 이름과 문의처만 보면 분명한데 규칙으로는 읽히지 않는 사업
KNOWN = {554: "벤처기업협회", 556: "이노비즈협회", 985: "경국대학교", 1079: "한국능률협회", 597: "한국사회적기업진흥원", 609: "기술보증기금", 1479: "기술보증기금", 1138: "주식회사 쉼", 1296: "경북신용보증재단"}
VAGUE = re.compile(r"(미정|예정|연결\)|문의\)?|\d+호|운용사|지정 운영기관|소재 ?종합대학교?|운영 파트너가 정함)$|^(기업|안동형|상주캠퍼스|고양|화성|양주|시흥|포천|파주|안성|남양주|업종|주)$|^(공모|별도|선정|미정|추후|직접수행|시행사|권역|지역별|22개|각|해당|기초자치단체|광역자치단체|중소기업$|훈련기관|공동훈련센터|HRD|병역일터|사업장 소재지|공공기관|등록|업종)")
DEPT = re.compile(r"(과|팀|실|계|국|본부|담당|담당관|정책관|부서|추진단|유치단|기획단|정책단|부|창구|상담실|상황실|콜센터|영업점|사무소|지점|지부|지사|출장소|분사무소|군청|시청|구청|도청|행정복지센터|보건소)$")
ORG = re.compile(r"(재단|진흥원|진흥공단|협회|협의회|중앙회|경영자총|연합회|조합|상공회|상공회의소|공단|공사|연구원|연구소|테크노파크|대학교|대학|과학기술원|센터|사업단|지원단|협력단|기술지주|법인|주식회사|㈜|\([주사재]\)|챌린지|허브|플라자|캠퍼스|투자원|기금|파트너스|벤처스|개발원|산학융합원|평가원|거점|마루|스페이스|밸리)")
BANK = re.compile(r"은행|농협|신협|새마을금고|수협|카드|콜센터|통합콜|읍.?면|주민센터|행정복지센터|안내|누리집|홈페이지|이메일")
# 시·군·구가 두는 기관: 따로 운영사가 있는 것이 아니다
OWN = re.compile(r"^고용센터|시민행복콜|농업기술센터|농업기술원|일자리(종합)?센터$|행정복지센터|보건소|평생학습")
PLACE = re.compile(r"(센터|허브|플라자|공간|랩|LAB|캠프|스페이스|발전소|마루|꿈터|오피스|사무실|청년청|둥지|거점|타워|밸리|\+)$", re.I)
REAL = re.compile(r"창조경제혁신센터|지식재산센터|소상공인지원센터|인력개발센터|새로일하기센터|새일센터|스마트제조혁신|여성기업종합지원센터|통합지원센터|사회적경제|사회적기업|장애인기업종합|오렌지플래닛|서울글로벌센터|중간지원|디자인센터|킨텍스|엑스코|투자지원센터|경기도기업전시|디자인진흥원|산림복지")
UNI = re.compile(r"([가-힣A-Z]{1,14}?(?:대학교|과학기술원))(?:\s*(세종|국제|에리카|ERICA|WISE|글로컬)\s*캠퍼스)?")


def key(name):
    n = re.sub(r"[（）]", lambda m: "(" if m[0] == "（" else ")", name)
    while True:
        m = re.sub(r"\([^()]*\)", "", n)
        if m == n: break
        n = m
    return re.sub(r"주식회사|재단법인|사단법인|유한회사|유한책임회사|㈜|[\s·.,()\-/‧ㆍ＆&]", "", n).lower()


class Orgs:
    """기관 하나에 줄 하나. 대학의 산학협력단 · 창업지원단 · 보육센터는 그 대학으로 모은다."""
    def __init__(self):
        inst, unis, inv = load(DATA / "institutions.json"), load(DATA / "universities.json"), load(DATA / "investors.json")
        self.inv = {}
        for i in inv if isinstance(inv, list) else next(v for v in inv.values() if isinstance(v, list)): self.inv.setdefault(key(i["name"]), i)
        self.unis = {key(u["name"]): u for u in unis}
        self.kaist = next((u for u in unis if u["name"] == "KAIST"), {})
        self.uni_of = {n: u for u in unis for n in u.get("insts", [])}
        self.inst = {}
        for i in inst["institutions"]: self.inst.setdefault(key(i["name"]), i)
        self.local = {(r["region"], r["district"].split()[-1]): r for r in inst["local"]}
        self.rows, self.seen = [], {}

    def add(self, name, kind, **more):
        name = re.sub(r"\s*(㈜|\(주\)|주식회사|\(재\)|\(사\)|^재단법인|^사단법인|^[재사]\))\s*", "", name).strip()
        if kind == "정부·지자체" and not more.get("region"): name = name.replace(" ", "")
        for a, b in BROKEN: name = name.replace(a, b)
        k = key(name)
        if k not in self.seen:
            self.seen[k] = len(self.rows) + 1
            self.rows.append({"id": len(self.rows) + 1, "name": name, "type": kind, **{a: b for a, b in more.items() if b}})
        return self.seen[k]

    def town(self, region, district):
        d = district.split()[-1] if district else ""
        if region == "부산" and d == "진구": d = "부산진구"
        if region == "광주 · 전남": region = "광주"
        full = FULL.get(region, region)
        if region == "광주" and not d: full = "전남광주통합특별시"
        return self.add(f"{full} {d}".strip(), "정부·지자체", region=region, district=d)

    def find(self, raw):
        """이름 하나 → 기관 번호. 시설 이름이면 (None, 시설)"""
        name = re.sub(r"^[^\[\]]*\]\s*", "", re.sub(r"\s+", " ", raw)).strip(" ,/·‧ㆍ-*※:[]")
        name = re.sub(r"([가-힣]{2})대(?= ?(산학협력단|창업보육센터|창업지원단)|$)", r"\1대학교", name) if "대학" not in name.split("산학")[0] and "대구" not in name else name
        if re.match("KAIST|한국과학기술원", name): return self.add("한국과학기술원", "대학", site=self.kaist.get("id"), region=self.kaist.get("region"), home=self.kaist.get("home")), ""
        name = re.sub(r"(인력개발센터)\s.*", r"\1", name)
        if "청년창업사관학교" in name: return self.add("중소벤처기업진흥공단", "진흥원·공공기관"), name
        name = re.sub(r"^재\)", "(재)", name)
        k = key(name); k = key(ALIAS.get(k) or ALIAS.get(k.upper()) or name)
        if len(k) < 2 and not re.search("주식회사|㈜", raw): return None, ""
        squeeze = name.replace(" ", "")
        m = UNI.search(re.sub(r"\([^()]*\)|\s", "", name))
        if k in map(key, ALIAS.values()) and not m: name = next(v for v in ALIAS.values() if key(v) == k)
        if m and "병원" not in name and "직업능력" not in name and "기술지주" not in squeeze or k in self.unis:
            u = key(m[0]) if m else k
            u = key(ALIAS.get(u, u))
            hit = self.unis.get(u) or next((v for n, v in self.unis.items() if u.startswith(n) or n == re.sub("^국립", "", u)), None)
            full = hit["name"] if hit else re.sub(r"산학협력단$", "", m[0] if m else name)
            return self.add(full, "대학", site=hit and hit["id"], region=hit and hit["region"], home=hit and hit.get("home")), ""
        i = self.inst.get(k) or next((v for n, v in self.inst.items() if len(k) >= 6 and (n.startswith(k) or k.startswith(n) and len(n) >= 6)), None)
        if i and i["id"] in self.uni_of and "기술지주" not in squeeze:
            u = self.uni_of[i["id"]]; return self.add(u["name"], "대학", site=u["id"], region=u["region"], home=u.get("home")), ""
        clean = re.sub(r"\s*\([^()]*\)", "", i["name"] if i else name).strip() or name
        if SPOT.search(squeeze): return None, clean
        if REAL.search(squeeze) or re.search(r"\((재|사|주)\)|㈜|주식회사", raw): pass
        elif PLACE.search(k) and not re.search("테크노파크", k) and (not i or i["cat"] in ("창업보육센터", "메이커스페이스", "특화창업센터")): return None, clean
        return self.add(clean, self.kind(clean, i, k), site=i and i["id"], firm=(self.inv.get(k) or {}).get("id"), region=(i or self.inv.get(k) or {}).get("region"), home=(i or self.inv.get(k) or {}).get("home")), ""

    def kind(self, name, i, k):
        if "창조경제혁신센터" in k: return "창조경제혁신센터"
        if "테크노파크" in k: return "테크노파크"
        if GOV.match(k): return "정부·지자체"
        # 투자도 하는 진흥원 · 융합원 · 대학은 투자사가 아니라 제 유형으로 둔다
        if re.search(r"(진흥원|융합원|여성기업종합지원센터)$", name): return "진흥원·공공기관"
        if name.endswith("대학교"): return "대학"
        if k in self.inv: return "투자사"
        if re.search(r"협회|연합회|조합|상공회|네트워크|정몽구|아산나눔|청년기업가정신|사회적가치", name): return "협회·단체"
        if i and i["cat"] in ("공공진흥원", "금융·보증육성", "지식재산센터", "소상공인지원센터"): return "진흥원·공공기관"
        if i and i["cat"] in ("협회·단체",): return "협회·단체"
        if re.search(r"진흥원|공단|공사|재단|기금|연구원|연구소|개발원|투자원|융합원|평가원|추진단|혁신원|기술원|지식재산센터|한국벤처투자|산업은행|지원센터$|정보원|투자진흥공사|추진단$|협력단$|국가과학기술연구회|위원회$|지혜의숲|강소특구|사회적경제|킨텍스|엑스코", name): return "진흥원·공공기관"
        if re.search(r"사단|법인|센터$|학교$|사업단$|지원단$", name): return "협회·단체"
        return "민간 운영사"


def split(text):
    """"기관/부서", "기관, 기관", "기관 · 기관"을 나눈다. 괄호 안의 기호는 건드리지 않는다"""
    out, depth, cur = [], 0, ""
    for c in text:
        depth += (c in "(（") - (c in ")）")
        if depth <= 0 and c in "/,·‧→": out.append(cur); cur = ""
        else: cur += c
    return [x.strip() for x in out + [cur] if x.strip()]


def lead_of(p, orgs):
    host = p["host"]
    if p["district"] or any(host.startswith(s) for s in SIDO):
        inner = re.match(r"\S+(?:시|도)\s+([가-힣]{1,4}(?:시|군|구))청?(?=$|[\s/(])", host)
        return orgs.town(p["region"], p["district"] or (inner[1] if inner and inner[1] not in SIDO else ""))
    for part in split(re.sub(r"\([^()]*\)", "", host)):
        k = key(part)
        if re.search(r"^[가-힣]+(시|군|구)(청)?$", part) and len(part) < 7: return orgs.town(p["region"], p["district"] or part.removesuffix("청"))
        if DEPT.search(part) and not re.search(r"(부|청|처)$", part): continue
        o, _ = orgs.find(re.sub(r"\s*등록$", "", ALIAS.get(k, part)))
        if o: return o
    return orgs.town(p["region"], p["district"]) if p["region"] != "전국" else None


def is_town(part, p):
    """그 지자체 자신이거나 그 부서인가"""
    q = re.sub(r"\([^()]*\)", "", part).strip(); t = re.sub(r"\s", "", q)
    if re.search(r"KOTRA|중앙회|스마트제조혁신추진단|경영자총|상공회의소|인력개발센터", t): return False
    if OWN.search(t): return True
    d = (p["district"].split() or re.findall(r"^\S*?([가-힣]{1,4}(?:시|군|구))(?:청)?(?=/|$|\s)", p["host"]) or [""])[-1]
    if d and re.match(rf"(\S*(시|도))?\s?{d}(청)?(\s|$)", q) and not re.search(r"재단|진흥원|공단|협회|대학|조합|㈜|센터|상공회|연구원", q): return True
    if re.fullmatch(r"[가-힣]{1,4}(시|군|구)(청)?", t) and len(t) > 2: return True
    if t in SIDO or d and re.fullmatch(rf"(.*시|.*도)?{d}(청)?", t): return True
    if DEPT.search(t) and not re.search(r"재단|진흥원|공단|테크노파크|협회|대학|조합|㈜|주식회사|혁신센터|연구원|투자원", t): return True
    return False


def runs_from(text, p, orgs):
    """운영사, 시설, 지자체가 직접 하는가"""
    found, places, own = [], [], False
    text = re.sub(r"[·ㆍ‧](?=\S*(사업단|캠퍼스))", " ", text)
    for m in re.finditer(r"\(((?:\([재사주]\)|㈜)?[^()]{4,}?(?:재단|협회|대학교|네트워크|산학협력단|장학회))\)", text):      # 전담기관 (실제 운영기관)
        o, _ = orgs.find(m[1])
        if o: return [o], [], False
    parts = split(text)
    if "/" in text and len(parts) > 1:
        strong = [x for x in parts[1:] if re.search(r"대학교?|㈜|\(주\)|재단|협회|진흥원|공단|상공회|장학회|테크노파크", x) and not re.search(r"(팀|실|과|본부|사업단|지점)$", x)]
        parts = parts[:1] + strong if not is_town(parts[0], p) else parts
    if len(parts) > 1 and any("대학" in x for x in parts[1:]): parts = [x for x in parts if not re.search(r"^창업진흥원|창업보육협회", x)]
    for part in parts:
        if VAGUE.search(part) or not re.search("[가-힣A-Za-z]", part): continue
        if is_town(part, p):
            own = True; inner = re.search(r"(\S*(?:센터|허브|플라자|LAB|마루|꿈터))", part)
            if inner and not DEPT.search(part) and not OWN.search(part): places.append(inner[0])
            continue
        q = re.sub(r"\s*(남부사업본\s*부|창업보육센터 매니저.*|지점|지부|본부)$", "", part)
        o, place = orgs.find(q)
        if o and o not in found: found.append(o)
        elif place: places.append(place)
    return found, places, own


def contact_parts(contact):
    c = re.sub(r"[\u00ad]", "", contact)
    c = re.sub(r"[\w.\-]+@[\w.\-]+|https?://\S+|\b[\w.\-]+\.(?:kr|com|net|org)\S*", " ", c)
    c = re.sub(r"[☎☏✉📞]|\(?\+?\d[\d\-–—­~() ]{6,}\d(?:\s*[,~/]\s*\d{1,4})*\)?", " / ", c)
    out = []
    for seg in re.split(r"\s*/\s*|\s*,\s*|;|※", c):
        seg = re.sub(r"^\W+|\((?:신청|추천|보증|접수|문의|전화)[^)]*\)|(문의처?|접수처?|담당자|전화|매니저|대표번호|대표|내선|팩스|FAX|TEL|또는|및)\s*[:：]?\s*$", "", seg.strip(), flags=re.I).strip()
        seg = re.sub(r"\s+[가-힣]{2,4}\s*(대리|주임|과장|팀장|매니저|책임|주무관|선임|연구원|담당자?)$", "", seg)
        if 2 < len(seg) < 45: out.append(seg)
    return out


def main():
    raw = Path(__file__).with_name("support-roles")
    links, notices = load(raw / "links.json"), load(raw / "notices.json")
    programs, orgs = load(DATA / "programs.json"), Orgs()
    roles = {}
    for p in programs:
        opening = bool(re.search(r"공모|별도 ?선정|미정|선정된", p["agency"]))
        r = roles[p["id"]] = {"lead": lead_of(p, orgs), "runs": []}
        agency = p["agency"].replace("\u00ad", "").strip()
        def put(ids, by, **more):
            for o in ids: r["runs"].append({"org": o, "by": by, **more})
        if p["id"] in KNOWN: agency = KNOWN[p["id"]]
        found, places, own = runs_from(agency, p, orgs) if agency not in ("", "-") else ([], [], False)
        if agency == "직접수행": own = True
        if found: put(found, "notice")
        elif own: put([r["lead"]], "notice")
        if places: r["place"] = places[0]
        if opening and not r["runs"]: r["open"] = 1      # 운영사를 공모로 뽑는 사업
        if not r["runs"] and not opening:
            f, pl, ow = [], [], False
            for seg in contact_parts(p["contact"]):
                if BANK.search(seg) and not re.search("신용보증재단", seg): continue
                head = key(seg.split()[0])      # "크립톤 지역창업생태계팀": 앞말이 아는 회사 · 기관이면 그곳의 부서다
                firm = len(head) >= 3 and (head in orgs.inv or head in orgs.inst) and not re.search(r"(시|군|구|도)청?$", head)
                if firm: seg = seg.split()[0]
                elif is_town(seg, p): ow = True; continue
                elif not ORG.search(seg): continue
                o, place = orgs.find(re.sub(r"\s+\S*(지점|지부|본부|팀|과|실|부|단)$", "", seg))
                if o and o not in f: f.append(o)
                elif place: pl.append(place)
            if f: put(f, "contact")
            elif pl: r.setdefault("place", pl[0])      # 시설 이름만 알 때는 운영사를 비워 둔다
            elif ow and not places: put([r["lead"]], "contact")
        if not r["runs"] and not r.get("place") and p["region"] == "전국" and r["lead"] and orgs.rows[r["lead"] - 1]["type"] != "정부·지자체":
            put([r["lead"]], "self")
    # 발표된 명단과 센터별 운영사
    loose = []
    by_id = {p["id"]: p for p in programs}
    for l in links:
        o, place = orgs.find(l["org"])
        if not o: o = orgs.add(l["org"], orgs.kind(l["org"], None, key(l["org"])))
        run = {"org": o, "by": "list", "year": l["year"], **({"place": l["place"]} if l["place"] else {}), **({"url": l["url"]} if l["url"] else {}), **({"part": l["part"]} if l["part"] else {})}
        if l["same"]: run["lead"] = o
        elif l["lead"]:
            m = re.match(r"(\S*?(?:특별시|광역시|특별자치시|특별자치도|도|시))?\s*(\S+(?:시|군|구))?(?:청)?$", l["lead"])
            lo = None
            if re.search(r"(시|군|구|도)(청)?$", l["lead"]) and "대학" not in l["lead"]:
                d = l["lead"].split()[-1]; d = d[:-1] if d.endswith("청") else d
                lo = orgs.town(l["region"], "" if d in SIDO else d)
            else: lo, _ = orgs.find(l["lead"])
            if lo: run["lead"] = lo
        ids = [i for i in l["ids"] if i in by_id]
        if not ids: loose.append({"name": l["name"], "region": l["region"], **run}); continue
        for i in ids:
            r = roles[i]
            if l["one"] and run.get("lead"): r["lead"] = run["lead"]
            if l["one"]:      # 센터 하나짜리 사업: 확인된 운영사로 바꾼다
                r["runs"] = [x for x in r["runs"] if x["by"] == "list"]; r["place"] = l["place"] or r.get("place", "")
            if not any(x["org"] == o and x.get("place") == run.get("place") and x.get("part") == run.get("part") for x in r["runs"]): r["runs"].append(dict(run))
    for i, n in notices.items():
        r = roles.get(int(i))
        if not r: continue
        ids = [orgs.find(x)[0] or orgs.add(x, orgs.kind(x, None, key(x))) for x in n["orgs"]]
        if ids: r["runs"] = [{"org": o, "by": "read", "quote": n["quote"], "url": n["url"]} for o in ids]
        elif n.get("own"): r["runs"] = [{"org": r["lead"], "by": "read", "quote": n["quote"], "url": n["url"]}]
    # 전국 사업: 명단이 있으면 관리만 맡은 전담기관은 운영사에서 뺀다. 같은 기관이 두 번 적힌 줄도 합친다
    manage = {orgs.seen.get(key(n)) for n in ("창업진흥원", "중소기업기술정보진흥원", "소상공인시장진흥공단", "과학기술사업화진흥원", "한국농업기술진흥원", "국민체육진흥공단")}
    for r in roles.values():
        if sum(x["by"] == "list" for x in r["runs"]) > 2: r["runs"] = [x for x in r["runs"] if x["by"] == "list" or x["org"] not in manage]
        once = {}
        for x in r["runs"]:
            k = (x["org"], x.get("place") if x["org"] in (orgs.seen.get(key("중소벤처기업진흥공단")),) else "")
            if k not in once: once[k] = x
            elif x.get("part") and x["part"] not in once[k].get("part", ""): once[k]["part"] = " · ".join(filter(None, [once[k].get("part"), x["part"]]))
        r["runs"] = list(once.values())
    # 시설 이름만 적힌 사업: 같은 시설을 누가 운영하는지 다른 자료에서 찾는다
    def spot(name, region, district):
        d = district.split()[-1] if district else ""; n = key(name)
        for w in (*SIDO, d + "청", d, d[:-1] if len(d) > 2 else ""):
            if w and n.startswith(w) and len(n) - len(w) >= 6: n = n[len(w):]
        return n
    where = []
    for l in links:
        o, _ = orgs.find(l["org"])
        town = (re.findall(r"([가-힣]{1,4}(?:시|군|구))청?$", l["lead"]) or [""])[0]
        if o and l["place"]: where += [(l["region"], town, spot(x, l["region"], town), o, l) for x in {l["place"], re.sub(r"\(.*", "", l["place"])}]
    for p in programs:
        r = roles[p["id"]]
        if r["runs"] or not r.get("place"): continue
        d = p["district"].split()[-1] if p["district"] else ""
        n = spot(r["place"], p["region"], d)
        # since: 그해에 운영사가 바뀐 시설. 그 전에 끝난 공고에는 지금 운영사를 붙이지 않는다
        hit = next((w for w in where if not (w[4].get("since") and p.get("end", "9")[:4] < w[4]["since"]) and w[0] == p["region"] and (not d or not w[1] or d == w[1]) and len(n) >= 5 and (n in w[2] or len(w[2]) >= 6 and w[2] in n) and (d and d == w[1] or len(n) >= 7)), None)
        if hit: r["runs"] = [{"org": hit[3], "by": "list", "year": hit[4]["year"], "place": hit[4]["place"], **({"url": hit[4]["url"]} if hit[4]["url"] else {})}]
    # 올해 공고에 운영사가 없으면 같은 사업의 지난 공고를 본다
    fam = collections.defaultdict(list)
    nm = lambda p: re.sub(r"20\d\d년?|제?\d+[차기]|상반기|하반기|추가|모집|공고|지원사업|사업|지원|운영|\W", "", p["name"])
    for p in programs:
        fam[("s", p.get("series"))].append(p) if p.get("series") else None
        fam[("n", p["region"], p["district"].split()[-1] if p["district"] else "", nm(p))].append(p)
    for p in programs:
        r = roles[p["id"]]
        if r["runs"]: continue
        same = fam.get(("s", p.get("series")), []) + fam[("n", p["region"], p["district"].split()[-1] if p["district"] else "", nm(p))]
        old = [q for q in same if q["id"] != p["id"] and roles[q["id"]]["runs"] and not any(x["by"] == "past" for x in roles[q["id"]]["runs"])]
        # 둘 다 시설 이름이 적혀 있는데 서로 다르면 다른 곳이므로 잇지 않는다
        apart = lambda q: r.get("place") and roles[q["id"]].get("place") and not (key(r["place"]) in key(roles[q["id"]]["place"]) or key(roles[q["id"]]["place"]) in key(r["place"]))
        old = [q for q in old if not apart(q)]
        if old and len(nm(p)) >= 4 or old and p.get("series"):
            q = max(old, key=lambda q: q.get("period", ""))
            r["runs"] = [{**x, "by": "past", "from": q["id"]} for x in roles[q["id"]]["runs"]]
    used = {r["lead"] for r in roles.values()} | {x[k] for r in roles.values() for x in r["runs"] for k in ("org", "lead") if x.get(k)} | {x[k] for x in loose for k in ("org", "lead") if x.get(k)}
    same = load(Path(__file__).with_name("support-names.json"))
    for name, alias in same["orgs"].items():
        for o in orgs.rows:
            if key(o["name"]) == key(name): o["alias"] = alias
    # 대학의 기술지주회사는 따로 두되 그 대학 아래에 잇는다
    unis = sorted((o for o in orgs.rows if o["type"] == "대학"), key=lambda o: -len(key(o["name"])))
    for o in orgs.rows:
        k = key(o["name"])
        if o["type"] == "대학" or "기술지주" not in k: continue
        up = next((u for u in unis if any(k.startswith(x) for x in (key(u["name"]), key(u["name"]).removesuffix("학교"), *(key(a) for a in u.get("alias", []))) if len(x) > 2)), None)
        if up: o["parent"] = up["id"]
    names = {i: n for i, n in same["programs"].items() if int(i) in roles}
    out = {"orgs": [o for o in orgs.rows if o["id"] in used], "names": names, "programs": {str(i): r for i, r in roles.items()}, "waiting": loose}
    (DATA / "roles.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("기관", len(out["orgs"]), dict(collections.Counter(o["type"] for o in out["orgs"])))
    print("사업", len(roles), "주관 없음", sum(not r["lead"] for r in roles.values()), "운영사 없음", sum(not r["runs"] for r in roles.values()), "사이트에 없는 사업의 운영사", len(loose))
    print("근거", dict(collections.Counter(r["runs"][0]["by"] if r["runs"] else "없음" for r in roles.values())))


sys.stdout.reconfigure(encoding="utf-8")
main()
