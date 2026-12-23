# api-reference-nestjs: Snapshot

> Actualizado: 2026-12-22 · Lo escribe `cerrar-sesion`; lo lee `abrir-sesion` y `./dcl hoy`.
> Mantenerlo corto: esto no es un registro, es la forma de retomar en frío.

## Dónde quedé

v0.1 construida e integrada en `dev` (NX-1 a NX-10), con QA de versión en PASS. Sin publicar y sin remoto.
Detalle en [la verificación](docs/verification/v0.1.md).

`TASKS.md` todavía dice que falta el plan y no lista gates: no hay comando de `dcl` que actualice esas dos
secciones y no se edita a mano. El estado vigente es el de este archivo.

## Próximo paso

Decidir el gate V01-VERIFY-2 y, con eso, el cierre y la publicación de v0.1 (`ARCHIVES.md` se escribe ahí).

## Bloqueos

- (ninguno)

## Decisiones pendientes de David

- V01-VERIFY-2: cerrar v0.1 con el gate abierto o añadir antes el e2e de carreras.
- Publicación: crear el repositorio y hacer push no está autorizado.
- Contrato: `category_id` no UUID en el cuerpo (`invalid_format` o `unknown_reference`).

## Verificado y no verificado

- Verificado: `sh scripts/check.sh verify` (278 unitarias, 6 e2e) y conformidad 5 de 5.
- No verificado: carreras del catálogo como prueba automatizada (V01-VERIFY-2). La prueba de reinicio y de 1000
  productos de la exportación se hizo a mano y no está en `test/`.

## Comandos para retomar

```bash
git branch --show-current
git status --short
python3 .dcl/dcl.py doc-check
```
