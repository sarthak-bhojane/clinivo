# Clinivolve Technical Assessment

## Part 1: War Room

### Target flow

```mermaid
flowchart LR
  Meta[Meta webhook] -->|fast 2xx| Listener[Stateless Node listener]
  Listener --> Queue[(BullMQ / Redis)]
  Queue --> Worker[Conversation workers]
  Worker --> State[(PostgreSQL conversation state)]
  Worker --> AI[AI service]
  Worker --> MetaAPI[Meta Send API]
  Worker --> DLQ[Dead-letter queue]
  Worker --> Logs[Structured redacted logs]
```

- **Queueing:** The webhook verifies the Meta signature, validates the envelope, records an idempotency key, enqueues the event, and returns `200` within a small timeout. It never calls an LLM, database-heavy workflow, or outbound API on the request thread. BullMQ workers use bounded concurrency, per-tenant fairness, backpressure, and exponential retry with jitter.
- **Idempotency and retries:** Key each inbound event by `provider + message_id`; enforce a unique constraint before processing. A worker claims the job and writes an inbox/outbox record in one transaction. Retries are safe because outbound sends use a deterministic operation key and the state transition is conditional. Retry transient `429/5xx` responses; do not retry invalid payloads or permanent `4xx` responses. Dead-letter after a bounded attempt count and expose replay tooling.
- **Observability:** Emit JSON logs with `trace_id`, `clinic_id`, `conversation_id`, `message_id`, queue job ID, attempt, provider status, and duration. Never log raw message text, access tokens, or PII. Correlate logs with metrics for webhook acknowledgement latency, queue age, retry rate, DLQ size, Meta 429s, and human-handoff SLA. Alert on queue age and dropped/dead-lettered work, not only process crashes.

### Conversation state and Meta's 24-hour window

```mermaid
stateDiagram-v2
  [*] --> AI_ACTIVE
  AI_ACTIVE --> HUMAN_REQUESTED: patient asks for human
  HUMAN_REQUESTED --> HUMAN_ACTIVE: receptionist claims
  HUMAN_ACTIVE --> AI_ACTIVE: receptionist releases
  HUMAN_REQUESTED --> HUMAN_EXPIRED: 24h customer window closes
  HUMAN_ACTIVE --> HUMAN_EXPIRED: 24h customer window closes
  HUMAN_EXPIRED --> HUMAN_ACTIVE: patient replies / approved template delivered
```

- Persist state with a version number and transition history: `AI_ACTIVE`, `HUMAN_REQUESTED`, `HUMAN_ACTIVE`, `HUMAN_EXPIRED`, `CLOSED`. Use optimistic concurrency so two receptionists cannot claim the same conversation.
- On human request, pause AI generation immediately, create a high-priority receptionist task, and send one acknowledgement while the customer-service window is open.
- A scheduled expiry job evaluates the actual Meta `last_customer_message_at` plus a safety margin, rather than trusting a timer. At 23 hours, warn the receptionist; after 24 hours, block free-form sends.
- If there is no reply for 25 hours, mark the conversation `HUMAN_EXPIRED`. The next outbound message must be an approved, localized Meta template such as `clinic_follow_up`; it must contain only permitted variables and be logged with template ID/version. Resume free-form messaging only after the patient replies and a new customer window opens. Urgent-care copy must direct patients to emergency services, not pretend a delayed receptionist is live.

### DPDP Act controls

- Keep Indian clinic data in an India-region primary database/object store and pin backups, logs, queues, and vector storage to India regions where contractually required. Maintain a data inventory, purpose/retention policy, processor register, and clinic-level deletion workflow.
- Encrypt in transit and at rest; use KMS-managed keys, secret-manager references, private subnets, least-privilege service accounts, MFA, audit trails, and separate production access. Tokenize or encrypt direct identifiers; use opaque patient/conversation IDs in queues and logs.
- Capture notice/consent and purpose metadata at ingestion, support correction/access workflows, enforce retention TTLs, and process verified clinic deletion requests across PostgreSQL, MongoDB/vector records, object-store exports, caches, search indexes, backups according to documented backup expiry, and downstream processors. Return an auditable deletion receipt.

### Containers, Kubernetes, and CI/CD

- Build a multi-stage, non-root Docker image with a read-only filesystem, health endpoints, resource requests/limits, and no local state. Kubernetes Deployment replicas scale horizontally behind a Service; HPA scales on CPU plus queue depth. Redis/PostgreSQL are managed or operated separately with HA and backups.
- CI runs format/typecheck, unit/integration tests, dependency and container scanning, SBOM generation, and image signing. Push immutable SHA-tagged images.
- CD uses a canary or rolling Deployment with readiness probes, `maxUnavailable: 0`, graceful shutdown, and `preStop` drain. Run database migrations backward-compatibly before traffic, promote only after error/latency/queue-age checks, and retain a one-command rollback to the previous image. Emergency changes follow the same automated gates with an explicit incident approval.

