"use client";

import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

const GAP = 12;
const MARGIN = 12;
const POINTER = {
  right: "-left-1.5 border-b border-l",
  left: "-right-1.5 border-r border-t",
  below: "-top-1.5 border-l border-t",
  above: "-bottom-1.5 border-b border-r",
};

type Position = { left: number; top: number; side: keyof typeof POINTER; pointer: number; maxHeight: number };
const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), Math.max(min, max));

function locateNote(anchor: DOMRect, noteWidth: number, contentHeight: number, viewportWidth: number, viewportHeight: number, topLimit: number): Position {
  const right = anchor.right + GAP;
  const left = anchor.left - GAP - noteWidth;
  const fitsRight = right + noteWidth <= viewportWidth - MARGIN;
  const usableHeight = Math.max(0, viewportHeight - topLimit - MARGIN);
  if (fitsRight || left >= MARGIN) {
    const noteHeight = Math.min(contentHeight, usableHeight);
    const top = clamp(anchor.top - GAP, topLimit, viewportHeight - MARGIN - noteHeight);
    return {
      left: fitsRight ? right : left,
      top,
      side: fitsRight ? "right" : "left",
      pointer: clamp(anchor.top + anchor.height / 2 - top, 16, noteHeight - 16),
      maxHeight: usableHeight,
    };
  }

  const anchorCenter = anchor.left + anchor.width / 2;
  const below = anchor.bottom + GAP;
  const above = anchor.top - GAP;
  const roomBelow = viewportHeight - MARGIN - below;
  const roomAbove = above - topLimit;
  const side = roomBelow >= contentHeight || roomBelow >= roomAbove ? "below" : "above";
  const maxHeight = clamp(side === "below" ? roomBelow : roomAbove, Math.min(96, usableHeight), usableHeight);
  const noteHeight = Math.min(contentHeight, maxHeight);
  const noteLeft = clamp(anchorCenter - noteWidth / 2, MARGIN, viewportWidth - noteWidth - MARGIN);
  return {
    left: noteLeft,
    top: clamp(side === "below" ? below : above - noteHeight, topLimit, viewportHeight - MARGIN - noteHeight),
    side,
    pointer: clamp(anchorCenter - noteLeft, 16, noteWidth - 16),
    maxHeight,
  };
}

export function DaySchedulePopover({ anchorId, closeHref, onClose, title, children }: {
  anchorId: string;
  closeHref?: string;
  /** 있으면 주소 이동 없이 바로 닫는다 */
  onClose?: () => void;
  title: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const note = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [position, setPosition] = useState<Position | null>(null);
  const positioned = position !== null;

  useLayoutEffect(() => {
    const anchor = document.getElementById(anchorId);
    const popup = note.current;
    const scrollArea = content.current;
    if (!anchor || !popup || !scrollArea) return;
    const header = document.getElementById("mentoring-site-header");
    const topLimit = () => (header?.getBoundingClientRect().bottom ?? 0) + MARGIN;
    if (anchor.getBoundingClientRect().top < topLimit() || anchor.getBoundingClientRect().bottom > window.innerHeight - MARGIN) {
      anchor.scrollIntoView({ block: "center" });
    }

    let frame = 0;
    const update = () => {
      frame = 0;
      setPosition(locateNote(anchor.getBoundingClientRect(), popup.getBoundingClientRect().width, scrollArea.scrollHeight + 2, document.documentElement.clientWidth, window.innerHeight, topLimit()));
    };
    const scheduleUpdate = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    const resize = new ResizeObserver(scheduleUpdate);
    resize.observe(anchor);
    resize.observe(popup);
    if (header) resize.observe(header);
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
    };
  }, [anchorId]);

  useEffect(() => {
    if (positioned) closeButton.current?.focus({ preventScroll: true });
  }, [positioned]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      document.getElementById(anchorId)?.focus({ preventScroll: true });
      (onClose ? onClose() : closeHref && router.replace(closeHref, { scroll: false }));
    };
    const onOutside = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element) || note.current?.contains(target) || target.closest("a, [id^='availability-day-']")) return;
      (onClose ? onClose() : closeHref && router.replace(closeHref, { scroll: false }));
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onOutside);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onOutside);
    };
  }, [anchorId, closeHref, onClose, router]);

  return (
    <div
      ref={note}
      id="availability-times"
      role="dialog"
      aria-labelledby="availability-times-heading"
      className={`motion-surface fixed z-50 w-[25rem] max-w-[calc(100vw-1.5rem)] shadow-xl [--surface-radius:1rem] ${position ? "" : "invisible"}`}
      style={position ? { left: position.left, top: position.top } : undefined}
    >
      {position && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute size-3 rotate-45 border-ink/10 bg-sky-1 ${POINTER[position.side]}`}
          style={position.side === "left" || position.side === "right" ? { top: position.pointer - 6 } : { left: position.pointer - 6 }}
        />
      )}
      <div ref={content} className="motion-spectrum max-h-[calc(100dvh-7rem)] overflow-y-auto overscroll-contain rounded-[inherit]" style={position ? { maxHeight: Math.max(0, position.maxHeight - 2) } : undefined}>
        <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-ink/10 bg-white/70 px-3.5 py-2 backdrop-blur-md">
          <h3 id="availability-times-heading" className="text-base font-black tracking-tight">{title}</h3>
          <button
            type="button"
            ref={closeButton}
            aria-label="시간 편성 닫기"
            className="grid size-9 shrink-0 place-items-center rounded-lg text-xl leading-none text-mute hover:bg-sky-1 hover:text-ink"
            onClick={() => {
              document.getElementById(anchorId)?.focus({ preventScroll: true });
              (onClose ? onClose() : closeHref && router.replace(closeHref, { scroll: false }));
            }}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
