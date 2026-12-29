import { fileHref, IMAGE_BYTES, MIMES, VIDEO_BYTES, type Media, type Mime } from "@/lib/talk/talk";

/** 글에 붙일 사진과 영상을 브라우저에서 손질해 올린다 */
export class AttachError extends Error {}
type Ready = { blob: Blob; mime: Mime; w: number; h: number };

const toBlob = (canvas: HTMLCanvasElement, quality: number) => new Promise<Blob>((done, fail) =>
  canvas.toBlob(b => b ? done(b) : fail(new AttachError("사진을 바꾸지 못했습니다.")), "image/jpeg", quality));

function draw(source: CanvasImageSource, w: number, h: number, max: number) {
  const scale = Math.min(1, max / Math.max(w, h)), canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * scale)); canvas.height = Math.max(1, Math.round(h * scale));
  const ink = canvas.getContext("2d")!;
  ink.fillStyle = "white"; ink.fillRect(0, 0, canvas.width, canvas.height);
  ink.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** 사진은 다시 그려서 줄인다. 찍은 곳 같은 숨은 정보도 함께 사라진다. 움직이는 GIF는 그대로 둔다 */
async function photo(file: File): Promise<Ready> {
  const picture = await createImageBitmap(file).catch(() => { throw new AttachError("열 수 없는 사진입니다."); });
  const { width, height } = picture;
  if (file.type === "image/gif") {
    picture.close();
    if (file.size > IMAGE_BYTES) throw new AttachError("GIF는 8MB까지 올릴 수 있습니다.");
    return { blob: file, mime: "image/gif", w: width, h: height };
  }
  const canvas = draw(picture, width, height, 1920);
  picture.close();
  return { blob: await toBlob(canvas, .85), mime: "image/jpeg", w: canvas.width, h: canvas.height };
}

const once = (el: HTMLVideoElement, name: string) => new Promise<void>((done, fail) => {
  const timer = setTimeout(() => fail(new Error("late")), 15_000);
  el.addEventListener(name, () => { clearTimeout(timer); done(); }, { once: true });
  el.addEventListener("error", () => { clearTimeout(timer); fail(new Error("video")); }, { once: true });
});

async function film(file: File): Promise<{ video: Ready; poster: Ready }> {
  const mime = (file.type || (/\.mov$/i.test(file.name) ? "video/quicktime" : "video/mp4")) as Mime;
  if (!MIMES.includes(mime)) throw new AttachError("MP4, MOV, WebM 영상만 올릴 수 있습니다.");
  if (file.size > VIDEO_BYTES) throw new AttachError("영상은 50MB까지 올릴 수 있습니다. 긴 영상은 유튜브 주소로 붙여 주세요.");
  const url = URL.createObjectURL(file), el = document.createElement("video");
  try {
    el.muted = true; el.playsInline = true; el.preload = "auto"; el.src = url;
    await once(el, "loadeddata");
    if (!el.videoWidth) throw new Error("sound");
    if (el.duration > .4) { const seeked = once(el, "seeked"); el.currentTime = Math.min(1, el.duration / 2); await seeked; }
    const canvas = draw(el, el.videoWidth, el.videoHeight, 1280);
    return { video: { blob: await withoutPlace(file), mime, w: el.videoWidth, h: el.videoHeight }, poster: { blob: await toBlob(canvas, .8), mime: "image/jpeg", w: canvas.width, h: canvas.height } };
  } catch (e) {
    throw e instanceof AttachError ? e : new AttachError("재생할 수 없는 영상입니다. MP4로 바꿔 올려 주세요.");
  } finally { el.removeAttribute("src"); el.load(); URL.revokeObjectURL(url); }
}

/** 휴대폰 영상의 머리말(moov)에 적힌 촬영 위치를 같은 길이의 0으로 덮는다 */
export async function withoutPlace(file: Blob): Promise<Blob> {
  for (let at = 0; at + 8 <= file.size;) {
    const head = new DataView(await file.slice(at, at + 16).arrayBuffer());
    let size = head.getUint32(0);
    const name = String.fromCharCode(head.getUint8(4), head.getUint8(5), head.getUint8(6), head.getUint8(7));
    if (size === 1 && head.byteLength === 16) size = Number(head.getBigUint64(8));
    if (size === 0) size = file.size - at;
    if (size < 8) break;
    if (name === "moov") {
      const bytes = new Uint8Array(await file.slice(at, at + size).arrayBuffer());
      const text = new TextDecoder("latin1").decode(bytes);
      let found = false;
      for (const m of text.matchAll(/[+-]\d{2,6}\.\d{2,}[+-]\d{3,7}\.\d{2,}(?:[+-]\d+(?:\.\d+)?)?/g)) {
        found = true;
        for (let i = m.index; i < m.index + m[0].length; i++) if (bytes[i] >= 48 && bytes[i] <= 57) bytes[i] = 48;
      }
      return found ? new Blob([file.slice(0, at), bytes, file.slice(at + size)], { type: file.type }) : file;
    }
    at += size;
  }
  return file;
}

const post = async (body: unknown, signal: AbortSignal) => {
  const res = await fetch("/mentoring/me/talk/files", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new AttachError(data.error === "login" ? "다시 로그인해 주세요." : data.error === "busy" ? "잠시 뒤에 다시 올려 주세요." : data.error === "type" ? "올릴 수 없는 파일입니다." : "올리지 못했습니다.");
  return data;
};

async function upload({ blob, mime }: Ready, progress: (part: number) => void, signal: AbortSignal): Promise<string> {
  const { id, url } = await post({ mime, size: blob.size }, signal);
  await new Promise<void>((done, fail) => {
    const x = new XMLHttpRequest();
    x.open("PUT", url);
    x.setRequestHeader("Content-Type", mime);
    x.upload.onprogress = e => { if (e.lengthComputable) progress(e.loaded / e.total); };
    x.onload = () => x.status >= 200 && x.status < 300 ? done() : fail(new AttachError("올리지 못했습니다."));
    x.onerror = () => fail(new AttachError("올리지 못했습니다. 연결을 확인해 주세요."));
    x.onabort = () => fail(new DOMException("", "AbortError"));
    signal.addEventListener("abort", () => x.abort(), { once: true });
    x.send(blob);
  });
  await post({ done: id }, signal);
  return id;
}

/** 손질해 올리고 글에 붙일 모양으로 돌려준다. progress는 0에서 1까지 */
export async function attach(file: File, kind: Media["kind"], progress: (part: number) => void, signal: AbortSignal): Promise<Media> {
  if (kind === "image") {
    const ready = await photo(file);
    return { id: await upload(ready, progress, signal), kind, w: ready.w, h: ready.h };
  }
  const { video, poster } = await film(file);
  const cover = await upload(poster, () => undefined, signal);
  return { id: await upload(video, progress, signal), kind, w: video.w, h: video.h, poster: cover };
}

export const coverOf = (m: Media) => m.kind === "image" ? fileHref(m.id) : m.poster ? fileHref(m.poster) : undefined;
export const ytCover = (yt: string) => "https://i.ytimg.com/vi/" + yt + "/hqdefault.jpg";
