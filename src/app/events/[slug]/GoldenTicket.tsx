"use client";

import { useRef, type CSSProperties, type PointerEvent } from "react";
import styles from "./golden-ticket.module.css";

/**
 * 행사 멘토 요청의 골든 티켓.
 * left: 남은 티켓 (그루터기에 남은 장수) · issued: 요청한 분의 티켓 번호 · waitlist: 대기 (은박) · soldout: 매진 · 기간 끝.
 * 마우스를 올리면 기울고 광택이 반대로 흐른다. 가만히 있으면 천천히 흔들린다 ('움직임 줄이기'면 멈춘다).
 */
export type TicketKind = "left" | "issued" | "waitlist" | "soldout";

const LABEL: Record<TicketKind, string> = { left: "LEFT", issued: "NO.", waitlist: "WAITLIST", soldout: "LEFT" };
const STAMP: Partial<Record<TicketKind, string>> = { issued: "ADMIT ONE", soldout: "SOLD OUT" };

export function GoldenTicket({
  kind,
  number,
  total,
  title,
  meta,
  stack = 0,
  issue = false,
  label,
  width,
}: {
  kind: TicketKind;
  /** 그루터기의 큰 숫자 (null이면 –) */
  number: number | null;
  total: number;
  /** 행사 이름 */
  title: string;
  /** 행사 아래 한 줄 (예: 비대면 1:1 멘토링 · 마감 12.24) */
  meta: string;
  /** 뒤에 쌓아 보일 티켓 수 (최대 3장) */
  stack?: number;
  /** 처음 보일 때 떠올라 세워지는 움직임 */
  issue?: boolean;
  /** 화면 읽기용 설명 */
  label: string;
  /** 티켓 최대 너비 (px, 기본 440) */
  width?: number;
}) {
  const scene = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const sheen = useRef<HTMLDivElement>(null);

  function tilt(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== "mouse" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    scene.current?.setAttribute("data-hover", "");
    if (body.current) body.current.style.transform = `rotateY(${x * 18}deg) rotateX(${-y * 13}deg) translateZ(14px)`;
    sheen.current?.style.setProperty("--sx", `${50 - x * 70}%`);
  }
  function rest() {
    scene.current?.removeAttribute("data-hover");
    if (body.current) body.current.style.transform = "";
  }

  const shown = number === null ? "–" : String(number).padStart(2, "0");
  const stamp = STAMP[kind];

  return (
    <div ref={scene} className={styles.scene} style={width ? ({ "--ticket-w": `${width}px` } as CSSProperties) : undefined} data-kind={kind} data-issue={issue ? "" : undefined} onPointerMove={tilt} onPointerLeave={rest} role="img" aria-label={label}>
      <div ref={body} className={styles.body}>
        {Array.from({ length: Math.min(3, Math.max(0, stack)) }, (_, i) => (
          <div key={i} aria-hidden="true" className={styles.behind} style={{ "--i": 3 - i } as CSSProperties} />
        ))}
        <div aria-hidden="true" className={styles.face}>
          <div className={styles.main}>
            <div className={styles.brand}>
              <svg viewBox="0 0 22 14" aria-hidden="true">
                <circle cx="11" cy="7" r="4.6" fill="currentColor" />
                <ellipse cx="11" cy="7.4" rx="10" ry="3" fill="none" stroke="currentColor" strokeWidth="1.3" transform="rotate(-14 11 7.4)" />
              </svg>
              ONAIR PLANET
            </div>
            <div>
              <div className={styles.title}>
                Mentor
                <br />
                Ticket
              </div>
              <div className={styles.rule} />
              <div className={styles.event}>{title}</div>
              <div className={styles.meta}>{meta}</div>
            </div>
          </div>
          <div className={styles.stub}>
            <div className={styles.label}>{LABEL[kind]}</div>
            <div className={styles.number}>{shown}</div>
            <div className={styles.of}>OF {String(total).padStart(2, "0")}</div>
          </div>
          <div ref={sheen} className={styles.sheen} />
        </div>
        {/* 도장은 앞면 밖에 둔다: 매진이면 앞면만 가라앉고 도장은 또렷하다 */}
        {stamp && <div aria-hidden="true" className={styles.stamp}>{stamp}</div>}
      </div>
    </div>
  );
}

/** 남은 장수만큼 금 티켓, 나간 만큼 빈 자리 */
export function TicketRow({ left, total }: { left: number; total: number }) {
  return (
    <ul aria-hidden="true" className={styles.row}>
      {Array.from({ length: total }, (_, i) => (
        <li key={i} className={styles.mini} data-used={i < left ? undefined : ""} />
      ))}
    </ul>
  );
}
