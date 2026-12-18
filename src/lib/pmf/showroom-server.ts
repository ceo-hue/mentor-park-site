import "server-only";
import { getStore, missingTable } from "@/lib/mentoring/store";
import { publicPost, type PublicPost } from "./showroom";

/** 공개된 아이디어 상세페이지 (표가 아직 없으면 빈 목록) */
export async function publicPosts(): Promise<{ posts: PublicPost[]; ready: boolean }> {
  const store = getStore();
  if (!store) return { posts: [], ready: false };
  try {
    const [posts, responses] = await Promise.all([store.listShowPosts(), store.listShowResponses()]);
    return { ready: true, posts: posts.filter(p => p.status === "public").map(p => publicPost(p, responses.filter(r => r.post === p.id))) };
  } catch (e) {
    if (missingTable(e)) return { posts: [], ready: false };
    throw e;
  }
}

/** 사이트 관리: 상태와 상관없이 모두 (표가 없으면 ready false) */
export async function allPosts(): Promise<{ posts: PublicPost[]; ready: boolean }> {
  const store = getStore();
  if (!store) return { posts: [], ready: false };
  try {
    const [posts, responses] = await Promise.all([store.listShowPosts(), store.listShowResponses()]);
    return { ready: true, posts: posts.map(p => publicPost(p, responses.filter(r => r.post === p.id))) };
  } catch (e) {
    if (missingTable(e)) return { posts: [], ready: false };
    throw e;
  }
}

/** 상세 한 건: 공개된 것만 (올린 사람의 확인 중 화면은 회원 라우트가 따로 확인한다) */
export async function publicPostById(id: string): Promise<PublicPost | null> {
  const store = getStore();
  if (!store || !/^[A-Za-z0-9_-]{4,20}$/.test(id)) return null;
  try {
    const post = await store.getShowPost(id);
    if (!post || post.status !== "public") return null;
    return publicPost(post, await store.listShowResponses(id));
  } catch (e) {
    if (missingTable(e)) return null;
    throw e;
  }
}
