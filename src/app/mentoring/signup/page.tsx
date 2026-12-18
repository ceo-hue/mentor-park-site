import { redirect } from "next/navigation";

/** 회원가입은 로그인 화면 안에서 한다(이메일이 곧 아이디). 멘토·기관 신청은 가입 뒤 워크스페이스에서 */
export default function SignupPage() {
  redirect("/mentoring/login?join=1");
}
