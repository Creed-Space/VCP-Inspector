/** Strict, dependency-free inspection boundary for Agent Runtime Profile artifacts. */

export const AGENT_RUNTIME_VERSION = "0.1.0" as const;

export const AGENT_RUNTIME_KINDS = Object.freeze([
  "agent_result",
  "situation_view",
  "evidence_claim",
  "evidence_graph",
  "normative_context",
  "capability_descriptor",
  "affordance",
  "proof_plan",
  "run_spec",
  "plan_step",
  "action_intent",
  "decision_receipt",
  "authority_grant_ref",
  "execution_attempt",
  "execution_receipt",
  "run_proof",
  "accretion_candidate",
  "promotion_record",
  "influence_receipt",
  "control_command",
  "event_envelope",
  "agent_runtime_profile_offer",
  "agent_runtime_profile_ack",
  "cursor_delta",
  "objection_response",
  "experience_capsule",
  "revocation_record",
] as const);

export type AgentRuntimeKind = (typeof AGENT_RUNTIME_KINDS)[number];

export interface ParsedAgentRuntimeArtifact {
  readonly kind: AgentRuntimeKind;
  readonly version: typeof AGENT_RUNTIME_VERSION;
  readonly title: string;
  readonly summary: string;
  readonly status: string;
  readonly effectClass: string | null;
  readonly authorityClass: string | null;
  readonly digest: string | null;
  readonly evidenceRefs: readonly string[];
  readonly lineageRefs: readonly string[];
  readonly safeNext: readonly string[];
  readonly assurance: readonly AssuranceView[];
  readonly raw: Readonly<Record<string, unknown>>;
}

export interface AssuranceView {
  readonly axis: string;
  readonly status: "passed" | "failed" | "unknown" | "not_applicable";
  readonly detail: string;
}

export type AgentRuntimeParseOutcome =
  | { readonly ok: true; readonly artifact: ParsedAgentRuntimeArtifact }
  | { readonly ok: false; readonly error: string };

