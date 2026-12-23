"use client";

import { Saturn } from "@/components/ui/toggles/Marks";
import fx from "@/components/ui/toggles/toggles.module.css";
import { useActionState, useState, useTransition } from "react";
import { QUEUE_SOURCE_LABEL, QUEUE_STATUS_LABEL, whenLabel, type MailSettings, type QueuedMailRow, type QueueSource } from "@/lib/mentoring/mailQueue";
import { cancelQueuedMail, previewQueuedMail, rescheduleQueuedMail, saveReminderSettings, sendQueuedNow, sendTestText, type MailQueueResult } from "./mail-actions";
import { SendTiming } from "./SendTiming";

const SOURCE_TONE: Record<QueueSource, string> = {
  invite: "bg-sky-1 text-planet-ink",
  extra: "bg-[#f0e8ff] text-[#4f30b8]",
  report: "bg-[#fff5e4] text-[#865510]",
  notice: "bg-sky-1 text-planet-ink",
  campaign: "bg-[#edf8f1] text-[#1d6a45]",
  reminder: "bg-[#e5efff] text-[#204b83]",
};
const STATUS_TONE: Record<QueuedMailRow["status"], string> = {
  scheduled: "text-planet-ink",
  sending: "text-planet-ink",
  sent: "text-[#1d6a45]",
  failed: "text-[#b33d3d]",
  cancelled: "text-mute",
};
const btn = "rounded-full border border-ink/15 bg-white px-3 py-1.5 text-xs font-bold text-mute hover:border-planet-ink hover:text-ink disabled:opacity-50";
const dark = "rounded-full bg-planet-ink px-3 py-1.5 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50";
/** ISO → SendTiming 값(한국 시간 YYYY-MM-DDTHH:MM) */
const toLocal = (iso: string) => new Date(Date.parse(iso) + 9 * 3_600_000).toISOString().slice(0, 16);

/** 예약메일 탭: 예약메일 발송 리스트 · 최근 보낸 메일 · 멘토링 전날 알림 설정 */
/** 문자 연결 상태: live 솔라피로 나감, dev 개발용 보관함에만 남김, sender 가린 발신번호 */
export type SmsStatus = { live: boolean; dev: boolean; sender: string };

export function MailQueuePanel({ mentor, rows, settings, mailReady, tableReady, sms }: { mentor: string; rows: QueuedMailRow[]; settings: MailSettings; mailReady: boolean; tableReady: boolean; sms: SmsStatus }) {
  const upcoming = rows.filter((r) => r.status === "scheduled" || r.status === "sending").sort((a, b) => a.send_at.localeCompare(b.send_at));
  const done = rows.filter((r) => r.status !== "scheduled" && r.status !== "sending").sort((a, b) => (b.sent_at ?? b.send_at).localeCompare(a.sent_at ?? a.send_at));
  const [showDone, setShowDone] = useState(false);
  const reminders = upcoming.filter((r) => r.source === "reminder").length;

  if (!tableReady) {
    return (
      <section className="motion-surface mt-6 p-6 text-center">
        <p className="text-lg font-black">예약 메일을 준비하고 있습니다</p>
        <p className="mt-2 text-sm text-mute">Supabase에 예약 메일 표(supabase/mentor_mail_queue.sql)를 만들면 켜집니다.</p>
      </section>
    );
  }
  return (
    <section className="mt-6 grid gap-5 lg:grid-cols-[1fr_20rem] lg:items-start">
      <div className="min-w-0 space-y-5">
        <div className="motion-surface p-4 sm:p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-black">
              예약메일 발송 리스트 <span className="tabular-nums text-planet-ink">{upcoming.length}</span>
            </h2>
            <p className="text-xs text-mute">정한 시각이 되면 5분 안에 자동으로 보냅니다. 사이트를 열어 두지 않아도 됩니다.</p>
          </div>
          {!mailReady && <p className="mt-3 rounded-xl bg-[#fff5e4] px-3 py-2 text-xs font-semibold text-[#865510]">이 서버에 메일 발송 설정이 없어 예약 메일이 나가지 않습니다.</p>}
          {upcoming.length === 0 ? (
            <p className="mt-4 rounded-xl bg-sky-0 p-4 text-sm text-mute">
              예약한 메일이 없습니다. 메일을 쓰는 곳(참가 안내, 추가 안내, 보고 메일, 참가자 안내, 고객 메일)에서 <b>⏰ 예약 발송</b>를 누르면 여기에 모입니다.
            </p>
          ) : (
            <ul className="mt-3 grid gap-2">
              {upcoming.map((r) => (
                <QueueItem key={r.id} r={r} mentor={mentor} reminderOff={r.source === "reminder" && !settings.reminder} />
              ))}
            </ul>
          )}
        </div>

        <div className="motion-surface p-4 sm:p-5">
          <button type="button" onClick={() => setShowDone((x) => !x)} aria-expanded={showDone} className="flex w-full items-center justify-between gap-2 text-left">
            <h2 className="text-base font-black">
              최근 30일 기록 <span className="tabular-nums text-mute">{done.length}</span>
            </h2>
            <Saturn size={24} />
          </button>
          {showDone &&
            (done.length === 0 ? (
              <p className="mt-3 text-sm text-mute">아직 기록이 없습니다.</p>
            ) : (
              <ul className="mt-3 grid gap-2">
                {done.map((r) => (
                  <QueueItem key={r.id} r={r} mentor={mentor} />
                ))}
              </ul>
            ))}
        </div>
      </div>

      <ReminderSettings mentor={mentor} settings={settings} upcoming={reminders} sms={sms} />
    </section>
  );
}

