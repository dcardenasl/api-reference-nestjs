## Veredicto: FAIL

**Tarea:** NX-10  
**Revisión:** 1  
**Baseline revisado:** `888a3a7df951f146cfa7162bdb7a8ddd13a41982..16beaf4449e5fdb88dc9d449858e8ee17b194c0d`  
**Alcance:** Validación de U+0000 en cuerpos y parámetros de consulta; instrucciones de instalación de pnpm en README.

### Contexto recibido

- Plan y aceptación: NX-10, según el plan de v0.1; cubre C1–C3.
- Diff y baseline: diff entregado por el runner; SHA revisado `16beaf4449e5fdb88dc9d449858e8ee17b194c0d`.
- Contexto adicional del entorno QA: ninguno.

### Criterios de aceptación

| ID | Criterio | Evidencia directa | Resultado | Bloqueante |
|---|---|---|---|---|
| C1 | U+0000 en cualquier string del body, incluido anidado, devuelve 422 `invalid_format` en ese campo en cada ruta de escritura, incluida auth. | `src/common/validation.spec.ts`, prueba “answers U+0000 in a body string with 422 invalid_format on that field”, aserciones `expect(response.status).toBe(422)` y `expect(response.body.errors).toMatchObject(...)`; prueba anidada “finds U+0000 in nested values, in objects and in arrays”, aserción `arrayContaining` para `extra.list.1`; prueba PATCH, aserciones de estado y error. Sin embargo, `src/common/validation.ts:126` recorre objetos mediante `Object.entries`, que no visita elementos de arrays en la raíz; la prueba cubre un array anidado dentro de un objeto, no un array raíz. Además, las pruebas citadas no demuestran cobertura de cada ruta de escritura ni de auth. | FAIL | sí |
| C2 | U+0000 en `q` o cualquier otro valor textual de consulta devuelve 422 `invalid_format` en ese parámetro, nunca 500. | `src/common/pagination.spec.ts`, prueba “rejects U+0000 in q and in any other text value with invalid_format”, aserciones `errorsOf(...)` para `q`, `category`, `sort` y valor array; prueba HTTP “answers U+0000 in q with 422 invalid_format, not 500”, aserciones de estado 422 y campo/código. `src/common/pagination.ts:69` inspecciona valores string y arrays de valores string. | PASS | no |
| C3 | README elimina corepack y explica instalar con npm la versión fijada de pnpm. | `src/readme.spec.ts`, prueba “installs the pinned pnpm with npm and does not rely on corepack”, aserciones `not.toContain('corepack')` y `toContain(\`npm install --global ${pinned}\`)`; el diff de `README.md` incluye el comando con `pnpm@11.1.2`. | PASS | no |

## Suites

| Comando | Código de salida | Resultado observado |
|---|---:|---|
| `sh scripts/check.sh && sh scripts/check.sh one src/common/validation.spec.ts && sh scripts/check.sh one src/common/pagination.spec.ts && sh scripts/check.sh one src/readme.spec.ts` | — | Comando de aceptación compuesto registrado en el paquete; sin salida individual adjunta. |
| `sh scripts/check.sh` | 0 | PASS; el runner indica “cubierto por el perfil completo, admitido antes de QA”. |
| `sh scripts/check.sh one src/common/validation.spec.ts` | 0 | PASS; 1 archivo y 14 pruebas pasaron. |
| `sh scripts/check.sh one src/common/pagination.spec.ts` | 0 | PASS; 1 archivo y 20 pruebas pasaron. |
| `sh scripts/check.sh one src/readme.spec.ts` | 0 | PASS; 1 archivo y 7 pruebas pasaron. |

### Hallazgos

- **Bloqueante, C1.** Evidencia: `src/common/validation.ts:126`; `Object.entries(value)` no recorre elementos cuando el valor de raíz es un array. El criterio requiere detectar U+0000 en cualquier string del body. Las pruebas adjuntas solo cubren un array anidado dentro de un objeto y no acreditan todas las rutas de escritura, incluida auth. **Impacto:** un string con U+0000 dentro de un array raíz puede no producir el error de validación previsto. **Siguiente acción: el Constructor** debe hacer que el recorrido visite elementos de arrays en cualquier nivel y añadir pruebas que comprueben el caso de array raíz y la cobertura requerida de rutas de escritura, incluida auth.

## Observaciones no bloqueantes

- Ninguna.

## Límites y gates pendientes

- No ejecuté comandos; las salidas registradas arriba son las adjuntas por el runner.
- El perfil completo figura con código de salida 0, pero no aporta evidencia visible específica de que todas las rutas de escritura, incluida auth, estén probadas para U+0000.
- Proponer gate `V01-VERIFY` para la cobertura de U+0000 en todas las rutas de escritura, incluida auth, si ese punto no queda verificado al corregir C1.

C1: FAIL  
C2: PASS  
C3: PASS

```json
{"dcl":"qa/1","veredicto":"FAIL","criterios":[{"id":"C1","resultado":"FAIL","responsable":"constructor","evidencia":"src/common/validation.ts:126: Object.entries no recorre elementos de arrays en la raíz; las pruebas de src/common/validation.spec.ts solo comprueban array anidado y no demuestran todas las rutas de escritura, incluida auth.","accion":"Recorrer elementos de arrays en cualquier nivel y añadir pruebas para array raíz y las rutas de escritura requeridas, incluida auth."},{"id":"C2","resultado":"PASS","responsable":"ninguno","evidencia":"src/common/pagination.spec.ts, prueba “rejects U+0000 in q and in any other text value with invalid_format” (errorsOf para q, category, sort y array) y “answers U+0000 in q with 422 invalid_format, not 500” (aserciones de status y error).","accion":"ninguno"},{"id":"C3","resultado":"PASS","responsable":"ninguno","evidencia":"src/readme.spec.ts, prueba “installs the pinned pnpm with npm and does not rely on corepack” (aserciones not.toContain('corepack') y toContain del comando npm con la versión fijada).","accion":"ninguno"}],"hallazgos":[{"id":"H1","criterio":"C1","bloqueante":true,"responsable":"constructor","detalle":"src/common/validation.ts:126 no recorre elementos de arrays en la raíz y las pruebas no acreditan todas las rutas de escritura, incluida auth. Corregir el recorrido y añadir las pruebas de cobertura requeridas."}]}
```
