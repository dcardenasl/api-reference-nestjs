# api-reference-nestjs: Tareas

Contiene las colas activas y las colas preparadas para versiones planificadas. Lo completado vive en [ARCHIVES.md](ARCHIVES.md).
Reglas en el [protocolo de trabajo](docs/protocols/protocolo-trabajo.md).

## Siguiente paso

Preparar el plan de la versión v0.1 en `docs/plan/`.

## Cola activa

Aún no hay una versión en curso.

### v0.1: referencia NestJS

- [ ] **NX-21: CI de publicación y enlaces públicos.** Carril S. Archivos: `.github/`, `README.md`. Aceptación: (1) quality.yml runs on pull requests to main and by hand; release.yml runs on v* tags and by hand with a tag input, and creates the GitHub Release from the CHANGELOG. Pruebas: `python3 .dcl/dcl.py workflow-check`, `grep -q 'tag:' .github/workflows/release.yml`. (2) quality.yml runs the full gate (verify), and README links point to https://github.com/dcardenasl/api-reference-spec with no relative or placeholder URL. Pruebas: `grep -q 'check.sh verify' .github/workflows/quality.yml`. → `ci: add quality and release workflows [NX-21]`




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
