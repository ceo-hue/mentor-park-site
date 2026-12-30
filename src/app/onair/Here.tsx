import type { ComponentProps, MouseEvent } from "react";

/** 주소가 있는 단추. 그냥 누르면 이 자리에서 열고, 새 탭으로 열거나 검색 로봇이 따라갈 때는 주소로 간다 */
export function Here({ act, ...rest }: Omit<ComponentProps<"a">, "onClick"> & { href: string; act: (e: MouseEvent<HTMLAnchorElement>) => void }) {
  return <a {...rest} onClick={e => {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    act(e);
  }}/>;
}
