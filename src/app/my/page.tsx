import { redirect } from "next/navigation";

// 로그인 쿠키는 /mentoring 아래에서만 읽히므로 그쪽에서 판단한다
export default function My() {
  redirect("/mentoring/my");
}
