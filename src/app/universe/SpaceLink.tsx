import Link from "next/link";

/** "3D로 보기" pill on the existing pages. The flat pages stay as they are. */
export default function SpaceLink({ to, label, dark = false, className = "" }: { to: "mentor" | "pmf" | "event" | "project"; label: string; dark?: boolean; className?: string }) {
  return (
    <Link
      href={`/universe/${to}`}
      className={`group inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-sm font-bold transition-colors ${
        dark ? "border-white/25 bg-white/5 text-white hover:border-[#94f4e3] hover:text-[#94f4e3]" : "border-planet-ink/25 bg-white text-planet-ink hover:border-planet-ink"
      } ${className}`}
    >
      <span aria-hidden="true" className="grid size-5 place-items-center rounded-full bg-[conic-gradient(#9eeaff,#e1b4ff,#ffd7a2,#9eeaff)] text-[10px] text-[#0b1427]">3D</span>
      {label}
      <span aria-hidden="true" className="transition-transform group-hover:translate-x-0.5">→</span>
    </Link>
  );
}
