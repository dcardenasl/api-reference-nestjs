# Informe de QA de tarea

## Veredicto: PASS

**Tarea:** NX-2  
**Revisión:** 2  
**Baseline revisado:** `a67d4a5a58bed06d44ef9f3308278e145cbffbe1..2a72863d14350b1af60fb4b806575f361f7595b4`  
**Alcance:** Errores HTTP, validación estricta y listados en `src/` y `test/`.

### Contexto recibido

- Plan y aceptación: NX-2, plan `docs/plan/2026-12-22-v0.1-implementacion.md`; criterios C1–C3 del paquete DCL.
- Diff y baseline: diff entregado para el baseline indicado arriba y el SHA revisado `2a72863d14350b1af60fb4b806575f361f7595b4`.
- Contexto adicional del entorno QA: revisión correctiva 2; el informe previo identificó H1 en C3. La corrección ahora rechaza prefijos `-` repetidos.

### Criterios de aceptación

| ID | Criterio | Evidencia directa | Resultado | Bloqueante |
|---|---|---|---|---|
| C1 | Errors are `application/problem+json` per A.2: 400 bad JSON or content type, 404 non UUID path id or unknown route, 422 with field codes, 500 without details. | `src/common/problem.spec.ts`, “answers a malformed JSON body with 400 application/problem+json”, “answers a Content-Type other than JSON with 400”, “answers a path id that is not a UUID with 404, like an unknown one”, “answers an unknown route with a 404 problem”, “answers 422 with field and code, and errors only on 422” y “answers an unexpected error with a bare 500 that leaks nothing”: aserciones sobre status, Content-Type, campos y cuerpo sin detalles. El código adjunto del runner para `sh scripts/check.sh one src/common/problem.spec.ts` es 0; 9 pruebas pasaron. Se conserva el PASS de la revisión anterior, pues la corrección afecta C3. | PASS | no |
| C2 | Unknown fields give 422 `unknown_field`, strings are not coerced to numbers, and PATCH tells an absent field from null. | `src/common/validation.spec.ts`, “answers an unknown field with 422 unknown_field”, “does not coerce a string into a number” y “PATCH tells an absent field from an explicit null”: aserciones sobre status, códigos de error y respuestas que distinguen ausente de null. El código adjunto del runner para `sh scripts/check.sh one src/common/validation.spec.ts` es 0; 11 pruebas pasaron. Se conserva el PASS de la revisión anterior, pues la corrección afecta C3. | PASS | no |
| C3 | Pagination, sort with id tiebreak, q escaping of `%` and `_` and links follow A.3. | `src/common/pagination.spec.ts`, “rejects a repeated - prefix even when the field with a dash is allowed”: comprueba que `--name` y `---name` lanzan `ValidationException`, y que `-name` se acepta cuando corresponde. `src/common/pagination.ts:64-78` elimina un prefijo y rechaza el resultado si aún empieza con `-`. Las pruebas “breaks ties by id ascending”, “escapes %, _ and the backslash” y “builds meta and links for a middle page, keeping filters and order” cubren desempate, escape y enlaces. El código adjunto del runner para `sh scripts/check.sh one src/common/pagination.spec.ts` es 0; 18 pruebas pasaron. | PASS | no |

## Suites

| Comando | Código de salida | Resultado observado |
|---|---:|---|
| `sh scripts/check.sh` | 0 | PASS; cubierto por el perfil completo, admitido antes de QA. |
| `sh scripts/check.sh one src/common/problem.spec.ts` | 0 | PASS; 1 archivo y 9 pruebas pasaron. |
| `sh scripts/check.sh one src/common/validation.spec.ts` | 0 | PASS; 1 archivo y 11 pruebas pasaron. |
| `sh scripts/check.sh one src/common/pagination.spec.ts` | 0 | PASS; 1 archivo y 18 pruebas pasaron. |

### Hallazgos

- H1, de la revisión anterior, está resuelto. La prueba negativa de `src/common/pagination.spec.ts`, “rejects a repeated - prefix even when the field with a dash is allowed”, cubre `--name` y `---name`; `src/common/pagination.ts:64-78` rechaza esos valores. No quedan hallazgos bloqueantes.

## Observaciones no bloqueantes

Ninguna.

## Límites y gates pendientes

- No ejecuté comandos, pruebas, el perfil ni `git`; registré las salidas adjuntas por el runner.
- No queda ningún punto de aceptación sin verificar; no propongo gates `Vxx-VERIFY`.

C1: PASS  
C2: PASS  
C3: PASS

```dcl.qa/1
{"dcl":"qa/1","veredicto":"PASS","criterios":[{"id":"C1","resultado":"PASS","responsable":"ninguno","evidencia":"src/common/problem.spec.ts: pruebas de JSON mal formado, Content-Type incorrecto, UUID y ruta desconocidos, 422 con códigos y 500 sin detalles; aserciones de status, Content-Type y cuerpo. Salida adjunta: sh scripts/check.sh one src/common/problem.spec.ts, código 0, 9 pruebas pasaron. PASS conservado de la revisión anterior porque la corrección afecta C3.","accion":"ninguna"},{"id":"C2","resultado":"PASS","responsable":"ninguno","evidencia":"src/common/validation.spec.ts: pruebas de unknown_field, no coerción numérica y PATCH ausente frente a null; aserciones de status, códigos y respuesta. Salida adjunta: sh scripts/check.sh one src/common/validation.spec.ts, código 0, 11 pruebas pasaron. PASS conservado de la revisión anterior porque la corrección afecta C3.","accion":"ninguna"},{"id":"C3","resultado":"PASS","responsable":"ninguno","evidencia":"src/common/pagination.spec.ts, “rejects a repeated - prefix even when the field with a dash is allowed”, comprueba el rechazo de --name y ---name. src/common/pagination.ts:64-78 rechaza el prefijo repetido. Las pruebas también comprueban desempate por id, escape de %, _ y enlaces. Salida adjunta: sh scripts/check.sh one src/common/pagination.spec.ts, código 0, 18 pruebas pasaron.","accion":"ninguna"}],"hallazgos":[{"id":"H1","criterio":"C3","bloqueante":true,"responsable":"constructor","detalle":"Resuelto: src/common/pagination.ts:64-78 rechaza sort con prefijo '-' repetido y src/common/pagination.spec.ts comprueba --name y ---name.","estado":"resuelto"}]}
```
