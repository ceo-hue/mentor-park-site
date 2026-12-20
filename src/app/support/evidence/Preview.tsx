"use client";
import { useState } from "react";
import Image from "next/image";

export default function Preview({src, alt}: {src:string; alt:string}) {
  const [state,setState] = useState("loading");
  return <div className="mt-5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
    {state!=="ready" && <p role="status" className="px-5 py-10 text-center text-sm text-slate-600">
      {state==="loading" ? "원문과 대조해 해당 쪽을 불러오고 있어요." : "파일이 변경되었거나 미리보기를 열 수 없습니다. 위의 원 공고에서 확인해 주세요."}
    </p>}
    {state!=="failed" && <Image unoptimized src={src} alt={alt} width={1300} height={1840}
      loading="eager" onLoad={()=>setState("ready")} onError={()=>setState("failed")}
      className="h-auto w-full"/>}
  </div>;
}
