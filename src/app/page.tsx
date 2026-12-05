import { redirect } from "next/navigation";
import { getServerSessionActor } from "@/lib/identity/service";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const actor = await getServerSessionActor();
  if (!actor) {
    redirect("/login");
  }
  redirect("/listings");
}
