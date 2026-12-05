export type WorkerCapability = "read" | "count" | "match";

export type OperatorCapability =
  | WorkerCapability
  | "listing:write"
  | "keyword:write"
  | "limit:write"
  | "limit:approve"
  | "check:run"
  | "check:review"
  | "export:create"
  | "export:download"
  | "audit:read";

export const WORKER_CAPABILITIES: readonly WorkerCapability[] = ["read", "count", "match"] as const;

export interface OperatorActor {
  readonly kind: "operator";
  readonly operatorId: string;
  readonly businessId: string;
  readonly displayName: string;
  readonly sessionId: string;
  readonly csrfToken: string;
}

export interface WorkerActor {
  readonly kind: "worker";
  readonly workerId: string;
  readonly businessId: string;
  readonly capabilities: readonly WorkerCapability[];
}

export interface AnonymousActor {
  readonly kind: "anonymous";
}

export type ActorContext = OperatorActor | WorkerActor | AnonymousActor;

export function createWorkerActor(businessId: string, workerId = "wrk_sync_domain"): WorkerActor {
  return {
    kind: "worker",
    workerId,
    businessId,
    capabilities: WORKER_CAPABILITIES,
  };
}

export const ANONYMOUS_ACTOR: AnonymousActor = { kind: "anonymous" };
