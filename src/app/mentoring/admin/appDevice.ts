"use client";

/**
 * 스마트폰 앱 쓰기 도우미 (브라우저에서만).
 * - 어떤 기기인지, 홈 화면 앱으로 열렸는지
 * - 안드로이드 크롬의 '앱 설치' 창 (beforeinstallprompt) 을 붙잡아 두었다가 버튼으로 띄우기
 * - 알림을 받는 서비스 워커 등록
 */

export type Platform = "ios" | "android" | "desktop";

export function platform(): Platform {
  const ua = navigator.userAgent;
  // 아이패드는 데스크톱 사파리처럼 보이지만 터치가 된다
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/.test(ua)) return "android";
  return "desktop";
}

/** 홈 화면 앱(주소창 없는 창)으로 열렸는지 */
export function standalone() {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** 이 브라우저가 알림(Web Push)을 받을 수 있는지 */
export function pushSupported() {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

export function deviceLabel() {
  const p = platform();
  const name = p === "ios" ? (/iPad/.test(navigator.userAgent) || navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent) ? "iPad" : "iPhone") : p === "android" ? "Android" : /Windows/.test(navigator.userAgent) ? "Windows PC" : /Macintosh/.test(navigator.userAgent) ? "Mac" : "컴퓨터";
  return standalone() ? `${name} · 홈 화면 앱` : `${name} · 브라우저`;
}

export const SW_URL = "/mentoring-sw.js";
export const SW_SCOPE = "/mentoring/";

export function registerWorker() {
  if (!("serviceWorker" in navigator)) return Promise.resolve(null);
  return navigator.serviceWorker.register(SW_URL, { scope: SW_SCOPE }).catch((e) => {
    console.warn("[mentoring app] service worker", e);
    return null;
  });
}

/** 이 기기의 알림 구독 (없으면 null) */
export async function currentSubscription() {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration(SW_SCOPE);
  return (await reg?.pushManager.getSubscription()) ?? null;
}

/** 서버 공개 열쇠(base64url) → 브라우저가 받는 모양 */
export function keyBytes(base64url: string) {
  const pad = "=".repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/* ---------- 안드로이드: 앱 설치 창 ---------- */

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
let installPrompt: InstallPrompt | null = null;
const listeners = new Set<() => void>();

export function watchInstallPrompt() {
  const onPrompt = (e: Event) => {
    // 브라우저가 알아서 띄우는 작은 안내 대신, 우리 버튼으로 띄운다
    e.preventDefault();
    installPrompt = e as InstallPrompt;
    listeners.forEach((f) => f());
  };
  const onInstalled = () => {
    installPrompt = null;
    listeners.forEach((f) => f());
  };
  window.addEventListener("beforeinstallprompt", onPrompt);
  window.addEventListener("appinstalled", onInstalled);
  return () => {
    window.removeEventListener("beforeinstallprompt", onPrompt);
    window.removeEventListener("appinstalled", onInstalled);
  };
}

export const canInstall = () => installPrompt !== null;
export function onInstallChange(f: () => void) {
  listeners.add(f);
  return () => void listeners.delete(f);
}

export async function install() {
  const p = installPrompt;
  if (!p) return false;
  await p.prompt();
  const { outcome } = await p.userChoice;
  installPrompt = null;
  listeners.forEach((f) => f());
  return outcome === "accepted";
}

/* ---------- 화면에서 쓰는 기기 상태 (서버에서는 null) ---------- */

export type DeviceState = { platform: Platform; standalone: boolean; push: boolean; canInstall: boolean };
let cached: DeviceState | null = null;

function snapshot(): DeviceState {
  const next: DeviceState = { platform: platform(), standalone: standalone(), push: pushSupported(), canInstall: canInstall() };
  if (!cached || cached.platform !== next.platform || cached.standalone !== next.standalone || cached.push !== next.push || cached.canInstall !== next.canInstall) cached = next;
  return cached;
}

export function subscribeDevice(onChange: () => void) {
  const mq = window.matchMedia("(display-mode: standalone)");
  mq.addEventListener("change", onChange);
  const off = onInstallChange(onChange);
  return () => {
    mq.removeEventListener("change", onChange);
    off();
  };
}
export const deviceSnapshot = snapshot;
export const serverDevice = () => null;
