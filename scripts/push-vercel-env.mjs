// Vercel(Production)에 멘토링 비밀 값 5개를 등록한다. 값은 화면에 출력하지 않는다.
// 실행: node scripts/push-vercel-env.mjs        (5개 모두)
//       node scripts/push-vercel-env.mjs --mentor  (멘토 로그인 값 2개만, 질문 없음)
//  - MENTOR_LOGIN_SECRET, MENTOR_LOGIN_PASSWORD_PARK_YONGGEUN: .env.local에서 읽는다
//  - ADMIN_SECRET: 새로 무작위 생성
//  - SUPABASE_SERVICE_ROLE_KEY, ADMIN_PASSWORD: 실행 중에 붙여 넣는다 (입력이 화면에 보이지 않음)
import { randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const PROJECT = "mentor-park-site";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");

function readEnvLocal() {
  const out = {};
  for (const line of readFileSync(path.join(root, ".env.local"), "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
  }
  return out;
}

/** 입력이 화면에 보이지 않는 프롬프트 */
function askHidden(question) {
  return new Promise((resolve) => {
    const stdin = process.stdin;
    process.stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let value = "";
    const onData = (ch) => {
      for (const c of ch) {
        if (c === "\r" || c === "\n") {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off("data", onData);
          process.stdout.write("\n");
          return resolve(value.trim());
        }
        if (c === "\u0003") process.exit(1); // Ctrl+C
        if (c === "\u007f" || c === "\b") {
          if (value) process.stdout.write("\b \b");
          value = value.slice(0, -1);
        } else {
          value += c;
          process.stdout.write("*"); // 입력됐다는 표시만 (값은 보이지 않음)
        }
      }
    };
    stdin.on("data", onData);
  });
}

const local = readEnvLocal();
const missing = ["MENTOR_LOGIN_SECRET", "MENTOR_LOGIN_PASSWORD_PARK_YONGGEUN"].filter((k) => !local[k]);
if (missing.length) {
  console.error(`.env.local에 없는 값: ${missing.join(", ")}`);
  process.exit(1);
}

// --mentor: 멘토 로그인 값 2개만 .env.local에서 옮긴다 (질문 없음)
const mentorOnly = process.argv.includes("--mentor");
const values = {
  MENTOR_LOGIN_SECRET: local.MENTOR_LOGIN_SECRET,
  MENTOR_LOGIN_PASSWORD_PARK_YONGGEUN: local.MENTOR_LOGIN_PASSWORD_PARK_YONGGEUN,
};

if (!mentorOnly) {
  const serviceKey = await askHidden("Supabase service_role 키를 붙여 넣고 Enter (화면에 안 보임): ");
  if (!serviceKey.startsWith("eyJ") && !serviceKey.startsWith("sb_secret_")) {
    console.error("비밀 키 형식이 아닙니다. Supabase → API Keys → Secret keys의 sb_secret_… 값을 복사해 주세요.");
    process.exit(1);
  }
  if ((serviceKey.match(/sb_secret_|eyJhbGci/g) ?? []).length > 1 || /\s/.test(serviceKey)) {
    console.error("키가 두 번 이상 붙여 넣어졌습니다. 다시 실행해서 한 번만 붙여 넣어 주세요.");
    process.exit(1);
  }
  console.log(`  확인: ${serviceKey.slice(0, 10)}… (${serviceKey.length}자)`);
  const adminPassword = await askHidden("멘토 관리 로그인 비밀번호로 쓸 값 입력 후 Enter (8자 이상, 화면에 안 보임): ");
  if (adminPassword.length < 8) {
    console.error("관리 비밀번호는 8자 이상으로 정해 주세요.");
    process.exit(1);
  }
  Object.assign(values, {
    SUPABASE_SERVICE_ROLE_KEY: serviceKey,
    ADMIN_PASSWORD: adminPassword,
    ADMIN_SECRET: randomBytes(32).toString("base64url"),
  });
}

// 프로젝트 폴더를 건드리지 않도록 임시 폴더에서 Vercel 프로젝트를 연결해 등록한다
const work = mkdtempSync(path.join(tmpdir(), "vercel-env-"));
const vercel = (args, input) => spawnSync("vercel", args, { cwd: work, input, shell: true, encoding: "utf8" });
try {
  const link = vercel(["link", "--yes", "--project", PROJECT]);
  if (link.status !== 0) throw new Error("Vercel 프로젝트 연결에 실패했습니다. 'vercel login' 후 다시 실행해 주세요.");
  for (const [name, value] of Object.entries(values)) {
    vercel(["env", "rm", name, "production", "--yes"]); // 이미 있으면 바꾼다
    const r = vercel(["env", "add", name, "production"], value);
    console.log(`${r.status === 0 ? "등록" : "실패"}  ${name}`);
    if (r.status !== 0) {
      process.exitCode = 1;
      console.log(`   이유: ${(r.stderr || r.stdout || "").trim().split("\n").slice(-2).join(" ")}`);
    }
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
console.log(process.exitCode ? "\n일부 값이 등록되지 않았습니다." : `\n${Object.keys(values).length}개 모두 등록했습니다. Claude에게 '키 등록 완료'라고 알려 주세요.`);
