"""통계청 시·군·구 경계(TopoJSON)를 지원사업 지도 자료(src/app/support/korea.json)로 줄인다.

원자료: 통계청 SGIS, 공공누리 제1유형 (github.com/southkorea/southkorea-maps, kostat/2018, 단순화본)
사용법: python -I scripts/build-korea-map.py skorea-municipalities-2018-topo-simple.json src/app/support/korea.json
"""
import collections, json, math, re, sys

REGION = dict(zip("11 21 22 23 24 25 26 29 31 32 33 34 35 36 37 38 39".split(),
    "서울 부산 대구 인천 광주 대전 울산 세종 경기 강원 충북 충남 전북 전남 경북 경남 제주".split()))
METRO = {"서울", "부산", "대구", "인천", "광주", "대전", "울산", "세종"}
Q = 10000  # 좌표 단위

topo = json.load(open(sys.argv[1], encoding="utf8"))
(sx, sy), (tx, ty) = topo["transform"]["scale"], topo["transform"]["translate"]

def place(lon, lat):
    """가운데(127.8°E 35.86°N)가 0, 남북 끝이 ±1. y 는 아래로"""
    return (lon - 127.8) * .81 / 2.75, (35.86 - lat) / 2.75

arcs = []
for arc in topo["arcs"]:
    x = y = 0
    line = []
    for dx, dy in arc:
        x += dx; y += dy
        line.append(place(x * sx + tx, y * sy + ty))
    arcs.append(line)

def region_of(p):
    # 군위군은 2023년 7월 대구로 옮겨 갔다
    return "대구" if p["name"] == "군위군" else REGION[p["code"][:2]]

def district_of(name):
    if name == "세종시": return ""
    m = re.match(r"^(.+?시)(.+구)$", name)
    return m[1] if m else name

def ring_points(ring):
    out = []
    for a in ring:
        line = arcs[a] if a >= 0 else arcs[~a][::-1]
        out += line if not out else line[1:]
    return out

def area(points):
    return sum(points[i-1][0] * points[i][1] - points[i][0] * points[i-1][1] for i in range(len(points))) / 2

munis = []
users = collections.defaultdict(list)
for g in next(iter(topo["objects"].values()))["geometries"]:
    region, district = region_of(g["properties"]), district_of(g["properties"]["name"])
    rings = sorted((r for poly in g["arcs"] for r in poly), key=lambda r: -abs(area(ring_points(r))))
    # 눈에 보이지 않는 작은 섬은 뺀다. 울릉군(독도)은 모두 둔다
    rings = [r for i, r in enumerate(rings) if i == 0 or district == "울릉군" or abs(area(ring_points(r))) > 3e-5]
    munis.append((region, district, rings))
    for r in rings:
        for a in r: users[a if a >= 0 else ~a].append((region, district))

def simplify(line, tol):
    if len(line) < 3: return line
    keep = {0, len(line) - 1}
    # 닫힌 섬은 시작점에서 가장 먼 점을 하나 더 잡아 둔다
    stack = [(0, len(line) - 1)]
    if line[0] == line[-1]:
        far = max(range(len(line)), key=lambda i: math.dist(line[i], line[0]))
        keep.add(far); stack = [(0, far), (far, len(line) - 1)]
    while stack:
        a, b = stack.pop()
        (ax, ay), (bx, by) = line[a], line[b]
        dx, dy = bx - ax, by - ay
        n = dx * dx + dy * dy
        worst, at = tol * tol, -1
        for i in range(a + 1, b):
            px, py = line[i]
            t = max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / n)) if n else 0
            d = (ax + t * dx - px) ** 2 + (ay + t * dy - py) ** 2
            if d > worst: worst, at = d, i
        if at >= 0: keep.add(at); stack += [(a, at), (at, b)]
    return [line[i] for i in sorted(keep)]

ids, out_arcs, kinds = {}, [], []
for a, who in sorted(users.items()):
    metro = any(r in METRO for r, _ in who)
    regions = {r for r, _ in who}
    # 0 해안선 · 1 시도 경계 · 2 시군구 경계 · 3 한 시의 구 사이 (그리지 않는다)
    kind = 0 if len(who) == 1 else 1 if len(regions) > 1 else 2 if len(set(who)) > 1 else 3
    line = simplify(arcs[a], .0007 if metro else .0016)
    flat, px, py = [], 0, 0
    for x, y in line:
        x, y = round(x * Q), round(y * Q)
        flat += [x - px, y - py]; px, py = x, y
    ids[a] = len(out_arcs); out_arcs.append(flat); kinds.append(kind)

districts = {}
for region, district, rings in munis:
    d = districts.setdefault((region, district), {"r": region, "d": district, "rings": [], "big": 0, "c": None})
    for i, r in enumerate(rings):
        d["rings"].append([ids[a] if a >= 0 else ~ids[~a] for a in r])
    pts = ring_points(rings[0]); s = area(pts)
    cx = sum((pts[i-1][0] + pts[i][0]) * (pts[i-1][0] * pts[i][1] - pts[i][0] * pts[i-1][1]) for i in range(len(pts))) / 6 / s
    cy = sum((pts[i-1][1] + pts[i][1]) * (pts[i-1][0] * pts[i][1] - pts[i][0] * pts[i-1][1]) for i in range(len(pts))) / 6 / s
    w = abs(s)
    if d["c"] is None: d["c"] = [cx, cy]
    else:
        t = w / (w + d["big"]); d["c"] = [d["c"][0] + (cx - d["c"][0]) * t, d["c"][1] + (cy - d["c"][1]) * t]
    d["big"] += w

data = {
    "source": "통계청 통계지리정보서비스(SGIS) 2018, 공공누리 제1유형",
    "arcs": out_arcs, "kinds": kinds,
    "areas": [{"r": d["r"], "d": d["d"], "c": [round(v * Q) for v in d["c"]], "rings": d["rings"]} for d in districts.values()],
}
text = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
open(sys.argv[2], "w", encoding="utf8", newline="\n").write(text + "\n")
print(len(text), "bytes", len(out_arcs), "arcs", sum(len(a) // 2 for a in out_arcs), "points", len(data["areas"]), "areas", collections.Counter(kinds))
u = districts[("경북", "울릉군")]; print("ulleung rings", len(u["rings"]))
for r in munis:
    if r[1] == "울릉군":
        for q in r[2]: print([round(v, 3) for v in ring_points(q)[0]], len(ring_points(q)))
