/**
 * 시·도까지만 적힌 공고의 시·군·구를 공고 이름과 기관 이름에서 읽는다.
 * 이름에 적힌 것만 쓰고, 여러 곳을 뜻할 수 있으면 비워 둔다.
 */
type Spot = { region: string; district: string };
type Org = Spot & { name: string };

const flat = (s: string) => s.replace(/\([재주사]\)|㈜|주식회사|재단법인|사단법인/g, "").replace(/[^\p{L}\p{N}]/gu, "");
/** 흔히 부르는 곳의 이름 */
const NICK: [RegExp, string, string][] = [[/판교/, "경기", "성남시"], [/동탄/, "경기", "화성시"], [/대덕특구|대덕연구개발특구/, "대전", "유성구"]];
/** 시·도 이름과 같거나 다른 말로도 쓰여 줄여 읽지 않는 시 */
const NOT_SHORT = new Set(["제주시", "광주시", "동해시"]);

export function placeReader(spots: Spot[], orgs: Org[] = []) {
  const all = [...new Map(spots.filter(s => s.district).map(({ region, district }) => [region + "|" + district, { region, district }])).values()];
  // 넘겨받은 자료에는 다른 칸도 있다. 시·도와 시·군·구만 돌려준다.
  const homes = orgs.filter(o => o.district).map(o => ({ ...o, key: flat(o.name) })).filter(o => o.key.length > 5);
  const one = (found: Spot[]) => new Set(found.map(s => s.region + "|" + s.district)).size === 1 ? found[0] : undefined;
  return ({ name, host, agency, region }: { name: string; host: string; agency: string; region: string }): Spot | undefined => {
    const inside = (s: Spot) => region === "전국" || s.region === region;
    const texts = [name, host, agency].filter(Boolean);
    // 이름이 온전히 적힌 시·군·구: "광진구청", "[강동구 청년해냄센터]". "성동구"를 "동구"로 읽지 않는다.
    const full = one(all.filter(s => inside(s) && texts.some(t => new RegExp("(?<![가-힣])" + s.district + "(?:청|의회)?(?![가-힣])").test(t))));
    if (full || region === "전국") return full;
    const home = one(homes.filter(o => o.region === region && texts.some(t => flat(t).includes(o.key))));
    if (home) return { region, district: home.district };
    const nick = NICK.find(([word, r]) => r === region && texts.some(t => word.test(t)));
    if (nick) return { region, district: nick[2] };
    // 시 이름을 줄여 쓴 것: "안양산업진흥원", "(천안소재)"
    return one(all.filter(s => s.region === region && s.district.length > 2 && s.district.endsWith("시") && !NOT_SHORT.has(s.district)
      && texts.some(t => new RegExp("(?<![가-힣])" + s.district.slice(0, -1)).test(t.replace(/\([재주사]\)/g, "")))));
  };
}
