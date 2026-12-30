import "server-only";
import { talkStore, type ListedPost } from "./store";
import { idOk } from "./talk";

const open = ({ id, title, body, name, created_at, edited_at, likes, replies }: ListedPost) =>
  ({ id, title, body, by: name, at: Date.parse(created_at), edited: edited_at ? Date.parse(edited_at) : undefined, same: likes, count: replies });

/** 검색에 알릴 공개 글. 숨긴 글과 지운 글은 없는 것으로 본다 */
export async function publicPostOf(id: string) {
  if (!idOk(id)) return null;
  const row = (await talkStore()?.posts({ ids: [id] }).catch(() => []))?.[0];
  return row ? open(row) : null;
}
export const publicPosts = async () => (await talkStore()?.posts({ limit: 1000 }).catch(() => []) ?? []).map(open);
