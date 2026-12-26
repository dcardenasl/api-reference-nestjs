# api-reference-nestjs: Snapshot

> Actualizado: 2026-12-26 · Lo escribe `cerrar-sesion`; lo lee `abrir-sesion` y `./dcl hoy`.
> Mantenerlo corto: esto no es un registro, es la forma de retomar en frío.

## Dónde quedé

v0.1.0 cerrada documentalmente en `dev` (CHANGELOG, ROADMAP, ARCHIVES y `docs/verification/v0.1.md`), sin gates abiertos.
David aprobó la publicación como repositorio público de `dcardenasl`. Aún no hay commit de release, PR, merge ni tag.

## Próximo paso

Con aprobación de David, cada paso por separado: commit `chore: release v0.1.0` como último de `dev` (skill
`commit-flow`), PR de `dev` a `main` (skill `release`), merge, tag `v0.1.0` sobre `main` y comprobación de `release.yml`.

## Bloqueos

- (ninguno)

## Decisiones pendientes de David

- Aprobar, por separado, el commit de release, el merge a `main` y el tag `v0.1.0`.
- Próxima entrega del roadmap: por decidir. Ninguna versión planificada en este repo.
- Contrato: `category_id` no UUID en el cuerpo (`invalid_format` o `unknown_reference`), decisión que sigue abierta.

## Verificado y no verificado

- Verificado hoy (2026-12-26): `sh scripts/check.sh verify` con rc 0 (282 pruebas unitarias y 9 e2e, reglas de capas,
  formato); conformidad 5 de 5 contra `api-reference-spec` en `a68023e` (sin cambios de `openapi/` ni `conformance/`
  desde entonces), con PostgreSQL 19 de `compose.yaml` y `scripts/conformance.sh`.
- No verificado: la prueba de reinicio y la de 1000 productos de la exportación se hicieron a mano y no están en `test/`.
  Los workflows de GitHub Actions (`quality.yml`, `release.yml`) no se han ejecutado: se verán en el PR a `main` y en el tag.

## Comandos para retomar

```bash
git branch --show-current
git status --short
python3 .dcl/dcl.py doc-check
```
