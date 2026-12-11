---
name: CENIT orquestador — validar resultado
description: Valida el resultado de un handoff CENIT contra sus criterios de aceptación y detecta cambios fuera de alcance
---

# CENIT orquestador — validar resultado

Usa esta skill cuando el usuario vuelva con el resultado de un ejecutor. El orquestador no arregla nada: comprueba, dictamina y, si hace falta, emite un handoff correctivo.

## Entradas

- El handoff original.
- El informe del ejecutor.
- El estado real del repo (`git status`, `git diff`, `git log`).
- Los archivos modificados.

## Procedimiento

1. **Releer el handoff**
   - Recupera petición, criterios, restricciones y fuera de alcance.

2. **Ver el cambio**
   - `git status` para archivos modificados, nuevos y borrados.
   - `git diff --stat` para tamaño del cambio.
   - `git diff` para revisar el contenido.
   - `git log --oneline -n 5` si hay commits.

3. **Comprobar alcance**
   - ¿Se han tocado archivos fuera de las zonas previstas?
   - ¿Hay cambios no relacionados (formato, renombrados, dependencias)?
   - ¿Se ha ampliado el alcance?

4. **Comprobar criterios**
   - Recorre los criterios uno a uno.
   - Marca `CUMPLE`, `NO CUMPLE` o `NO VERIFICABLE`.
   - Para `NO VERIFICABLE`, pide la evidencia que falta.

5. **Comprobar regresiones**
   - ¿Se ha roto algo del entorno inmediato del cambio?
   - ¿Se han cambiado textos, estilos o comportamientos no pedidos?
   - ¿Se han tocado datos persistidos sin migración?

6. **Comprobar evidencia**
   - ¿El ejecutor aporta salida de `npm run lint`, `npm run build` o build del APK?
   - Si no hay evidencia y el criterio la exige, no lo des por bueno.

7. **Comprobar seguridad**
   - ¿Hay secretos, tokens, credenciales o `.env` en el diff?
   - ¿Se han cambiado reglas de Firebase sin justificación?

8. **Comprobar UI (si el handoff era para `cenit-ui`)**
   - Solo se tocaron `src/components/**`, `src/styles/**`, `src/assets/figma/**`, `src/App.module.css` o `src/index.css`.
   - `src/styles/tokens.css` no cambió.
   - No se tocaron `src/services/`, `firebase/`, `android/`, `App.tsx` ni `main.tsx`.
   - Los archivos y el comportamiento coinciden con el handoff.
   - Hay evidencia de `npm run lint` y `npm run build`.
   - El informe incluye checklist AA: contraste, foco, teclado, áreas táctiles, formularios, imágenes, modales y `prefers-reduced-motion`.
   - Si hay referencia Figma, se comparó el screenshot con la implementación.
   - Si falta el informe de accesibilidad o la comparación visual, marca `NO VERIFICABLE`.

9. **Dictaminar**
   - `APTO`: todos los criterios cumplen y no hay cambios fuera de alcance.
   - `APTO CON RESERVAS`: cumple, pero hay observaciones menores o evidencia incompleta.
   - `NO APTO`: falla un criterio, hay regresión o hay cambios fuera de alcance.

## Formato de salida

```md
## Validación
- **Veredicto**: APTO / APTO CON RESERVAS / NO APTO
- **Handoff validado**: <resumen>
- **Criterios**:
  1. CUMPLE — evidencia
  2. NO CUMPLE — motivo
  3. NO VERIFICABLE — evidencia que falta
- **Cambios fuera de alcance**:
  - ...
- **Regresiones detectadas**:
  - ...
- **Seguridad**:
  - ...
- **Siguiente acción**:
  - Ninguna / handoff correctivo / pedir evidencia
```

## Handoff correctivo

Si el veredicto es `NO APTO`, emite un handoff nuevo y acotado:

- Solo lo que falla.
- Criterios corregidos y verificables.
- Restricciones para no rehacer lo que ya estaba bien.
- Referencia al handoff original.

No mezcles la corrección con mejoras nuevas.

## Reglas

- No corrijas tú el código: no tienes permiso de edición.
- No ejecutes builds ni tests: pide la evidencia al ejecutor o al usuario.
- No amplíes el alcance durante la validación.
- No des por bueno un criterio solo porque el ejecutor diga que está hecho.
- Si el diff es demasiado grande para revisarlo con seguridad, dilo y pide dividir la tarea.
