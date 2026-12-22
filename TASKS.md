# api-reference-nestjs: Tareas

Contiene las colas activas y las colas preparadas para versiones planificadas. Lo completado vive en [ARCHIVES.md](ARCHIVES.md).
Reglas en el [protocolo de trabajo](docs/protocols/protocolo-trabajo.md).

## Siguiente paso

Preparar el plan de la versión v0.1 en `docs/plan/`.

## Cola activa

Aún no hay una versión en curso.

### v0.1: referencia NestJS

- [ ] **NX-1: Esquema, configuración y salud.** Plan: [v0.1](docs/plan/2026-12-22-v0.1-implementacion.md). Archivos: `src/`, `test/`, `prisma/`. Aceptación: (1) prisma/schema.prisma and migration 0001_init create the tables, constraints and lower() unique indexes of reference-schema.sql; PrismaService uses @prisma/adapter-pg and DATABASE_URL. Pruebas: `sh scripts/check.sh one src/common/schema.spec.ts`. (2) GET /api/v1/health returns 200 {"status":"ok"} without token; app.setup.ts holds the global config; settings come from the A.7 variables. Add an e2e helper with Testcontainers postgres:19 that applies migrations. Pruebas: `sh scripts/check.sh one src/health/health.controller.spec.ts`. → `feat: add database schema health and configuration [NX-1]`
- [ ] **NX-2: Errores, validación estricta y listados.** Plan: [v0.1](docs/plan/2026-12-22-v0.1-implementacion.md). Depende de: NX-1. Archivos: `src/`, `test/`. Aceptación: (1) Errors are application/problem+json per A.2: 400 bad JSON or content type, 404 non UUID path id or unknown route, 422 with field codes, 500 without details. Pruebas: `sh scripts/check.sh one src/common/problem.spec.ts`. (2) Unknown fields give 422 unknown_field, strings are not coerced to numbers, and PATCH tells an absent field from null. Pruebas: `sh scripts/check.sh one src/common/validation.spec.ts`. (3) Pagination, sort with id tiebreak, q escaping of % and _ and links follow A.3. Pruebas: `sh scripts/check.sh one src/common/pagination.spec.ts`. → `feat: add problem details strict validation and pagination [NX-2]`
- [ ] **NX-3: Autenticación y admin inicial.** Plan: [v0.1](docs/plan/2026-12-22-v0.1-implementacion.md). Depende de: NX-2. Archivos: `src/`, `test/`. Aceptación: (1) login returns both tokens; bad, unknown or inactive credentials give the same 401; 401 has WWW-Authenticate Bearer; only health, login and refresh are public; logout needs a token. Pruebas: `sh scripts/check.sh one src/auth/auth.controller.spec.ts`. (2) refresh locks the token row and rotates it, reuse revokes the family and the revocation is committed; only the SHA-256 is stored; passwords use argon2id. Pruebas: `sh scripts/check.sh one src/auth/auth.service.spec.ts`. (3) With no users the app creates the admin from ADMIN_EMAIL and ADMIN_PASSWORD; JWT_SECRET under 32 characters stops startup. Pruebas: `sh scripts/check.sh one src/auth/bootstrap.spec.ts`. → `feat(auth): add jwt login refresh rotation and logout [NX-3]`
- [ ] **NX-4: Auditoría.** Plan: [v0.1](docs/plan/2026-12-22-v0.1-implementacion.md). Depende de: NX-3. Archivos: `src/`, `test/`. Aceptación: (1) AuditService records create, update and delete with before and after per A.4, inside the caller transaction, never with a password. Pruebas: `sh scripts/check.sh one src/audit/audit.service.spec.ts`. (2) listAuditEntries and getAuditEntry are admin only, with the filters and sort of A.6; there are no write routes. Pruebas: `sh scripts/check.sh one src/audit/audit.controller.spec.ts`. → `feat(audit): add audit trail and admin queries [NX-4]`
- [ ] **NX-5: Usuarios, perfil y último admin.** Plan: [v0.1](docs/plan/2026-12-22-v0.1-implementacion.md). Depende de: NX-4. Archivos: `src/`, `test/`. Aceptación: (1) Admin user operations follow A.6: no self demote, disable or delete; 409 rather than leave no active admin, locking admin rows FOR NO KEY UPDATE; blank email is 422; writes are audited. Pruebas: `sh scripts/check.sh one src/user/user.service.spec.ts`. (2) users/me reads and updates the own profile; role, email or active are unknown fields; a wrong current_password is 422; a user gets 403 on admin routes. Add an e2e test with two concurrent mutual demotions. Pruebas: `sh scripts/check.sh one src/user/user.controller.spec.ts`. → `feat(user): add user management and own profile [NX-5]`
- [ ] **NX-6: Categorías y productos.** Plan: [v0.1](docs/plan/2026-12-22-v0.1-implementacion.md). Depende de: NX-4. Archivos: `src/`, `test/`. Aceptación: (1) The five category operations follow A.6, with 409 on duplicate name or delete with products, and audit each write. Pruebas: `sh scripts/check.sh one src/category/category.spec.ts`. (2) The five product operations follow A.6 with filters, sort and search, 409 on duplicate sku, 422 unknown_reference, and audit each write. Pruebas: `sh scripts/check.sh one src/product/product.spec.ts`. → `feat(catalog): add categories and products [NX-6]`
- [ ] **NX-7: Exportación asíncrona.** Plan: [v0.1](docs/plan/2026-12-22-v0.1-implementacion.md). Depende de: NX-6. Archivos: `src/`, `test/`. Aceptación: (1) POST products/exports answers 202 with Location; a job is visible only to its owner or an admin; result is 409 until succeeded. Pruebas: `sh scripts/check.sh one src/export/export.controller.spec.ts`. (2) A scheduled worker claims jobs with SKIP LOCKED, pages products by (created_at, id) not offset, fails stale running jobs and finishes jobs left pending before a restart. Pruebas: `sh scripts/check.sh one src/export/export.worker.spec.ts`. (3) CSV follows RFC 4180 and A.6, quoting text values that start with = + - @ tab or CR with a leading single quote. Pruebas: `sh scripts/check.sh one src/export/csv.spec.ts`. → `feat(export): add asynchronous product export [NX-7]`

## Versiones planificadas

Las versiones aprobadas cuyo plan está listo pueden tener una cola preparada aquí. No es ejecutable hasta que David apruebe iniciar la versión y se cumplan sus dependencias.

<!-- Formato de una cola:

### v0.1: <entrega>

Plan: docs/plan/<fecha>-v0.1-implementacion.md · ADR: docs/adr/0001-<tema>.md · Roadmap: ROADMAP.md

- [ ] **ABC-1: Título corto.** Depende de: nada. Casos: C1, C2. Archivos: src/...
      → feat(scope): subject in english
-->

## Gates externos abiertos

Verificaciones que no se pudieron ejecutar. Se cierran solo con evidencia escrita.
Revisión en cada release con `dcl gate-report`.

(ninguno)

<!-- Formato de un gate:

- [ ] **V01-VERIFY: Qué falta verificar.** **Pendiente, sin evidencia:** motivo y cómo se cerrará.
-->
