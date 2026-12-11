/** 파일 올리기 도우미 (참가자 자료·보낼 서류가 함께 쓴다): 크기를 넘으면 읽다가 멈추고, 확장자와 파일 머리를 함께 확인한다 */

export class UploadSizeError extends Error {}

/** 요청 본문을 읽되 maxBytes를 넘으면 UploadSizeError */
export async function uploadForm(request: Request, maxBytes: number) {
  let received = 0;
  const body = request.body?.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        received += chunk.byteLength;
        if (received > maxBytes) controller.error(new UploadSizeError());
        else controller.enqueue(chunk);
      },
    })
  );
  return new Response(body, { headers: { "Content-Type": request.headers.get("content-type") ?? "" } }).formData();
}

const zipExtensions = new Set(["hwpx", "docx", "xlsx", "pptx"]);
const textExtensions = new Set(["md", "markdown"]);

/** 글자 파일인지: NUL 바이트가 없고 UTF-8로 읽힌다 */
function isUtf8Text(data: Buffer) {
  if (data.includes(0)) return false;
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(data);
    return true;
  } catch {
    return false;
  }
}

/** 확장자와 파일 머리가 맞으면 내려받을 때 쓸 형식, 아니면 null */
export function verifiedMime(name: string, data: Buffer) {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "pdf" && data.subarray(0, 5).toString("ascii") === "%PDF-") return "application/pdf";
  if (ext === "png" && data.subarray(0, 8).toString("hex") === "89504e470d0a1a0a") return "image/png";
  if ((ext === "jpg" || ext === "jpeg") && data.subarray(0, 3).toString("hex") === "ffd8ff") return "image/jpeg";
  if (ext === "hwp" && data.subarray(0, 8).toString("hex") === "d0cf11e0a1b11ae1") return "application/octet-stream";
  if (zipExtensions.has(ext) && data.subarray(0, 4).toString("hex") === "504b0304") return "application/octet-stream";
  // 마크다운: 내려받기로만 준다 (브라우저가 열지 않게)
  if (textExtensions.has(ext) && isUtf8Text(data)) return "application/octet-stream";
  return null;
}

/** 다른 사이트에서 보낸 업로드는 받지 않는다 */
export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  return Boolean(origin && host && new URL(origin).host === host);
}

/** 파일 이름에서 경로·제어 문자를 뺀다 */
export const cleanFileName = (raw: string) => raw.split(/[\\/]/).at(-1)?.replace(/[\x00-\x1f\x7f]/g, "").trim() ?? "";
