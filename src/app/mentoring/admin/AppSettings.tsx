"use client";

import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import QRCode from "qrcode";
import { currentSubscription, deviceLabel, deviceSnapshot, install, keyBytes, registerWorker, serverDevice, subscribeDevice, SW_SCOPE } from "./appDevice";
import { pushStatus, subscribePush, testPush, unsubscribePush } from "./push-actions";
import { CalendarSettings } from "./CalendarSettings";

/**
 * 설정 → 앱·알림·캘린더
 * 1. 홈 화면 앱: 안드로이드는 '앱 설치' 버튼, 아이폰은 사파리 '홈 화면에 추가' 순서 안내, PC는 휴대폰으로 열 QR
 * 2. 새 신청 알림: 이 기기에서 켜기·끄기·시험 알림
 * 3. 캘린더 연동: 멘토 일정을 아이폰·구글 캘린더가 구독하는 주소
 */

const primary = "inline-flex min-h-10 items-center justify-center rounded-full bg-planet-ink px-4 text-sm font-bold text-white hover:brightness-110 disabled:opacity-60";
const outline = "inline-flex min-h-10 items-center justify-center rounded-full border border-planet-ink/40 bg-white px-4 text-sm font-bold text-planet-ink hover:border-planet-ink disabled:opacity-60";

type Push = { state: "loading" | "off" | "on" | "denied"; endpoint: string; devices: number };

