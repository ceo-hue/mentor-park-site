/** 시트·프로젝트 색 (엑셀 시트 탭 색처럼). Tailwind가 찾을 수 있게 클래스 문자열을 그대로 둔다 */
export type SheetTone = { solid: string; soft: string; text: string; line: string; ring: string; hex: string };

export const PROFILE_TONE: SheetTone = { solid: "bg-[#3a74e0]", soft: "bg-[#e5efff]", text: "text-[#204b83]", line: "border-t-[#3a74e0]", ring: "border-[#3a74e0]", hex: "#3a74e0" };
export const SCHEDULE_TONE: SheetTone = { solid: "bg-[#7454f0]", soft: "bg-[#f0e8ff]", text: "text-[#4f30b8]", line: "border-t-[#7454f0]", ring: "border-[#7454f0]", hex: "#7454f0" };

/** 프로젝트마다 하나씩 (만든 순서대로 돌아가며 쓴다) */
export const PROJECT_TONES: SheetTone[] = [
  { solid: "bg-[#1595ad]", soft: "bg-[#e0f5f8]", text: "text-[#0d6474]", line: "border-t-[#1595ad]", ring: "border-[#1595ad]", hex: "#1595ad" },
  { solid: "bg-[#e07a2e]", soft: "bg-[#fdeedf]", text: "text-[#94491a]", line: "border-t-[#e07a2e]", ring: "border-[#e07a2e]", hex: "#e07a2e" },
  { solid: "bg-[#2e9a5c]", soft: "bg-[#e3f5ea]", text: "text-[#1d6a3d]", line: "border-t-[#2e9a5c]", ring: "border-[#2e9a5c]", hex: "#2e9a5c" },
  { solid: "bg-[#d0457f]", soft: "bg-[#fce6ef]", text: "text-[#8f2453]", line: "border-t-[#d0457f]", ring: "border-[#d0457f]", hex: "#d0457f" },
  { solid: "bg-[#b58a12]", soft: "bg-[#fbf1d6]", text: "text-[#735508]", line: "border-t-[#b58a12]", ring: "border-[#b58a12]", hex: "#b58a12" },
  { solid: "bg-[#5b6b8c]", soft: "bg-[#e8ecf3]", text: "text-[#39445c]", line: "border-t-[#5b6b8c]", ring: "border-[#5b6b8c]", hex: "#5b6b8c" },
];

export const projectTone = (color: number) => PROJECT_TONES[((color % PROJECT_TONES.length) + PROJECT_TONES.length) % PROJECT_TONES.length];
