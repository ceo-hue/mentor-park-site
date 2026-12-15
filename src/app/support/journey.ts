export const journeyKey = "onairplanet.support.journey.v1";
export const resumeSupport = "/support?resume=1";
export const universeHref = "/universe";
/** where the map actually opens: over the Support Brain */
export const universeOpen = resumeSupport + "&view=universe";

export function lastNotice(): string {
  try {
    const journey = JSON.parse(sessionStorage.getItem(journeyKey) || "null");
    if (typeof journey?.notice === "string") return journey.notice;
  } catch { /* Storage is optional. */ }
  return "";
}

export const pmfQuestions = [
  "고객은 어떤 상황에서 무엇을 얻고 싶은가?",
  "지금은 어떤 방법을 쓰고 있는가?",
  "우리 제품을 쓰면 어떤 결과가 달라지기에 고객이 기존 선택을 바꾸는가?",
];

// In-memory only. Internal Next links keep these alive without writing contact
// details, draft messages or permission checkboxes to browser storage.
export const drafts = new Map<string, Map<string, string[]>>();
export const reading = { spread: 1, paged: false, dark: false, y: 0 };
export const context = { question: -1 };
