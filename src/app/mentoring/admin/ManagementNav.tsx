"use client";

import { Satellite } from "@/components/ui/toggles/Satellite";
import type { ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { PhoneMenu } from "@/components/ui/PhoneMenu";
import { AdminTabLink, useAdminNav } from "./AdminNavigation";

const menus = [
  ["schedule", "일정"],
  ["projects", "멘토링"],
  ["contacts", "고객관리"],
  ["mail", "예약메일"],
  ["inquiries", "문의"],
  ["settings", "설정"],
] as const;

export type ManagementView = (typeof menus)[number][0];

export function ManagementNav({ view, mentor, pending, inquiries = 0, scheduledMail = 0, end }: { view: ManagementView; mentor: string; pending: number; inquiries?: number; scheduledMail?: number; /** 메뉴 줄 맨 끝 (로그아웃) */ end?: ReactNode }) {
  const search = useSearchParams();
  // 누른 탭은 새 화면이 오기 전에 바로 켜 보인다
  const { going } = useAdminNav();
  const shown = going ? going.split(":")[0] : view;

  const todo = pending + inquiries;

  return (
    <PhoneMenu
      className="mt-2 sm:mt-5"
      name="멘토링 관리 메뉴"
      label={menus.find(([id]) => id === shown)?.[1] ?? "메뉴"}
      badge={todo}
      badgeLabel={`확인할 일 ${todo}건`}
    >
    <nav aria-label="멘토링 관리 메뉴" className="relative grid grid-cols-2 gap-1 sm:flex sm:flex-wrap sm:items-center sm:gap-2 sm:border-b sm:border-ink/10 sm:pb-2">
      {menus.map(([id, label]) => {
        const params = new URLSearchParams(search.toString());
        params.set("mentor", mentor);
        // 메일 링크로 연 예약·역제안 카드는 탭을 옮기면 닫는다
        params.delete("booking");
        params.delete("proposal");
        // 처리할 일에서 연 고객은 한 번만 연다
        params.delete("contact");
        // 탭 안의 작은 탭(설정 메뉴, 고객의 거래 보기)은 다른 탭으로 옮기면 처음으로
        if (id !== view) params.delete("sub");
        if (id === "schedule") params.delete("tab");
        else params.set("tab", id);
        const active = shown === id;

        return (
          <AdminTabLink
            key={id}
            to={id}
            href={`/mentoring/admin?${params}`}
            aria-current={active ? "page" : undefined}
            className={`inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-sm font-bold transition-colors sm:px-4 ${active ? "holo text-planet-ink" : "text-mute hover:bg-sky-1 hover:text-ink"}`}
          >
            {label}
            {id === "schedule" && pending > 0 && (
              <span className="rounded-full bg-planet-ink px-1.5 py-0.5 text-xs leading-none text-white" aria-label={`처리 대기 ${pending}건`}>{pending}</span>
            )}
            {id === "mail" && scheduledMail > 0 && (
              <span className="rounded-full bg-sky-1 px-1.5 py-0.5 text-xs leading-none text-planet-ink" aria-label={`예약메일 ${scheduledMail}통`}>{scheduledMail}</span>
            )}
            {id === "inquiries" && inquiries > 0 && (
              <span className="rounded-full bg-[#865510] px-1.5 py-0.5 text-xs leading-none text-white" aria-label={`새 문의 ${inquiries}건`}>{inquiries}</span>
            )}
          </AdminTabLink>
        );
      })}
      <Satellite at={shown} track tone="var(--color-planet-ink)" />
      {end && <div className="ml-auto">{end}</div>}
    </nav>
    </PhoneMenu>
  );
}
