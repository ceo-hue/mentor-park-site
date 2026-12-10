/** 회차 시작 안내 메일의 기본 문구 (관리 화면에서 고쳐 보낼 수 있어 화면과 서버가 함께 쓴다) */

export const ROUND_SUBJECT_MAX = 200;
export const ROUND_BODY_MAX = 3000;

/** 회차 시작 안내 문구: 이전 회차가 끝나고 이 회차 일정을 신청해 달라는 글 */
export function roundNotice(projectName: string, round: number) {
  const prev = round - 1;
  return {
    subject: `[온에어플래닛] ${projectName} ${round}회차 멘토링 일정 신청 안내`,
    sub: `${round}회차 멘토링 시작 안내`,
    body: [
      `${prev}회차 멘토링에 함께해 주셔서 감사합니다.\n이제 ${round}회차 멘토링을 시작합니다.`,
      `${prev}회차 때와 같이 아래 신청 페이지에 접속해 ${round}회차 일정을 확인하고, 원하는 시간을 골라 신청해 주세요.`,
    ].join("\n\n"),
  };
}

/** 멘토가 고친 문구: 비운 칸은 기본 문구 그대로 */
export type RoundText = { subject?: string; body?: string };
