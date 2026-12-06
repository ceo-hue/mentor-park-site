import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { sharedParticipant } from "@/lib/mentoring/participant-access";
import { listParticipantMaterials } from "@/lib/mentoring/participant-storage";
import { canPreviewMaterial } from "@/lib/mentoring/participants";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "공유 자료 | 온에어플래닛", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function SharedMaterialsPage({ params }: { params: Promise<{ project: string; token: string }> }) {
  const { project, token } = await params;
  const context = await sharedParticipant(project, token);
  if (!context) notFound();
  const files = await listParticipantMaterials(project, context.participant.email, true);
  const path = `/mentoring/materials/${project}/${token}`;
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 sm:px-6">
      <section className="motion-surface overflow-hidden">
        <div className="holo relative flex h-20 items-end overflow-hidden px-6 pb-2" aria-hidden="true">
          <span className="font-display text-5xl leading-none text-white/90">FILES</span>
          <span className="dots absolute inset-0 opacity-40" />
        </div>
        <div className="p-5 sm:p-7">
          <p className="text-sm font-bold text-planet-ink">{context.project.name}</p>
          <h1 className="mt-1 text-2xl font-black">{context.participant.name} 대표님께 공유된 자료</h1>
          {files.length ? <ul className="mt-5 divide-y divide-ink/10">
            {files.map((file) => <li key={file.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <span className="min-w-0 wrap-anywhere text-sm font-bold">{file.name}</span>
              <span className="flex flex-wrap gap-3 text-xs font-bold text-planet-ink">
                {canPreviewMaterial(file.mime) && <a href={`${path}/${file.id}`} target="_blank" rel="noreferrer">미리 보기</a>}
                <a href={`${path}/${file.id}?download=1`}>다운로드</a>
              </span>
            </li>)}
          </ul> : <p className="mt-4 text-sm text-mute">공유된 자료가 없습니다.</p>}
        </div>
      </section>
    </main>
  );
}
