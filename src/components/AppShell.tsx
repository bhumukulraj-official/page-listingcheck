"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

interface AppShellProps {
  displayName: string;
  csrfToken: string;
  children: ReactNode;
}

const NAV_LINKS = [
  { href: "/listings", label: "Listings" },
  { href: "/listings/new", label: "New check" },
  { href: "/limits", label: "Limit sets" },
  { href: "/audit", label: "Audit log" },
] as const;

export function AppShell({ displayName, csrfToken, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  async function handleLogout() {
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "x-csrf-token": csrfToken },
      });
    } finally {
      router.push("/login");
      router.refresh();
    }
  }

  return (
    <div className="app-frame">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <header className="app-header">
        <div className="container header-inner">
          <div className="header-brand">
            <Link href="/listings" className="brand-link">
              <span className="brand-mark" aria-hidden="true">
                LC
              </span>
              <span className="brand-text">
                <strong>ListingCheck</strong>
                <span className="brand-tag">Pre-upload checker</span>
              </span>
            </Link>
          </div>

          <nav aria-label="Primary navigation" className="header-nav">
            {NAV_LINKS.map((link) => {
              const isActive =
                link.href === "/listings"
                  ? pathname === "/listings" ||
                    (pathname.startsWith("/listings/") && pathname !== "/listings/new")
                  : pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={isActive ? "nav-link nav-link-active" : "nav-link"}
                  aria-current={isActive ? "page" : undefined}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          <div className="header-actions">
            <span className="operator-chip" title="Signed-in operator">
              {displayName}
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleLogout}
              disabled={signingOut}
            >
              {signingOut ? "Signing out..." : "Sign out"}
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" className="container app-main" tabIndex={-1}>
        {children}
      </main>

      <footer className="app-footer">
        <div className="container footer-inner">
          <p>
            Not connected to Amazon. Stored limits are client-approved snapshots and do not imply
            Amazon approval, compliance, or ranking outcomes.
          </p>
        </div>
      </footer>
    </div>
  );
}
