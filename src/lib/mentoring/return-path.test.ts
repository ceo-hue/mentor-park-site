import { describe, expect, it } from "vitest";
import { memberDestination, returnPath, withReturn } from "./return-path";

describe("회원 로그인 복귀",()=>{
  it.each(["/","/onair?tab=support&group=investors","/onair?tab=event#live","/onair?tab=mentor&resume=ab-12",
    "/support?notice=609","/support/investors?firm=77","/universe/pmf","/mentoring/mentors/example/inquiry",
    "/pmf/new?edit=abcdef","/events/example#request"])("공개 경로 %s 와 만료 후 재요청을 보존한다",path=>{
    const request=new Request("https://example.com"+withReturn("/mentoring/company/login/sample",path));
    expect(memberDestination(request).href).toBe("https://example.com"+path);
    expect(memberDestination(request,true).searchParams.get("next")).toBe(path);
  });
  it.each(["https://example.org","//example.org","/\\example.org","/%2fexample.org","/mentoring/admin",
    "/mentoring/login","/onair/../mentoring/admin","/mentoring/company/login/secret","/api/cron/support","/onair\n"])("공개 대상 외의 경로를 거부한다 %s",url=>{
    expect(returnPath(url)).toBeUndefined();
    expect(memberDestination(new Request("https://example.com/?next="+encodeURIComponent(url))).pathname).toBe("/universe");
  });
  it("민감한 쿼리와 검색어는 이메일 경로에서 제외한다",()=>{
    expect(returnPath("/onair?tab=search&q=private&token=test&next=evil")).toBe("/onair?tab=search");
    expect(withReturn("/mentoring/login?join=1","/pmf/new")).toBe("/mentoring/login?join=1&next=%2Fpmf%2Fnew");
  });
});
