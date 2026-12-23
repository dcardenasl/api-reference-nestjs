# api-reference-nestjs: Snapshot

> Actualizado: 2026-12-22 · Lo escribe `cerrar-sesion`; lo lee `abrir-sesion` y `./dcl hoy`.
> Mantenerlo corto: esto no es un registro, es la forma de retomar en frío.

## Dónde quedé

v0.1 construida e integrada en `dev` (NX-1 a NX-10), con QA de versión en PASS y sin gates abiertos. Sin publicar y
sin remoto. Detalle en [la verificación](docs/verification/v0.1.md).

«Siguiente paso» de `TASKS.md` está desactualizado; el estado vigente es el de este archivo.

## Próximo paso

Decidir la publicación de v0.1 (`ARCHIVES.md` y el roadmap se actualizan ahí).

## Bloqueos

- (ninguno)

## Decisiones pendientes de David

- Publicación: crear el repositorio y hacer push no está autorizado.
- Contrato: `category_id` no UUID en el cuerpo (`invalid_format` o `unknown_reference`).

## Verificado y no verificado

- Verificado: `sh scripts/check.sh verify` (278 unitarias, 9 e2e) y conformidad 5 de 5 con la spec `428374b`.
- No verificado: la prueba de reinicio y de 1000 productos de la exportación se hizo a mano y no está en `test/`.

## Comandos para retomar

```bash
git branch --show-current
git status --short
python3 .dcl/dcl.py doc-check
```