export function AppSettings({ mentor, publicKey, calendarUrl }: { mentor: string; publicKey: string; calendarUrl: string }) {
  const device = useSyncExternalStore(subscribeDevice, deviceSnapshot, serverDevice);
  const [push, setPush] = useState<Push>({ state: "loading", endpoint: "", devices: 0 });
  const [message, setMessage] = useState<{ ok?: string; error?: string }>({});
  const [pending, start] = useTransition();
  const [qr, setQr] = useState("");

  // 이 기기가 지금 알림을 받는지
  useEffect(() => {
    let live = true;
    (async () => {
      await registerWorker();
      const sub = await currentSubscription();
      const status = await pushStatus(mentor, sub?.endpoint ?? "");
      if (!live) return;
      const denied = "Notification" in window && Notification.permission === "denied";
      setPush({ state: denied ? "denied" : status.on ? "on" : "off", endpoint: sub?.endpoint ?? "", devices: status.devices });
    })().catch(() => live && setPush((p) => ({ ...p, state: "off" })));
    return () => {
      live = false;
    };
  }, [mentor]);

  // PC: 휴대폰 카메라로 찍어 관리 화면을 여는 QR
  useEffect(() => {
    if (device?.platform !== "desktop") return;
    let live = true;
    QRCode.toDataURL(`${window.location.origin}/mentoring/admin?mentor=${mentor}&tab=settings&sub=app`, { width: 360, margin: 2, color: { dark: "#0a0f1c", light: "#ffffff" } }).then((url) => live && setQr(url), () => {});
    return () => {
      live = false;
    };
  }, [device?.platform, mentor]);

  const turnOn = () =>
    start(async () => {
      setMessage({});
      try {
        const reg = (await registerWorker()) ?? (await navigator.serviceWorker.getRegistration(SW_SCOPE));
        if (!reg) throw new Error("no worker");
        await navigator.serviceWorker.ready;
        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
          setPush((p) => ({ ...p, state: permission === "denied" ? "denied" : "off" }));
          setMessage({ error: "알림을 허용해야 받을 수 있습니다." });
          return;
        }
        const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) }));
        const json = sub.toJSON();
        const result = await subscribePush(mentor, { endpoint: sub.endpoint, p256dh: json.keys?.p256dh ?? "", auth: json.keys?.auth ?? "", device: deviceLabel() });
        if (result.error) return setMessage({ error: result.error });
        setPush((p) => ({ state: "on", endpoint: sub.endpoint, devices: p.state === "on" ? p.devices : p.devices + 1 }));
        setMessage({ ok: "알림을 켰습니다. 방금 시험 알림을 보냈어요." });
      } catch (e) {
        console.error(e);
        setMessage({ error: "알림을 켜지 못했습니다. 잠시 후 다시 눌러 주세요." });
      }
    });

  const turnOff = () =>
    start(async () => {
      setMessage({});
      const sub = await currentSubscription();
      const endpoint = sub?.endpoint ?? push.endpoint;
      const result = await unsubscribePush(mentor, endpoint);
      if (result.error) return setMessage({ error: result.error });
      await sub?.unsubscribe().catch(() => {});
      setPush((p) => ({ state: "off", endpoint: "", devices: Math.max(0, p.devices - 1) }));
      setMessage({ ok: "이 기기의 알림을 껐습니다." });
    });

  const test = () =>
    start(async () => {
      setMessage({});
      const result = await testPush(mentor, push.endpoint);
      if (result.error) {
        setPush((p) => ({ ...p, state: "off" }));
        return setMessage({ error: result.error });
      }
      setMessage({ ok: "시험 알림을 보냈습니다. 잠시 뒤 이 기기에 뜹니다." });
    });

  if (!device) return <p className="text-sm text-mute">기기를 확인하는 중입니다…</p>;
  const iosBrowser = device.platform === "ios" && !device.standalone;

  return (
    <div className="grid items-start gap-4 min-[840px]:grid-cols-2">
      {/* 1. 홈 화면 앱 */}
      <section className="motion-surface min-w-0 p-4 sm:p-5">
        <h2 className="text-lg font-black">홈 화면 앱</h2>
        <p className="mt-1 text-sm text-mute">스마트폰 홈 화면에 아이콘을 두고, 주소창 없이 앱처럼 엽니다. 안드로이드·아이폰 모두 됩니다.</p>

        {device.standalone ? (
          <p className="mt-4 rounded-xl bg-sky-0 px-3.5 py-3 text-sm font-bold text-planet-ink">✓ 지금 홈 화면 앱으로 열려 있습니다.</p>
        ) : device.platform === "android" ? (
          <div className="mt-4 space-y-3">
            {device.canInstall ? (
              <button type="button" className={primary} onClick={() => void install()}>홈 화면에 앱 설치</button>
            ) : (
              <Steps items={["크롬 오른쪽 위 ⋮ 메뉴를 누릅니다.", "'홈 화면에 추가' 또는 '앱 설치'를 누릅니다.", "'설치'를 누르면 홈 화면에 '멘토링 관리' 아이콘이 생깁니다."]} />
            )}
          </div>
        ) : device.platform === "ios" ? (
          <div className="mt-4">
            <Steps items={["사파리 아래쪽 가운데의 공유 버튼(□↑)을 누릅니다.", "목록을 올려 '홈 화면에 추가'를 누릅니다.", "오른쪽 위 '추가'를 누르면 홈 화면에 '멘토링 관리' 아이콘이 생깁니다.", "그 아이콘으로 다시 열고, 아래 '새 신청 알림'을 켭니다."]} />
            <p className="mt-2 text-xs text-mute">크롬 앱이라면 주소창 오른쪽 공유 버튼에서 같은 메뉴를 고릅니다.</p>
          </div>
        ) : (
          <div className="mt-4 flex flex-wrap items-center gap-4">
            {qr ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={qr} alt="휴대폰으로 관리 화면을 여는 QR 코드" width={144} height={144} className="size-36 rounded-xl border border-ink/10" />
            ) : (
              <div className="size-36 rounded-xl border border-ink/10 bg-sky-0" />
            )}
            <p className="min-w-0 flex-1 text-sm text-mute">휴대폰 카메라로 QR을 찍어 이 화면을 연 뒤, 휴대폰에 나오는 안내대로 홈 화면에 추가하세요.</p>
          </div>
        )}
      </section>

      {/* 2. 새 신청 알림 */}
      <section className="motion-surface min-w-0 p-4 sm:p-5">
        <h2 className="text-lg font-black">새 신청 알림</h2>
        <p className="mt-1 text-sm text-mute">새 멘토링 신청, 시간 제안, 문의, 그룹 신청이 오면 이 기기에 알림을 띄웁니다. 알림을 누르면 바로 그 화면이 열립니다.</p>

        <div className="mt-4 space-y-3">
          {!publicKey ? (
            <p className="rounded-xl bg-[#fff4e0] px-3.5 py-3 text-sm text-[#865510]">알림 열쇠(VAPID)가 아직 등록되지 않았습니다. 관리자가 등록하면 켤 수 있습니다.</p>
          ) : iosBrowser ? (
            <p className="rounded-xl bg-sky-0 px-3.5 py-3 text-sm text-ink">아이폰은 <b>홈 화면에 추가한 앱</b>에서만 알림을 받을 수 있습니다. 왼쪽 순서대로 추가한 뒤 그 앱에서 이 화면을 열어 주세요. (iOS 16.4 이상)</p>
          ) : !device.push ? (
            <p className="rounded-xl bg-sky-0 px-3.5 py-3 text-sm text-ink">이 브라우저는 알림을 받을 수 없습니다. 크롬·사파리 최신 버전에서 열어 주세요.</p>
          ) : push.state === "loading" ? (
            <p className="text-sm text-mute">알림 상태를 확인하는 중입니다…</p>
          ) : push.state === "denied" ? (
            <p className="rounded-xl bg-[#fff4e0] px-3.5 py-3 text-sm text-[#865510]">
              이 기기에서 알림이 차단되어 있습니다. {device.platform === "ios" ? "아이폰 설정 → 알림 → '멘토링 관리'" : device.platform === "android" ? "휴대폰 설정 → 앱 → 크롬(또는 멘토링 관리) → 알림" : "브라우저 주소창 왼쪽 자물쇠 → 알림"}에서 허용으로 바꾼 뒤 이 화면을 새로 열어 주세요.
            </p>
          ) : push.state === "on" ? (
            <>
              <p className="rounded-xl bg-sky-0 px-3.5 py-3 text-sm font-bold text-planet-ink">✓ 이 기기에서 알림을 받고 있습니다.</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={primary} disabled={pending} onClick={test}>시험 알림 보내기</button>
                <button type="button" className={outline} disabled={pending} onClick={turnOff}>이 기기 알림 끄기</button>
              </div>
            </>
          ) : (
            <button type="button" className={primary} disabled={pending} onClick={turnOn}>{pending ? "켜는 중…" : "이 기기에서 알림 켜기"}</button>
          )}
          {push.devices > 0 && <p className="text-xs text-mute">알림을 받는 기기 {push.devices}대</p>}
          {message.ok && <p role="status" className="text-sm font-semibold text-[#2f7a4a]">{message.ok}</p>}
          {message.error && <p role="alert" className="text-sm font-semibold text-[#b33d3d]">{message.error}</p>}
        </div>
      </section>

      {/* 3. 캘린더 연동 */}
      <CalendarSettings mentor={mentor} initialUrl={calendarUrl} />
    </div>
  );
}

function Steps({ items }: { items: string[] }) {
  return (
    <ol className="space-y-2">
      {items.map((text, i) => (
        <li key={text} className="flex gap-2.5 text-sm">
          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-planet-ink text-xs font-bold text-white">{i + 1}</span>
          <span className="pt-0.5">{text}</span>
        </li>
      ))}
    </ol>
  );
}
