import { redirect } from "next/navigation";
import { LoginForm } from "@/components/LoginForm";
import { getServerSessionActor } from "@/lib/identity/service";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const actor = await getServerSessionActor();
  if (actor) {
    redirect("/listings");
  }

  return (
    <main id="main-content" className="login-shell">
      <section className="card login-card" aria-labelledby="login-heading">
        <div className="brand-mark" aria-hidden="true">
          LC
        </div>
        <h1 id="login-heading" className="page-title">
          Sign in to ListingCheck
        </h1>
        <p className="muted-copy">
          Single-operator pre-upload checker for Amazon listing copy. Accounts are provisioned by
          the operator administrator via CLI (no public signup).
        </p>
        <LoginForm />
        <p className="field-hint login-footnote">
          Not connected to Amazon. Stored limits are client-approved snapshots.
        </p>
      </section>
    </main>
  );
}
