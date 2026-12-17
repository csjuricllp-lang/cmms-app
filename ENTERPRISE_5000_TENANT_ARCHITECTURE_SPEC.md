# Enterprise Architectural Specification: 5,000+ Multi-Tenant Scale

## Document Overview
- **Target Scale:** 5,000 Active Organizations (~250,000 Daily Active Users, 50,000,000+ Work Orders, 200,000,000+ Audit Logs)
- **Primary Tech Stack:** NestJS 10.x, Prisma 5.x, PostgreSQL 15+ (Supabase / Self-hosted), Redis 7.x, BullMQ, React 18, Vite
- **Document Status:** Approved Architectural Specification & Implementation Roadmap

---

## 1. Architectural Principles & Tenancy Model

### 1.1 Tenancy Isolation Pattern
- **Pattern:** Shared Database / Shared Schema with Discriminator Column (`organizationId`).
- **Enforcement:** Enforced at application layer via Node.js `AsyncLocalStorage` (`TenancyContext`) and Prisma client extension (`prisma-extension.ts`).
- **Security Rule (Fail-Closed):** Any query or mutation executing on a `multiTenancyModels` entity without a verified `organizationId` in scope MUST immediately throw a `ForbiddenException` rather than executing globally.
- **Relational Integrity:** All relational foreign keys enforce composite constraints `[id, organizationId]` across related models.

---

## 2. Phase-by-Phase Technical Specifications

### Phase 1: Security Hardening & Fail-Closed Tenancy
1. **Prisma Extension Fail-Closed Isolation (`backend/src/prisma/prisma-extension.ts`):**
   - Invert the `isMultiTenant && organizationId` conditional to **Fail-Closed**.
   - If a query targets any entity in `multiTenancyModels` and `TenancyContext.tryGetOrganizationId()` returns `null`, throw an explicit exception:
     `ForbiddenException('TenantContextMissing: Denied query on multi-tenant entity without active organization context')`.
   - Provide an explicit bypass mechanism (`TenancyContext.runSystemBypass(...)`) strictly for verified system-level operations (e.g. system seeders, global maintenance scripts).
   - Replace redundant pre-flight `findFirst` checks on `update` and `delete` with atomic queries scoped by `[id, organizationId]`.

2. **Cloud Object Storage Provider (`backend/src/files/`):**
   - Replace local container disk storage (`os.tmpdir()`) with an S3-compatible cloud storage provider (supporting AWS S3, Supabase Storage, and MinIO).
   - Enforce tenant-namespaced object paths: `tenants/{organizationId}/{entityType}/{year}/{uuid}-{filename}`.
   - Serve private files via expiring pre-signed URLs (15-minute TTL) rather than streaming file bytes through the Node.js API process.

---

### Phase 2: Noisy Neighbor Protection & Distributed Throttling
1. **Tenant-Keyed Distributed Throttling (`backend/src/common/guards/custom-throttler.guard.ts`):**
   - Replace the IP-only throttling key with a compound tenant key:
     `tenant:${user.organizationId}:${user.id || 'anon'}` (falling back to `ip:${request.ip}` only for unauthenticated endpoints).
   - Prevent 500 corporate users behind an enterprise VPN / NAT gateway from exhausting a shared rate-limit bucket.
   - Store rate-limiting counters in Redis with distributed TTL expiration.

2. **Redis Session & Permission Caching (`backend/src/auth/jwt.strategy.ts`):**
   - Cache user membership, roles, and evaluated permission sets in Redis with key `session:${userId}:${organizationId}` and a 5-minute TTL.
   - Eliminate per-request relational database queries in `JwtStrategy.validate()`.
   - Invalidate cache instantly on role mutation or user deactivation.

---

### Phase 3: Background Jobs & Memory-Safe Schedulers
1. **Auto-Reorder Cron Refactor (`backend/src/purchase-orders/auto-reorder.service.ts`):**
   - Eliminate in-memory global `findMany` queries loading all parts across all 5,000 tenants into Node.js heap memory.
   - Refactor midnight cron to query distinct organization IDs that have `autoReorderEnabled` parts.
   - Process low-stock parts in paginated cursor batches (`take: 100`, `cursor: { id }`) with database-level threshold filtering (`quantity <= minQuantity`).

2. **Distributed Queue Architecture (BullMQ):**
   - Move scheduled cron tasks (`auto-reorder`, `preventive-maintenance`, `sla-monitors`) from standalone in-process loops to BullMQ worker queues.
   - Implement Redlock distributed leader election to prevent duplicate executions across horizontally scaled API pods.

---

### Phase 4: Database Scalability, Indexing & Connection Pooling
1. **AuditLog Schema & Indexing (`backend/prisma/schema.prisma`):**
   - Add essential composite indexes to `model AuditLog`:
     - `@@index([organizationId, createdAt])`
     - `@@index([organizationId, model, entityId])`
     - `@@index([organizationId, action])`
   - Plan declarative range partitioning on `AuditLog` by `createdAt` (monthly partitions).
   - Plan declarative hash partitioning on `WorkOrder` by `organizationId` (32 or 64 partitions).

2. **Connection Pooling Optimization (`backend/src/prisma/prisma.service.ts`):**
   - Suppress verbose `['query', 'info']` stdout logging in production.
   - Configure connection pool bounds (`connection_limit=20`, `pool_timeout=30`) compatible with Supavisor / PgBouncer in transaction mode (`port 6543`).

---

### Phase 5: Enterprise Identity & Asynchronous Offboarding
1. **SAML O(1) Configuration Routing (`backend/src/sso/sso.service.ts`):**
   - Pass tenant domain or slug in SAML `RelayState` to query the exact `SsoConfig` in O(1) time, eliminating the O(N) certificate loop across all database tenants.

2. **Asynchronous Legal Export & Chunked Tenant Purge:**
   - Migrate `exportOrganizationData()` to an asynchronous background worker streaming NDJSON records in chunks of 500 to a zipped S3 archive.
   - Refactor tenant purging to delete records in batches of 1,000 with sleep intervals (`pg_sleep(0.05)`) to eliminate database locks.

---

## 3. Verification & Acceptance Criteria
1. `npm run test` passes 100% across all test suites.
2. `npm run build` compiles cleanly with zero TypeScript errors.
3. No files written to local container disk; all uploads utilize cloud storage.
4. Auto-reorder and PM schedulers run with sub-150MB Node.js RAM footprint.