## Part 2: Cloud-Scale Architecture

```mermaid
flowchart TB
  API[API / workers] --> PG[(PostgreSQL: tenants, patients, appointments, outbox)]
  API --> DOC[(MongoDB: redacted conversation events)]
  API --> V[(Qdrant: embeddings + clinic_id payload)]
  PG --> Outbox[Transactional outbox]
  Outbox --> Sync[Per-clinic sync workers]
  Sync --> Limiter[Distributed token bucket]
  Limiter --> PMS[Third-party PMS calendar]
  PMS --> Webhook[Provider webhooks / polling cursor]
  Webhook --> Inbox[Inbox dedupe]
  Inbox --> PG
```

### Hybrid database

- **PostgreSQL is the system of record** for tenants, users/roles, patient references, consent, appointments, integration cursors, idempotency keys, and outbox entries. Use foreign keys, unique constraints, row-level security where practical, and tenant-prefixed indexes.
- **MongoDB stores append-heavy, unstructured conversation events** and model traces after redaction. Store `clinic_id`, opaque `conversation_id`, schema version, timestamps, and retention metadata on every document. Do not make MongoDB the authority for appointments or consent.
- **Qdrant stores embeddings** with mandatory payload `clinic_id`, document classification, source ID, and deletion/version metadata. Every query must include a server-owned clinic filter; never accept a filter from the client. Deletion events remove corresponding vectors.
- Use correlation IDs across stores, asynchronous eventing for logs/embeddings, and a reconciliation job to detect missing or duplicated records.

### Reliable two-way PMS sync

- Writes use PostgreSQL transaction plus outbox. A per-clinic worker consumes the outbox, applies a distributed token bucket and concurrency limit, sends an idempotency key if the PMS supports it, and records provider IDs/cursors. `429` honors `Retry-After`; transient failures retry with exponential backoff and land in a DLQ.
- Reads consume PMS webhooks when available; otherwise poll with a durable cursor and overlap window. Deduplicate provider event IDs, map provider versions/ETags, and resolve conflicts using explicit ownership rules: appointment existence/time is provider-authoritative, while Clinivolve metadata is local-authoritative. Reconciliation compares a bounded time range and repairs drift.
- Per-tenant queues prevent one large clinic from exhausting the global rate budget. Dashboards show last sync, cursor, lag, retry count, and operator replay controls.

### Tenant isolation and compliance

- Resolve tenant from authenticated claims and server-side clinic membership, then pass a non-optional tenant context into every repository method. Reject requests when claim, resource, and `clinic_id` disagree.
- Use separate encryption keys or key namespaces per clinic for higher-risk deployments, PostgreSQL RLS, tenant-scoped MongoDB queries, and mandatory Qdrant filters. Add automated negative tests that attempt cross-clinic reads, writes, vector searches, exports, and deletes.
- Keep raw identifiers out of AI prompts and telemetry; use reversible tokenization only in a tightly controlled service. Apply region pinning, retention TTLs, processor contracts, access audit, and verifiable deletion propagation.

## Part 4: Angular Dashboard

- Use a feature-based Angular application with standalone components, `OnPush`, Signals for local/UI state, and a small store (for example, NgRx Signal Store) for normalized conversations, assignments, unread counts, and connection status.
- The server emits authenticated SSE or WebSocket events such as `conversation.updated`, `handoff.requested`, `handoff.claimed`, and `message.created`. Include event ID and sequence; the client deduplicates, detects gaps, reconnects with `Last-Event-ID`, and refetches the affected conversation. Optimistic claim/release actions reconcile against the server version.
- Render the inbox with virtual scrolling and a windowed conversation list; lazy-load message history, paginate older messages, and subscribe only to visible/assigned conversations. Keep message rows pure and `trackBy` stable. Move filtering/search to a debounced server query or Web Worker for large datasets.
- Avoid a component that owns every chat's full message history. Normalize entities, batch event updates, cap retained history in the active view, and expose loading/offline/error states. Measure change-detection time, WebSocket reconnect rate, first meaningful inbox render, and message-event-to-paint latency.

## Submission checklist

- Written sections: this document can be copied into a shared Google Doc.
- Microservice repository: this workspace contains the source, tests, Docker setup, and README.
- Loom: record a 3-5 minute walkthrough showing `npm test`, a request/response with `latency_ms`, and the tenant filter in `src/vector-store.ts`. A Loom link cannot be created from this workspace.
