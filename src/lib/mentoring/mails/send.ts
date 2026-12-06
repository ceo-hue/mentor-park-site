import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import type { QueueEffect, QueueSource } from "../mailQueue";
import { getStore } from "../store";
import { esc } from "./layout";

/** 메일 발송: Gmail·Resend 연결, 예약 발송으로 돌리기, 개발용 보관함 */

/**
 * 이메일 발송. 아래 순서로 설정된 것을 쓴다. 둘 다 없으면 보내지 않고 서버 로그만 남긴다.
 * 1) Gmail(구글 워크스페이스): SMTP_USER(예: ceo@onairplanet.com) + SMTP_PASS(구글 앱 비밀번호)
 * 2) Resend: RESEND_API_KEY + MAIL_FROM (도메인 인증 필요)
 * MAIL_FROM은 보내는 이름 표시용 (예: "온에어플래닛 멘토링 <ceo@onairplanet.com>")
 */
export type MailAttachment = { filename: string; content: Buffer; cid?: string };

const realMail = () => Boolean((process.env.SMTP_USER && process.env.SMTP_PASS) || (process.env.RESEND_API_KEY && process.env.MAIL_FROM));
/**
 * 개발용 테스트 메일함: 로컬 개발 서버에서 메일 설정이 없으면 실제로 보내지 않고 .data/mail-outbox/ 에 HTML로 남긴다.
 * 운영(NODE_ENV=production, Vercel 미리보기 포함)에서는 절대 켜지지 않는다.
 */
const devOutbox = () => process.env.NODE_ENV !== "production" && !realMail();
export const mailEnabled = () => realMail() || devOutbox();
export const mailSender = () => process.env.MAIL_FROM || (process.env.SMTP_USER ? `온에어플래닛 멘토링 <${process.env.SMTP_USER}>` : "");

let transport: import("nodemailer").Transporter | null = null;
async function smtp() {
  if (!transport) {
    const nodemailer = await import("nodemailer");
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST || "smtp.gmail.com",
      port: 465,
      secure: true,
      // 구글 앱 비밀번호는 "abcd efgh ijkl mnop"처럼 띄어 보여 주므로 공백을 지운다
      auth: { user: process.env.SMTP_USER?.trim(), pass: process.env.SMTP_PASS?.replace(/\s+/g, "") },
    });
  }
  return transport;
}

/**
 * 예약 발송: scheduleMails 안에서 보내는 메일은 바로 나가지 않고 예약 메일 목록에 들어간다.
 * 보낼 시각이 되면 /api/mentoring/mail-tick 이 그대로 보낸다.
 */
export type MailHold = { mentor: string; source: QueueSource; label: string; sendAt: string; batch: string; effects?: QueueEffect[] };
const hold = new AsyncLocalStorage<MailHold>();
export function scheduleMails<T>(h: MailHold, fn: () => Promise<T>): Promise<T> {
  return hold.run(h, fn);
}
/** h가 있으면 예약, 없으면 바로 보낸다 */
export function maybeSchedule<T>(h: MailHold | null, fn: () => Promise<T>): Promise<T> {
  return h ? hold.run(h, fn) : fn();
}
/** 이미 예약 중일 때 받는 사람마다 다른 기록을 붙인다 */
export function withEffects<T>(effects: QueueEffect[], fn: () => Promise<T>): Promise<T> {
  const h = hold.getStore();
  return h ? hold.run({ ...h, effects }, fn) : fn();
}

async function enqueue(h: MailHold, to: string, subject: string, html: string, attachments: MailAttachment[], replyTo?: string) {
  const store = getStore();
  if (!store) return false;
  try {
    await store.enqueueMail({
      id: randomUUID(),
      mentor: h.mentor,
      source: h.source,
      label: h.label.slice(0, 200),
      to_email: to,
      subject: subject.slice(0, 300),
      html,
      attachments: attachments.map((a) => ({ filename: a.filename, content: a.content.toString("base64"), ...(a.cid ? { cid: a.cid } : {}) })),
      reply_to: replyTo ?? "",
      send_at: h.sendAt,
      effects: h.effects ?? [],
      job: null,
      dedupe: null,
      batch: h.batch,
    });
    return true;
  } catch (e) {
    console.error("[mentoring mail queue]", e);
    return false;
  }
}

/** 견본 모으기: captureMails 안에서 보내는 메일은 나가지 않고 목록에만 담긴다 (관리 화면 메일 견본용) */
export type CapturedMail = { to: string; subject: string; html: string; attachments: MailAttachment[] };
const capture = new AsyncLocalStorage<CapturedMail[]>();
export async function captureMails(fn: () => Promise<unknown>): Promise<CapturedMail[]> {
  const list: CapturedMail[] = [];
  await capture.run(list, fn);
  return list;
}

/** 보냈으면 true (예약 중이면 예약 목록에 넣었으면 true) */
export async function send(to: string, subject: string, html: string, attachments: MailAttachment[] = [], replyTo?: string): Promise<boolean> {
  const caught = capture.getStore();
  if (caught) {
    caught.push({ to, subject, html, attachments });
    return true;
  }
  const h = hold.getStore();
  if (h) return enqueue(h, to, subject, html, attachments, replyTo);
  try {
    if (process.env.SMTP_USER && process.env.SMTP_PASS) {
      await (await smtp()).sendMail({
        from: mailSender(),
        to,
        replyTo,
        subject,
        html,
        attachments: attachments.map((a) => ({ filename: a.filename, content: a.content, cid: a.cid })),
      });
      return true;
    }
    const key = process.env.RESEND_API_KEY;
    const from = process.env.MAIL_FROM;
    if (key && from) {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from,
          to,
          subject,
          html,
          reply_to: replyTo,
          attachments: attachments.map((a) => ({ filename: a.filename, content: a.content.toString("base64"), content_id: a.cid })),
        }),
      });
      if (!res.ok) console.error(`[mentoring mail failed] ${res.status}`);
      return res.ok;
    }
    if (devOutbox()) {
      const { mkdir, writeFile } = await import("node:fs/promises");
      const path = await import("node:path");
      const dir = path.join(process.cwd(), ".data", "mail-outbox");
      await mkdir(dir, { recursive: true });
      // 같은 순간에 여러 통을 보내도 덮어쓰지 않게 꼬리표를 붙인다
      const file = path.join(dir, `${new Date().toISOString().replace(/[:.]/g, "-")}-${Math.random().toString(36).slice(2, 6)}.html`);
      await writeFile(file, `<!-- to: ${esc(to)} | subject: ${esc(subject)} -->\n${html}`, "utf8");
      console.info(`[mentoring mail outbox] to=${to} subject=${subject} → ${path.relative(process.cwd(), file)}`);
      return true;
    }
    console.info(`[mentoring mail skipped] to=${to} subject=${subject}`);
    return false;
  } catch (e) {
    console.error("[mentoring mail error]", e);
    return false;
  }
}
