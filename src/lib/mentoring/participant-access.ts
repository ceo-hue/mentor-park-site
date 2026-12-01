import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { managementAccess } from "./auth";
import { teamKey, type Project } from "./config";
import { projectParticipants } from "./participants";
import { getStore } from "./store";

type Store = NonNullable<ReturnType<typeof getStore>>;
const day = 24 * 60 * 60;
const local = globalThis as typeof globalThis & { onairParticipantLinkKey?: Buffer };
const validProject = (id: string) => /^[a-z0-9_-]{1,40}$/i.test(id);
export const isMaterialId = (id: string) => /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id);

function signature(project: Project, email: string, expiry: string) {
  const key = process.env.MENTOR_LOGIN_SECRET || process.env.ADMIN_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  return createHmac("sha256", key || (local.onairParticipantLinkKey ??= randomBytes(32)))
    .update(JSON.stringify(["participant-materials", project.mentor, project.id, email, expiry])).digest("base64url");
}

function listParticipants(store: Store, project: Project) {
  return store.listBookings(project.mentor).then((bookings) => projectParticipants(project, bookings));
}

export async function managedParticipantProject(id: string) {
  if (!validProject(id)) return null;
  const access = await managementAccess();
  const store = getStore();
  if (!access || !store) return null;
  const project = await store.getProject(id);
  if (!project || (access.role === "mentor" && access.mentor.slug !== project.mentor)) return null;
  return { store, project };
}

export async function managedParticipant(id: string, email: string) {
  const context = await managedParticipantProject(id);
  if (!context) return null;
  const participant = (await listParticipants(context.store, context.project)).find((person) => person.email === teamKey(email));
  return participant ? { project: context.project, participant } : null;
}

export function participantSharePath(project: Project, email: string) {
  const expiry = String((Math.floor(Date.now() / 1000 / day) + 31) * day);
  return `/mentoring/materials/${project.id}/${expiry}.${signature(project, email, expiry)}`;
}

export async function sharedParticipant(id: string, token: string) {
  const match = /^(\d{10})\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!validProject(id) || !match || Number(match[1]) <= Math.floor(Date.now() / 1000)) return null;
  const store = getStore();
  const project = await store?.getProject(id);
  if (!store || !project) return null;
  const incoming = Buffer.from(match[2]);
  const participant = (await listParticipants(store, project)).find(({ email }) => timingSafeEqual(incoming, Buffer.from(signature(project, email, match[1]))));
  return participant ? { project, participant } : null;
}
