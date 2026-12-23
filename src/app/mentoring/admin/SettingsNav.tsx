"use client";

import { Satellite } from "@/components/ui/toggles/Satellite";
import { PhoneMenu } from "@/components/ui/PhoneMenu";
import { AdminTabLink, useAdminNav } from "./AdminNavigation";

/** 설정 탭 안의 작은 탭 줄. 휴대폰에서는 토글 한 줄로 접힌다. */
export function SettingsNav({ mentor, active, tabs }: { mentor: string; active: string; tabs: readonly (readonly [string, string])[] }) {
  const { going } = useAdminNav();
  const shown = going?.startsWith("settings:") ? going.slice("settings:".length) : active;
  return (
    <PhoneMenu name="설정 메뉴" note="설정" label={tabs.find(([id]) => id === shown)?.[1] ?? "설정"} className="max-sm:-mt-3">
      <nav aria-label="설정 메뉴" className="relative grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap">
        {tabs.map(([id, label]) => (
          <AdminTabLink
            key={id}
            to={`settings:${id}`}
            href={`/mentoring/admin?mentor=${mentor}&tab=settings&sub=${id}`}
            on={id === active}
            className="inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-full px-2 text-sm font-bold transition-colors sm:min-h-10 sm:px-4"
            look={{ on: "bg-planet-ink text-white", off: "border border-ink/15 bg-white text-mute hover:border-planet-ink hover:text-planet-ink" }}
          >
            {label}
          </AdminTabLink>
        ))}
        <Satellite at={shown ?? ""} track tone="#f5a524" />
      </nav>
    </PhoneMenu>
  );
}
