import Link from "next/link";

export default function NotFoundPage() {
  return (
    <main id="main-content" className="auth-page">
      <section className="card auth-card" aria-labelledby="not-found-heading">
        <h1 id="not-found-heading" className="page-title">
          Page not found
        </h1>
        <p className="muted-copy">
          The page you requested does not exist or is not accessible in this workspace.
        </p>
        <div className="action-row">
          <Link href="/listings" className="btn btn-primary">
            Go to listings
          </Link>
          <Link href="/login" className="btn btn-secondary">
            Sign in
          </Link>
        </div>
      </section>
    </main>
  );
}
