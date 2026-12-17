import { redirect } from "next/navigation";

export default async function Signup({ searchParams }: { searchParams: Promise<{ as?: string }> }) {
  const as = (await searchParams).as;
  redirect(as ? `/mentoring/signup?as=${encodeURIComponent(as)}` : "/mentoring/signup");
}
