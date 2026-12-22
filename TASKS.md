# api-reference-nestjs: Tareas

Contiene las colas activas y las colas preparadas para versiones planificadas. Lo completado vive en [ARCHIVES.md](ARCHIVES.md).
Reglas en el [protocolo de trabajo](docs/protocols/protocolo-trabajo.md).

## Siguiente paso

Preparar el plan de la versión v0.1 en `docs/plan/`.

## Cola activa

Aún no hay una versión en curso.

### v0.1: referencia NestJS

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
