"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { lastNotice, resumeSupport } from "./journey";

export default function SupportReturn({ children, className }: { children: ReactNode; className: string }) {
  const path = usePathname();
  const [fromSupport, setFromSupport] = useState(false);
  useEffect(() => {
    setFromSupport(!!lastNotice() || new URLSearchParams(window.location.search).get("from") === "support");
  }, [path]);
  return fromSupport ? <Link href={resumeSupport} className={className}>← 지원사업</Link> : children;
}
