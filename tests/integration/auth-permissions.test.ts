import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as logoutPost } from "@/app/api/auth/logout/route";
import { GET as sessionGet } from "@/app/api/auth/session/route";
import { GET as auditGet } from "@/app/api/audit/route";
import { loginRateLimiter } from "@/lib/foundations/rate-limit";
import { resetAppEnvCache } from "@/lib/foundations/env";
import { requireOperator } from "@/lib/identity/authorize";
import {
  getSessionCookieOptions,
  parseCookieHeader,
  SESSION_COOKIE_NAME,
} from "@/lib/identity/session";
import { authenticateSealedCookie } from "@/lib/identity/service";
import { createStaticClock } from "@/lib/foundations/clock";
import { SYNTHETIC_SEED_IDS } from "../../prisma/seed";
import { assertOperationDenied } from "../setup/denial-helper";
import { createTestPrisma, resetAndSeedTestDb, TEST_DATABASE_URL } from "../setup/test-db";

function extractCookiePair(response: Response): string {
  const setCookie = response.headers.get("set-cookie");
  if (!setCookie) throw new Error("Missing set-cookie header");
  return setCookie.split(";")[0] ?? "";
}

describe("Stage 15 auth, sessions, CSRF, rate limit and permissions", () => {
  let prisma: PrismaClient;

  beforeAll(() => {
    prisma = createTestPrisma();
    resetAppEnvCache();
  });

  beforeEach(async () => {
    loginRateLimiter.reset();
    await resetAndSeedTestDb(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("LC-X-SEC: anonymous caller receives 401 on /api/auth/session and /api/audit with denied audit entries", async () => {
    const resSession = await sessionGet(new Request("http://127.0.0.1:3000/api/auth/session"));
    expect(resSession.status).toBe(401);

    const resAudit = await auditGet(new Request("http://127.0.0.1:3000/api/audit"));
    expect(resAudit.status).toBe(401);

    const deniedCount = await prisma.auditEntry.count({
      where: { actorType: "anonymous", outcome: "denied" },
    });
    expect(deniedCount).toBeGreaterThanOrEqual(2);
  });

  it("LC-X-SEC: login returns generic error without account enumeration and sets secure cookie flags", async () => {
    const unknownRes = await loginPost(
      new Request("http://127.0.0.1:3000/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "10.0.0.1" },
        body: JSON.stringify({
          email: "does-not-exist@synth.example.invalid",
          password: "WrongPassword123!",
        }),
      }),
    );
    const wrongPwRes = await loginPost(
      new Request("http://127.0.0.1:3000/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "10.0.0.2" },
        body: JSON.stringify({
          email: SYNTHETIC_SEED_IDS.operatorAEmail,
          password: "WrongPassword123!",
        }),
      }),
    );

    expect(unknownRes.status).toBe(401);
    expect(wrongPwRes.status).toBe(401);
    const unknownBody = (await unknownRes.json()) as { message: string };
    const wrongPwBody = (await wrongPwRes.json()) as { message: string };
    expect(unknownBody.message).toBe("Invalid email or password.");
    expect(wrongPwBody.message).toBe(unknownBody.message);

    const prodOpts = getSessionCookieOptions({ appEnv: "production", isHttps: true });
    expect(prodOpts.httpOnly).toBe(true);
    expect(prodOpts.secure).toBe(true);
    expect(prodOpts.sameSite).toBe("lax");
  });

  it("LC-X-SEC: rotates session ID at login, requires CSRF on logout, and revokes old session server-side", async () => {
    const firstLogin = await loginPost(
      new Request("http://127.0.0.1:3000/api/auth/login", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-proto": "https",
          "x-forwarded-for": "10.0.0.3",
        },
        body: JSON.stringify({
          email: SYNTHETIC_SEED_IDS.operatorAEmail,
          password: SYNTHETIC_SEED_IDS.operatorAPassword,
        }),
      }),
    );
    expect(firstLogin.status).toBe(200);
    const firstSetCookie = firstLogin.headers.get("set-cookie") ?? "";
    expect(firstSetCookie).toContain("HttpOnly");
    expect(firstSetCookie).toContain("Secure");
    expect(firstSetCookie).toContain("SameSite=Lax");
    const firstCookie = extractCookiePair(firstLogin);

    // Re-login with prior cookie rotates session and revokes the first session row.
    const secondLogin = await loginPost(
      new Request("http://127.0.0.1:3000/api/auth/login", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: firstCookie,
          "x-forwarded-for": "10.0.0.3",
        },
        body: JSON.stringify({
          email: SYNTHETIC_SEED_IDS.operatorAEmail,
          password: SYNTHETIC_SEED_IDS.operatorAPassword,
        }),
      }),
    );
    expect(secondLogin.status).toBe(200);
    const secondBody = (await secondLogin.json()) as { csrfToken: string };
    const secondCookie = extractCookiePair(secondLogin);
    expect(secondCookie).not.toBe(firstCookie);

    const oldCheck = await sessionGet(
      new Request("http://127.0.0.1:3000/api/auth/session", { headers: { cookie: firstCookie } }),
    );
    expect(oldCheck.status).toBe(401);

    // Expired session rejected via clock injection.
    const sealedSecond = parseCookieHeader(secondCookie, SESSION_COOKIE_NAME);
    const futureActor = await authenticateSealedCookie(sealedSecond, {
      db: prisma,
      clock: createStaticClock("2030-01-01T00:00:00.000Z"),
    });
    expect(futureActor.kind).toBe("anonymous");

    // Logout without CSRF token fails with 403.
    const noCsrfLogout = await logoutPost(
      new Request("http://127.0.0.1:3000/api/auth/logout", {
        method: "POST",
        headers: { cookie: secondCookie },
      }),
    );
    expect(noCsrfLogout.status).toBe(403);

    // Logout with valid CSRF token revokes server-side session.
    const okLogout = await logoutPost(
      new Request("http://127.0.0.1:3000/api/auth/logout", {
        method: "POST",
        headers: { cookie: secondCookie, "x-csrf-token": secondBody.csrfToken },
      }),
    );
    expect(okLogout.status).toBe(200);

    const postLogout = await sessionGet(
      new Request("http://127.0.0.1:3000/api/auth/session", { headers: { cookie: secondCookie } }),
    );
    expect(postLogout.status).toBe(401);
  });

  it("LC-X-SEC: login rate limiter returns 429 after 5 attempts in the window", async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const res = await loginPost(
        new Request("http://127.0.0.1:3000/api/auth/login", {
          method: "POST",
          headers: { "content-type": "application/json", "x-forwarded-for": "10.0.9.9" },
          body: JSON.stringify({
            email: SYNTHETIC_SEED_IDS.operatorAEmail,
            password: "WrongPassword123!",
          }),
        }),
      );
      expect(res.status).toBe(401);
    }

    const throttled = await loginPost(
      new Request("http://127.0.0.1:3000/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "10.0.9.9" },
        body: JSON.stringify({
          email: SYNTHETIC_SEED_IDS.operatorAEmail,
          password: SYNTHETIC_SEED_IDS.operatorAPassword,
        }),
      }),
    );
    expect(throttled.status).toBe(429);
    expect(throttled.headers.get("retry-after")).toBeTruthy();
  });

  it("LC-X-SEC: shared denial helper rejects anonymous and worker actors with audit entries", async () => {
    await assertOperationDenied({
      db: prisma,
      label: "limit.approve",
      expectAction: "limit.approve",
      checkCrossBusiness: false,
      runAs: (actor) =>
        requireOperator(actor, {
          db: prisma,
          action: "limit.approve",
          resource: `limit_set:${SYNTHETIC_SEED_IDS.limitSetA}`,
        }),
    });
  });

  it("LC-X-SEC: create-operator CLI rejects --password in argv and accepts stdin provisioning", async () => {
    const argvAttempt = spawnSync(
      "npx",
      [
        "tsx",
        "scripts/create-operator.ts",
        "create",
        "--email",
        "cli-bad@synth.example.invalid",
        "--password",
        "ShouldBeRejected123!",
      ],
      {
        encoding: "utf8",
        env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
      },
    );
    expect(argvAttempt.status).toBe(1);
    expect(argvAttempt.stderr).toContain("forbidden");

    const okAttempt = spawnSync(
      "npx",
      [
        "tsx",
        "scripts/create-operator.ts",
        "create",
        "--email",
        "cli-ok@synth.example.invalid",
        "--name",
        "CLI Operator",
        "--business",
        "CLI Agency",
      ],
      {
        encoding: "utf8",
        input: "ValidCliSynthPass!2026\n",
        env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
      },
    );
    expect(okAttempt.status).toBe(0);
    const created = await prisma.operator.findUnique({
      where: { email: "cli-ok@synth.example.invalid" },
    });
    expect(created).not.toBeNull();
    expect(created?.passwordHash.startsWith("$argon2id$")).toBe(true);
  });
});
