/**
 * 멘토 채널: 멘토마다 자기 페이지(/mentoring/mentors/<멘토>)를 채널처럼 꾸미고 연락처를 정한다.
 * - 채널 이름·한 줄 소개·대표 색·배경(색 배경 또는 올린 그림)
 * - 이메일: 새 신청 알림과 참가자 메일의 회신 주소가 이리로 간다 (공개 여부는 따로)
 * - 휴대폰: 관리 화면에서만 보이고, '보이기'를 켜면 채널·명함·참가자 메일에도 보인다
 * 프로필과 같은 저장 줄(mentor_profiles.data.channel)에 두며 공개 코드에는 적지 않는다.
 * 이 파일은 화면(브라우저)에서도 쓰므로 서버 전용 모듈을 불러오지 않는다.
 */

export const CHANNEL_COLORS = {
  planet: { label: "플래닛 블루", hex: "#215a98" },
  violet: { label: "바이올렛", hex: "#5b3fc4" },
  teal: { label: "틸", hex: "#0b6f72" },
  green: { label: "그린", hex: "#25693f" },
  amber: { label: "앰버", hex: "#8a5a0f" },
  coral: { label: "코랄", hex: "#b4472b" },
  rose: { label: "로즈", hex: "#a8325e" },
  slate: { label: "슬레이트", hex: "#2f3b4f" },
} as const;
export type ChannelColor = keyof typeof CHANNEL_COLORS;

export const CHANNEL_BACKGROUNDS = {
  holo: { label: "기본 (온에어플래닛)" },
  gradient: { label: "대표 색 그라데이션" },
  deep: { label: "짙은 밤하늘" },
  soft: { label: "밝은 파스텔" },
  image: { label: "올린 그림" },
} as const;
export type ChannelBackground = keyof typeof CHANNEL_BACKGROUNDS;

export type MentorChannel = {
  /** 채널 이름 (비우면 'PROFILE') */
  brand: string;
  tagline: string;
  color: ChannelColor;
  background: ChannelBackground;
  /** 올린 배경 그림 주소 (/mentoring/mentors/<멘토>/channel-bg?v=...) */
  image: string;
  email: string;
  phone: string;
  showEmail: boolean;
  showPhone: boolean;
};

export const CHANNEL_LIMITS = { brand: 40, tagline: 80, email: 120, phone: 20 } as const;

export const emptyChannel = (): MentorChannel => ({ brand: "", tagline: "", color: "planet", background: "holo", image: "", email: "", phone: "", showEmail: false, showPhone: false });

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
export const EMAIL_PATTERN = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']{2,}$/;
/** 휴대폰·전화: 숫자와 + - 공백 ( ) 만, 숫자는 8~15자리 */
export const validPhone = (v: string) => /^[\d+\-\s()]+$/.test(v) && (v.match(/\d/g)?.length ?? 0) >= 8 && (v.match(/\d/g)?.length ?? 0) <= 15;
/** 010-1234-5678 처럼 보기 좋게 (휴대폰 11자리 · 10자리만, 그 밖에는 적은 대로) */
export function prettyPhone(v: string) {
  const d = v.replace(/\D/g, "");
  if (/^01\d{9}$/.test(d)) return `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
  if (/^01\d{8}$/.test(d)) return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
  return v.trim();
}

/** 화면에서 보낸 채널 값을 검사한다. 틀린 이메일·전화는 null + 오류 문구 */
export function cleanChannel(raw: unknown, slug?: string): { channel: MentorChannel; error?: string } {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const color = typeof r.color === "string" && r.color in CHANNEL_COLORS ? (r.color as ChannelColor) : "planet";
  const image = str(r.image, 300);
  // 이 사이트에 올린 그 멘토의 배경 그림 주소만 받는다
  const m = image.match(/^\/mentoring\/mentors\/([a-z0-9-]+)\/channel-bg(\?v=[a-z0-9]+)?$/);
  const ownImage = m && (!slug || m[1] === slug) ? image : "";
  let background = typeof r.background === "string" && r.background in CHANNEL_BACKGROUNDS ? (r.background as ChannelBackground) : "holo";
  if (background === "image" && !ownImage) background = "holo";
  const email = str(r.email, CHANNEL_LIMITS.email).toLowerCase();
  const phone = str(r.phone, CHANNEL_LIMITS.phone);
  const channel: MentorChannel = {
    brand: str(r.brand, CHANNEL_LIMITS.brand),
    tagline: str(r.tagline, CHANNEL_LIMITS.tagline),
    color,
    background,
    image: ownImage,
    email,
    phone: phone ? prettyPhone(phone) : "",
    showEmail: r.showEmail === true && Boolean(email),
    showPhone: r.showPhone === true && Boolean(phone),
  };
  if (email && !EMAIL_PATTERN.test(email)) return { channel, error: "이메일 주소를 다시 확인해 주세요." };
  if (phone && !validPhone(phone)) return { channel, error: "휴대폰 번호를 다시 확인해 주세요. (예: 010-1234-5678)" };
  return { channel };
}

/** 저장된 값(옛 모양일 수도 있다)을 화면에서 쓸 모양으로. 검사에서 걸리는 값은 비운다 */
export function readChannel(raw: unknown, slug?: string): MentorChannel | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const { channel, error } = cleanChannel(raw, slug);
  if (!error) return channel;
  return { ...channel, email: EMAIL_PATTERN.test(channel.email) ? channel.email : "", phone: validPhone(channel.phone) ? channel.phone : "" };
}

/** 채널 머리 그림(커버)의 배경과 글자색 */
export function channelCover(c: Pick<MentorChannel, "color" | "background" | "image"> | undefined): { style?: Record<string, string>; light: boolean; holo: boolean } {
  if (!c || c.background === "holo") return { holo: true, light: false };
  const hex = CHANNEL_COLORS[c.color]?.hex ?? CHANNEL_COLORS.planet.hex;
  switch (c.background) {
    case "gradient":
      return { holo: false, light: false, style: { backgroundImage: `linear-gradient(120deg, ${hex} 0%, color-mix(in oklab, ${hex} 55%, white) 100%)` } };
    case "deep":
      return { holo: false, light: false, style: { backgroundImage: `radial-gradient(120% 140% at 85% 0%, color-mix(in oklab, ${hex} 70%, transparent) 0%, transparent 60%), linear-gradient(135deg, #0d1530 0%, color-mix(in oklab, ${hex} 35%, #0d1530) 100%)` } };
    case "soft":
      return { holo: false, light: true, style: { backgroundImage: `linear-gradient(120deg, color-mix(in oklab, ${hex} 14%, white) 0%, color-mix(in oklab, ${hex} 30%, white) 100%)`, color: hex } };
    case "image":
      return c.image
        ? { holo: false, light: false, style: { backgroundImage: `linear-gradient(180deg, rgba(10,16,34,0.05) 0%, rgba(10,16,34,0.55) 100%), url("${c.image}")`, backgroundSize: "cover", backgroundPosition: "center" } }
        : { holo: true, light: false };
  }
  return { holo: true, light: false };
}

export const channelHex = (c: Pick<MentorChannel, "color"> | undefined) => CHANNEL_COLORS[c?.color ?? "planet"]?.hex ?? CHANNEL_COLORS.planet.hex;

/** 채널 이름 글꼴: 영문은 굵은 제목 글꼴(Anton), 한글이 섞이면 한글 굵은 글꼴 (Anton에는 한글이 없다) */
export const brandFont = (brand: string) => (/[\u3131-\uD79D]/.test(brand) ? "font-sans font-black tracking-tight" : "font-display");