function QueueItem({ r, mentor, reminderOff = false }: { r: QueuedMailRow; mentor: string; reminderOff?: boolean }) {
  const [cancelState, cancel, cancelling] = useActionState<MailQueueResult, FormData>(cancelQueuedMail, {});
  const [nowState, sendNow, sending] = useActionState<MailQueueResult, FormData>(sendQueuedNow, {});
  const [moveState, move, moving] = useActionState<MailQueueResult, FormData>(rescheduleQueuedMail, {});
  const [, start] = useTransition();
  const [editing, setEditing] = useState(false);
  const [at, setAt] = useState(() => (Date.parse(r.send_at) > Date.now() ? toLocal(r.send_at) : ""));
  const [preview, setPreview] = useState<{ html?: string; note?: string; error?: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const busy = cancelling || sending || moving;
  const open = r.status === "scheduled";
  const retry = r.status === "failed" || r.status === "cancelled";
  const message = [cancelState, nowState, moveState].find((s) => s.error || s.message);
  const run = (action: (f: FormData) => void, extra?: Record<string, string>) => {
    const f = new FormData();
    f.set("mentor", mentor);
    f.set("id", r.id);
    for (const [k, v] of Object.entries(extra ?? {})) f.set(k, v);
    start(() => action(f));
  };
  const togglePreview = async () => {
    if (preview) return setPreview(null);
    setLoading(true);
    setPreview(await previewQueuedMail(mentor, r.id).catch(() => ({ error: "불러오지 못했습니다." })));
    setLoading(false);
  };

  return (
    <li className={`rounded-xl border p-3 ${r.status === "failed" ? "border-[#f3c9c9] bg-[#fffafa]" : "border-ink/10 bg-white"}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-1.5 text-xs">
            <b className="tabular-nums">{r.status === "sent" && r.sent_at ? whenLabel(r.sent_at) : whenLabel(r.send_at)}</b>
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${SOURCE_TONE[r.source]}`}>{r.job?.t==="project-notice"?"프로젝트 안내":QUEUE_SOURCE_LABEL[r.source]}</span>
            <span className={`text-[11px] font-bold ${STATUS_TONE[r.status]}`}>{reminderOff ? "알림 꺼짐 · 보내지 않음" : QUEUE_STATUS_LABEL[r.status]}</span>
          </p>
          <p className="mt-1 wrap-anywhere text-sm font-bold">{r.label || r.to_email}</p>
          <p className="wrap-anywhere text-xs text-mute">
            {r.to_email}
            {r.subject && !r.job ? ` · ${r.subject}` : ""}
          </p>
          {r.error && <p className={`mt-1 text-xs font-semibold ${r.status === "failed" ? "text-[#b33d3d]" : "text-mute"}`}>{r.error}</p>}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className={btn} onClick={togglePreview} disabled={loading}>
            {loading ? "불러오는 중…" : preview ? "닫기" : "미리보기"}
          </button>
          {(open || retry) && (
            <button type="button" className={btn} onClick={() => setEditing((x) => !x)} aria-expanded={editing} disabled={busy}>
              {retry ? "다시 예약" : "시간 바꾸기"}
            </button>
          )}
          {open && (
            <button type="button" className={dark} disabled={busy} onClick={() => window.confirm("지금 바로 보낼까요?") && run(sendNow)}>
              {sending ? "보내는 중…" : "지금 보내기"}
            </button>
          )}
          {open && (
            <button type="button" className={btn} disabled={busy} onClick={() => window.confirm("이 메일을 보내지 않도록 취소할까요?") && run(cancel)}>
              취소
            </button>
          )}
        </div>
      </div>
      {editing && (
        <div className="mt-2 grid gap-2 rounded-xl bg-sky-0 p-2.5">
          <SendTiming value={at} onChange={setAt} compact />
          <div className="flex gap-1.5">
            <button
              type="button"
              className={dark}
              disabled={busy || !at}
              onClick={() => {
                run(move, { send_at: at });
                setEditing(false);
              }}
            >
              {moving ? "바꾸는 중…" : "이 시각으로 예약"}
            </button>
            <button type="button" className={btn} onClick={() => setEditing(false)}>
              닫기
            </button>
          </div>
        </div>
      )}
      {message && <p role={message.error ? "alert" : "status"} className={`mt-2 text-xs font-semibold ${message.error ? "text-[#b33d3d]" : "text-[#1d6a45]"}`}>{message.error ?? `✓ ${message.message}`}</p>}
      {preview && (
        <div className="mt-2 overflow-hidden rounded-xl border border-ink/10">
          {preview.html ? (
            <iframe title="메일 미리보기" srcDoc={preview.html} sandbox="" className="h-[70dvh] w-full bg-[#eef3ff]" />
          ) : (
            <p className={`p-3 text-xs font-semibold ${preview.error ? "text-[#b33d3d]" : "text-mute"}`}>{preview.error ?? preview.note}</p>
          )}
        </div>
      )}
    </li>
  );
}

function ReminderSettings({ mentor, settings, upcoming, sms }: { mentor: string; settings: MailSettings; upcoming: number; sms: SmsStatus }) {
  const [state, action, pending] = useActionState<MailQueueResult, FormData>(saveReminderSettings, {});
  const [on, setOn] = useState(settings.reminder);
  const [hour, setHour] = useState(settings.reminder_hour);
  const [texts, setTexts] = useState(settings.sms);
  const [, start] = useTransition();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        start(() => action(f));
      }}
      className="motion-surface space-y-3 p-4 sm:p-5"
    >
      <input type="hidden" name="mentor" value={mentor} />
      <div>
        <h2 className="text-base font-black">멘토링 전날 알림</h2>
        <p className="mt-1 text-xs leading-relaxed text-mute">확정된 1:1 멘토링과 날짜가 정해진 그룹 멘토링에 전날 일정·장소·접속 링크를 자동으로 보냅니다. 보내기 직전에 예약이 취소되거나 바뀌었는지 확인합니다.</p>
      </div>
      <SmsNote sms={sms} mentor={mentor} on={texts} onChange={setTexts} changed={texts !== settings.sms} />
      <label className="flex items-center gap-2 text-sm font-bold">
        <input type="checkbox" name="reminder" checked={on} onChange={(e) => setOn(e.target.checked)} className={fx.sunBox} />
        전날 알림 보내기
      </label>
      <label className={`flex items-center gap-2 text-sm font-bold ${on ? "" : "opacity-50"}`}>
        보낼 시각
        <select name="hour" value={hour} onChange={(e) => setHour(Number(e.target.value))} disabled={!on} className="rounded-lg border border-ink/15 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-planet-ink">
          {Array.from({ length: 17 }, (_, i) => i + 6).map((h) => (
            <option key={h} value={h}>
              전날 {h < 12 ? "오전" : "오후"} {h % 12 || 12}시
            </option>
          ))}
        </select>
        {!on && <input type="hidden" name="hour" value={hour} />}
      </label>
      <p className="text-xs text-mute">앞으로 7일 안의 알림이 목록에 미리 올라옵니다 (지금 {upcoming}통). 한 통씩 취소할 수도 있습니다.</p>
      <button type="submit" disabled={pending || (on === settings.reminder && hour === settings.reminder_hour && texts === settings.sms)} className={dark}>
        {pending ? "저장하는 중…" : "저장"}
      </button>
      {state.error && <p role="alert" className="text-xs font-semibold text-[#b33d3d]">{state.error}</p>}
      {state.message && <p role="status" className="text-xs font-semibold text-[#1d6a45]">✓ {state.message}</p>}
    </form>
  );
}

