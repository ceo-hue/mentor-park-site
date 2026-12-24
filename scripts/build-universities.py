"""대학마다 맡고 있는 창업 지원을 모은다 (public/support/universities.json).

  python -I scripts/build-universities.py

- 바탕은 지원 기관 자료(institutions.json, 2026-12)다. 산학협력단 · 창업지원단 · 기술지주로 나뉜 줄을 대학 하나로 합친다.
- 창업중심대학과 서울 캠퍼스타운은 발표된 2026년 명단으로 적는다. 해가 바뀌면 CENTER · CAMPUS 를 고친다.
  창업중심대학: 중소벤처기업부 2026-03 모집 (https://www.mt.co.kr/future/2026/03/02/2026030208355532043)
  캠퍼스타운: 서울시 2025-09-18 발표 (https://go.seoul.co.kr/news/newsView.php?id=20250918500084)
- 대학이 직접 낸 공고는 여기 적지 않는다. 화면이 공고의 수행기관 이름으로 잇는다 (schools.ts).
"""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public/support/universities.json"

CENTER = "한양대학교 성균관대학교 호서대학교 한남대학교 충북대학교 전북대학교 전남대학교 강원대학교 대구대학교 부산대학교 경상국립대학교".split()
CAMPUS = "건국대학교 경희대학교 고려대학교 광운대학교 국민대학교 동국대학교 서울대학교 서울시립대학교 숭실대학교 연세대학교 이화여자대학교 중앙대학교 한양대학교".split()
ROLES = [("early", "초기창업패키지"), ("pre", "예비창업패키지"), ("leap", "창업도약패키지"), ("bi", r"창업보육센터"),
         ("maker", r"메이커스페이스|(?:전문|일반|협업|특화)랩"), ("senior", "중장년기술창업센터"), ("solo", "1인창조기업"), ("fund", "기술지주")]
ORDER = ["center", "early", "pre", "leap", "campus", "bi", "maker", "senior", "solo", "fund"]

# 대학이 아닌 곳(병원 · 평가원 · 학교기업)과 여러 대학이 함께 세운 회사
SKIP = re.compile("병원|직업능력심사|방과후|지역대학연합|엔포유")
# 자료의 주소가 서울 사무소나 다른 캠퍼스인 대학: 본교가 있는 곳
SEAT = {"호서대학교": ("충남", "아산시"), "영산대학교": ("경남", "양산시"), "서울대학교": ("서울", "관악구"), "서울시립대학교": ("서울", "동대문구"),
        "성신여자대학교": ("서울", "성북구"), "강원대학교": ("강원", "춘천시"), "대구대학교": ("경북", "경산시"), "경국대학교": ("경북", "안동시"),
        "계명대학교": ("대구", "달서구"), "한남대학교": ("대전", "대덕구"), "배재대학교": ("대전", "서구"), "한국외국어대학교": ("경기", "용인시"), "한국영상대학교": ("세종", "세종시"), "연세대학교": ("서울", "서대문구"),
        "고려대학교 세종캠퍼스": ("세종", "세종시"), "홍익대학교 세종캠퍼스": ("세종", "세종시"), "신한대학교": ("경기", "의정부시"), "문경대학교": ("경북", "문경시")}
NAMES = {"고려대학교 세종": "고려대학교 세종캠퍼스", "홍익대학교세종캠퍼스": "홍익대학교 세종캠퍼스", "경희대학교국제캠퍼스": "경희대학교 국제캠퍼스",
         "전남대학교 여수사무소": "전남대학교 여수캠퍼스", "한양대학교에리카": "한양대학교 에리카", "강원대학교삼척": "강원대학교 삼척캠퍼스",
         "국립순천대학교": "순천대학교", "국립한밭대학교": "한밭대학교", "국립공주대학교": "공주대학교", "강원도립대학": "강원도립대학교",
         "아주대학교 365 에스파크": "아주대학교", "상명대학교 천안": "상명대학교", "한국폴리텍Ⅶ대학 부산캠퍼스": "한국폴리텍대학 부산캠퍼스",
         "한국폴리텍2대학": "한국폴리텍대학 인천캠퍼스", "연세대학교바이오헬스": "연세대학교"}
# 기관 자료에 없지만 지원사업을 직접 운영하는 대학
MORE = [("KAIST", "대전", "유성구", "https://www.kaist.ac.kr"), ("울산과학기술원(UNIST)", "울산", "울주군", "https://www.unist.ac.kr"),
        ("동양미래대학교", "서울", "구로구", "https://www.dongyang.ac.kr")]


def title(name):
    n = re.sub(r"\(.*?\)", "", name)
    n = re.sub(r"\s*주식회사|\s*기술지주(?:회사)?|\s*(?:연구)?산학협력단|\s*창업지원단", "", n).strip()
    return NAMES.get(n, n)


def main():
    sys.stdout.reconfigure(encoding="utf8")
    found = {}
    for i in json.loads((ROOT / "public/support/institutions.json").read_text(encoding="utf8"))["institutions"]:
        if not re.search("대학|과학기술원", i["name"]) or SKIP.search(i["name"]):
            continue
        name, sub = title(i["name"]), i.get("sub", "")
        s = found.setdefault(name, {"name": name, "region": "", "district": "", "runs": set(), "place": [], "tel": "", "home": "", "insts": []})
        s["insts"].append(i["id"])
        s["runs"] |= {key for key, word in ROLES if re.search(word, sub)}
        s["place"] += [p for p in i.get("place", "").split(" · ") if p and "캠퍼스타운" not in p and p not in s["place"]]
        s["region"], s["district"] = s["region"] or i["region"], s["district"] or i.get("district", "")
        s["tel"] = s["tel"] or i.get("tel", "")
        home = i.get("home", "")
        s["home"] = s["home"] or (home if "ac.kr" in home else "")  # 메이커스페이스나 협회 누리집은 대학 홈페이지가 아니다
    for name, region, district, home in MORE:
        found[name] = {"name": name, "region": region, "district": district, "runs": set(), "place": [], "tel": "", "home": home, "insts": []}
    for key, names in (("center", CENTER), ("campus", CAMPUS)):
        for name in names:
            found[name]["runs"].add(key)
    rows = []
    extra = {m[0] for m in MORE}
    for name, s in sorted(found.items(), key=lambda x: (x[1]["region"], x[0])):
        s["region"], s["district"] = SEAT.get(name, (s["region"], s["district"]))
        if not s["runs"] and name not in extra:
            print("뺌 (2026년에 맡은 사업을 확인하지 못함):", name)
            continue
        assert s["district"], name  # 지도에 있는 이름인지는 schools.test.ts 가 본다
        s["runs"] = [r for r in ORDER if r in s["runs"]]
        assert not re.search(r"@|01[016789]-\d{3,4}-\d{4}", json.dumps(s, ensure_ascii=False)), name
        rows.append({k: v for k, v in s.items() if v not in ("", [])} | {"runs": s["runs"]})
    # 공고 번호와 겹치지 않게 음수. 이름순이 아니라 기관 번호로 정해 다시 만들어도 그대로다
    for s in rows:
        s["id"] = -min(s["insts"]) if s.get("insts") else -(9001 + [m[0] for m in MORE].index(s["name"]))
    OUT.write_text("[\n" + ",\n".join(json.dumps(s, ensure_ascii=False, separators=(",", ":")) for s in rows) + "\n]\n", encoding="utf8", newline="\n")
    print("대학", len(rows), {r: sum(r in s["runs"] for s in rows) for r in ORDER})


if __name__ == "__main__":
    main()
