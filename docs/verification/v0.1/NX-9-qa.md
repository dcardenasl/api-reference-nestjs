## Veredicto: PASS

**Tarea:** NX-9  
**Revisión:** inicial  
**Baseline revisado:** `9f60ec38fda73a14db0851600020a3ca313f1fa7..6999476562c311f02ba24df8e7affc12d42c193b`  
**Alcance:** Documentos públicos, README y cuatro ADR descritos en C1 y C2.

### Contexto recibido

- Plan y aceptación: NX-9; plan [v0.1](docs/plan/2026-12-22-v0.1-implementacion.md).
- Diff y baseline: cambios de NX-9 según el diff entregado; SHA revisado `6999476562c311f02ba24df8e7affc12d42c193b`.
- Contexto adicional del entorno QA: ninguno.

### Criterios de aceptación

| ID | Criterio | Evidencia directa | Resultado | Bloqueante |
|---|---|---|---|---|
| C1 | README en inglés permite ejecutar el API desde un clon limpio: instalación, Compose, migraciones, variables A.7, inicio, gate y conformance. | `src/readme.spec.ts`, prueba `lists the steps to run the API from a clean clone, in order`: recoge las posiciones de `pnpm install`, `docker compose up`, `export DATABASE_URL`, `prisma migrate deploy`, `pnpm build`, `pnpm start:prod`, `sh scripts/check.sh` y `sh scripts/conformance.sh`, y comprueba que estén ordenadas. También `documents every A.7 variable with its defaults` comprueba las seis variables y valores requeridos. El runner reporta 6 pruebas aprobadas, código 0. | PASS | no |
| C2 | LICENSE es MIT, existen SECURITY.md y CONTRIBUTING.md, y docs/adr registra Prisma, la regla de capas, la cola de trabajos y el diseño de tokens. | `src/public-docs.spec.ts`: `LICENSE is the MIT license` comprueba el encabezado, copyright, texto de permiso y declaración “AS IS”; `SECURITY.md says how to report a vulnerability privately` comprueba reporte y privacidad; `CONTRIBUTING.md names the gate and the layer rule` comprueba gate y regla; `records %s` comprueba Prisma/TypeORM, dependency-cruiser, SKIP LOCKED/jobs y HS256/SHA-256; `records the token design with rotation, reuse detection and argon2id` comprueba esos detalles. El runner reporta 12 pruebas aprobadas, código 0. | PASS | no |

## Suites

| Comando | Código de salida | Resultado observado |
|---|---:|---|
| `sh scripts/check.sh` | 0 | PASS; cubierto por el perfil completo, admitido antes de QA. |
| `sh scripts/check.sh one src/readme.spec.ts` | 0 | PASS; 1 archivo y 6 pruebas aprobadas. |
| `sh scripts/check.sh one src/public-docs.spec.ts` | 0 | PASS; 1 archivo y 12 pruebas aprobadas. |

### Hallazgos

- Ninguno.

## Observaciones no bloqueantes

- Ninguna.

## Límites y gates pendientes

- No ejecuté comandos, pruebas ni `git`, según el procedimiento de QA. Las suites y sus resultados son los adjuntos por el runner.
- No quedan puntos de aceptación sin verificar; no se propone gate `Vxx-VERIFY`.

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
      "evidencia": "src/readme.spec.ts, pruebas `lists the steps to run the API from a clean clone, in order` y `documents every A.7 variable with its defaults`; runner: `sh scripts/check.sh one src/readme.spec.ts`, código 0, 6 pruebas aprobadas.",
      "accion": "ninguna"
    },
    {
      "id": "C2",
      "resultado": "PASS",
      "responsable": "ninguno",
      "evidencia": "src/public-docs.spec.ts, pruebas `LICENSE is the MIT license`, `SECURITY.md says how to report a vulnerability privately`, `CONTRIBUTING.md names the gate and the layer rule`, `records %s` y `records the token design with rotation, reuse detection and argon2id`; runner: `sh scripts/check.sh one src/public-docs.spec.ts`, código 0, 12 pruebas aprobadas.",
      "accion": "ninguna"
    }
  ],
  "hallazgos": []
}
```
