# api-reference-nestjs: Tareas

Contiene las colas activas y las colas preparadas para versiones planificadas. Lo completado vive en [ARCHIVES.md](ARCHIVES.md).
Reglas en el [protocolo de trabajo](docs/protocols/protocolo-trabajo.md).

## Siguiente paso

Preparar el plan de la versión v0.1 en `docs/plan/`.

## Cola activa

Aún no hay una versión en curso.

### v0.1: referencia NestJS

- [ ] **NX-6: Categorías y productos.** Plan: [v0.1](docs/plan/2026-12-22-v0.1-implementacion.md). Depende de: NX-4. Archivos: `src/`, `test/`. Aceptación: (1) The five category operations follow A.6, with 409 on duplicate name or delete with products, and audit each write. Pruebas: `sh scripts/check.sh one src/category/category.spec.ts`. (2) The five product operations follow A.6 with filters, sort and search, 409 on duplicate sku, 422 unknown_reference, and audit each write. Pruebas: `sh scripts/check.sh one src/product/product.spec.ts`. → `feat(catalog): add categories and products [NX-6]`
- [ ] **NX-7: Exportación asíncrona.** Plan: [v0.1](docs/plan/2026-12-22-v0.1-implementacion.md). Depende de: NX-6. Archivos: `src/`, `test/`. Aceptación: (1) POST products/exports answers 202 with Location; a job is visible only to its owner or an admin; result is 409 until succeeded. Pruebas: `sh scripts/check.sh one src/export/export.controller.spec.ts`. (2) A scheduled worker claims jobs with SKIP LOCKED, pages products by (created_at, id) not offset, fails stale running jobs and finishes jobs left pending before a restart. Pruebas: `sh scripts/check.sh one src/export/export.worker.spec.ts`. (3) CSV follows RFC 4180 and A.6, quoting text values that start with = + - @ tab or CR with a leading single quote. Pruebas: `sh scripts/check.sh one src/export/csv.spec.ts`. → `feat(export): add asynchronous product export [NX-7]`
- [ ] **NX-8: Conformidad y entorno local.** Plan: [v0.1](docs/plan/2026-12-22-v0.1-implementacion.md). Depende de: NX-7. Archivos: `compose.yaml`, `scripts/`, `src/`, `test/`. Aceptación: (1) compose.yaml starts PostgreSQL 19 with the database, user and port of the default DATABASE_URL. Pruebas: `sh scripts/check.sh one src/compose.spec.ts`. (2) scripts/conformance.sh takes the spec repo path, migrates, builds, starts the app, runs conformance/run.sh unchanged, stops it and keeps its exit code. Pruebas: `sh scripts/check.sh one src/conformance-script.spec.ts`. → `test: add local database and conformance runner [NX-8]`
- [ ] **NX-9: Documentos públicos.** Plan: [v0.1](docs/plan/2026-12-22-v0.1-implementacion.md). Depende de: NX-8. Archivos: `README.md`, `LICENSE`, `SECURITY.md`, `CONTRIBUTING.md`, `docs/adr/`, `src/`. Aceptación: (1) README, in English, runs the API from a clean clone: install, compose, migrate, A.7 variables, start, gate and conformance. Pruebas: `sh scripts/check.sh one src/readme.spec.ts`. (2) LICENSE is MIT, SECURITY.md and CONTRIBUTING.md exist, and docs/adr records Prisma, the layer rule, the job queue and token design. Pruebas: `sh scripts/check.sh one src/public-docs.spec.ts`. → `docs: add readme decisions license and community files [NX-9]`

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
