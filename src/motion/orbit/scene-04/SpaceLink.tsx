import Link from "next/link";
import type { ComponentProps } from "react";

/** 홈 여정의 서비스는 로그인 여부와 관계없이 바로 열고, 클릭 전에는 3D 페이지를 불러오지 않는다. */
export function SpaceLink(props: ComponentProps<typeof Link>) {
  return <Link {...props} prefetch={false} />;
}
