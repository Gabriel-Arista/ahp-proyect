# DecisionHub: IA + AHP Intelligent Decision Dashboard

Este repositorio contiene la arquitectura de una aplicación web para soporte de decisiones multicriterio. Combina **Inteligencia Artificial (Google Gemini)** y el **Proceso de Jerarquía Analítica (AHP - Analytic Hierarchy Process)** de manera estrictamente desacoplada.

El sistema ayuda a los tomadores de decisiones a estructurar problemas complejos, traducir preferencias cualitativas expresadas en lenguaje natural en fórmulas matemáticas estables y reproducibles, y documentar todo el razonamiento como evidencia auditable.

---

## Principios del Sistema

### 1. Separación Estricta de Responsabilidades
* **IA (Google Gemini)**: Interpreta el lenguaje natural, identifica la intención del usuario, propone configuraciones de fórmulas de utilidad, detecta supuestos del contexto y redacta explicaciones legibles del proceso. **No calcula pesos finales ni genera consistencia matemática directa.**
* **Motor Determinístico (AHP + Utility Engine)**: Realiza la validación, normalización de matrices, cálculo de autovalores de consistencia, evaluación de curvas y ordenamiento de alternativas de manera reproducible.

### 2. Flujo de Datos Inteligente sin Costo Excesivo de LLMs
Para resolver comparaciones en grandes volúmenes de alternativas sin incurrir en $O(n^2)$ consultas lentas y costosas a la IA:
1. La IA traduce la preferencia en lenguaje natural a una **fórmula de utilidad** paramétrica (ej. lineal, sigmoide o umbral).
2. El motor evalúa esta fórmula para cada alternativa dando un puntaje de utilidad determinista $u \in [0, 1]$.
3. Las comparaciones por pares AHP ($a_{ij}$) se calculan mediante un mapeo exponencial directo $a_{ij} = 9^{(u_i - u_j)}$. Esto elimina llamadas repetitivas al LLM y garantiza que la consistencia AHP sea óptima (CR = 0% para las comparaciones de alternativas).

---

## Arquitectura del Repositorio

El proyecto utiliza un monorepo administrado por **pnpm workspaces** para agrupar paquetes reutilizables y aplicaciones individuales:

```
ahp-dashboard/
├── apps/
│   ├── backend/             # Servidor Express.js + API Endpoints + DB JSON Local
│   └── dashboard/           # Frontend React + Vite + Tailwind CSS + Gráficos SVG
├── packages/
│   ├── shared/              # Interfaces TypeScript comunes y Modelos de Dominio
│   └── decision-core/       # Motor AHP, Motor de Utilidad, Traductor de Gemini y Reportes
├── package.json             # Scripts de control de monorepo
├── pnpm-workspace.yaml      # Configuración de workspaces de pnpm
└── tsconfig.json            # Configuración base de TypeScript
```

---

## Módulos Core

### 1. shared (`packages/shared`)
Define los tipos estáticos globales de TypeScript. Garantiza que la estructura de `Decision`, `Criterion`, `Alternative`, y `DecisionResult` sea consistente en todo el ecosistema.

### 2. decision-core (`packages/decision-core`)
* **`ahpEngine.ts`**: Implementa la matemática de autovectores AHP, cálculo de la Razón de Consistencia (CR), y el mapeo exponencial de utilidades a la escala AHP 1-9.
* **`utilityEngine.ts`**: Evalúa fórmulas matemáticas de utilidad de curvas como: *Linear*, *Inverse*, *Threshold*, *Target*, *Sigmoid*, y *Penalty*.
* **`aiInterpreter.ts`**: Coordina las solicitudes con el SDK `@google/generative-ai` para transformar el chat y los textos de preferencias en parámetros JSON limpios.
* **`reportEngine.ts`**: Compila el expediente de decisión en formato Markdown detallado.

### 3. backend (`apps/backend`)
* Expone rutas REST para CRUD de decisiones, criterios y alternativas.
* Integra base de datos en archivos locales JSON (`data/decisions.json`).
* Maneja los flujos conversacionales de elicitación interactiva con Gemini.

### 4. dashboard (`apps/dashboard`)
* Interfaz premium oscura con glassmorphism y flujos por pasos (Stepper).
* Sidebar conversacional para interactuar con la IA en tiempo real.
* Visualizador interactivo de curvas de utilidad mediante gráficos SVG dinámicos.

---

## Requisitos Previos

* **Node.js** (versión v18 o superior)
* **pnpm** (instalador global recomendado: `npm install -g pnpm`)

---

## Guía de Inicio Rápido

### 1. Clonar e Instalar Dependencias
Instala los paquetes en todo el monorepo en una sola operación:
```bash
pnpm install
```

### 2. Configurar Variables de Entorno
Crea un archivo `.env` en el directorio raíz o dentro de `apps/backend/` con tu API Key de Gemini:
```env
GEMINI_API_KEY=tu_api_key_de_google_gemini
PORT=5000
```
*Nota: Si no se proporciona una API Key, el sistema operará automáticamente en **Modo Sandbox / Local**, utilizando un motor heurístico de fallbacks simulados para que puedas probar la aplicación de inmediato sin costos.*

### 3. Ejecutar en Modo Desarrollo
Inicia el backend (puerto 5000) y el frontend de Vite (puerto 3000) en paralelo con un único comando:
```bash
pnpm dev
```

Abre tu navegador en: [http://localhost:3000](http://localhost:3000)

### 4. Compilar para Producción
Compila todas las librerías y aplicaciones web optimizadas:
```bash
pnpm build
```

---

## Contribución y Calidad
* Mantener los tipos actualizados en `packages/shared`.
* Las fórmulas del motor matemático (`decision-core`) deben permanecer puras y libres de dependencias de IA para garantizar su testabilidad.
* Todas las decisiones y transformaciones matemáticas se almacenan y documentan de forma inmutable en el informe de auditoría.
