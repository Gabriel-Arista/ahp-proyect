# Roadmap Técnico de Desarrollo: AI + AHP Decision Dashboard

Este documento traza las fases incrementales para llevar este MVP/esqueleto estructurado a un entorno de producción completo.

---

## Estado Actual (Hito 1 - Entregables Iniciales)
* **Monorepo Configurado**: workspaces pnpm activos para desacoplar el motor, la UI y el backend.
* **Modelo de Dominio Tipado**: interfaces de datos completas en `@ahp-dashboard/shared`.
* **Motores Deterministas Completados**: `ahpEngine` y `utilityEngine` listos para resolver las fórmulas y matrices de comparación.
* **Integración de IA (Gemini)**: estructurada para traducción de intenciones, chat interactivo y resúmenes de auditoría.
* **Frontend y Backend**: layouts iniciales y API Express implementados con base de datos JSON local.

---

## Fase 2: Robustez de Datos y Persistencia Real
* **Persistencia PostgreSQL**: 
  - Diseñar el esquema relacional para PostgreSQL utilizando las tablas: `decisions`, `criteria`, `alternatives`, `preferences`, `chat_history` y `results`.
  - Configurar **Prisma ORM** en `apps/backend/` para reemplazar la lectura/escritura del archivo JSON local (`jsonDb.ts`).
* **Migraciones**: configurar scripts de migración automáticos para la base de datos en Docker.
* **Validaciones de Esquemas**: integrar `zod` o `joi` en el backend para validar las entradas de la API (criterios inválidos, números negativos en alternativas, etc.).

---

## Fase 3: Pruebas Unitarias del Motor AHP y Utilidades
* **Configuración de Tests**: agregar Jest o Vitest en `packages/decision-core/`.
* **Pruebas de Utilidad**:
  - Validar funciones límites (ej. valores fuera de min/max en lineal e inverso).
  - Comprobar divisiones por cero en curvas inversas.
* **Pruebas de AHP**:
  - Validar que matrices consistentes devuelvan un CR < 0.10.
  - Verificar el comportamiento del mapeo exponencial $9^{u_i - u_j}$ confirmando que la matriz de alternativas siempre arroje CR = 0.
  - Probar contra ejemplos académicos estándar de AHP para asegurar exactitud matemática de los autovectores.

---

## Fase 4: Refinamiento de la Interpretación IA (Gemini 1.5)
* **Ajuste de Prompts**: refinar los prompts de traducción en `aiInterpreter.ts` para que Gemini maneje jerga financiera, rangos numéricos complejos y escalas de tiempo variadas de forma consistente.
* **Structured Outputs**: forzar a Gemini a devolver el esquema JSON exacto mediante la API de salidas estructuradas del SDK de Google Gen AI.
* **Historial de Contexto**: enriquecer la memoria conversacional en la elicitación para que la IA proponga alternativas o criterios analizando las brechas del modelo actual.

---

## Fase 5: Dashboard e Interacciones Avanzadas
* **Gráficos Interactivos**: reemplazar las curvas SVG estáticas por gráficos de **Plotly.js** o **Recharts** para permitir al usuario arrastrar puntos y modificar la curva de utilidad de forma visual directa.
* **Asistencia por Voz**: agregar soporte experimental de Web Speech API para dictar preferencias por voz al chatbot de elicitación.
* **Gestión de Errores Visuales**: añadir alertas de inconsistencia en tiempo real si el usuario edita manualmente valores o matrices AHP en lugar de usar las fórmulas automáticas.

---

## Fase 6: Generación de Reportes PDF y Compartido
* **Generación PDF**: implementar un microservicio o biblioteca en Node (ej: `pdfkit` o `puppeteer`) para compilar el archivo Markdown del informe en un PDF de alta calidad con carátula institucional y gráficos incrustados.
* **Colaboración**: permitir generar enlaces públicos para compartir el informe de decisión en modo de solo lectura.

---

## Fase 7: Seguridad, Despliegue e Integración Final
* **Autenticación (Auth0 / JWT)**: proteger las sesiones de decisión por usuario.
* **Contenerización**: Dockerizar la aplicación completa (`docker-compose` para frontend, backend y base de datos postgres).
* **CI/CD**: configurar pipelines de GitHub Actions para correr pruebas automatizadas y realizar despliegues automáticos a servicios Cloud (Vercel, Render, AWS o GCP).
