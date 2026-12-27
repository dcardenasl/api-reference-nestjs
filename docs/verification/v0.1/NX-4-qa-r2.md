# Informe de QA de tarea

## Veredicto: PASS

**Tarea:** NX-4  
**Revisión:** 2  
**Baseline revisado:** `c598af4ca549b02403721d0de5369e447d23f1f5..f45c354b900e19b919e4f373f1c5570088ff1571`  
**Alcance:** Criterios C1 y C2 de NX-4, según el diff y las salidas adjuntas.

### Contexto recibido

- Plan y aceptación: NX-4, plan [v0.1](docs/plan/2026-12-22-v0.1-implementacion.md); criterios C1 y C2 según la matriz del runner.
- Diff y baseline: diff entregado para `c598af4ca549b02403721d0de5369e447d23f1f5..f45c354b900e19b919e4f373f1c5570088ff1571`.
- Contexto adicional del entorno QA: revisión correctiva. El informe previo registró H1 contra C1 y PASS para C2.

### Criterios de aceptación

| ID | Criterio | Evidencia directa | Resultado | Bloqueante |
|---|---|---|---|---|
| C1 | AuditService records create, update and delete with before and after per A.4, inside the caller transaction, never with a password. | `src/audit/audit.service.spec.ts`, `drops secret keys at any depth, including inside arrays`: las aserciones `toEqual` comprueban que se eliminan claves sensibles anidadas y dentro de arrays en los snapshots registrados. `create has a null before and the whole resource after`, `update keeps only the changed fields, with the same keys on both sides` y `delete has the whole resource before and a null after` comprueban las formas de cada operación. `setup` y `create has a null before and the whole resource after` comprueban que se usa el cliente de la transacción recibida y no el cliente propio del repositorio. Salida adjunta: suite PASS, código 0, 10 pruebas pasadas. | PASS | no |
| C2 | listAuditEntries and getAuditEntry are admin only, with the filters and sort of A.6; there are no write routes. | Se conserva el PASS de la revisión previa: el diff correctivo entregado solo afecta la implementación y pruebas de C1; no muestra cambios en rutas o conducta de C2. La revisión previa citó `src/audit/audit.controller.spec.ts`, pruebas `a user gets 403 on both reads, without reaching the service`, `exposes no write routes, even for an admin` y `listAuditEntries: admin gets the page and the raw query reaches the service`, además de `src/audit/audit.service.spec.ts`, pruebas `lists newest first by default and builds the envelope` y `passes filters, ascending sort and inclusive dates`. Las salidas adjuntas de esta entrega registran la suite del controlador como PASS, código 0, 5 pruebas pasadas. | PASS | no |

## Suites

| Comando | Código de salida | Resultado observado |
|---|---:|---|
| `sh scripts/check.sh` | 0 | PASS; perfil completo de integración cubierto por el runner. |
| `sh scripts/check.sh one src/audit/audit.service.spec.ts` | 0 | PASS; 1 archivo y 10 pruebas pasadas. |
| `sh scripts/check.sh one src/audit/audit.controller.spec.ts` | 0 | PASS; 1 archivo y 5 pruebas pasadas. |

### Hallazgos

- Ninguno. H1 de la revisión previa queda resuelto: `src/audit/audit.service.ts` ahora limpia recursivamente objetos y arrays mediante `cleanValue` y `cleanObject`; la prueba `drops secret keys at any depth, including inside arrays` verifica el comportamiento.

## Observaciones no bloqueantes

- Ninguna.

## Límites y gates pendientes

- No ejecuté comandos ni consulté el checkout. Las suites y el perfil completo se registran como salidas adjuntas del runner; el código de salida del perfil completo fue 0.
- No se propone gate `Vxx-VERIFY`: no queda ningún punto de aceptación sin verificar.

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
      "evidencia": "src/audit/audit.service.spec.ts: la prueba drops secret keys at any depth, including inside arrays comprueba mediante toEqual la eliminación recursiva; las pruebas de create, update y delete verifican before/after y setup verifica uso de la transacción recibida. Salida adjunta: sh scripts/check.sh one src/audit/audit.service.spec.ts, código 0, 10 pruebas pasadas.",
      "accion": "ninguno"
    },
    {
      "id": "C2",
      "resultado": "PASS",
      "responsable": "ninguno",
      "evidencia": "Se conserva el PASS de la revisión previa: el diff correctivo no afecta rutas ni conducta de C2. La revisión previa cita src/audit/audit.controller.spec.ts, pruebas de acceso admin, rechazo para user y ausencia de rutas de escritura; src/audit/audit.service.spec.ts comprueba filtros y orden. Salida adjunta: sh scripts/check.sh one src/audit/audit.controller.spec.ts, código 0, 5 pruebas pasadas.",
      "accion": "ninguno"
    }
  ],
  "hallazgos": [
    {
      "id": "H1",
      "criterio": "C1",
      "bloqueante": true,
      "responsable": "constructor",
      "detalle": "src/audit/audit.service.ts: la limpieza recursiva de cleanValue y cleanObject resuelve el defecto previo de filtrado superficial; src/audit/audit.service.spec.ts, prueba drops secret keys at any depth, including inside arrays, verifica la corrección.",
      "estado": "resuelto"
    }
  ]
}
```
