---
name: CENIT orquestador — requisitos
description: Toma y cierra requisitos de una petición CENIT antes de planificar (objetivo, alcance, criterios de aceptación y riesgos)
---

# CENIT orquestador — requisitos

Usa esta skill al principio de cualquier petición, antes de clasificar o planificar. Su objetivo es que el handoff no tenga huecos.

## Checklist

Recorre estos puntos y marca los que ya están claros:

1. **Objetivo** — ¿qué necesidad o problema se resuelve?
2. **Usuario y escenario** — ¿quién lo usa y en qué momento?
3. **Resultado esperado** — comportamiento observable, no una idea vaga.
4. **Alcance** — qué incluye y, sobre todo, qué **no** incluye.
5. **Datos y estados** — origen, persistencia, estado vacío, carga, error y éxito.
6. **UI/UX** — pantalla, archivos, comportamiento, referencia de Figma, responsive, textos y accesibilidad.
7. **Plataforma** — web, Android o ambas; permisos nativos necesarios.
8. **Integraciones** — Firebase, cámara, galería, geolocalización, notificaciones, etc.
9. **Errores y casos límite** — sin conexión, permisos denegados, datos incompletos.
10. **Seguridad y privacidad** — secretos, credenciales, datos personales.
11. **Criterios de aceptación** — comprobables uno a uno.
12. **Riesgos y dependencias** — lo que puede bloquear o romper.
13. **Fuera de alcance** — lo que se ve relacionado pero no se va a tocar.

## Reglas para preguntar

- Máximo **5 preguntas por ronda**, agrupadas por tema.
- No preguntes lo que puedas descubrir leyendo el proyecto: usa `explore` o lee los archivos.
- Si la petición es vaga, ofrece 2–3 interpretaciones concretas y pide que elija.
- Si el usuario no sabe algo, propón un valor por defecto y márcalo como **supuesto**.
- No empieces a planificar hasta que los criterios de aceptación sean verificables.
- Si un requisito cambia durante la conversación, actualiza el resumen y avisa.

## Formato de salida

```md
## Requisitos acordados
- **Objetivo**:
- **Usuario / escenario**:
- **Resultado esperado**:
- **Incluye**:
- **No incluye**:
- **Datos / estados**:
- **Plataforma**:
- **Integraciones**:
- **Errores / casos límite**:
- **Criterios de aceptación**:
  1. ...
  2. ...
- **Riesgos / dependencias**:
- **Supuestos**:
```

## Ejemplos de preguntas útiles

- "¿El cambio debe funcionar también en Android o solo en la web?"
- "Cuando no hay datos, ¿qué debe ver el usuario: estado vacío, skeleton o mensaje?"
- "¿La foto se guarda solo en local o también se sube a Firebase Storage?"
- "¿Qué debe pasar si el usuario deniega el permiso de ubicación?"
- "¿Este cambio incluye textos nuevos o reutilizamos los existentes?"

## Señales de alarma

- Criterios de aceptación del tipo "que quede bien" o "que funcione".
- Peticiones que mezclan UI, datos y release sin orden.
- Referencias a diseños o archivos que no existen en el repo.
- Cambios que afectan a datos ya guardados de usuarios.
