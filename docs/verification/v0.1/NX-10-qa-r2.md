# Informe de QA de tarea

## Veredicto: PASS

**Tarea:** NX-10  
**Revisión:** 2  
**Baseline revisado:** `888a3a7df951f146cfa7162bdb7a8ddd13a41982..7365355b361ae36f681915fa9362265f20367623`  
**Alcance:** Detección de U+0000 en cuerpos y consultas; instrucciones de instalación de pnpm en README.

### Contexto recibido

- Plan y aceptación: NX-10, plan v0.1; los criterios recibidos son C1, C2 y C3.
- Diff y baseline: diff recibido para la entrega revisada, desde el baseline `888a3a7df951f146cfa7162bdb7a8ddd13a41982` hasta `7365355b361ae36f681915fa9362265f20367623`.
- Contexto adicional del entorno QA: revisión correctiva. La revisión previa registró H1 contra C1 por el recorrido de arrays raíz y la falta de evidencia de cobertura de todas las rutas de escritura, incluida auth.

### Criterios de aceptación

| ID | Criterio | Evidencia directa | Resultado | Bloqueante |
|---|---|---|---|---|
| C1 | U+0000 en cualquier string del body, anidado o no, devuelve 422 `invalid_format` en ese campo, nunca 500, en cada ruta de escritura, incluida auth. | `src/common/validation.spec.ts`, “answers U+0000 in a body string with 422 invalid_format on that field”: aserciones de status 422 y error `sku`/`invalid_format`; “finds U+0000 in nested values, in objects and in arrays” y “finds U+0000 in arrays nested in arrays and in objects in arrays”: aserciones de campos anidados y `invalid_format`; “answers a root array body that carries U+0000 with a 4xx, never 500”: aserción de status 400; “answers U+0000 in a PATCH body with 422 invalid_format”: aserciones de status 422 y error `name`/`invalid_format`. `src/auth/auth.controller.spec.ts`, “answers U+0000 in an auth body with 422 invalid_format on that field, never 500”: aserciones de status 422 y errores en `password` y `refresh_token` para login, refresh y logout. El runner adjunta salida PASS para `sh scripts/check.sh one src/common/validation.spec.ts` (16 pruebas). | PASS | no |
| C2 | U+0000 en `q` o cualquier otro valor textual de consulta devuelve 422 `invalid_format` en ese parámetro, nunca 500. | `src/common/pagination.spec.ts`, “rejects U+0000 in q and in any other text value with invalid_format”: aserciones de `errorsOf` para `q`, `category`, `sort` y valores array; “answers U+0000 in q with 422 invalid_format, not 500”: aserciones de status 422 y error `q`/`invalid_format`. El runner adjunta salida PASS para `sh scripts/check.sh one src/common/pagination.spec.ts` (20 pruebas). | PASS | no |
| C3 | README elimina corepack y explica instalar con npm la versión fijada de pnpm. | `src/readme.spec.ts`, “installs the pinned pnpm with npm and does not rely on corepack”: aserciones `not.toContain('corepack')` y `toContain` del comando `npm install --global` con el valor `packageManager`. El runner adjunta salida PASS para `sh scripts/check.sh one src/readme.spec.ts` (7 pruebas). | PASS | no |

## Suites

| Comando | Código de salida | Resultado observado |
|---|---:|---|
| `sh scripts/check.sh && sh scripts/check.sh one src/common/validation.spec.ts && sh scripts/check.sh one src/common/pagination.spec.ts && sh scripts/check.sh one src/readme.spec.ts` | 0 | PASS |
| `sh scripts/check.sh` | 0 | PASS; el runner indica que quedó cubierto por el perfil completo. |
| `sh scripts/check.sh one src/common/validation.spec.ts` | 0 | PASS; 1 archivo y 16 pruebas pasaron. |
| `sh scripts/check.sh one src/common/pagination.spec.ts` | 0 | PASS; 1 archivo y 20 pruebas pasaron. |
| `sh scripts/check.sh one src/readme.spec.ts` | 0 | PASS; 1 archivo y 7 pruebas pasaron. |

### Hallazgos

- Ninguno. H1 de la revisión previa queda resuelto: `src/common/validation.ts:126` ahora recorre explícitamente arrays y objetos, incluso cuando el valor de raíz es un array; además, las pruebas añadidas cubren arrays raíz y las rutas de auth login, refresh y logout.

## Observaciones no bloqueantes

- Ninguna.

## Límites y gates pendientes

- No ejecuté comandos; las salidas de las suites son las adjuntas por el runner.
- El perfil completo `sh scripts/check.sh` figura con código 0. El paquete no adjunta un resumen visible de sus casos, por lo que esta revisión basa C1, C2 y C3 en sus pruebas específicas y sus salidas adjuntas.
- No quedan puntos de aceptación sin verificar ni gates `Vxx-VERIFY` pendientes.

C1: PASS  
C2: PASS  
C3: PASS

```json
{
  "dcl": "qa/1",
  "veredicto": "PASS",
  "criterios": [
    {
      "id": "C1",
      "resultado": "PASS",
      "responsable": "ninguno",
      "evidencia": "src/common/validation.spec.ts, pruebas de strings simples, valores anidados, arrays raíz y PATCH; src/auth/auth.controller.spec.ts, prueba de login, refresh y logout. Sus aserciones comprueban los estados y errores indicados. El runner adjunta código 0 para sh scripts/check.sh one src/common/validation.spec.ts.",
      "accion": "ninguno"
    },
    {
      "id": "C2",
      "resultado": "PASS",
      "responsable": "ninguno",
      "evidencia": "src/common/pagination.spec.ts, prueba “rejects U+0000 in q and in any other text value with invalid_format” y prueba “answers U+0000 in q with 422 invalid_format, not 500”; el runner adjunta código 0 para sh scripts/check.sh one src/common/pagination.spec.ts.",
      "accion": "ninguno"
    },
    {
      "id": "C3",
      "resultado": "PASS",
      "responsable": "ninguno",
      "evidencia": "src/readme.spec.ts, prueba “installs the pinned pnpm with npm and does not rely on corepack”, con aserciones de ausencia de corepack y presencia del comando npm con la versión fijada; el runner adjunta código 0 para sh scripts/check.sh one src/readme.spec.ts.",
      "accion": "ninguno"
    }
  ],
  "hallazgos": [
    {
      "id": "H1",
      "criterio": "C1",
      "bloqueante": true,
      "responsable": "constructor",
      "detalle": "Resuelto: src/common/validation.ts recorre arrays en cualquier nivel y las pruebas cubren arrays raíz y las rutas de auth requeridas.",
      "estado": "resuelto"
    }
  ]
}
```
