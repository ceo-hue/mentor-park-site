// Plain shapes the server hands to the 3D worlds. Only public fields: no
// email, phone or anything a visitor could not already read on the site.

export type MentorNode = {
  slug: string;
  name: string;
  title: string;
  photo: string;
  summary: string;
  tags: string[];
  /** public events this mentor spoke at or mentored */
  events: { slug: string; name: string }[];
};

export type EventStar = {
  key: string;
  name: string;
  /** one line under the name */
  line: string;
  /** YYYY-MM-DD for site events, YYYY for outside records, "" when undated */
  date: string;
  until?: string;
  kind: "site" | "record";
  /** "upcoming" until the last day has passed */
  when: "upcoming" | "past";
  lecture: boolean;
  href: string;
  external: boolean;
  linkLabel: string;
  poster?: string;
  place?: string;
  mentors: string[];
};
