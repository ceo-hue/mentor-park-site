import { worlds } from "@/app/support/worlds";

/** the three SCENE 02 questions (customer, investor, product) and the model each lands in */
export const tracks = [
  { model: "pmf", tone: worlds.pmf.tone },
  { model: "prism", tone: "#ff9b85" },
  { model: "code", tone: "#73caff" },
] as const;
export const trackTones = tracks.map(({ tone }) => tone);
