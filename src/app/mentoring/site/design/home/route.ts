import { serveDesign } from "../serve";

export const dynamic = "force-dynamic";

/** 새 디자인 홈의 첫 장면 (새 디자인 화면 안에 들어간다) */
export const GET = () => serveDesign("home.html");
