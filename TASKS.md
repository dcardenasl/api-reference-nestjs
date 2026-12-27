# api-reference-nestjs: Tareas

Contiene las colas activas y las colas preparadas para versiones planificadas. Lo completado vive en [ARCHIVES.md](ARCHIVES.md).
Reglas en el [protocolo de trabajo](docs/protocols/protocolo-trabajo.md).

## Siguiente paso

v0.1.0 cerrada en `dev` (CHANGELOG, ROADMAP, ARCHIVES y [verificación](docs/verification/v0.1.md)). Pendiente, cada paso
con aprobación de David: commit `chore: release v0.1.0` como último de `dev`, PR de `dev` a `main`, merge, tag `v0.1.0`
sobre `main` y comprobación de `release.yml`. Después, David decide la próxima entrega.

## Cola activa

Vacía. La cola de v0.1 (NX-1 a NX-21) está archivada en [ARCHIVES.md](ARCHIVES.md).

### v0.2: contrato e imagen de producción

- [ ] **NX-22: Reglas nuevas del contrato.** Carril S. Plan: api-reference-spec docs/plan/2026-12-27-v0.2-implementacion.md. Requiere ARS-19 integrada en la spec. Archivos: `src/`, `CHANGELOG.md`. Aceptación: (1) q longer than 200 code points is 422 too_long on every list, and 200 is accepted. Pruebas: `sh scripts/check.sh one src/common/contract-rules.spec.ts`. (2) An empty category_id on product creation is 422 required; a non-UUID string stays invalid_format. Pruebas: `sh scripts/check.sh one src/common/contract-rules.spec.ts`. → `fix: follow the v0.2 contract rules [NX-22]`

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
