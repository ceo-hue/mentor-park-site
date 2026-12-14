import { describe, expect, it } from "vitest";
import { channelCover, cleanChannel, prettyPhone, readChannel } from "./channel";
import { cleanProfile, withProfile, profileOf } from "./profileData";
import { findMentor } from "@/content/mentors";

describe("cleanChannel", () => {
  it("keeps good values and formats the phone", () => {
    const { channel, error } = cleanChannel({ brand: " 브랜드랩 ", color: "teal", background: "deep", email: "Me@Example.com", phone: "01012345678", showEmail: true, showPhone: true }, "kim-sunok");
    expect(error).toBeUndefined();
    expect(channel).toMatchObject({ brand: "브랜드랩", color: "teal", background: "deep", email: "me@example.com", phone: "010-1234-5678", showEmail: true, showPhone: true });
  });

  it("rejects a bad email or phone", () => {
    expect(cleanChannel({ email: "not-an-email" }).error).toBeTruthy();
    expect(cleanChannel({ phone: "12" }).error).toBeTruthy();
    expect(cleanChannel({ phone: "010-12a4-5678" }).error).toBeTruthy();
  });

  it("falls back for unknown colors and backgrounds, and turns show off without a value", () => {
    const { channel } = cleanChannel({ color: "neon", background: "video", showEmail: true, showPhone: true });
    expect(channel).toMatchObject({ color: "planet", background: "holo", showEmail: false, showPhone: false });
  });

  it("only accepts this mentor's own uploaded background", () => {
    const own = "/mentoring/mentors/kim-sunok/channel-bg?v=abc123";
    expect(cleanChannel({ background: "image", image: own }, "kim-sunok").channel).toMatchObject({ background: "image", image: own });
    expect(cleanChannel({ background: "image", image: own }, "oh-hyunju").channel).toMatchObject({ background: "holo", image: "" });
    expect(cleanChannel({ background: "image", image: "https://evil.example/x.jpg" }).channel).toMatchObject({ background: "holo", image: "" });
    expect(cleanChannel({ background: "image", image: '/mentoring/mentors/a/channel-bg?v=1") url("x' }).channel.image).toBe("");
  });

  it("reads old or broken stored values without failing", () => {
    expect(readChannel(null)).toBeUndefined();
    expect(readChannel({ email: "broken", phone: "010-1234-5678" })).toMatchObject({ email: "", phone: "010-1234-5678" });
  });
});

describe("prettyPhone", () => {
  it("formats Korean mobiles and leaves others alone", () => {
    expect(prettyPhone("010 1234 5678")).toBe("010-1234-5678");
    expect(prettyPhone("0111234567")).toBe("011-123-4567");
    expect(prettyPhone("+82 2 123 4567")).toBe("+82 2 123 4567");
  });
});

describe("channelCover", () => {
  it("uses the default look without a channel", () => {
    expect(channelCover(undefined)).toEqual({ holo: true, light: false });
  });
  it("uses dark text on the soft background", () => {
    expect(channelCover({ color: "rose", background: "soft", image: "" }).light).toBe(true);
  });
  it("falls back to the default look when the image is missing", () => {
    expect(channelCover({ color: "rose", background: "image", image: "" }).holo).toBe(true);
  });
});

describe("channel on the mentor", () => {
  const base = findMentor("kim-sunok")!;
  it("sends mail to the channel email but keeps it off the card when hidden", () => {
    const data = cleanProfile({ ...profileOf(base), channel: { email: "sun@example.com", phone: "010-1111-2222" } });
    const m = withProfile(base, data);
    expect(m.email).toBe("sun@example.com");
    expect(m.publicEmail).toBe(base.email);
    expect(m.phone).toBe(base.phone);
  });
  it("shows them when the mentor turns them on", () => {
    const data = cleanProfile({ ...profileOf(base), channel: { email: "sun@example.com", phone: "010-1111-2222", showEmail: true, showPhone: true } });
    const m = withProfile(base, data);
    expect(m.publicEmail).toBeUndefined();
    expect(m.phone).toBe("010-1111-2222");
  });
  it("keeps the channel when the profile is read back", () => {
    const data = cleanProfile({ ...profileOf(base), channel: { brand: "선옥랩", color: "green" } });
    expect(profileOf(withProfile(base, data)).channel).toMatchObject({ brand: "선옥랩", color: "green" });
  });
});
