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

- [ ] **NX-24: Tamaño del pool por DB_POOL_SIZE.** Carril S. Plan: api-reference-spec docs/adr/0003-benchmark-method.md. Archivos: `src/common/`, `README.md`, `CHANGELOG.md`. Aceptación: (1) DB_POOL_SIZE sets the maximum connections of the PostgreSQL pool; unset or empty means 10, and a value that is not a positive integer stops startup. Pruebas: `sh scripts/check.sh one src/common/settings.spec.ts`. (2) The value reaches the pg adapter. Pruebas: `sh scripts/check.sh one src/common/prisma.service.spec.ts`. (3) The README documents the variable in the configuration table. Pruebas: `sh scripts/check.sh one src/readme.spec.ts`. → `feat: set the database pool size with DB_POOL_SIZE [NX-24]`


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
