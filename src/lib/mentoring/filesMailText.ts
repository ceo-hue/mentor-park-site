/** 일반 안내·자료 메일의 기본 제목·본문 (메일 화면 칸에 미리 채우고, 비워 보내면 서버도 같은 문구를 쓴다) */
export const filesMailDefaults = (projectName: string, withFiles = true) =>
  withFiles
    ? { subject: `[온에어플래닛 멘토링] ${projectName} 자료 안내`, message: `${projectName} 진행에 참고하실 자료를 보내 드립니다.\n아래 다운로드 버튼을 눌러 받아 주세요.` }
    : { subject: `[온에어플래닛 멘토링] ${projectName} 안내`, message: `${projectName} 멘토링 안내드립니다.` };
