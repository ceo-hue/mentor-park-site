"use client";

import { useState } from "react";
import { fileHref, hostOf, split, type Link, type Media } from "@/lib/talk/talk";
import { coverOf, ytCover } from "./attach";
import { Icon } from "./Icon";
import t from "./talk-media.module.css";

/** 본문의 웹 주소를 누를 수 있게 */
export const Linked = ({ text }: { text: string }) => split(text).map((p, i) => p.url
  ? <a key={i} className={t.url} href={p.url} target="_blank" rel="noopener noreferrer nofollow ugc">{p.text}</a> : p.text);

/** 목록 줄에 보일 작은 그림 */
export const thumb = (x: { media?: Media[]; links?: Link[] }) => {
  const first = x.media?.[0], yt = x.links?.find(l => l.yt)?.yt;
  return first ? coverOf(first) : yt ? ytCover(yt) : undefined;
};

export function Attached({ media, links }: { media: Media[]; links: Link[] }) {
  if (!media.length && !links.length) return null;
  return <div className={t.attached}>
    {media.map((m, i) => m.kind === "image"
      // eslint-disable-next-line @next/next/no-img-element
      ? <img key={m.id} src={fileHref(m.id)} alt={"사진 " + (i + 1)} width={m.w || undefined} height={m.h || undefined} loading="lazy"/>
      : <video key={m.id} src={fileHref(m.id)} poster={coverOf(m)} controls playsInline preload="none" style={m.w && m.h ? { aspectRatio: m.w + "/" + m.h } : undefined} aria-label={"영상 " + (i + 1)}/>)}
    {links.map(l => l.yt ? <Tube key={l.url} link={l} yt={l.yt}/>
      : <a key={l.url} className={t.card} href={l.url} target="_blank" rel="noopener noreferrer nofollow ugc"><Icon name="link"/><span><strong>{hostOf(l.url)}</strong><span>{l.url.replace(/^https?:\/\//, "")}</span></span></a>)}
  </div>;
}

/** 누르기 전에는 그림만 둔다. 누르면 그 자리에서 재생한다 */
function Tube({ link, yt }: { link: Link; yt: string }) {
  const [on, setOn] = useState(false), title = link.title ?? "유튜브 영상";
  return <figure className={t.tube} data-tall={link.url.includes("/shorts/") || undefined}>
    {on ? <iframe src={"https://www.youtube-nocookie.com/embed/" + yt + "?autoplay=1&playsinline=1&rel=0"} title={title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"/>
      : <button type="button" onClick={() => setOn(true)} aria-label={title + " 재생"} style={{ backgroundImage: `url(${ytCover(yt)})` }}><i><Icon name="play" size={26} filled/></i></button>}
    <figcaption><a href={link.url} target="_blank" rel="noopener noreferrer nofollow ugc">{title}</a><span>YouTube</span></figcaption>
  </figure>;
}
