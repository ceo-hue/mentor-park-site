import { serveDesign } from "../serve";

export const dynamic = "force-dynamic";

/** 새 디자인의 정부지원·투자사 지도 (새 디자인 화면 안에 들어간다) */
export const GET = () => serveDesign("map.html");
