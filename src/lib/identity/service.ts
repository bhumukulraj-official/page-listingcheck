import type { PrismaClient } from "@prisma/client";
import { cookies } from "next/headers";
import { z } from "zod";
import { appendAuditEntry } from "../audit/repository";
import { cryptoIdSource, systemClock, type Clock, type IdSource } from "../foundations/clock";
import { getPrisma, SYSTEM_AUDIT_BUSINESS_ID } from "../foundations/db";
import { AppError } from "../foundations/errors";
import { verifyPassword } from "./password";
import {
  hashSessionToken,
  parseCookieHeader,
  sealSessionCookie,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  unsealSessionCookie,
  verifyTokenHash,
} from "./session";
import { ANONYMOUS_ACTOR, type ActorContext, type OperatorActor } from "./types";

export const loginInputSchema = z.object({
  email: z.string().trim().email("Enter a valid email address.").max(254),
  password: z.string().min(1, "Enter your password.").max(128),
});

export interface IdentityDeps {
  db?: PrismaClient;
  clock?: Clock;
  idSource?: IdSource;
  requestId?: string;
}

export interface LoginResult {
  actor: OperatorActor;
  sealedCookie: string;
  expiresAt: Date;
}

export async function loginOperator(
  rawInput: unknown,
  options: IdentityDeps & { previousSealedCookie?: string | null },
): Promise<LoginResult> {
  const db = options.db ?? getPrisma();
  const clock = options.clock ?? systemClock;
  const idSource = options.idSource ?? cryptoIdSource;

  const parsed = loginInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AppError("VALIDATION_ERROR", "Invalid email or password.", {
      statusCode: 400,
    });
  }

  const normalizedEmail = parsed.data.email.toLowerCase();
  const operator = await db.operator.findUnique({
    where: { email: normalizedEmail },
    select: {
      id: true,
      businessId: true,
      displayName: true,
      passwordHash: true,
      isActive: true,
    },
  });

  const passwordMatches = await verifyPassword(
    operator?.isActive ? operator.passwordHash : null,
    parsed.data.password,
  );

  if (!operator || !operator.isActive || !passwordMatches) {
    await appendAuditEntry(
      db,
      {
        businessId: operator ? operator.businessId : SYSTEM_AUDIT_BUSINESS_ID,
        actorType: "anonymous",
        actorId: operator ? operator.id : "anonymous",
        action: "auth.login",
        resource: "auth:session",
        outcome: "denied",
        requestId: options.requestId,
        metadata: { reason: "invalid_credentials" },
      },
      { clock, idSource },
    );
    // Generic message prevents account enumeration (02-STANDARDS.md §S1 V6).
    throw new AppError("UNAUTHORIZED", "Invalid email or password.");
  }

  const now = clock.now();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000);
  const newSessionId = idSource.nextId("ses");
  const rawToken = idSource.nextToken(32);
  const csrfToken = idSource.nextToken(32);
  const tokenHash = hashSessionToken(rawToken);

  // Rotate any prior session cookie server-side on login (ASVS V7).
  let previousSessionId: string | null = null;
  if (options.previousSealedCookie) {
    const previousPayload = await unsealSessionCookie(options.previousSealedCookie);
    previousSessionId = previousPayload?.sessionId ?? null;
  }

  await db.$transaction(async (tx) => {
    if (previousSessionId) {
      await tx.operatorSession.updateMany({
        where: { id: previousSessionId, revokedAt: null },
        data: { revokedAt: now },
      });
    }

    await tx.operatorSession.create({
      data: {
        id: newSessionId,
        businessId: operator.businessId,
        operatorId: operator.id,
        tokenHash,
        csrfToken,
        expiresAt,
      },
    });

    await appendAuditEntry(
      tx,
      {
        businessId: operator.businessId,
        actorType: "operator",
        actorId: operator.id,
        action: "auth.login",
        resource: `session:${newSessionId}`,
        outcome: "success",
        requestId: options.requestId,
      },
      { clock, idSource },
    );
  });

  const sealedCookie = await sealSessionCookie({ sessionId: newSessionId, rawToken });

  return {
    actor: {
      kind: "operator",
      operatorId: operator.id,
      businessId: operator.businessId,
      displayName: operator.displayName,
      sessionId: newSessionId,
      csrfToken,
    },
    sealedCookie,
    expiresAt,
  };
}

export async function authenticateSealedCookie(
  sealedCookie: string | null,
  deps?: IdentityDeps,
): Promise<ActorContext> {
  if (!sealedCookie) {
    return ANONYMOUS_ACTOR;
  }
  const payload = await unsealSessionCookie(sealedCookie);
  if (!payload) {
    return ANONYMOUS_ACTOR;
  }

  const db = deps?.db ?? getPrisma();
  const clock = deps?.clock ?? systemClock;
  const now = clock.now();

  const session = await db.operatorSession.findUnique({
    where: { id: payload.sessionId },
    select: {
      id: true,
      businessId: true,
      operatorId: true,
      tokenHash: true,
      csrfToken: true,
      expiresAt: true,
      revokedAt: true,
      operator: {
        select: {
          displayName: true,
          isActive: true,
        },
      },
    },
  });

  if (
    !session ||
    session.revokedAt !== null ||
    session.expiresAt.getTime() <= now.getTime() ||
    !session.operator.isActive
  ) {
    return ANONYMOUS_ACTOR;
  }

  if (!verifyTokenHash(payload.rawToken, session.tokenHash)) {
    return ANONYMOUS_ACTOR;
  }

  return {
    kind: "operator",
    operatorId: session.operatorId,
    businessId: session.businessId,
    displayName: session.operator.displayName,
    sessionId: session.id,
    csrfToken: session.csrfToken,
  };
}

export async function authenticateRequest(
  request: Request,
  deps?: IdentityDeps,
): Promise<ActorContext> {
  const sealed = parseCookieHeader(request.headers.get("cookie"), SESSION_COOKIE_NAME);
  return authenticateSealedCookie(sealed, deps);
}

export async function getServerSessionActor(deps?: IdentityDeps): Promise<OperatorActor | null> {
  const cookieStore = await cookies();
  const sealed = cookieStore.get(SESSION_COOKIE_NAME)?.value ?? null;
  const actor = await authenticateSealedCookie(sealed, deps);
  return actor.kind === "operator" ? actor : null;
}

export async function logoutOperator(actor: OperatorActor, deps?: IdentityDeps): Promise<void> {
  const db = deps?.db ?? getPrisma();
  const clock = deps?.clock ?? systemClock;
  const idSource = deps?.idSource ?? cryptoIdSource;
  const now = clock.now();

  await db.$transaction(async (tx) => {
    await tx.operatorSession.updateMany({
      where: {
        id: actor.sessionId,
        businessId: actor.businessId,
        revokedAt: null,
      },
      data: { revokedAt: now },
    });

    await appendAuditEntry(
      tx,
      {
        businessId: actor.businessId,
        actorType: "operator",
        actorId: actor.operatorId,
        action: "auth.logout",
        resource: `session:${actor.sessionId}`,
        outcome: "success",
        requestId: deps?.requestId,
      },
      { clock, idSource },
    );
  });
}
