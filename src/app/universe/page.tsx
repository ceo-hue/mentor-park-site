import { redirect } from "next/navigation";
import { universeOpen } from "@/app/support/journey";

/** The universe map opens over the Support Brain, where the brain sits at its center. */
export default function UniverseMap() {
  redirect(universeOpen);
}
