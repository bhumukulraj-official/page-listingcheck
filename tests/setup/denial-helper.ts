/**
 * Shared authorization denial-test helper (Stage 15, reused in F1–F4 and Stage 53).
 *
 * For any protected domain operation, runs it as:
 *   1. anonymous actor -> expects AppError(UNAUTHORIZED, 401) + denied AuditEntry
 *   2. worker/service actor -> expects AppError(FORBIDDEN, 403) + denied AuditEntry (unless allowWorker)
 *   3. operator B against operator A's business resource -> expects AppError(NOT_FOUND, 404) + denied AuditEntry (when crossBusinessCheck is true)
 */
import type { PrismaClient } from "@prisma/client";
import { expect } from "vitest";
import { AppError } from "@/lib/foundations/errors";
import {
  ANONYMOUS_ACTOR,
  createWorkerActor,
  type ActorContext,
  type OperatorActor,
} from "@/lib/identity/types";
import { SYNTHETIC_SEED_IDS } from "../../prisma/seed";

export function makeSeedOperatorA(): OperatorActor {
  return {
    kind: "operator",
    operatorId: SYNTHETIC_SEED_IDS.operatorA,
    businessId: SYNTHETIC_SEED_IDS.businessA,
    displayName: "Synthetic Operator Alpha",
    sessionId: "ses_test_alpha",
    csrfToken: "csrf_test_alpha_token_0123456789abcdef",
  };
}

export function makeSeedOperatorB(): OperatorActor {
  return {
    kind: "operator",
    operatorId: SYNTHETIC_SEED_IDS.operatorB,
    businessId: SYNTHETIC_SEED_IDS.businessB,
    displayName: "Synthetic Operator Bravo",
    sessionId: "ses_test_bravo",
    csrfToken: "csrf_test_bravo_token_0123456789abcdef",
  };
}

export async function assertOperationDenied(options: {
  db: PrismaClient;
  label: string;
  runAs: (actor: ActorContext) => Promise<unknown>;
  expectAction?: string;
  checkWorker?: boolean;
  checkCrossBusiness?: boolean;
}): Promise<void> {
  const { db, label, runAs, expectAction, checkWorker = true, checkCrossBusiness = true } = options;

  // 1. Anonymous denied with 401
  const anonBefore = await db.auditEntry.count({
    where: { actorType: "anonymous", outcome: "denied" },
  });
  let anonError: unknown;
  try {
    await runAs(ANONYMOUS_ACTOR);
  } catch (error) {
    anonError = error;
  }
  expect(anonError, `${label}: anonymous must be denied`).toBeInstanceOf(AppError);
  expect((anonError as AppError).statusCode, `${label}: anonymous status`).toBe(401);
  const anonAfter = await db.auditEntry.count({
    where: {
      actorType: "anonymous",
      outcome: "denied",
      ...(expectAction ? { action: expectAction } : {}),
    },
  });
  expect(anonAfter, `${label}: anonymous denial audit entry`).toBeGreaterThan(
    expectAction ? 0 : anonBefore,
  );

  // 2. Worker/service denied with 403
  if (checkWorker) {
    const worker = createWorkerActor(SYNTHETIC_SEED_IDS.businessA);
    const workerBefore = await db.auditEntry.count({
      where: {
        businessId: SYNTHETIC_SEED_IDS.businessA,
        actorType: "worker",
        outcome: "denied",
      },
    });
    let workerError: unknown;
    try {
      await runAs(worker);
    } catch (error) {
      workerError = error;
    }
    expect(workerError, `${label}: worker must be denied`).toBeInstanceOf(AppError);
    expect((workerError as AppError).statusCode, `${label}: worker status`).toBe(403);
    const workerAfter = await db.auditEntry.count({
      where: {
        businessId: SYNTHETIC_SEED_IDS.businessA,
        actorType: "worker",
        outcome: "denied",
        ...(expectAction ? { action: expectAction } : {}),
      },
    });
    expect(workerAfter, `${label}: worker denial audit entry`).toBeGreaterThan(
      expectAction ? 0 : workerBefore,
    );
  }

  // 3. Operator B against Operator A's resource denied with 404 (no existence leak)
  if (checkCrossBusiness) {
    const operatorB = makeSeedOperatorB();
    const crossBefore = await db.auditEntry.count({
      where: {
        businessId: SYNTHETIC_SEED_IDS.businessB,
        actorType: "operator",
        outcome: "denied",
      },
    });
    let crossError: unknown;
    try {
      await runAs(operatorB);
    } catch (error) {
      crossError = error;
    }
    expect(crossError, `${label}: operator B must be denied`).toBeInstanceOf(AppError);
    expect((crossError as AppError).statusCode, `${label}: operator B status`).toBe(404);
    const crossAfter = await db.auditEntry.count({
      where: {
        businessId: SYNTHETIC_SEED_IDS.businessB,
        actorType: "operator",
        outcome: "denied",
        ...(expectAction ? { action: expectAction } : {}),
      },
    });
    expect(crossAfter, `${label}: operator B denial audit entry`).toBeGreaterThan(
      expectAction ? 0 : crossBefore,
    );
  }
}
