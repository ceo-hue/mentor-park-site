/** 광주·전남처럼 함께 운영하는 사업은 두 지역 모두에 속한다 */
export const regionsOf = (program: { region: string }) => program.region.split(" · ");
