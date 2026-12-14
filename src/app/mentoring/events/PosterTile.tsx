/** 행사 포스터 칸: 포스터 그림이 없으면(사이트 관리에서 만든 행사) 행사 페이지 첫 화면과 같은 남색 칸에 날짜 · 제목을 그린다 */
export function PosterTile({ poster, title, date, className = "" }: { poster: string; title: string; date: string; className?: string }) {
  const box = `relative h-32 w-[5.6rem] shrink-0 rounded-xl shadow-[0_12px_24px_-14px_rgba(20,30,80,0.7)] sm:h-40 sm:w-28 ${className}`;
  if (poster) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={poster} alt="" width={874} height={1240} className={`${box} object-cover`} />;
  }
  const [, m, d] = date.split("-");
  return (
    <span aria-hidden="true" className={`${box} flex flex-col justify-between overflow-hidden bg-[radial-gradient(ellipse_at_50%_-10%,#2f2f9e_0%,#1b1863_45%,#16134d_80%)] p-2.5 text-white`}>
      <span className="font-display text-[10px] tracking-[0.14em] text-[#3fc8f4]">EVENT</span>
      <span className="line-clamp-4 text-[13px] font-black leading-tight tracking-tight sm:text-sm">{title}</span>
      <span className="font-display text-lg leading-none tracking-tight sm:text-xl">{m && d ? `${Number(m)}.${d}` : ""}</span>
    </span>
  );
}
