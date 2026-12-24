import { serveDesign } from "./serve";

export const dynamic = "force-dynamic";

/** 새 디자인 전체 화면 (/mentoring/site/design) */
export const GET = () => serveDesign("index.html");
