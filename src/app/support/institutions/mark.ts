/** 지도와 목록에서 기관의 종류를 알리는 그림과 색 */
export type Group = "home" | "public" | "shop" | "make" | "lab" | "idea" | "fund" | "crew";

const groups: Record<string, Group> = {
  창업보육센터: "home", 창업사관학교: "home", 특화창업센터: "home", "특화허브·CKL": "home",
  공공진흥원: "public", 패키지주관기관: "public", 소상공인지원센터: "shop", 메이커스페이스: "make",
  "특구·기술지주": "lab", 지식재산센터: "idea", "금융·보증육성": "fund",
};
export const groupOf = (cat = ""): Group => groups[cat] ?? "crew";

export const glyphs: Record<Group, string> = {
  home: "M5 21V5.5A1.5 1.5 0 0 1 6.5 4h7A1.5 1.5 0 0 1 15 5.5V21M15 10h3a1 1 0 0 1 1 1v10M3 21h18M8.5 8h3M8.5 12h3M8.5 16h3",
  public: "M4 9.5 12 4l8 5.5ZM6 10v7M10 10v7M14 10v7M18 10v7M4 20h16",
  shop: "M4 9 5.5 4h13L20 9M4 9a2.67 2.67 0 0 0 5.33 0 2.67 2.67 0 0 0 5.34 0A2.67 2.67 0 0 0 20 9M5.5 12v8h13v-8M10 20v-4.5h4V20",
  make: "M12 3 4 7.5v9L12 21l8-4.5v-9ZM12 12 4 7.5M12 12l8-4.5M12 12v9",
  lab: "M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4A2 2 0 0 0 19 18l-5-9V3M7.5 15h9",
  idea: "M9 17.5h6M10 21h4M8.5 14.5a6 6 0 1 1 7 0Q15 15.5 15 17.5H9Q9 15.5 8.5 14.5",
  fund: "M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0M8 9.5l2 5.5 2-5.5 2 5.5 2-5.5M7 12h10",
  crew: "M12.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0M2.5 20a6.5 6 0 0 1 13 0M16 4.7a3.5 3.5 0 0 1 0 6.6M18.2 14.6a6.5 6 0 0 1 3.3 5.4",
};
/** 밝은 쪽과 짙은 쪽 */
export const hues: Record<Group, [string, string]> = {
  home: ["#4c8dff", "#1c56c4"], shop: ["#4c8dff", "#1c56c4"], public: ["#8a78ff", "#5340cf"], crew: ["#8a78ff", "#5340cf"],
  make: ["#22b9c6", "#087d8d"], lab: ["#22b9c6", "#087d8d"], idea: ["#ea7ec8", "#ad3a90"], fund: ["#ea7ec8", "#ad3a90"],
};

/** 네이버 지도에 올리는 물방울 핀 */
export const pinSvg = (group: Group) => `<svg width="44" height="54" viewBox="0 0 44 54" aria-hidden="true"><defs><linearGradient id="org-${group}" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${hues[group][0]}"/><stop offset="1" stop-color="${hues[group][1]}"/></linearGradient></defs><path d="M22 51C19 44 4 35 4 21a18 18 0 1 1 36 0c0 14-15 23-18 30Z" fill="url(#org-${group})" stroke="#fff" stroke-width="2.5"/><path d="${glyphs[group]}" transform="translate(11.5 10) scale(.875)" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
