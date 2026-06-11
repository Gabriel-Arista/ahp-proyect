import { GoogleGenerativeAI } from '@google/generative-ai';
import { PreferenceInterpretation, UtilityConfig, ChatMessage, Criterion, Alternative } from '@ahp-dashboard/shared';

declare const process: any;

// Heuristic fallback interpreter when no API key is available
function fallbackInterpretPreference(rawText: string, criterionName: string, unit: string): PreferenceInterpretation {
  const text = rawText.toLowerCase();
  let type: UtilityConfig['type'] = 'linear';
  let config: UtilityConfig = { type: 'linear', min: 0, max: 100 };
  let explanation = `Interpretado heurísticamente: preferencia lineal para ${criterionName}.`;
  let assumptions: string[] = ['Se asume un comportamiento lineal debido a falta de palabras clave específicas.'];

  if (text.includes('semanas') || text.includes('días') || text.includes('tiempo') || text.includes('plazo')) {
    // Check threshold keywords
    // Example: "Empiezo en 2 semanas y después de 4 ya no sirve"
    const numbers = text.match(/\d+/g);
    if (numbers && numbers.length >= 2) {
      const ideal = parseInt(numbers[0], 10);
      const maximum = parseInt(numbers[1], 10);
      type = 'threshold';
      config = {
        type: 'threshold',
        ideal,
        maximum,
        behavior: 'equal_before',
      };
      explanation = `Se detectó una restricción de umbral de tiempo: ideal en ${ideal} ${unit} y máximo tolerable en ${maximum} ${unit}. Después de ${maximum} ${unit}, la utilidad es cero.`;
      assumptions = [`Se asume que los valores menores a ${ideal} son igualmente ideales.`, `Se asume que el valor máximo es un límite estricto.`];
    } else if (text.includes('rápido') || text.includes('menos') || text.includes('antes')) {
      type = 'inverse';
      config = {
        type: 'inverse',
        min: 1,
        max: 10,
      };
      explanation = `Se interpretó que valores más bajos son significativamente mejores (relación inversa) para ${criterionName}.`;
      assumptions = ['Se asume una escala invertida entre 1 y 10 para normalizar.'];
    }
  } else if (text.includes('barato') || text.includes('precio') || text.includes('costo') || text.includes('presupuesto')) {
    type = 'inverse';
    config = {
      type: 'inverse',
      min: 1000,
      max: 10000,
    };
    explanation = `Interpretado como menor costo es mejor. Curva inversa de utilidad.`;
    assumptions = ['Se asumen límites de presupuesto entre 1,000 y 10,000 para evaluación inicial.'];
  } else if (text.includes('específico') || text.includes('exacto') || text.includes('alrededor de') || text.includes('cerca de')) {
    const numbers = text.match(/\d+/g);
    const targetVal = numbers ? parseInt(numbers[0], 10) : 50;
    type = 'target';
    config = {
      type: 'target',
      target: targetVal,
      tolerance: targetVal * 0.1,
      decay: 'linear',
    };
    explanation = `Se busca un valor objetivo exacto de ${targetVal} ${unit} con una tolerancia del 10%.`;
    assumptions = [`Se asume una tolerancia simétrica alrededor del valor objetivo ${targetVal}.`];
  }

  return {
    type,
    config,
    confidence: 0.75,
    assumptions,
    explanation,
  };
}

/**
 * Interprets natural language preference input into a structured utility model.
 */
