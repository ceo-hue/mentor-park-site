// 스마트폰 알림(Web Push)용 열쇠 한 쌍을 새로 만들어 Vercel(Production)에 등록한다. 값은 화면에 출력하지 않는다.
// 실행: node scripts/push-vercel-vapid.mjs
//  - VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY: 새로 생성
//  - 다시 실행하면 열쇠가 바뀌므로, 이미 켠 기기는 '앱·알림'에서 알림을 한 번 다시 켜야 한다
// 등록한 뒤에는 다시 배포해야 사이트에 반영된다.
import { createRequire } from "node:module";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const PROJECT = "mentor-park-site";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const webpush = createRequire(path.join(root, "package.json"))("web-push");
const keys = webpush.generateVAPIDKeys();
const values = { VAPID_PUBLIC_KEY: keys.publicKey, VAPID_PRIVATE_KEY: keys.privateKey };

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
  // 윈도우에서는 방금 끝난 vercel이 폴더를 잠깐 붙잡고 있어 지우기가 실패할 수 있다 (폴더에는 프로젝트 연결 정보만 있다)
  try {
    rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  } catch {
    console.log(`(임시 폴더를 지우지 못했습니다: ${work} — 열쇠 값은 들어 있지 않으니 그냥 두셔도 됩니다)`);
  }
}
console.log(process.exitCode ? "\n일부 값이 등록되지 않았습니다." : "\n알림 열쇠 2개를 등록했습니다. Claude에게 '알림 키 등록 완료'라고 알려 주세요.");