/** 문자 알림 연결 상태: 전날 알림과 예약 확정·거절·취소·진행 정보 변경 안내를 휴대폰 번호가 있는 멘티에게 문자로도 보낸다 */
function SmsNote({ sms, mentor, on, onChange, changed }: { sms: SmsStatus; mentor: string; on: boolean; onChange: (on: boolean) => void; changed: boolean }) {
  const ready = sms.live || sms.dev;
  const tone = sms.live && on ? "border-[#cae5d8] bg-[#f1faf5]" : "border-ink/10 bg-sky-0";
  return (
    <div className={`rounded-xl border px-3 py-2.5 text-xs leading-relaxed ${tone}`}>
      <p className="font-black">
        문자 알림 {sms.live ? <span className="text-[#1d6a45]">● 연결됨{sms.sender && ` · 발신 ${sms.sender}`}</span> : sms.dev ? <span className="text-planet-ink">● 개발용 보관함</span> : <span className="text-mute">○ 연결 안 됨</span>}
      </p>
      {ready && (
        <label className="mt-1.5 flex items-center gap-2 text-sm font-bold">
          <input type="hidden" name="smsShown" value="1" />
          <input type="checkbox" name="sms" checked={on} onChange={(e) => onChange(e.target.checked)} className={fx.sunBox} />
          문자로도 보내기
        </label>
      )}
      <p className="mt-0.5 text-mute">
        {ready && !on
          ? "문자를 꺼 두어 예약 안내와 전날 알림을 메일로만 보냅니다."
          : ready
          ? "전날 알림과 예약 확정·거절·취소·진행 정보 변경 안내를 휴대폰 번호가 있는 멘티에게 문자로도 보냅니다. 메일이 나간 뒤에만 보내며, 보낸 안내는 메일 기록에 '+문자'로 표시됩니다."
          : "Vercel에 솔라피 API 키(SOLAPI_API_KEY, SOLAPI_API_SECRET)와 등록한 발신번호(SMS_FROM)를 넣으면 전날 알림과 예약 확정·변경 안내가 문자로도 나갑니다."}
        {sms.dev && on && " 지금은 실제로 보내지 않고 .data/sms-outbox 에 남깁니다."}
        {changed && <b className="text-planet-ink"> 아래 저장을 눌러야 반영됩니다.</b>}
      </p>
      {ready && <TestText mentor={mentor} />}
    </div>
  );
}

