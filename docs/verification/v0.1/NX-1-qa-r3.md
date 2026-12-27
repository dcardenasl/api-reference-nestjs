## Veredicto: PASS

**Tarea:** NX-1  
**Revisión:** r3  
**Baseline revisado:** `74fdaab691beacfb5dc60205b6d21452e69938bf..8464385047dc9d05de60d3050e4e057b9c3ea380`  
**Alcance:** Esquema y migración Prisma, servicio Prisma, configuración global, variables A.7, endpoint de salud y helper e2e con Testcontainers.

### Contexto recibido

- Plan y aceptación: NX-1, plan `docs/plan/2026-12-22-v0.1-implementacion.md`.
- Diff y baseline: archivos del alcance `prisma/`, `src/` y `test/`; SHA revisado `8464385047dc9d05de60d3050e4e057b9c3ea380`.
- Contexto adicional del entorno QA: paquete limpio del runner; sus salidas reportan pruebas y perfil completo con código 0. No se comprobó el checkout ni el origen o destino del commit.

### Criterios de aceptación

| ID | Criterio | Evidencia directa | Resultado | Bloqueante |
|---|---|---|---|---|
| C1 | `prisma/schema.prisma` y `migration 0001_init` crean las tablas, restricciones e índices únicos `lower()` de `reference-schema.sql`; `PrismaService` usa `@prisma/adapter-pg` y `DATABASE_URL`. | `src/common/schema.spec.ts`, prueba “has exactly the statements of reference-schema.sql”, aserción `expect(statements(migration)).toEqual(statements(reference))` (línea 25); prueba “keeps the CHECK constraints and the lower() unique indexes”, aserciones de índices y checks (líneas 44–61); prueba “maps every table…” (líneas 67–77) y “maps every column…” (líneas 79–95). El servicio construye `PrismaPg` con `settings.databaseUrl` en `src/common/prisma.service.ts` (líneas 8–12). La prueba de ese servicio está en `src/common/prisma.service.spec.ts`, “is built from the DATABASE_URL setting through the pg adapter…” (líneas 3–15); solo comprueba que se instancia y se desconecta. | PASS | no |
| C2 | `GET /api/v1/health` devuelve 200 y `{"status":"ok"}` sin token; `app.setup.ts` contiene la configuración global; los ajustes vienen de variables A.7; se añade helper e2e con Testcontainers `postgres:19` que aplica migraciones. | `src/health/health.controller.spec.ts`, prueba “returns 200…” (líneas 21–26), aserciones de estado y cuerpo (líneas 23–24); prueba del prefijo con petición a `/health` y aserción 404 (líneas 28–31). Usa `configureApp` (líneas 3, 14); `src/app.setup.ts` establece el prefijo (línea 5). `src/common/settings.spec.ts` comprueba variables requeridas y TTL por defecto (líneas 10–22), overrides (líneas 24–33) y entradas inválidas (líneas 35–43). `test/support/database.ts` inicia `postgres:19` (línea 12) y aplica los `migration.sql` ordenados (líneas 18–27); `test/app.e2e-spec.ts` usa `startDatabase` y configura la app (líneas 17–24). | PASS | no |

## Suites

| Comando | Código de salida | Resultado observado |
|---|---:|---|
| `sh scripts/check.sh` | 0 | PASS; perfil completo cubierto por el runner antes de QA. |
| `sh scripts/check.sh one src/common/schema.spec.ts` | 0 | PASS; 1 archivo y 7 pruebas pasaron. |
| `sh scripts/check.sh one src/health/health.controller.spec.ts` | 0 | PASS; 1 archivo y 2 pruebas pasaron. |

### Hallazgos

- Ninguno.

## Observaciones no bloqueantes

- La prueba unitaria de `PrismaService` comprueba que la instancia se construye y se desconecta, pero no inspecciona directamente la configuración interna del adapter. El código visible sí crea `PrismaPg` con `settings.databaseUrl`; no se observa defecto respecto a C1.

## Límites y gates pendientes

- QA no ejecutó comandos, de acuerdo con el procedimiento. Las pruebas y el perfil completo se registran únicamente como salidas del runner.
- No quedan puntos de aceptación sin verificar que requieran gate `Vxx-VERIFY`.

C1: PASS  
C2: PASS

```json
{
  "dcl": "qa/1",
  "veredicto": "PASS",
  "criterios": [
    {
      "id": "C1",
      "resultado": "PASS",
      "responsable": "ninguno",
      "evidencia": "src/common/schema.spec.ts:25 compara las sentencias de migración y referencia; líneas 44–61 comprueban índices lower() y CHECK. src/common/prisma.service.ts:8-12 pasa settings.databaseUrl a PrismaPg. El runner reportó código 0 para la prueba de esquema.",
      "accion": "ninguna"
    },
    {
      "id": "C2",
      "resultado": "PASS",
      "responsable": "ninguno",
      "evidencia": "src/health/health.controller.spec.ts:23-24 comprueba estado 200 y cuerpo; src/app.setup.ts:5 configura el prefijo. src/common/settings.spec.ts:10-43 cubre variables y casos inválidos. test/support/database.ts:12,18-27 inicia postgres:19 y aplica migraciones. El runner reportó código 0 para la prueba de salud y el perfil completo.",
      "accion": "ninguna"
    }
  ],
  "hallazgos": []
}
```
