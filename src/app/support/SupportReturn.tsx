"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { lastNotice, resumeSupport } from "./journey";

// Navigation changes the snapshot. There is no live subscription to a draft.
const noSubscribe = () => () => {};
const cameFromSupport = () => !!lastNotice() || new URLSearchParams(window.location.search).get("from") === "support";

export default function SupportReturn({ children, className }: { children: ReactNode; className: string }) {
  usePathname();
  const fromSupport = useSyncExternalStore(noSubscribe, cameFromSupport, () => false);
  return fromSupport ? <Link href={resumeSupport} className={className}>← 지원사업</Link> : children;
}
