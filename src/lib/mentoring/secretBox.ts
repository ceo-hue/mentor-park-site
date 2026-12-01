import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * 안내 메일에 넣을 시트 비밀번호처럼, 서버만 다시 읽어야 하는 짧은 값을 암호화해 저장한다.
 * 키는 서버 비밀값에서 만든다 (데이터베이스만으로는 풀 수 없다).
 */
const local = globalThis as typeof globalThis & { onairSecretBoxKey?: Buffer };

function key() {
  const secret = process.env.MENTOR_LOGIN_SECRET || process.env.ADMIN_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret && process.env.NODE_ENV === "production") throw new Error("Server secret missing");
  return secret ? createHash("sha256").update(`secret-box:${secret}`).digest() : (local.onairSecretBoxKey ??= randomBytes(32));
}

export function seal(value: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), data.toString("base64url")].join(".");
}

/** 풀 수 없으면 null (비밀값이 바뀌었거나 값이 손상된 경우) */
export function unseal(sealed: string | null | undefined) {
  const parts = sealed?.split(".");
  if (!parts || parts.length !== 4 || parts[0] !== "v1") return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(parts[1], "base64url"));
    decipher.setAuthTag(Buffer.from(parts[2], "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(parts[3], "base64url")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