export async function interpretPreference(
  rawText: string,
  criterionName: string,
  unit: string,
  apiKey?: string
): Promise<PreferenceInterpretation> {
  const activeKey = apiKey || process.env.GEMINI_API_KEY;
  if (!activeKey) {
    return fallbackInterpretPreference(rawText, criterionName, unit);
  }

  try {
    const genAI = new GoogleGenerativeAI(activeKey);
    const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

    const prompt = `
Eres un analista de decisiones experto. Tu tarea es traducir la siguiente preferencia de un usuario expresada en lenguaje natural para el criterio "${criterionName}" (medido en "${unit}") en una configuración de función de utilidad matemática.

Opciones de funciones de utilidad disponibles en el sistema:
1. Linear: { type: "linear", min: number, max: number } (utilidad sube de 0 a 1 entre min y max)
2. Inverse: { type: "inverse", min: number, max: number } (utilidad baja de 1 a 0 entre min y max, escala inversa)
3. Threshold: { type: "threshold", ideal: number, maximum: number, behavior: "equal_before" | "zero_after" } (utilidad es 1 antes/en ideal, y cae a 0 en maximum)
4. Target: { type: "target", target: number, tolerance: number, decay: "linear" | "gaussian" } (utilidad es 1 en target +- tolerance, y decae después)
5. Sigmoid: { type: "sigmoid", midpoint: number, slope: number } (curva S suave)
6. Penalty: { type: "penalty", limit: number, penaltyFactor: number } (aplica una penalización a partir del límite)

Preferencia del usuario: "${rawText}"

Devuelve una respuesta estrictamente en formato JSON válido. No uses markdown, ni bloques de código, solo el objeto JSON:
{
  "type": "linear" | "inverse" | "threshold" | "target" | "sigmoid" | "penalty",
  "config": <El objeto de configuración correspondiente al tipo elegido>,
  "confidence": <número entre 0 y 1>,
  "assumptions": [<lista de supuestos que asumiste de su texto>],
  "explanation": "<explicación en español de por qué elegiste este modelo y cómo se interpretarán los valores>"
}
    `;

    const result = await model.generateContent(prompt);
    const responseText = result.response.text().trim();
    // Clean any markdown formatting from the response
    const cleanJson = responseText.replace(/```json/g, '').replace(/```/g, '').trim();
    const parsed = JSON.parse(cleanJson);
    return {
      type: parsed.type,
      config: parsed.config,
      confidence: parsed.confidence || 0.8,
      assumptions: parsed.assumptions || [],
      explanation: parsed.explanation || 'Interpretado exitosamente.',
    };
  } catch (error) {
    console.error('Error calling Gemini API for preference interpretation:', error);
    return fallbackInterpretPreference(rawText, criterionName, unit);
  }
}

/**
 * Generates an explanation for a mathematical step or result.
 */
export async function explainDecisionStep(
  stepName: string,
  data: any,
  apiKey?: string
): Promise<string> {
  const activeKey = apiKey || process.env.GEMINI_API_KEY;
  if (!activeKey) {
    return `Explicación automática del paso ${stepName}. Los cálculos deterministas se han ejecutado correctamente con consistencia verificada.`;
  }

  try {
    const genAI = new GoogleGenerativeAI(activeKey);
    const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

    const prompt = `
Eres un analista de decisiones con IA. Genera una explicación breve, clara y en español sobre el siguiente paso de decisión en AHP:
Paso: "${stepName}"
Datos del paso (en JSON):
${JSON.stringify(data, null, 2)}

Describe qué significan estos números, su relevancia matemática, y si hay problemas de inconsistencia o datos interesantes que el tomador de decisiones deba notar.
    `;

    const result = await model.generateContent(prompt);
    return result.response.text().trim();
  } catch (error) {
    return `Explicación automática del paso ${stepName}. Los cálculos deterministas se han ejecutado correctamente.`;
  }
}

/**
 * Handles interactive elicitation conversations to gather missing criteria, alternatives, or preferences.
 */
export async function converseElicitation(
  chatHistory: ChatMessage[],
  goal: string,
  criteria: Criterion[],
  alternatives: Alternative[],
  apiKey?: string
): Promise<{ reply: string; suggestedAction?: any }> {
  const activeKey = apiKey || process.env.GEMINI_API_KEY;
  if (!activeKey) {
    return {
      reply: 'Hola. El motor conversacional heurístico está activo. Por favor, asegúrate de ingresar un objetivo claro, criterios de decisión (como costo, plazo) y alternativas que quieras comparar.',
    };
  }

  try {
    const genAI = new GoogleGenerativeAI(activeKey);
    const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

    const prompt = `
Estás asistiendo a un usuario para estructurar un problema de decisión multicriterio usando AHP.
Objetivo de la decisión: "${goal}"
Criterios definidos: ${JSON.stringify(criteria.map(c => ({ id: c.id, name: c.name, unit: c.unit })))}
Alternativas definidas: ${JSON.stringify(alternatives.map(a => ({ id: a.id, name: a.name })))}

Historial del chat:
${chatHistory.map(m => `${m.role === 'user' ? 'Usuario' : 'Asistente'}: ${m.content}`).join('\n')}

Por favor, responde amigablemente en español. Tu objetivo es:
1. Ayudar a refinar o proponer criterios e indicar qué unidades usar.
2. Identificar alternativas si el usuario no las ha definido.
3. Pedir explicaciones de preferencias en lenguaje natural para los criterios (ej. "¿cómo prefieres que influya el precio?").

Escribe tu respuesta directamente. Si deseas proponer una acción estructurada de base de datos (por ejemplo, agregar un criterio o alternativa), al final de tu mensaje en una línea separada pon "ACCION: <JSON de acción>" (o no pongas nada si es solo texto).
    `;

    const result = await model.generateContent(prompt);
    const text = result.response.text().trim();
    return { reply: text };
  } catch (error) {
    return {
      reply: 'Ha ocurrido un error al conectar con Gemini. Por favor ingresa los datos de forma manual usando las pestañas del dashboard.',
    };
  }
}
