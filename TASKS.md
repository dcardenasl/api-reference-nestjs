# api-reference-nestjs: Tareas

Contiene las colas activas y las colas preparadas para versiones planificadas. Lo completado vive en [ARCHIVES.md](ARCHIVES.md).
Reglas en el [protocolo de trabajo](docs/protocols/protocolo-trabajo.md).

## Siguiente paso

Preparar el plan de la versión v0.1 en `docs/plan/`.

## Cola activa

Aún no hay una versión en curso.

### v0.1: referencia NestJS

- [ ] **NX-10: Carácter nulo y README.** Plan: [v0.1](docs/plan/2026-12-22-v0.1-implementacion.md). Depende de: NX-9. Archivos: `src/`, `test/`, `README.md`. Aceptación: (1) U+0000 in any body string, nested or not, answers 422 invalid_format on that field, never 500, on every write route including auth. Pruebas: `sh scripts/check.sh one src/common/validation.spec.ts`. (2) U+0000 in q or any other text query value answers 422 invalid_format on that parameter, never 500. Pruebas: `sh scripts/check.sh one src/common/pagination.spec.ts`. (3) README drops corepack, absent from Node 26, and says to install the pinned pnpm with npm. Pruebas: `sh scripts/check.sh one src/readme.spec.ts`. → `fix: reject the nul character and correct the pnpm setup [NX-10]`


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
