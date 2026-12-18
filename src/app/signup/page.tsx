import { redirect } from "next/navigation";

export default function Signup() {
  redirect("/mentoring/login?join=1");
}
