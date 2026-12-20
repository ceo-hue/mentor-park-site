import "server-only";
import { supportCatalog } from "@/lib/support/catalog-server";
import { grantHighlights } from "@/lib/support/grant-highlights";

export async function findEvidence(query: URLSearchParams) {
  const id = Number(query.get("notice")), page = Number(query.get("page")), hash = query.get("file");
  if (!Number.isSafeInteger(id) || !Number.isInteger(page) || page < 1 || page > 60 || !hash?.match(/^[a-f0-9]{64}$/)) return;
  const notice = (await supportCatalog()).programs.find(p => p.id === id);
  if (!notice) return;
  const summary = notice.highlights ?? grantHighlights(notice);
  const source = summary?.evidence?.find(e => e.page === page && e.hash === hash);
  if (source) return {notice, source};
}
