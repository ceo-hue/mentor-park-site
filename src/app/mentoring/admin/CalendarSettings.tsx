"use client";

import { Orb } from "@/components/ui/Orb";
import { useState, useSyncExternalStore, useTransition } from "react";
import { deviceSnapshot, serverDevice, subscribeDevice } from "./appDevice";
import { turnOffCalendar, turnOnCalendar } from "./calendar-actions";

/**
 * 설정 → 앱·알림·캘린더 → 캘린더 연동
 * 멘토 일정(확정·확인 대기 예약, 그룹 일정, 개인 일정)을 아이폰·구글 캘린더가 구독하는 주소로 내보낸다.
 * 아이폰은 webcal:// 링크를 누르면 바로 '구독' 창이 뜨고, 구글은 calendar.google.com 의 '주소로 추가'가 열린다.
 */

const primary = "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full bg-planet-ink px-4 text-sm font-bold text-white hover:brightness-110 disabled:opacity-60";
const outline = "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border border-planet-ink/40 bg-white px-4 text-sm font-bold text-planet-ink hover:border-planet-ink disabled:opacity-60";
const quiet = "text-xs font-bold text-mute underline underline-offset-4 hover:text-ink disabled:opacity-60";

const webcal = (url: string) => url.replace(/^https?:\/\//, "webcal://");
const google = (url: string) => `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal(url))}`;

export function CalendarSettings({ mentor, initialUrl }: { mentor: string; initialUrl: string }) {
  const device = useSyncExternalStore(subscribeDevice, deviceSnapshot, serverDevice);
  const [url, setUrl] = useState(initialUrl);
  const [message, setMessage] = useState<{ ok?: string; error?: string }>({});
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();
  const android = device?.platform === "android";

  const turnOn = (renew: boolean) =>
    start(async () => {
      setMessage({});
      const result = await turnOnCalendar(mentor, renew);
      if (result.error || !result.url) return setMessage({ error: result.error ?? "주소를 만들지 못했습니다." });
      setUrl(result.url);
      setMessage({ ok: renew ? "새 주소를 만들었습니다. 예전 주소로 구독한 캘린더는 지우고 아래 버튼으로 다시 추가해 주세요." : "캘린더 연동을 켰습니다. 아래 버튼으로 캘린더에 추가해 주세요." });
    });

  const turnOff = () =>
    start(async () => {
      setMessage({});
      const result = await turnOffCalendar(mentor);
      if (result.error) return setMessage({ error: result.error });
      setUrl("");
      setMessage({ ok: "캘린더 연동을 껐습니다. 캘린더 앱에 남은 구독도 지워 주세요." });
    });

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setMessage({ error: "복사하지 못했습니다. 주소를 길게 눌러 직접 복사해 주세요." });
    }
  }

  const iphoneButton = (
    <a href={webcal(url)} className={android ? outline : primary}>
      <span aria-hidden="true"></span> 아이폰 캘린더에 추가
    </a>
  );
  const googleButton = (
    <a href={google(url)} target="_blank" rel="noopener noreferrer" className={android ? primary : outline}>
      구글 캘린더에 추가<Orb small />
    </a>
  );

  return (
    <section className="motion-surface min-w-0 p-4 sm:p-5">
      <h2 className="text-lg font-black">캘린더 연동</h2>
      <p className="mt-1 text-sm text-mute">확정된 멘토링, 확인을 기다리는 신청, 그룹 일정, 개인 일정이 휴대폰 캘린더에 저절로 뜹니다. 일정을 바꾸거나 취소하면 캘린더에도 따라 바뀝니다.</p>

      <div className="mt-4 space-y-3">
        {!url ? (
          <button type="button" className={primary} disabled={pending} onClick={() => turnOn(false)}>
            {pending ? "켜는 중…" : "캘린더 연동 켜기"}
          </button>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              {android ? <>{googleButton}{iphoneButton}</> : <>{iphoneButton}{googleButton}</>}
              <button type="button" className={outline} onClick={copy}>{copied ? "복사됨 ✓" : "주소 복사"}</button>
            </div>
            <ul className="space-y-1.5 text-xs text-mute">
              <li>· 아이폰: 버튼을 누르고 &lsquo;구독&rsquo; → &lsquo;추가&rsquo;를 누르면 됩니다. 보통 15분~1시간 안에 새 일정이 들어옵니다.</li>
              <li>· 구글 캘린더: 열린 화면에서 &lsquo;추가&rsquo;를 누릅니다. 구글은 새로 가져오는 데 몇 시간 걸릴 수 있습니다.</li>
              <li>· 다른 캘린더(아웃룩 등)는 &lsquo;주소 복사&rsquo; 후 &lsquo;URL로 구독&rsquo;에 붙여 넣습니다.</li>
            </ul>
            <p className="rounded-xl bg-[#fff4e0] px-3.5 py-3 text-xs text-[#865510]">
              이 주소를 아는 사람은 예약자 이름·연락처가 담긴 일정을 볼 수 있습니다. 다른 사람에게 보내지 마세요. 주소가 새어 나갔다면 &lsquo;새 주소 만들기&rsquo;를 누르세요.
            </p>
            <div className="flex flex-wrap gap-4">
              <button type="button" className={quiet} disabled={pending} onClick={() => { if (window.confirm("새 주소를 만들면 지금 구독한 캘린더는 더 이상 새로 고쳐지지 않습니다. 새 주소로 다시 추가해야 합니다. 만들까요?")) turnOn(true); }}>
                새 주소 만들기
              </button>
              <button type="button" className={quiet} disabled={pending} onClick={() => { if (window.confirm("캘린더 연동을 끌까요? 구독한 캘린더에 새 일정이 더 들어오지 않습니다.")) turnOff(); }}>
                연동 끄기
              </button>
            </div>
          </>
        )}
        {message.ok && <p role="status" className="text-sm font-semibold text-[#2f7a4a]">{message.ok}</p>}
        {message.error && <p role="alert" className="text-sm font-semibold text-[#b33d3d]">{message.error}</p>}
      </div>
    </section>
  );
}
