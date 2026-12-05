"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { message?: string } | null;
        setErrorMessage(body?.message ?? "Invalid email or password.");
        setSubmitting(false);
        return;
      }

      router.push("/listings");
      router.refresh();
    } catch {
      setErrorMessage("Could not reach the server. Check your connection and retry.");
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="stack-md" aria-label="Operator sign in">
      {errorMessage ? (
        <div role="alert" className="alert alert-error">
          {errorMessage}
        </div>
      ) : null}

      <div className="field">
        <label htmlFor="operator-email" className="field-label">
          Operator email
        </label>
        <input
          id="operator-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="input"
          disabled={submitting}
        />
      </div>

      <div className="field">
        <label htmlFor="operator-password" className="field-label">
          Password
        </label>
        <input
          id="operator-password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="input"
          disabled={submitting}
        />
        <p className="field-hint">Paste and password managers are enabled.</p>
      </div>

      <button type="submit" className="btn btn-primary btn-full" disabled={submitting}>
        {submitting ? "Signing in..." : "Sign in"}
      </button>
    </form>
  );
}
