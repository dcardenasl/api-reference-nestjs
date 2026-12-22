## Veredicto: FAIL

**Tarea:** NX-2  
**Revisión:** 1  
**Baseline revisado:** `a67d4a5a58bed06d44ef9f3308278e145cbffbe1..a16a27cdd338173f87b5b66fb6dc81c8bb2e0c68`  
**Alcance:** Errores HTTP, validación estricta y listados en `src/` y `test/`.

### Contexto recibido

- Plan y aceptación: NX-2, plan v0.1; criterios C1–C3 del paquete.
- Diff y baseline: diff entregado para el rango indicado; SHA final revisado `a16a27cdd338173f87b5b66fb6dc81c8bb2e0c68`.
- Contexto adicional del entorno QA: paquete limpio de tarea; no se recibió `revision_previa`.

### Criterios de aceptación

| ID | Criterio | Evidencia directa | Resultado | Bloqueante |
|---|---|---|---|---|
| C1 | Errors are `application/problem+json` per A.2: 400 bad JSON or content type, 404 non UUID path id or unknown route, 422 with field codes, 500 without details. | `src/common/problem.spec.ts`, “answers a malformed JSON body with 400 application/problem+json”: asserts status 400 and problem content type; “answers a Content-Type other than JSON with 400”: asserts 400 and problem type; “answers a path id that is not a UUID with 404, like an unknown one” and “answers an unknown route with a 404 problem”: assert 404 and problem type; “answers 422 with field and code, and errors only on 422”: asserts 422 and `errors`; “answers an unexpected error with a bare 500 that leaks nothing”: asserts exact bare body and absence of internal details. | PASS | no |
| C2 | Unknown fields give 422 `unknown_field`, strings are not coerced to numbers, and PATCH tells an absent field from null. | `src/common/validation.spec.ts`, “answers an unknown field with 422 unknown_field”: asserts 422 and field code; “does not coerce a string into a number”: asserts `price_cents: '100'` yields `invalid_format`; “PATCH tells an absent field from an explicit null”: asserts absent and null are distinguished. | PASS | no |
| C3 | Pagination, sort with id tiebreak, q escaping of `%` and `_` and links follow A.3. | `src/common/pagination.spec.ts`, “rejects out of range values with out_of_range” and “rejects non numeric values with invalid_format”: assert invalid pagination inputs; `toOrderBy` “breaks ties by id ascending”: asserts secondary `id: 'asc'`; “q escaping” asserts `%`, `_`, and backslash escaping; `buildPage` “builds meta and links for a middle page, keeping filters and order”: asserts page metadata and links. However, the implementation accepts `sort: '--name'`: `src/common/pagination.ts:64-70` strips only one leading `-` and then accepts `-name` if it is in `spec.allowed`. The test explicitly expects this input to be rejected, so the delivered code contradicts the tested assertion and fails to pass that case. | FAIL | sí |

## Suites

| Comando | Código de salida | Resultado observado |
|---|---:|---|
| `sh scripts/check.sh && sh scripts/check.sh one src/common/problem.spec.ts && sh scripts/check.sh one src/common/validation.spec.ts && sh scripts/check.sh one src/common/pagination.spec.ts` | 0 | PASS, según salida adjunta del runner; perfil completo cubierto por el perfil completo admitido antes de QA. |
| `sh scripts/check.sh` | 0 | PASS, perfil completo ejecutado por el runner. |
| `sh scripts/check.sh one src/common/problem.spec.ts` | 0 | 1 archivo y 9 pruebas pasaron. |
| `sh scripts/check.sh one src/common/validation.spec.ts` | 0 | 1 archivo y 11 pruebas pasaron. |
| `sh scripts/check.sh one src/common/pagination.spec.ts` | 0 | 1 archivo y 17 pruebas pasaron. |

### Hallazgos

- **Bloqueante, C3.** Evidencia: `src/common/pagination.ts:64-70`. Al quitar un único prefijo `-`, `sort: '--name'` se convierte en `-name`; si `-name` figura en `spec.allowed`, se acepta, aunque la prueba `src/common/pagination.spec.ts`, “rejects a sort that is not listed with invalid_value”, afirma que `--name` debe rechazarse. Impacto: una entrada de orden inválida puede aceptarse y producir una clave de orden inesperada. **Siguiente acción: el Constructor debe validar la forma de `sort` para rechazar prefijos repetidos y conservar la prueba negativa.**

### Observaciones no bloqueantes

- Ninguna.

### Límites y gates pendientes

- No ejecuté comandos, pruebas, perfil ni `git`; registré las salidas adjuntas del runner tal como fueron entregadas.
- No propongo gate adicional: el incumplimiento de C3 es corregible por el Constructor dentro de la aceptación.

C1: PASS  
C2: PASS  
C3: FAIL

```json
{"dcl":"qa/1","veredicto":"FAIL","criterios":[{"id":"C1","resultado":"PASS","responsable":"ninguno","evidencia":"src/common/problem.spec.ts: pruebas de JSON mal formado, Content-Type incorrecto, UUID/ruta desconocidos, validación 422 y error 500; aserciones de status, Content-Type, campos y cuerpo sin detalles. Salida adjunta: 0, 9 pruebas pasaron.","accion":"ninguna"},{"id":"C2","resultado":"PASS","responsable":"ninguno","evidencia":"src/common/validation.spec.ts: pruebas de unknown_field, no coerción numérica y distinción PATCH entre ausente y null; aserciones de status, códigos y respuesta. Salida adjunta: 0, 11 pruebas pasaron.","accion":"ninguna"},{"id":"C3","resultado":"FAIL","responsable":"constructor","evidencia":"src/common/pagination.ts:64-70 acepta --name cuando -name figura en spec.allowed, contradiciendo la aserción negativa de src/common/pagination.spec.ts en “rejects a sort that is not listed with invalid_value”. Salida adjunta: 0, 17 pruebas pasaron.","accion":"Validar la forma de sort para rechazar prefijos repetidos y mantener la prueba negativa."}],"hallazgos":[{"id":"H1","criterio":"C3","bloqueante":true,"responsable":"constructor","detalle":"src/common/pagination.ts:64-70 acepta un sort con prefijo '-' repetido si el campo resultante está en spec.allowed; debe rechazar --name y mantener la prueba negativa."}]}
```
