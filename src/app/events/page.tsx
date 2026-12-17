import { redirect } from "next/navigation";

/** Keep previously shared URLs pointing at the same public events as the plaza. */
export default function EventsPage() {
  redirect("/onair?tab=event");
}
