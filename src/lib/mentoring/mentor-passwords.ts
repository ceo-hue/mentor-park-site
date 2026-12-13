import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { getStore, missingTable } from "./store";

/**
 * 사이트 관리에서 정한 멘토 로그인 비밀번호.
 * 원래 글자는 남기지 않고 scrypt로 바꾼 값만 저장한다 ("s1$소금$값"). 관리자도 다시 볼 수 없다.
 * 여기 값이 있으면 Vercel 설정(MENTOR_LOGIN_PASSWORD_…)보다 먼저 쓴다.
 * 로그인할 때마다 읽지 않게 서버 한 대마다 잠깐 기억한다 (다른 서버에는 30초 안에 퍼진다).
 */
export type StoredMentorPassword = { mentor: string; hash: string; updated_at: string };

const PARAMS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEYLEN = 32;

function derive(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, KEYLEN, PARAMS, (err, key) => (err ? reject(err) : resolve(key)));
  });
}

export async function hashMentorPassword(password: string) {
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return ["s1", salt.toString("base64url"), key.toString("base64url")].join("$");
}

export async function mentorPasswordMatches(password: string, stored: string) {
  const [v, salt, key] = stored.split("$");
  if (v !== "s1" || !salt || !key) return false;
  const expected = Buffer.from(key, "base64url");
  if (expected.length !== KEYLEN) return false;
  const actual = await derive(password, Buffer.from(salt, "base64url"));
  return timingSafeEqual(actual, expected);
}

export const MENTOR_PASSWORD_LIMITS = { min: 8, max: 72 };

const TTL_MS = 30_000;
const MISSING_TTL_MS = 60_000;
const ERROR_TTL_MS = 5_000;
let cache: { at: number; ttl: number; map: Map<string, StoredMentorPassword> } | null = null;
let inflight: Promise<Map<string, StoredMentorPassword>> | null = null;

/** 사이트 관리에서 정한 비밀번호들 (표가 없으면 비어 있다: Vercel 설정만 쓴다) */
export async function storedMentorPasswords(fresh = false): Promise<Map<string, StoredMentorPassword>> {
  const now = Date.now();
  if (!fresh && cache && now - cache.at < cache.ttl) return cache.map;
  if (!fresh && inflight) return inflight;
  const load = (async () => {
    const store = getStore();
    let map = new Map<string, StoredMentorPassword>();
    let ttl = TTL_MS;
    if (store) {
      try {
        map = new Map((await store.listMentorPasswords()).map((r) => [r.mentor, r]));
      } catch (e) {
        const missing = missingTable(e);
        ttl = missing ? MISSING_TTL_MS : ERROR_TTL_MS;
        if (!missing) console.error("[mentor passwords]", e);
        // 잠깐 못 읽었을 때는 이전에 읽은 값을 그대로 쓴다 (모두 로그아웃되지 않게)
        if (cache && !missing) map = cache.map;
      }
    }
    cache = { at: Date.now(), ttl, map };
    return map;
  })();
  inflight = load;
  try {
    return await load;
  } finally {
    if (inflight === load) inflight = null;
  }
}
