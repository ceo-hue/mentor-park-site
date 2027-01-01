import type { ComponentProps } from "react";
import { noticePath } from "./names";
import { Row } from "./Row";

/** 공고 한 줄. left는 마감이고 " · " 뒤는 아래에 작게 둔다. 한 주 안에 끝나면 주황색 */
export function GrantRow({ notice, left, ...rest }: Omit<ComponentProps<typeof Row>, "href" | "badge" | "more" | "tone"> & { notice: string | number; left: string }) {
  const [badge, more] = left.split(" · ");
  return <Row {...rest} href={noticePath(notice)} badge={badge} more={more} tone={/^오늘|^D-[0-7]$/.test(badge) ? "soon" : undefined}/>;
}
