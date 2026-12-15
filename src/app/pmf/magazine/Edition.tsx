"use client";

import { useLayoutEffect, useRef } from "react";
import { aim } from "@/app/RouteMotion";
import { useRouter } from "next/navigation";
import { context, pmfQuestions, reading } from "@/app/support/journey";
import styles from "./MomentumReader.module.css";

export default function Edition({ mentor }: { mentor: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const router = useRouter();
  useLayoutEffect(() => {
    const element = frame.current!;
    // The sandboxed issue has an opaque origin. Accept only its own window
    // and never allow it to supply a route or arbitrary inquiry text.
    function receive(event: MessageEvent) {
      if (!element.contentWindow || event.source !== element.contentWindow) return;
      const msg = event.data;
      if (msg?.type === "momentum:reading" && Number.isFinite(msg.y) &&
          Number.isInteger(msg.spread) && msg.spread >= 1 && msg.spread <= 4) {
        Object.assign(reading, { y: Math.max(0, msg.y), paged: !!msg.paged, dark: !!msg.dark, spread: msg.spread });
      }
      if (msg?.type === "momentum:question" && Number.isInteger(msg.index) && pmfQuestions[msg.index]) {
        context.question = msg.index;
        aim("down", innerWidth / 2, innerHeight / 2, "/mentoring/mentors/" + mentor + "/inquiry");
        router.push("/mentoring/mentors/" + mentor + "/inquiry");
      }
    }
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [router, mentor]);
  return <iframe ref={frame} src="/guides/pmf/momentum/index.html"
    title="MOMENTUM 04 · 고객은 어떤 순간에 제품을 선택하는가" sandbox="allow-scripts"
    onLoad={() => frame.current?.contentWindow?.postMessage({ type: "momentum:restore", ...reading }, "*")}
    className={styles.edition} />;
}