/** 테스트 문자: 적은 번호로 한 통만 보내 연결을 확인한다. 바깥 폼 안에 있어 폼 대신 버튼으로 보낸다 */
function TestText({ mentor }: { mentor: string }) {
  const [phone, setPhone] = useState("");
  const [result, setResult] = useState<MailQueueResult>({});
  const [pending, start] = useTransition();
  const send = () =>
    start(async () => {
      setResult(await sendTestText(mentor, phone));
    });
  return (
    <div className="mt-2 border-t border-ink/10 pt-2">
      <label htmlFor="sms-test-phone" className="font-bold">테스트 문자 보내기</label>
      <div className="mt-1 flex gap-1.5">
        <input
          id="sms-test-phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (phone.trim() && !pending) send();
            }
          }}
          placeholder="010-1234-5678"
          className="min-w-0 flex-1 rounded-lg border border-ink/15 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-planet-ink"
        />
        <button type="button" onClick={send} disabled={pending || !phone.trim()} className={dark}>
          {pending ? "보내는 중…" : "보내기"}
        </button>
      </div>
      {result.error && <p role="alert" className="mt-1 font-semibold text-[#b33d3d]">{result.error}</p>}
      {result.message && <p role="status" className="mt-1 font-semibold text-[#1d6a45]">✓ {result.message}</p>}
    </div>
  );
}
