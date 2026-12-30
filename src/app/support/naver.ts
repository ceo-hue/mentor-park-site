/** 네이버 지도(NAVER Cloud Maps). Client ID 는 지도를 여는 페이지에 드러나는 값이고, 등록한 주소에서만 쓸 수 있다 */
const clientId = "i1qmxqduxh";

export type Coord = object;
export type NaverMapObject = {
  setCenter(at: Coord): void; setZoom(zoom: number, effect?: boolean): void; morph(at: Coord, zoom: number, how?: object): void;
  getZoom(): number; zoomBy(step: number, at?: Coord, effect?: boolean): void; getCenter(): { lat(): number; lng(): number }; setSize(size: object): void; destroy(): void;
};
type Overlay = { setMap(map: NaverMapObject | null): void };
export type NaverMaps = {
  Map: new (el: HTMLElement, options: object) => NaverMapObject;
  LatLng: new (lat: number, lng: number) => Coord;
  Size: new (w: number, h: number) => object;
  Point: new (x: number, y: number) => object;
  Marker: new (options: object) => Overlay;
  Circle: new (options: object) => Overlay;
  Polygon: new (options: object) => Overlay;
  Polyline: new (options: object) => Overlay;
  Position: Record<string, number>;
  Event: { addListener(target: object, name: string, run: (event?: { coord?: { lat(): number; lng(): number }; domEvent?: Event }) => void): object; removeListener(listener: object): void };
};
type Host = Window & { naver?: { maps?: NaverMaps }; navermap_authFailure?: () => void; onairNaverReady?: () => void };

let wait: Promise<NaverMaps> | undefined;
let refused = false;
const told = new Set<() => void>();
/** 인증이 거절되거나 한도를 넘었을 때. 이미 그려진 뒤에도 온다 */
export function onRefused(tell: () => void) {
  if (refused) tell();
  told.add(tell);
  return () => { told.delete(tell); };
}

/** 지도를 처음 쓸 때 한 번만 받는다. 받지 못하면 다음에 다시 시도한다 */
export function loadNaver() {
  return wait ??= new Promise<NaverMaps>((done, fail) => {
    const host = window as Host;
    const give = () => { wait = undefined; script.remove(); fail(Error("naver maps")); };
    const timer = setTimeout(give, 8000);
    host.navermap_authFailure = () => { refused = true; told.forEach(tell => tell()); };
    // 완료 신호가 지도보다 조금 먼저 올 때가 있어 지도가 준비될 때까지 본다
    const ready = () => {
      const maps = host.naver?.maps;
      if (maps?.Map && maps.Position) { clearTimeout(timer); done(maps); }
      else if (wait) setTimeout(ready, 40);
    };
    host.onairNaverReady = ready;
    const script = document.createElement("script");
    script.async = true;
    script.onerror = () => { clearTimeout(timer); give(); };
    script.src = `https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=${clientId}&callback=onairNaverReady`;
    document.head.append(script);
  });
}
