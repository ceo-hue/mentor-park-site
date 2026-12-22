import type { WorkspaceItem } from "../mentoring/me/plaza/workspace";

export const koreaToday = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);

/** 오른쪽 작은 표시: 남은 날짜가 있으면 D-day, 없으면 상태 */
export function badge(item: WorkspaceItem, today: string) {
  if (item.past) return item.status ?? "";
  if (item.date && /^\d{4}-\d\d-\d\d$/.test(item.date)) {
    const days = Math.round((Date.parse(item.date) - Date.parse(today)) / 86400000);
    if (days > 0) return "D-" + days;
    return days ? item.status ?? "진행 중" : "오늘";
  }
  return item.status ?? "";
}

/** 내 일정: 맨 위에 크게 보일 가장 가까운 하나와, 그다음, 지난 것 (목록은 이미 가까운 순서) */
export function splitCalendar(items: WorkspaceItem[], today: string) {
  const ahead = items.filter(i => !i.past);
  const next = ahead.find(i => !!i.date && i.date >= today);
  return { next, ahead: ahead.filter(i => i !== next), past: items.filter(i => i.past), count: ahead.length };
}
