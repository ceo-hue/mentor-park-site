import { describe, expect, it } from "vitest";
import { answerInvite, firstPublish, pickedOf, reconcileInvites, reviewAfterEdit, type MentorInvite } from "./org-programs";

const T0 = "2026-12-20T00:00:00Z";
const T1 = "2026-12-21T00:00:00Z";

describe("publishing", () => {
  it("trusted agencies publish at once, others wait for review", () => {
    expect(firstPublish(true, T0)).toEqual({ hidden: false, review: { status: "approved", at: T0, by: "trusted" } });
    expect(firstPublish(false, T0)).toEqual({ hidden: true, review: { status: "pending", at: T0 } });
  });

  it("a rejected program goes back to review when edited", () => {
    const r = reviewAfterEdit({ status: "rejected", at: T0, by: "admin", note: "내용 보완" }, false, T1);
    expect(r).toEqual({ review: { status: "pending", at: T1 }, reopen: true });
  });

  it("an approved program stays live and remembers the edit", () => {
    const r = reviewAfterEdit({ status: "approved", at: T0, by: "admin" }, false, T1);
    expect(r).toEqual({ review: { status: "approved", at: T0, by: "admin", edited_at: T1 }, reopen: false });
    expect(reviewAfterEdit({ status: "approved", at: T0, by: "trusted" }, true, T1).review.edited_at).toBeUndefined();
  });
});

describe("mentor invites", () => {
  it("invites picked mentors and only accepted ones join the crew", () => {
    const before: MentorInvite[] = [{ mentor: "a", role: "mentor", status: "accepted", at: T0 }, { mentor: "b", role: "mentor", status: "invited", at: T0 }];
    const r = reconcileInvites(before, { mentors: ["a", "b", "c"], speakers: [] }, T1);
    expect(r.mentors).toEqual(["a"]);
    expect(r.fresh).toEqual([{ mentor: "c", role: "mentor", status: "invited", at: T1 }]);
    expect(r.invites.map((x) => x.mentor)).toEqual(["a", "b", "c"]);
  });

  it("re-invites a mentor who declined, and drops unpicked ones", () => {
    const before: MentorInvite[] = [{ mentor: "a", role: "mentor", status: "declined", at: T0 }, { mentor: "b", role: "speaker", status: "accepted", at: T0 }];
    const r = reconcileInvites(before, { mentors: ["a"], speakers: [] }, T1);
    expect(r.invites).toEqual([{ mentor: "a", role: "mentor", status: "invited", at: T1 }]);
    expect(r.speakers).toEqual([]);
  });

  it("answers only an open invite", () => {
    const inv: MentorInvite[] = [{ mentor: "a", role: "mentor", status: "invited", at: T0 }];
    expect(answerInvite(inv, "a", "mentor", true, T1)).toEqual([{ mentor: "a", role: "mentor", status: "accepted", at: T0, answered_at: T1 }]);
    expect(answerInvite(inv, "a", "speaker", true, T1)).toBeNull();
    expect(pickedOf([...inv, { mentor: "z", role: "mentor", status: "declined", at: T0 }], "mentor")).toEqual(["a"]);
  });
});

describe("admin edits of an agency program", () => {
  it("keeps open invites, accepts what the admin added and drops what the admin removed", async () => {
    const { adminInvites } = await import("./org-programs");
    const before: MentorInvite[] = [
      { mentor: "a", role: "mentor", status: "accepted", at: T0 },
      { mentor: "b", role: "mentor", status: "invited", at: T0 },
      { mentor: "c", role: "mentor", status: "accepted", at: T0 },
    ];
    const out = adminInvites(before, { mentors: ["a", "d"], speakers: [] }, T1);
    expect(out).toEqual([
      { mentor: "b", role: "mentor", status: "invited", at: T0 },
      { mentor: "a", role: "mentor", status: "accepted", at: T0 },
      { mentor: "d", role: "mentor", status: "accepted", at: T1, answered_at: T1 },
    ]);
  });
});
