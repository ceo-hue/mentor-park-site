import type { Metadata } from "next";
import programs from "../../../public/support/programs.json";
import { indexCatalog } from "../support/catalog";
import { orderedNeurons } from "../support/brain";
import Universe from "../support/Universe";

export const metadata: Metadata = {
  title: "온에어 스페이스 | 온에어플래닛",
  alternates: { canonical: "/universe" },
};

// Prerender just the shape of the original map. No program text, search
// index, or request for the live support feed is needed on the client.
export default function UniverseMap() {
  const links = orderedNeurons(indexCatalog(programs)).map(node => node.links);
  return <Universe links={links} />;
}
