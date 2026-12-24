"use client";

import { LoginLink } from "@/components/member/LoginLink";
import Link from "next/link";
import type { RefObject } from "react";
import { MyButton } from "@/components/member/MyMenu";
import { type Member } from "@/components/member/useMember";
import { hoverPrefetch } from "../passage";
import { Icon } from "../onair/Icon";
import glass from "./glass.module.css";
import styles from "./universe.module.css";

type Props = {
  member: Member | null | undefined;
  remember?: () => void;
  myDialog: RefObject<HTMLDialogElement | null>;
};

export function SiteNav({ member, remember, myDialog }: Props) {
  const accountClass = `${styles.chip} ${styles.my}`;
  return (
    <div className={`${styles.side} ${glass.island}`}>
      <Link className={styles.chip} data-tone="onair" href="/onair" {...hoverPrefetch} onClick={remember} aria-label="ON AIR 광장" title="ON AIR 광장">
        <i aria-hidden="true" /><b>ON AIR</b>
      </Link>
      {member ? <MyButton className={accountClass} dialog={myDialog} />
        : member === null ? <LoginLink className={accountClass} onClick={remember} aria-label="MY · 로그인">
          <Icon name="user" />MY
        </LoginLink> : <span className={accountClass} aria-hidden="true" data-wait />}
    </div>
  );
}
