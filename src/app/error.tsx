"use client";

import Link from "next/link";

interface ErrorBoundaryProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalError({ error, reset }: ErrorBoundaryProps) {
  return (
    <main id="main-content" className="auth-page">
      <section className="card auth-card" role="alert" aria-labelledby="error-page-heading">
        <h1 id="error-page-heading" className="page-title">
          Something went wrong
        </h1>
        <p className="muted-copy">
          The page could not finish rendering. Your saved listings and check runs were not altered.
          Try loading again or return to your listings.
        </p>
        {error.digest ? (
          <p className="muted-meta">
            Reference code: <code>{error.digest}</code>
          </p>
        ) : null}
        <div className="action-row">
          <button type="button" className="btn btn-primary" onClick={() => reset()}>
            Try again
          </button>
          <Link href="/listings" className="btn btn-secondary">
            Return to listings
          </Link>
        </div>
      </section>
    </main>
  );
}