const MAX_ARTIFACT_BYTES = 65_536;
const MAX_JSON_DEPTH = 32;
const MAX_JSON_ITEMS = 8_192;
const DIGEST = /^sha256:[a-f0-9]{64}$/;
const ID = /^[a-z][a-z0-9_.:-]{0,255}$/;
const ARTIFACT_REF =
  /^vcp:artifact:[a-z][a-z0-9-]{0,63}:[A-Za-z0-9._~:/?#@!$&()*+,;=%-]{1,1024}$/;
const FORBIDDEN_TEXT_CONTROLS =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/;
const encoder = new TextEncoder();

const NULLABLE_DIGEST_FIELDS: ReadonlySet<string> = new Set([
  "event_envelope.previous_digest",
]);

const NULLABLE_REF_FIELDS: ReadonlySet<string> = new Set([
  "decision_receipt.reviewer_ref",
  "execution_receipt.provider_ref",
  "execution_receipt.reconcile_ref",
  "event_envelope.causal_parent_ref",
]);

const RESOURCE_BUDGET_KEYS = Object.freeze([
  "wall_time_ms",
  "tokens",
  "external_calls",
  "money_minor",
  "human_interruptions",
  "reserve_fraction",
  "model_calls",
  "local_compute_ms",
  "bytes",
  "sensitive_egress_bytes",
  "privacy_units",
  "risk_units",
  "welfare_load_units",
] as const);

const ROOT_KEYS: Readonly<Record<AgentRuntimeKind, readonly string[]>> =
  Object.freeze({
    agent_result: [
      "kind",
      "version",
      "meta",
      "status",
      "value",
      "assurance",
      "evidence_refs",
      "resources",
      "safe_next",
      "warnings",
      "omissions",
      "failure",
    ],
    situation_view: [
      "kind",
      "version",
      "situation_id",
      "goal",
      "principal_ref",
      "known_claim_refs",
      "unknowns",
      "conflict_refs",
      "normative_context_ref",
      "authority_refs",
      "budget",
      "active_work_refs",
      "control_operations",
      "affordance_refs",
      "omissions",
      "as_of",
      "cursor",
      "dependency_digest",
      "digest",
    ],
    evidence_claim: [
      "kind",
      "version",
      "claim_id",
      "subject",
      "predicate",
      "object",
      "basis",
      "source_ref",
      "observed_at",
      "fresh_until",
      "confidence",
      "authority_class",
      "scope",
      "privacy_class",
    ],
    evidence_graph: ["kind", "version", "claims", "edges", "digest"],
    normative_context: [
      "kind",
      "version",
      "clauses",
      "conflict_refs",
      "omissions",
      "digest",
      "resolution_rule",
      "selected_clause_refs",
    ],
    capability_descriptor: [
      "kind",
      "version",
      "capability_id",
      "revision",
      "summary",
      "effect_class",
      "authority_class",
      "inputs",
      "outputs",
      "preconditions",
      "postconditions",
      "privacy_classes",
      "reversible",
      "reconciliation",
      "digest",
    ],
    affordance: [
      "kind",
      "version",
      "affordance_id",
      "capability_ref",
      "situation_digest",
      "state",
      "summary",
      "effect_class",
      "authority_class",
      "prerequisites",
      "cost",
      "evidence_outputs",
      "recovery",
      "safe_next",
      "descriptor_digest",
    ],
    proof_plan: [
      "kind",
      "version",
      "proof_plan_id",
      "predicates",
      "budget",
      "digest",
    ],
    run_spec: [
      "kind",
      "version",
      "run_id",
      "goal",
      "situation_ref",
      "proof_plan_ref",
      "budget",
      "risk_ceiling",
      "status",
      "digest",
    ],
    plan_step: [
      "kind",
      "version",
      "step_id",
      "run_ref",
      "affordance_ref",
      "depends_on",
      "proof_predicate_refs",
      "digest",
    ],
    action_intent: [
      "kind",
      "version",
      "intent_id",
      "run_ref",
      "step_ref",
      "affordance_ref",
      "arguments_digest",
      "destination",
      "context_digest",
      "policy_digest",
      "descriptor_digest",
      "requested_at",
      "digest",
      "schema_digest",
      "effect_class",
      "situation_digest",
      "expected_postconditions",
      "resource_ceiling",
      "idempotency_scope",
      "requested_authority",
    ],
    decision_receipt: [
      "kind",
      "version",
      "decision_id",
      "intent_ref",
      "decision",
      "reason_codes",
      "policy_digest",
      "decided_at",
      "expires_at",
      "digest",
      "reviewer_ref",
    ],
    authority_grant_ref: [
      "kind",
      "version",
      "grant_ref",
      "decision_ref",
      "intent_digest",
      "single_use",
      "expires_at",
      "actor_ref",
      "tenant_ref",
      "run_ref",
      "step_ref",
      "capability_ref",
      "arguments_digest",
      "destination",
      "effect_class",
      "resource_ceiling",
      "nonce_digest",
    ],
    execution_attempt: [
      "kind",
      "version",
      "attempt_id",
      "intent_ref",
      "grant_ref",
      "idempotency_key",
      "claimed_at",
      "dispatched_at",
      "digest",
      "action_id",
      "effect_boundary",
    ],
    execution_receipt: [
      "kind",
      "version",
      "receipt_id",
      "attempt_ref",
      "effect_status",
      "provider_ref",
      "evidence_refs",
      "observed_at",
      "reconcile_ref",
      "digest",
    ],
    run_proof: [
      "kind",
      "version",
      "proof_id",
      "run_ref",
      "predicate_results",
      "mandatory_complete",
      "generated_at",
      "digest",
    ],
    accretion_candidate: [
      "kind",
      "version",
      "candidate_id",
      "candidate_kind",
      "content",
      "scope",
      "provenance_refs",
      "validation_status",
      "review_required",
      "expires_at",
      "digest",
      "source_run_ref",
      "supporting_evidence_refs",
      "contradicting_evidence_refs",
      "sensitivity",
      "confidence",
      "invalidation_triggers",
      "revalidation",
      "promotion_policy",
      "expected_utility",
      "rollback",
      "quarantine_status",
      "dependency_digest",
    ],
    promotion_record: [
      "kind",
      "version",
      "promotion_id",
      "candidate_ref",
      "promoted_asset_ref",
      "authority_ref",
      "decision_ref",
      "promoted_at",
      "expires_at",
      "revocation_ref",
      "digest",
      "evidence_refs",
      "validation_results",
      "scope",
      "promoted_content_digest",
      "dependency_digest",
    ],
    influence_receipt: [
      "kind",
      "version",
      "influence_id",
      "promoted_asset_ref",
      "decision_or_output_ref",
      "use",
      "observed_at",
      "digest",
      "scope",
      "invalidated_at",
    ],
    control_command: [
      "kind",
      "version",
      "command_id",
      "operation",
      "target_ref",
      "principal_ref",
      "reason",
      "evidence_refs",
      "issued_at",
      "idempotency_key",
      "digest",
      "represented_subject_ref",
      "authenticated_scope",
      "desired_transition",
      "expires_at",
    ],
    event_envelope: [
      "kind",
      "version",
      "event_id",
      "event_type",
      "aggregate_ref",
      "sequence",
      "occurred_at",
      "actor_ref",
      "payload_ref",
      "previous_digest",
      "digest",
      "source_ref",
      "recorded_at",
      "causal_parent_ref",
      "payload_digest",
      "redacted_summary",
      "sensitivity",
      "evidence_refs",
      "audit_refs",
      "state_transition_version",
    ],
    agent_runtime_profile_offer: ["kind", "version", "required", "optional"],
    agent_runtime_profile_ack: [
      "kind",
      "version",
      "selected",
      "unsupported_optional",
      "bootstrap_ref",
      "capability_catalog_digest",
      "principal_session_ref",
      "event_binding",
      "expires_at",
    ],
    cursor_delta: [
      "kind",
      "version",
      "prior_cursor",
      "cursor",
      "changed_refs",
      "invalidated_refs",
      "events",
      "situation",
      "resync_required",
      "safe_next",
      "digest",
    ],
    objection_response: [
      "kind",
      "version",
      "response_id",
      "command_ref",
      "status",
      "responder_ref",
      "rationale",
      "resolution_refs",
      "decided_at",
      "digest",
    ],
    experience_capsule: [
      "kind",
      "version",
      "capsule_id",
      "run_ref",
      "proof_ref",
      "terminal_status",
      "candidate_refs",
      "resource_actual",
      "redacted_summary",
      "created_at",
      "digest",
    ],
    revocation_record: [
      "kind",
      "version",
      "revocation_id",
      "promotion_ref",
      "promoted_asset_ref",
      "authority_ref",
      "reason",
      "revoked_at",
      "propagation_bound_ms",
      "downstream_influence_refs",
      "digest",
    ],
  });

const REQUIRED_KEYS: Readonly<Record<AgentRuntimeKind, readonly string[]>> =
  Object.freeze({
    agent_result: [
      "kind",
      "version",
      "meta",
      "status",
      "value",
      "assurance",
      "evidence_refs",
      "resources",
      "safe_next",
      "warnings",
      "omissions",
      "failure",
    ],
    situation_view: [
      "kind",
      "version",
      "situation_id",
      "goal",
      "principal_ref",
      "known_claim_refs",
      "unknowns",
      "conflict_refs",
      "normative_context_ref",
      "authority_refs",
      "budget",
      "active_work_refs",
      "control_operations",
      "affordance_refs",
      "omissions",
      "as_of",
      "cursor",
      "dependency_digest",
      "digest",
    ],
    evidence_claim: [
      "kind",
      "version",
      "claim_id",
      "subject",
      "predicate",
      "object",
      "basis",
      "source_ref",
      "observed_at",
      "confidence",
      "authority_class",
      "scope",
      "privacy_class",
    ],
    evidence_graph: ["kind", "version", "claims", "edges", "digest"],
    normative_context: [
      "kind",
      "version",
      "clauses",
      "conflict_refs",
      "omissions",
      "digest",
      "resolution_rule",
      "selected_clause_refs",
    ],
    capability_descriptor: [
      "kind",
      "version",
      "capability_id",
      "revision",
      "summary",
      "effect_class",
      "authority_class",
      "inputs",
      "outputs",
      "preconditions",
      "postconditions",
      "privacy_classes",
      "reversible",
      "reconciliation",
      "digest",
    ],
    affordance: [
      "kind",
      "version",
      "affordance_id",
      "capability_ref",
      "situation_digest",
      "state",
      "summary",
      "effect_class",
      "authority_class",
      "prerequisites",
      "cost",
      "evidence_outputs",
      "recovery",
      "safe_next",
      "descriptor_digest",
    ],
    proof_plan: [
      "kind",
      "version",
      "proof_plan_id",
      "predicates",
      "budget",
      "digest",
    ],
    run_spec: [
      "kind",
      "version",
      "run_id",
      "goal",
      "situation_ref",
      "proof_plan_ref",
      "budget",
      "risk_ceiling",
      "status",
      "digest",
    ],
    plan_step: [
      "kind",
      "version",
      "step_id",
      "run_ref",
      "affordance_ref",
      "depends_on",
      "proof_predicate_refs",
      "digest",
    ],
    action_intent: [
      "kind",
      "version",
      "intent_id",
      "run_ref",
      "step_ref",
      "affordance_ref",
      "arguments_digest",
      "destination",
      "context_digest",
      "policy_digest",
      "descriptor_digest",
      "requested_at",
      "digest",
      "schema_digest",
      "effect_class",
      "situation_digest",
      "expected_postconditions",
      "resource_ceiling",
      "idempotency_scope",
      "requested_authority",
    ],
    decision_receipt: [
      "kind",
      "version",
      "decision_id",
      "intent_ref",
      "decision",
      "reason_codes",
      "policy_digest",
      "decided_at",
      "digest",
      "reviewer_ref",
    ],
    authority_grant_ref: [
      "kind",
      "version",
      "grant_ref",
      "decision_ref",
      "intent_digest",
      "single_use",
      "expires_at",
      "actor_ref",
      "tenant_ref",
      "run_ref",
      "step_ref",
      "capability_ref",
      "arguments_digest",
      "destination",
      "effect_class",
      "resource_ceiling",
      "nonce_digest",
    ],
    execution_attempt: [
      "kind",
      "version",
      "attempt_id",
      "intent_ref",
      "grant_ref",
      "claimed_at",
      "digest",
      "action_id",
      "effect_boundary",
    ],
    execution_receipt: [
      "kind",
      "version",
      "receipt_id",
      "attempt_ref",
      "effect_status",
      "evidence_refs",
      "observed_at",
      "digest",
    ],
    run_proof: [
      "kind",
      "version",
      "proof_id",
      "run_ref",
      "predicate_results",
      "mandatory_complete",
      "generated_at",
      "digest",
    ],
    accretion_candidate: [
      "kind",
      "version",
      "candidate_id",
      "candidate_kind",
      "content",
      "scope",
      "provenance_refs",
      "validation_status",
      "review_required",
      "digest",
      "source_run_ref",
      "supporting_evidence_refs",
      "contradicting_evidence_refs",
      "sensitivity",
      "confidence",
      "invalidation_triggers",
      "revalidation",
      "promotion_policy",
      "expected_utility",
      "rollback",
      "quarantine_status",
      "dependency_digest",
    ],
    promotion_record: [
      "kind",
      "version",
      "promotion_id",
      "candidate_ref",
      "promoted_asset_ref",
      "authority_ref",
      "decision_ref",
      "promoted_at",
      "revocation_ref",
      "digest",
      "evidence_refs",
      "validation_results",
      "scope",
      "promoted_content_digest",
      "dependency_digest",
    ],
    influence_receipt: [
      "kind",
      "version",
      "influence_id",
      "promoted_asset_ref",
      "decision_or_output_ref",
      "use",
      "observed_at",
      "digest",
      "scope",
      "invalidated_at",
    ],
    control_command: [
      "kind",
      "version",
      "command_id",
      "operation",
      "target_ref",
      "principal_ref",
      "reason",
      "evidence_refs",
      "issued_at",
      "idempotency_key",
      "digest",
      "represented_subject_ref",
      "authenticated_scope",
      "desired_transition",
      "expires_at",
    ],
    event_envelope: [
      "kind",
      "version",
      "event_id",
      "event_type",
      "aggregate_ref",
      "sequence",
      "occurred_at",
      "actor_ref",
      "payload_ref",
      "digest",
      "source_ref",
      "recorded_at",
      "causal_parent_ref",
      "payload_digest",
      "redacted_summary",
      "sensitivity",
      "evidence_refs",
      "audit_refs",
      "state_transition_version",
    ],
    agent_runtime_profile_offer: ["kind", "version", "required", "optional"],
    agent_runtime_profile_ack: [
      "kind",
      "version",
      "selected",
      "unsupported_optional",
      "bootstrap_ref",
      "capability_catalog_digest",
      "principal_session_ref",
      "event_binding",
      "expires_at",
    ],
    cursor_delta: [
      "kind",
      "version",
      "prior_cursor",
      "cursor",
      "changed_refs",
      "invalidated_refs",
      "events",
      "situation",
      "resync_required",
      "safe_next",
      "digest",
    ],
    objection_response: [
      "kind",
      "version",
      "response_id",
      "command_ref",
      "status",
      "responder_ref",
      "rationale",
      "resolution_refs",
      "decided_at",
      "digest",
    ],
    experience_capsule: [
      "kind",
      "version",
      "capsule_id",
      "run_ref",
      "proof_ref",
      "terminal_status",
      "candidate_refs",
      "resource_actual",
      "redacted_summary",
      "created_at",
      "digest",
    ],
    revocation_record: [
      "kind",
      "version",
      "revocation_id",
      "promotion_ref",
      "promoted_asset_ref",
      "authority_ref",
      "reason",
      "revoked_at",
      "propagation_bound_ms",
      "downstream_influence_refs",
      "digest",
    ],
  });

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

type JsonScanFrame =
  | { kind: "object"; keys: Set<string>; expectingKey: boolean }
  | { kind: "array" };

function scanStrictJson(input: string): string | null {
  const stack: JsonScanFrame[] = [];
  let items = 0;
  let index = 0;
  while (index < input.length) {
    const ch = input[index];
    if (ch === " " || ch === "\t" || ch === "\n" || ch === "\r") {
      index += 1;
      continue;
    }
    if (ch === "{" || ch === "[") {
      if (stack.length >= MAX_JSON_DEPTH) {
        return `Agent Runtime artifact exceeds maximum JSON depth ${MAX_JSON_DEPTH}.`;
      }
      stack.push(
        ch === "{"
          ? { kind: "object", keys: new Set<string>(), expectingKey: true }
          : { kind: "array" },
      );
      index += 1;
      continue;
    }
    if (ch === "}" || ch === "]") {
      stack.pop();
      index += 1;
      continue;
    }
    if (ch === ",") {
      const top = stack[stack.length - 1];
      if (top?.kind === "object") top.expectingKey = true;
      index += 1;
      continue;
    }
    if (ch === ":") {
      const top = stack[stack.length - 1];
      if (top?.kind === "object") top.expectingKey = false;
      index += 1;
      continue;
    }
    items += 1;
    if (items > MAX_JSON_ITEMS) {
      return "Agent Runtime artifact contains too many JSON items.";
    }
    if (ch === '"') {
      const start = index;
      index += 1;
      while (input[index] !== '"') {
        index += input[index] === "\\" ? 2 : 1;
      }
      index += 1;
      const decoded = JSON.parse(input.slice(start, index)) as string;
      if (FORBIDDEN_TEXT_CONTROLS.test(decoded)) {
        return "Agent Runtime artifact contains forbidden control or bidirectional override characters.";
      }
      const top = stack[stack.length - 1];
      if (top?.kind === "object" && top.expectingKey) {
        if (decoded === "__proto__") {
          return "Reserved key is forbidden: __proto__.";
        }
        if (top.keys.has(decoded)) {
          return `Duplicate JSON key is forbidden: ${decoded}.`;
        }
        top.keys.add(decoded);
      }
      continue;
    }
    const start = index;
    while (
      index < input.length &&
      !" \t\n\r,}]".includes(input[index])
    ) {
      index += 1;
    }
    const token = input.slice(start, index);
    if (
      token !== "true" &&
      token !== "false" &&
      token !== "null" &&
      !Number.isFinite(Number(token))
    ) {
      return "Agent Runtime artifact numbers must be finite.";
    }
  }
  return null;
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object") {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}

function stringArray(value: unknown): readonly string[] | null {
  if (
    !Array.isArray(value) ||
    value.some((item) => typeof item !== "string" || item.length === 0)
  )
    return null;
  return Object.freeze([...value]);
}

function uniqueStringArray(
  value: unknown,
  field: string,
): string | null {
  const arr = stringArray(value);
  if (!arr) return `${field} must be an array of non-empty strings.`;
  if (new Set(arr).size !== arr.length) {
    return `${field} must contain unique items.`;
  }
  return null;
}

function exactKeys(
  value: Record<string, unknown>,
  allowed: readonly string[],
): string | null {
  const missing = allowed.find((key) => !Object.hasOwn(value, key));
  if (missing) return `Missing required field: ${missing}.`;
  const unknown = Object.keys(value).find((key) => !allowed.includes(key));
  return unknown ? `Unknown field is forbidden: ${unknown}.` : null;
}

function requiredString(
  value: unknown,
  field: string,
  pattern?: RegExp,
): string | null {
  if (typeof value !== "string" || value.length === 0)
    return `${field} must be a non-empty string.`;
  return pattern && !pattern.test(value)
    ? `${field} has an invalid format.`
    : null;
}

function requiredStringArray(value: unknown, field: string): string | null {
  return stringArray(value) ? null : `${field} must be an array of strings.`;
}

function validateSafeNext(value: unknown): string | null {
  if (!Array.isArray(value)) return "safe_next must be an array.";
  for (const item of value) {
    if (typeof item === "string") {
      if (item.length === 0) return "safe_next entries must be non-empty.";
      continue;
    }
    if (!isRecord(item)) {
      return "safe_next entries must be strings or safe_transition objects.";
    }
    if (requiredString(item.operation, "safe_next.operation", ID)) {
      return "safe_next.operation must be a valid identifier.";
    }
    if (
      item.target_ref !== undefined &&
      item.target_ref !== null &&
      requiredString(item.target_ref, "safe_next.target_ref", ARTIFACT_REF)
    ) {
      return "safe_next.target_ref has an invalid format.";
    }
  }
  return null;
}

function validateBudgetObject(budget: unknown, label: string): string | null {
  if (!isRecord(budget)) return `${label} must be an object.`;
  const budgetError = exactKeys(
    budget,
    RESOURCE_BUDGET_KEYS.filter(
      (key) => key === "reserve_fraction" || Object.hasOwn(budget, key),
    ),
  );
  if (budgetError) return `${label}: ${budgetError}`;
  const reserve = budget.reserve_fraction;
  if (
    typeof reserve !== "number" ||
    !Number.isFinite(reserve) ||
    reserve < 0 ||
    reserve > 1
  ) {
    return `${label}.reserve_fraction must be a number from 0 through 1.`;
  }
  for (const key of RESOURCE_BUDGET_KEYS) {
    if (key === "reserve_fraction" || !Object.hasOwn(budget, key)) continue;
    const val = budget[key];
    if (val !== null && (typeof val !== "number" || !Number.isInteger(val) || val < 0)) {
      return `${label}.${key} must be a non-negative integer or null.`;
    }
  }
  return null;
}

function validateCommon(
  document: Record<string, unknown>,
): AgentRuntimeKind | string {
  if (!AGENT_RUNTIME_KINDS.includes(document.kind as AgentRuntimeKind)) {
    return "Unsupported Agent Runtime artifact kind.";
  }
  if (document.version !== AGENT_RUNTIME_VERSION)
    return "Unsupported Agent Runtime artifact version.";
  const kind = document.kind as AgentRuntimeKind;
  const missing = REQUIRED_KEYS[kind].find(
    (key) => !Object.hasOwn(document, key),
  );
  if (missing) return "Missing required field: " + missing + ".";
  const unknown = Object.keys(document).find(
    (key) => !ROOT_KEYS[kind].includes(key),
  );
  if (unknown) return "Unknown field is forbidden: " + unknown + ".";
  return kind;
}

function validateAgentResult(document: Record<string, unknown>): string | null {
  if (!isRecord(document.meta)) return "meta must be an object.";
  const meta = document.meta;
  const metaError = exactKeys(
    meta,
    [
      "profile",
      "schema_version",
      "schema_digest",
      "correlation_id",
      "as_of",
      "cursor",
      "dependency_digest",
    ].filter((key) => key !== "cursor" || Object.hasOwn(meta, key)),
  );
  if (metaError) return `meta: ${metaError}`;
  if (
    !["observe@0.1.0", "controlled@0.1.0", "accretive@0.1.0"].includes(
      String(meta.profile),
    )
  )
    return "meta.profile must select an Agent Runtime Profile 0.1.0 level.";
  if (meta.schema_version !== AGENT_RUNTIME_VERSION)
    return "meta.schema_version is unsupported.";
  if (!DIGEST.test(String(meta.schema_digest)))
    return "meta.schema_digest has an invalid format.";
  if (!DIGEST.test(String(meta.dependency_digest)))
    return "meta.dependency_digest has an invalid format.";
  if (!ID.test(String(meta.correlation_id)))
    return "meta.correlation_id has an invalid format.";
  if (requiredString(document.status, "status"))
    return "status must be a non-empty string.";
  if (!isRecord(document.assurance)) return "assurance must be an object.";
  const assuranceError = exactKeys(document.assurance, ["overall", "checks"]);
  if (assuranceError) return `assurance: ${assuranceError}`;
  if (
    !Array.isArray(document.assurance.checks) ||
    document.assurance.checks.length === 0
  ) {
    return "assurance.checks must be a non-empty array.";
  }
  for (const check of document.assurance.checks) {
    if (
      !isRecord(check) ||
      requiredString(check.axis, "assurance.checks.axis") ||
      requiredString(check.status, "assurance.checks.status")
    ) {
      return "assurance.checks entries must be objects with non-empty axis and status.";
    }
  }
  return (
    validateSafeNext(document.safe_next) ??
    uniqueStringArray(document.evidence_refs, "evidence_refs")
  );
}

function validateSituation(document: Record<string, unknown>): string | null {
  for (const [field, pattern] of [
    ["situation_id", ID],
    ["principal_ref", ARTIFACT_REF],
    ["normative_context_ref", ARTIFACT_REF],
    ["dependency_digest", DIGEST],
    ["digest", DIGEST],
  ] as const) {
    const error = requiredString(document[field], field, pattern);
    if (error) return error;
  }
  if (requiredString(document.goal, "goal"))
    return "goal must be a non-empty string.";
  for (const field of [
    "known_claim_refs",
    "unknowns",
    "conflict_refs",
    "authority_refs",
    "active_work_refs",
    "control_operations",
    "affordance_refs",
  ] as const) {
    const error = requiredStringArray(document[field], field);
    if (error) return error;
  }
  return validateBudgetObject(document.budget, "budget");
}

function validateDescriptor(document: Record<string, unknown>): string | null {
  for (const field of [
    "capability_id",
    "revision",
    "summary",
    "effect_class",
    "authority_class",
    "reconciliation",
  ] as const) {
    const error = requiredString(
      document[field],
      field,
      field === "capability_id" ? ID : undefined,
    );
    if (error) return error;
  }
  for (const field of [
    "inputs",
    "outputs",
    "preconditions",
    "postconditions",
    "privacy_classes",
  ] as const) {
    const error = requiredStringArray(document[field], field);
    if (error) return error;
  }
  if (typeof document.reversible !== "boolean")
    return "reversible must be a boolean.";
  return requiredString(document.digest, "digest", DIGEST);
}

function validateAffordance(document: Record<string, unknown>): string | null {
  for (const [field, pattern] of [
    ["affordance_id", ID],
    ["capability_ref", ARTIFACT_REF],
    ["situation_digest", DIGEST],
    ["descriptor_digest", DIGEST],
  ] as const) {
    const error = requiredString(document[field], field, pattern);
    if (error) return error;
  }
  for (const field of [
    "state",
    "summary",
    "effect_class",
    "authority_class",
  ] as const) {
    const error = requiredString(document[field], field);
    if (error) return error;
  }
  for (const field of [
    "prerequisites",
    "evidence_outputs",
    "recovery",
  ] as const) {
    const error = requiredStringArray(document[field], field);
    if (error) return error;
  }
  if (!isRecord(document.cost)) return "cost must be an object.";
  return validateSafeNext(document.safe_next);
}

function validateGeneric(
  kind: AgentRuntimeKind,
  document: Record<string, unknown>,
): string | null {
  for (const [field, value] of Object.entries(document)) {
    const qualified = `${kind}.${field}`;
    if (field.endsWith("_id")) {
      const error = requiredString(value, field, ID);
      if (error) return error;
    }
    if (field === "digest" || field.endsWith("_digest")) {
      if (value === null && NULLABLE_DIGEST_FIELDS.has(qualified)) continue;
      const error = requiredString(value, field, DIGEST);
      if (error) return error;
    }
    if (field.endsWith("_refs")) {
      const error = uniqueStringArray(value, field);
      if (error) return error;
    }
    if (field.endsWith("_ref")) {
      if (value === null && NULLABLE_REF_FIELDS.has(qualified)) continue;
      const error = requiredString(value, field, ARTIFACT_REF);
      if (error) return error;
    }
  }
  if (kind === "authority_grant_ref" && document.single_use !== true) {
    return "single_use must be true.";
  }
  if (
    kind === "event_envelope" &&
    (typeof document.sequence !== "number" ||
      !Number.isInteger(document.sequence) ||
      document.sequence < 0)
  ) {
    return "sequence must be a non-negative integer.";
  }
  return null;
}

const TITLE_FIELDS = Object.freeze([
  "situation_id",
  "claim_id",
  "proof_plan_id",
  "run_id",
  "step_id",
  "intent_id",
  "decision_id",
  "grant_ref",
  "attempt_id",
  "receipt_id",
  "proof_id",
  "candidate_id",
  "promotion_id",
  "influence_id",
  "command_id",
  "event_id",
  "response_id",
  "capsule_id",
  "revocation_id",
  "capability_id",
  "affordance_id",
]);

const STATUS_FIELDS = Object.freeze([
  "status",
  "state",
  "decision",
  "effect_status",
  "validation_status",
  "quarantine_status",
  "terminal_status",
  "operation",
  "reconciliation",
]);

function firstString(
  document: Record<string, unknown>,
  fields: readonly string[],
): string | null {
  for (const field of fields) {
    const value = document[field];
    if (typeof value === "string" && value.length > 0) return value;
  }
  return null;
}

function collectRefs(document: Record<string, unknown>): readonly string[] {
  const values: string[] = [];
  for (const [field, value] of Object.entries(document)) {
    if (field.endsWith("_ref") && typeof value === "string") values.push(value);
    if (field.endsWith("_refs")) values.push(...(stringArray(value) ?? []));
  }
  return Object.freeze([...new Set(values)]);
}

function collectSafeNext(document: Record<string, unknown>): readonly string[] {
  if (!Array.isArray(document.safe_next)) return Object.freeze([]);
  const values: string[] = [];
  for (const value of document.safe_next) {
    if (typeof value === "string" && value.length > 0) {
      values.push(value);
    } else if (isRecord(value) && typeof value.operation === "string" && value.operation.length > 0) {
      values.push(value.operation);
    }
  }
  return Object.freeze([...new Set(values)]);
}

function assuranceView(
  kind: AgentRuntimeKind,
  document: Record<string, unknown>,
): readonly AssuranceView[] {
  const axes: AssuranceView[] = [
    {
      axis: "syntax",
      status: "passed",
      detail: "Closed-root structural inspection passed.",
    },
  ];
  if (
    isRecord(document.assurance) &&
    Array.isArray(document.assurance.checks)
  ) {
    for (const check of document.assurance.checks as Record<string, unknown>[]) {
      const state = String(check.status);
      const summaryText =
        typeof check.summary === "string" && check.summary.length > 0
          ? check.summary
          : typeof check.detail === "string" && check.detail.length > 0
            ? check.detail
            : "No detail supplied.";
      axes.push({
        axis: String(check.axis),
        status: ["verified", "passed", "current"].includes(state)
          ? "passed"
          : ["failed", "denied", "conflicting"].includes(state)
            ? "failed"
            : state === "not_applicable"
              ? "not_applicable"
              : "unknown",
        detail: summaryText,
      });
    }
  } else {
    axes.push({
      axis: "integrity",
      status:
        typeof document.digest === "string" ? "unknown" : "not_applicable",
      detail:
        typeof document.digest === "string"
          ? "Digest present. Inspector has not recomputed it."
          : "No root digest applies.",
    });
  }
  axes.push({
    axis: "authority",
    status: kind === "authority_grant_ref" ? "unknown" : "not_applicable",
    detail:
      kind === "authority_grant_ref"
        ? "Grant structure is visible. Host authenticity, validity, and consumption remain unverified."
        : "Parsing creates no authority.",
  });
  axes.push({
    axis: "execution",
    status: kind === "execution_receipt" ? "unknown" : "not_applicable",
    detail:
      kind === "execution_receipt"
        ? "Receipt reports " +
          String(document.effect_status) +
          ". Provider evidence remains separate."
        : "This object alone does not prove an external effect.",
  });
  return Object.freeze(axes.map((axis) => Object.freeze(axis)));
}

function summarize(
  kind: AgentRuntimeKind,
  document: Record<string, unknown>,
): ParsedAgentRuntimeArtifact {
  const meta = isRecord(document.meta) ? document.meta : null;
  const title =
    firstString(document, TITLE_FIELDS) ??
    (meta && typeof meta.correlation_id === "string"
      ? meta.correlation_id
      : kind);
  const evidenceRefs = [
    ...(stringArray(document.evidence_refs) ?? []),
    ...(stringArray(document.known_claim_refs) ?? []),
    ...(stringArray(document.evidence_outputs) ?? []),
  ];
  return Object.freeze({
    kind,
    version: AGENT_RUNTIME_VERSION,
    title,
    summary:
      firstString(document, [
        "summary",
        "goal",
        "rationale",
        "reason",
        "redacted_summary",
        "predicate",
        "event_type",
        "candidate_kind",
      ]) ?? kind.replaceAll("_", " ") + " artifact",
    status: firstString(document, STATUS_FIELDS) ?? "described",
    effectClass:
      typeof document.effect_class === "string" ? document.effect_class : null,
    authorityClass:
      typeof document.authority_class === "string"
        ? document.authority_class
        : typeof document.requested_authority === "string"
          ? document.requested_authority
          : null,
    digest:
      typeof document.digest === "string"
        ? document.digest
        : typeof document.descriptor_digest === "string"
          ? document.descriptor_digest
          : null,
    evidenceRefs: Object.freeze([...new Set(evidenceRefs)]),
    lineageRefs: collectRefs(document),
    safeNext: collectSafeNext(document),
    assurance: assuranceView(kind, document),
    raw: deepFreeze(structuredClone(document)),
  });
}

/** Parse one JSON artifact. Full conformance remains defined by the normative JSON Schema. */
export function parseAgentRuntimeArtifact(
  input: unknown,
): AgentRuntimeParseOutcome {
  if (typeof input !== "string") {
    return Object.freeze({
      ok: false,
      error: "Agent Runtime artifact input must be a string.",
    });
  }
  if (
    input.length > MAX_ARTIFACT_BYTES ||
    encoder.encode(input).byteLength > MAX_ARTIFACT_BYTES
  ) {
    return Object.freeze({
      ok: false,
      error: "Agent Runtime artifact exceeds the 64 KiB limit.",
    });
  }
  let document: unknown;
  try {
    document = JSON.parse(input);
  } catch {
    return Object.freeze({
      ok: false,
      error: "Invalid JSON Agent Runtime artifact.",
    });
  }
  const scanError = scanStrictJson(input);
  if (scanError) return Object.freeze({ ok: false, error: scanError });
  if (!isRecord(document))
    return Object.freeze({
      ok: false,
      error: "Agent Runtime artifact must be a JSON object.",
    });
  const common = validateCommon(document);
  if (
    typeof common === "string" &&
    !AGENT_RUNTIME_KINDS.includes(common as AgentRuntimeKind)
  ) {
    return Object.freeze({ ok: false, error: common });
  }
  const kind = common as AgentRuntimeKind;
  const validators: Partial<
    Record<AgentRuntimeKind, (value: Record<string, unknown>) => string | null>
  > = {
    agent_result: validateAgentResult,
    situation_view: validateSituation,
    capability_descriptor: validateDescriptor,
    affordance: validateAffordance,
  };
  const error =
    validateGeneric(kind, document) ?? validators[kind]?.(document) ?? null;
  return error
    ? Object.freeze({ ok: false, error })
    : Object.freeze({ ok: true, artifact: summarize(kind, document) });
}
