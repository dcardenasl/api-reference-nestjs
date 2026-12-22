## Veredicto: FAIL

**Tarea:** NX-4  
**Revisión:** 1  
**Baseline revisado:** `c598af4ca549b02403721d0de5369e447d23f1f5..9d2a601a98a6b23938101017de65bacfc82dc30e`  
**Alcance:** Auditoría de los criterios C1 y C2 de NX-4, según el diff y las salidas adjuntas.

### Contexto recibido

- Plan y aceptación: NX-4 del plan `docs/plan/2026-12-22-v0.1-implementacion.md`; criterios recibidos en el paquete.
- Diff y baseline: diff entregado para el baseline indicado y el SHA revisado `9d2a601a98a6b23938101017de65bacfc82dc30e`.
- Contexto adicional del entorno QA: no se recibió el contenido del plan ni las definiciones de A.4 y A.6. No se verificó su conformidad documental.

### Criterios de aceptación

| ID | Criterio | Evidencia directa | Resultado | Bloqueante |
|---|---|---|---|---|
| C1 | AuditService records create, update and delete with before and after per A.4, inside the caller transaction, never with a password. | `src/audit/audit.service.spec.ts`, prueba `never stores a password or its hash`: la aserción comprueba que la serialización de los argumentos no coincida con `/pass|argon2|secret-secret|old|"new"|"y"/i`; también comprueba el resultado de `changes` en la actualización. `src/audit/audit.service.ts:57-64`: `clean` inspecciona solo las claves del nivel superior y copia los valores anidados sin limpiarlos. Un snapshot con, por ejemplo, `{ profile: { password: "secret" } }` conserva la contraseña. | FAIL | sí |
| C2 | listAuditEntries and getAuditEntry are admin only, with the filters and sort of A.6; there are no write routes. | `src/audit/audit.controller.spec.ts`, prueba `a user gets 403 on both reads, without reaching the service`: aserciones de estado 403 y de que `service.list` y `service.get` no fueron llamados. Prueba `exposes no write routes, even for an admin`: aserción `expect(response.status).toBe(404)` para POST, PUT, PATCH y DELETE sobre ambas rutas. Prueba `listAuditEntries: admin gets the page and the raw query reaches the service`: aserción de argumentos de `service.list`. Filtros y orden: `src/audit/audit.service.spec.ts`, pruebas `lists newest first by default and builds the envelope` y `passes filters, ascending sort and inclusive dates`; sus aserciones verifican los filtros, dirección y límites enviados al repositorio. | PASS | no |

## Suites

| Comando | Código de salida | Resultado observado |
|---|---:|---|
| `sh scripts/check.sh` | 0 | PASS, perfil completo cubierto antes de QA. |
| `sh scripts/check.sh one src/audit/audit.service.spec.ts` | 0 | PASS, 1 archivo y 9 pruebas pasaron. |
| `sh scripts/check.sh one src/audit/audit.controller.spec.ts` | 0 | PASS, 1 archivo y 5 pruebas pasaron. |

### Hallazgos

- **Bloqueante, C1.** Evidencia: `src/audit/audit.service.ts:57-64`. `clean` elimina claves sensibles solo en el primer nivel; conserva credenciales bajo objetos anidados, por lo que el registro aún puede almacenar una contraseña. La prueba `never stores a password or its hash` solo suministra claves sensibles de nivel superior y no detecta ese caso. **Impacto:** no se cumple la condición de que nunca se registre una contraseña. **Siguiente acción: el Constructor** debe limpiar recursivamente los snapshots antes de escribirlos y cubrir claves sensibles anidadas en la prueba.

## Observaciones no bloqueantes

- El paquete no incluye el contenido de A.4 ni A.6. Las referencias a esos apartados no se pudieron contrastar con el plan; el juicio se limita a los criterios recibidos y al código y pruebas del diff.

## Límites y gates pendientes

- No se ejecutaron comandos ni se consultó el checkout; las suites se registran como salidas adjuntas del runner.
- Gate propuesto: `V01-VERIFY`, para contrastar la implementación y sus pruebas con el contenido de A.4 y A.6 cuando el plan esté disponible.

C1: FAIL  
C2: PASS

```json
{
  "dcl": "qa/1",
  "veredicto": "FAIL",
  "criterios": [
    {
      "id": "C1",
      "resultado": "FAIL",
      "responsable": "constructor",
      "evidencia": "src/audit/audit.service.ts:57-64: clean solo recorre las claves del nivel superior y copia valores anidados sin limpiar; la prueba never stores a password or its hash solo comprueba claves de nivel superior.",
      "accion": "Limpiar recursivamente los snapshots para eliminar claves sensibles anidadas y añadir una prueba que compruebe ese caso."
    },
    {
      "id": "C2",
      "resultado": "PASS",
      "responsable": "ninguno",
      "evidencia": "src/audit/audit.controller.spec.ts, pruebas a user gets 403 on both reads, without reaching the service; exposes no write routes, even for an admin; y listAuditEntries: admin gets the page and the raw query reaches the service. src/audit/audit.service.spec.ts, pruebas lists newest first by default and builds the envelope y passes filters, ascending sort and inclusive dates. Las aserciones verifican roles, ausencia de rutas de escritura, filtros y orden.",
      "accion": "ninguno"
    }
  ],
  "hallazgos": [
    {
      "id": "H1",
      "criterio": "C1",
      "bloqueante": true,
      "responsable": "constructor",
      "detalle": "src/audit/audit.service.ts:57-64 limpia claves sensibles solo en el nivel superior y permite almacenar contraseñas en objetos anidados; la prueba actual no cubre esa entrada."
    }
  ]
}
```
