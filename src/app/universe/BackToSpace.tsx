"use client";

/** phones: once the info card covers the 3D, a pill to slide it back down */
export default function BackToSpace({ show, className, label = "3D 보기" }: { show: boolean; className: string; label?: string }) {
  return (
    <button type="button" className={className} data-show={show} tabIndex={show ? 0 : -1} aria-hidden={!show}
      onClick={() => window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })}>
      {label} <span aria-hidden="true">↓</span>
    </button>
  );
}
