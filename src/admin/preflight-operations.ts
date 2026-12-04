/** Source-bound preflight operation identities. This list grants no eligibility. */
import operations from "./preflight-operations.json";

export type PreflightRouteClass = "MANAGEMENT" | "CLIENT_API" | "PUBLIC";
type Source = { readonly file: string; readonly sha256: string; readonly gitBlobSha: string };
type Entry = { readonly operationId: string; readonly pathTemplate: string; readonly routeClass: string; readonly source: Source };
const entries = new Map<string, Entry>();
for (const entry of operations) {
  if (entries.has(entry.operationId) || entry.operationId !== `OPTIONS ${entry.pathTemplate}`
    || !["MANAGEMENT", "CLIENT_API", "PUBLIC"].includes(entry.routeClass)) throw new Error("Invalid preflight operation identity");
  entries.set(entry.operationId, entry);
}
if (entries.size !== 142) throw new Error("Invalid preflight operation count");

export function preflightOperation(operationId: string): Entry | undefined {
  return entries.get(operationId);
}

export function matchesPreflightOperation(value: { readonly operationId: string; readonly method: string; readonly pathTemplate: string; readonly source: Source }): boolean {
  const entry = preflightOperation(value.operationId);
  return entry !== undefined && value.method === "OPTIONS" && value.pathTemplate === entry.pathTemplate
    && value.source.file === entry.source.file && value.source.sha256 === entry.source.sha256
    && value.source.gitBlobSha === entry.source.gitBlobSha;
}

/** Match the exact source and the class-specific, uncredentialed preflight policy. */
export function isQualifiedCohortPreflight(value: import("./registry.ts").OperationDescriptor): boolean {
  const entry = preflightOperation(value.operationId);
  if (!entry || !matchesPreflightOperation(value)) return false;
  const policy = value.auth.sourcePolicy;
  if (policy.status !== "qualified" || policy.source !== "omniroute-v3.8.54" || policy.alternatives.length !== 1) return false;
  if (entry.routeClass === "MANAGEMENT") return value.auth.domain === "management" && policy.routeClass === "management"
    && !policy.localOnly && policy.handlerGuard === "none" && policy.bootstrap === "none" && policy.alternatives[0]?.kind === "preflight-anonymous";
  if (entry.routeClass === "CLIENT_API") return value.auth.domain === "runtime" && policy.routeClass === "client-api"
    && !policy.localOnly && policy.alternatives[0]?.kind === "preflight-anonymous";
  return value.auth.domain === "public" && policy.routeClass === "public"
    && policy.optionalSessionCookie === undefined && policy.alternatives[0]?.kind === "anonymous";
}
