import { Decision } from '@ahp-dashboard/shared';

/**
 * Generates a comprehensive markdown report for a given Decision and its results.
 */
export function generateMarkdownReport(decision: Decision): string {
  const { goal, description, criterios, alternativas, preferences, result, createdAt } = decision;

  let md = `# Informe de Decisión Inteligente: AHP + IA\n\n`;
  md += `**Fecha de creación:** ${new Date(createdAt).toLocaleString()}\n`;
  md += `**Objetivo:** ${goal}\n`;
  md += `**Descripción:** ${description || 'No especificada'}\n\n`;
  md += `---\n\n`;

  // Section 2: original criteria and alternatives
  md += `## 1. Estructura de Decisión\n\n`;
  md += `### Criterios Seleccionados\n\n`;
  md += `| Criterio | Unidad | Tipo de Utilidad | Peso AHP Inicial |\n`;
  md += `| :--- | :--- | :--- | :--- |\n`;
  for (const c of criterios) {
    md += `| **${c.name}** | ${c.unit} | \`${c.utilityType}\` | ${(c.weight * 100).toFixed(2)}% |\n`;
  }
  md += `\n`;

  md += `### Alternativas Evaluadas y Valores Originales\n\n`;
  // Header row for alternatives
  let header = `| Alternativa | `;
  let divider = `| :--- | `;
  for (const c of criterios) {
    header += `${c.name} (${c.unit}) | `;
    divider += `:---: | `;
  }
  md += header + `\n` + divider + `\n`;

  for (const alt of alternativas) {
    let row = `| **${alt.name}** | `;
    for (const c of criterios) {
      const val = alt.values[c.id];
      row += `${val !== undefined ? val : 'N/A'} | `;
    }
    md += row + `\n`;
  }
  md += `\n---\n\n`;

  // Section 3: AI interpretations
  md += `## 2. Interpretación de Preferencias por IA (Caso de Uso 2)\n\n`;
  md += `El sistema utilizó modelos de lenguaje de Gemini para traducir las declaraciones cualitativas del usuario en fórmulas matemáticas de utilidad.\n\n`;

  for (const pref of preferences) {
    const crit = criterios.find(c => c.id === pref.criterionId);
    if (!crit) continue;

    md += `### Criterio: ${crit.name}\n\n`;
    md += `* **Texto de preferencia ingresado:** *"${pref.rawText}"*\n`;
    if (pref.interpretation) {
      const inter = pref.interpretation;
      md += `* **Fórmula de utilidad propuesta:** \`${inter.type}\`\n`;
      md += `* **Confianza de la interpretación:** ${(inter.confidence * 100).toFixed(0)}%\n`;
      md += `* **Explicación de la fórmula:** ${inter.explanation}\n`;
      if (inter.assumptions && inter.assumptions.length > 0) {
        md += `* **Supuestos identificados (Evidencia):**\n`;
        for (const ass of inter.assumptions) {
          md += `  - ${ass}\n`;
        }
      }
    } else {
      md += `* *Pendiente de interpretación por la IA.*\n`;
    }
    md += `\n`;
  }
  md += `---\n\n`;

  // Section 4: Utility scores
  md += `## 3. Evaluación de Utilidad y Normalización (Caso de Uso 1)\n\n`;
  md += `Se aplicó la fórmula de utilidad de cada criterio sobre los valores crudos para obtener un puntaje relativo en la escala $[0, 1]$, donde $1$ es la máxima satisfacción.\n\n`;

  if (result) {
    let uHeader = `| Alternativa | `;
    let uDivider = `| :--- | `;
    for (const c of criterios) {
      uHeader += `${c.name} (Utilidad) | `;
      uDivider += `:---: | `;
    }
    md += uHeader + `\n` + uDivider + `\n`;

    for (const ranking of result.ranking) {
      let row = `| **${ranking.name}** | `;
      for (const c of criterios) {
        const uScore = ranking.utilityScores[c.id];
        row += `${uScore !== undefined ? uScore.toFixed(4) : 'N/A'} | `;
      }
      md += row + `\n`;
    }
  } else {
    md += `*Los cálculos de utilidad no han sido ejecutados aún.*\n`;
  }
  md += `\n---\n\n`;

  // Section 5: AHP Matrices
  md += `## 4. Matrices de Comparación por Pares e Inconsistencia (AHP)\n\n`;
  md += `Para comparar las opciones, se mapeó la diferencia de utilidades a la escala tradicional AHP (1-9) de forma determinista, asegurando una consistencia controlada.\n\n`;

  if (result && result.consistency) {
    const { consistency } = result;

    md += `### Matriz de Criterios\n\n`;
    md += `* **Índice de Consistencia (CI):** ${consistency.criteriaMatrix.consistencyIndex.toFixed(4)}\n`;
    md += `* **Relación de Consistencia (CR):** ${(consistency.criteriaMatrix.consistencyRatio * 100).toFixed(2)}%\n`;
    md += `* **Estado de Consistencia:** ${consistency.criteriaMatrix.isConsistent ? '✅ Consistente (CR < 10%)' : '⚠️ Inconsistente (CR >= 10%)'}\n\n`;

    // Print criteria weight table
    md += `#### Pesos finales calculados por AHP:\n\n`;
    md += `| Criterio | Peso Calculado |\n`;
    md += `| :--- | :---: |\n`;
    for (const c of criterios) {
      const w = result.criteriaWeights[c.id] || 0;
      md += `| **${c.name}** | ${(w * 100).toFixed(2)}% |\n`;
    }
    md += `\n`;

    md += `### Matrices de Alternativas por Criterio\n\n`;
    for (const c of criterios) {
      const mResult = consistency.alternativesMatrices[c.id];
      if (!mResult) continue;

      md += `#### Criterio: ${c.name}\n\n`;
      md += `* **Índice de Consistencia (CI):** ${mResult.consistencyIndex.toFixed(4)}\n`;
      md += `* **Relación de Consistencia (CR):** ${(mResult.consistencyRatio * 100).toFixed(2)}%\n`;
      md += `* **Estado de Consistencia:** ${mResult.isConsistent ? '✅ Consistente (CR < 10%)' : '⚠️ Inconsistente (CR >= 10%)'}\n\n`;
    }
  } else {
    md += `*Los cálculos de consistencia no han sido ejecutados todavía.*\n`;
  }
  md += `\n---\n\n`;

  // Section 6: Results & Rankings
  md += `## 5. Clasificación Final (Ranking)\n\n`;
  md += `Combinando los pesos de importancia de los criterios con las utilidades de cada alternativa, se obtiene el siguiente ranking general:\n\n`;

  if (result) {
    md += `| Rank | Alternativa | Puntaje Global (0-1) | Detalle de Utilidades |\n`;
    md += `| :---: | :--- | :---: | :--- |\n`;
    for (const r of result.ranking) {
      const details = criterios.map(c => `${c.name}: ${(r.utilityScores[c.id] || 0).toFixed(2)}`).join(', ');
      md += `| **${r.rank}** | **${r.name}** | **${r.score.toFixed(4)}** | \`${details}\` |\n`;
    }
    md += `\n`;

    md += `### Explicación del Resultado y Evidencia (Caso de Uso 3)\n\n`;
    md += `> ${result.summary || 'Explicación del motor de cálculo ejecutada sin resumen textual.'}\n`;
  } else {
    md += `*El ranking no ha sido generado aún.*\n`;
  }

  md += `\n\n---\n*Fin del reporte de decisión estructurada.*`;
  return md;
}

/**
 * Returns serialized JSON data of the Decision.
 */
export function generateDataJson(decision: Decision): string {
  return JSON.stringify(decision, null, 2);
}
