import type { PrismaClient } from "@prisma/client";
import { appendAuditEntry } from "../audit/repository";
import { type Clock, type IdSource } from "../foundations/clock";
import { SYSTEM_AUDIT_BUSINESS_ID } from "../foundations/db";
import { AppError } from "../foundations/errors";
import {
  type ActorContext,
  type OperatorActor,
  type OperatorCapability,
  type WorkerActor,
  type WorkerCapability,
} from "./types";

interface AuditDeps {
  db: PrismaClient;
  action: string;
  resource: string;
  requestId?: string;
  clock?: Clock;
  idSource?: IdSource;
}

export async function recordDenialAudit(
  actor: ActorContext,
  deps: AuditDeps,
  reason: string,
): Promise<void> {
  const actorType =
    actor.kind === "operator" ? "operator" : actor.kind === "worker" ? "worker" : "anonymous";
  const actorId =
    actor.kind === "operator"
      ? actor.operatorId
      : actor.kind === "worker"
        ? actor.workerId
        : "anonymous";
  const businessId =
    actor.kind === "operator" || actor.kind === "worker"
      ? actor.businessId
      : SYSTEM_AUDIT_BUSINESS_ID;

  await appendAuditEntry(
    deps.db,
    {
      businessId,
      actorType,
      actorId,
      action: deps.action,
      resource: deps.resource,
      outcome: "denied",
      requestId: deps.requestId,
      metadata: { reason },
    },
    { clock: deps.clock, idSource: deps.idSource },
  );
}

export async function requireOperator(
  actor: ActorContext,
  deps: AuditDeps,
): Promise<OperatorActor> {
  if (actor.kind === "anonymous") {
    await recordDenialAudit(actor, deps, "unauthenticated");
    throw new AppError("UNAUTHORIZED", "Authentication required.");
  }
  if (actor.kind === "worker") {
    await recordDenialAudit(actor, deps, "worker_forbidden");
    throw new AppError("FORBIDDEN", "This action requires an authenticated operator.");
  }
  return actor;
}

export async function requireOperatorOrWorker(
  actor: ActorContext,
  capability: WorkerCapability,
  deps: AuditDeps,
): Promise<OperatorActor | WorkerActor> {
  if (actor.kind === "anonymous") {
    await recordDenialAudit(actor, deps, "unauthenticated");
    throw new AppError("UNAUTHORIZED", "Authentication required.");
  }
  if (actor.kind === "worker" && !actor.capabilities.includes(capability)) {
    await recordDenialAudit(actor, deps, "missing_capability");
    throw new AppError("FORBIDDEN", "Actor lacks required capability.");
  }
  return actor;
}

export async function requireCapability(
  actor: ActorContext,
  capability: OperatorCapability,
  deps: AuditDeps,
): Promise<OperatorActor | WorkerActor> {
  if (capability === "read" || capability === "count" || capability === "match") {
    return requireOperatorOrWorker(actor, capability, deps);
  }
  return requireOperator(actor, deps);
}

export async function denyCrossBusinessOrMissing(
  actor: OperatorActor | WorkerActor,
  deps: AuditDeps,
): Promise<never> {
  // DG-03: Return 404 for foreign single-resource IDs so existence is never revealed.
  await recordDenialAudit(actor, deps, "not_found_or_cross_business");
  throw new AppError("NOT_FOUND", "Requested resource is not available.");
}
