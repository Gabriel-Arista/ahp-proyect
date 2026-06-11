import { Router, Request, Response } from 'express';
import { 
  Decision, 
  Criterion, 
  Alternative, 
  Preference, 
  ChatMessage, 
  DecisionResult, 
  AHPMatrixResult 
} from '@ahp-dashboard/shared';
import * as db from '../db/jsonDb.js';
import { 
  evaluateUtility, 
  buildPairwiseMatrixFromUtilities, 
  analyzeMatrix, 
  rankAlternatives,
  interpretPreference,
  explainDecisionStep,
  converseElicitation,
  generateMarkdownReport
} from '@ahp-dashboard/decision-core';

const router = Router();

// Helper to generate unique IDs
const genId = () => Math.random().toString(36).substring(2, 11);

// GET /api/decisions - Retrieve all decisions
router.get('/', async (req: Request, res: Response) => {
  try {
    const decisions = await db.readDecisions();
    res.json(decisions.map(d => ({
      id: d.id,
      goal: d.goal,
      description: d.description,
      createdAt: d.createdAt,
      updatedAt: d.updatedAt,
      criteriosCount: d.criterios.length,
      alternativasCount: d.alternativas.length,
      hasResult: !!d.result
    })));
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener las decisiones.' });
  }
});

// GET /api/decisions/:id - Retrieve a specific decision details
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const decision = await db.getDecision(req.params.id);
    if (!decision) {
      return res.status(404).json({ error: 'Decisión no encontrada.' });
    }
    res.json(decision);
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener la decisión.' });
  }
});

// POST /api/decisions - Create a new decision goal
router.post('/', async (req: Request, res: Response) => {
  try {
    const { goal, description } = req.body;
    if (!goal) {
      return res.status(400).json({ error: 'El objetivo es obligatorio.' });
    }

    const newDecision: Decision = {
      id: genId(),
      goal,
      description: description || '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      criterios: [],
      alternativas: [],
      preferences: [],
      chatHistory: [
        {
          id: genId(),
          role: 'assistant',
          content: `¡Hola! He creado la sesión de decisión para: "${goal}". Empecemos por definir los criterios (ej. costo, tiempo) y alternativas que deseas evaluar, o cuéntame tu situación aquí mismo para guiarte.`,
          timestamp: new Date().toISOString()
        }
      ],
      result: null
    };

    await db.saveDecision(newDecision);
    res.status(201).json(newDecision);
  } catch (error) {
    res.status(500).json({ error: 'Error al crear la decisión.' });
  }
});

// DELETE /api/decisions/:id - Delete a decision session
router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const deleted = await db.deleteDecision(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Decisión no encontrada.' });
    }
    res.json({ message: 'Sesión de decisión eliminada con éxito.' });
  } catch (error) {
    res.status(500).json({ error: 'Error al eliminar la decisión.' });
  }
});

// Criterios CRUD
router.post('/:id/criterios', async (req: Request, res: Response) => {
  try {
    const decision = await db.getDecision(req.params.id);
    if (!decision) return res.status(404).json({ error: 'Decisión no encontrada.' });

    const { name, unit, utilityType, utilityConfig } = req.body;
    if (!name || !unit) {
      return res.status(400).json({ error: 'Nombre y unidad son obligatorios.' });
    }

    const newCriterion: Criterion = {
      id: genId(),
      name,
      unit,
      utilityType: utilityType || 'linear',
      utilityConfig: utilityConfig || { type: 'linear', min: 0, max: 100 },
      weight: 0
    };

    decision.criterios.push(newCriterion);
    
    // Add an empty preference holder for this criterion
    decision.preferences.push({
      criterionId: newCriterion.id,
      rawText: '',
      interpretation: null
    });

    await db.saveDecision(decision);
    res.status(201).json(decision);
  } catch (error) {
    res.status(500).json({ error: 'Error al agregar el criterio.' });
  }
});

router.put('/:id/criterios/:criterionId', async (req: Request, res: Response) => {
  try {
    const decision = await db.getDecision(req.params.id);
    if (!decision) return res.status(404).json({ error: 'Decisión no encontrada.' });

    const { criterionId } = req.params;
    const index = decision.criterios.findIndex(c => c.id === criterionId);
    if (index < 0) return res.status(404).json({ error: 'Criterio no encontrado.' });

    const { name, unit, utilityType, utilityConfig, weight } = req.body;
    decision.criterios[index] = {
      ...decision.criterios[index],
      name: name || decision.criterios[index].name,
      unit: unit || decision.criterios[index].unit,
      utilityType: utilityType || decision.criterios[index].utilityType,
      utilityConfig: utilityConfig || decision.criterios[index].utilityConfig,
      weight: weight !== undefined ? weight : decision.criterios[index].weight
    };

    await db.saveDecision(decision);
    res.json(decision);
  } catch (error) {
    res.status(500).json({ error: 'Error al actualizar el criterio.' });
  }
});

router.delete('/:id/criterios/:criterionId', async (req: Request, res: Response) => {
  try {
    const decision = await db.getDecision(req.params.id);
    if (!decision) return res.status(404).json({ error: 'Decisión no encontrada.' });

    const { criterionId } = req.params;
    decision.criterios = decision.criterios.filter(c => c.id !== criterionId);
    decision.preferences = decision.preferences.filter(p => p.criterionId !== criterionId);

    // Clean alternative values for this deleted criterion
    decision.alternativas.forEach(alt => {
      delete alt.values[criterionId];
    });

    await db.saveDecision(decision);
    res.json(decision);
  } catch (error) {
    res.status(500).json({ error: 'Error al eliminar el criterio.' });
  }
});

// Alternativas CRUD
router.post('/:id/alternativas', async (req: Request, res: Response) => {
  try {
    const decision = await db.getDecision(req.params.id);
    if (!decision) return res.status(404).json({ error: 'Decisión no encontrada.' });

    const { name, description, values } = req.body;
    if (!name) return res.status(400).json({ error: 'El nombre es obligatorio.' });

    const newAlternative: Alternative = {
      id: genId(),
      name,
      description: description || '',
      values: values || {}
    };

    decision.alternativas.push(newAlternative);
    await db.saveDecision(decision);
    res.status(201).json(decision);
  } catch (error) {
    res.status(500).json({ error: 'Error al agregar la alternativa.' });
  }
});

router.put('/:id/alternativas/:alternativeId', async (req: Request, res: Response) => {
  try {
    const decision = await db.getDecision(req.params.id);
    if (!decision) return res.status(404).json({ error: 'Decisión no encontrada.' });

    const { alternativeId } = req.params;
    const index = decision.alternativas.findIndex(a => a.id === alternativeId);
    if (index < 0) return res.status(404).json({ error: 'Alternativa no encontrada.' });

    const { name, description, values } = req.body;
    decision.alternativas[index] = {
      ...decision.alternativas[index],
      name: name || decision.alternativas[index].name,
      description: description !== undefined ? description : decision.alternativas[index].description,
      values: values || decision.alternativas[index].values
    };

    await db.saveDecision(decision);
    res.json(decision);
  } catch (error) {
    res.status(500).json({ error: 'Error al actualizar la alternativa.' });
  }
});

router.delete('/:id/alternativas/:alternativeId', async (req: Request, res: Response) => {
  try {
    const decision = await db.getDecision(req.params.id);
    if (!decision) return res.status(404).json({ error: 'Decisión no encontrada.' });

    const { alternativeId } = req.params;
    decision.alternativas = decision.alternativas.filter(a => a.id !== alternativeId);

    await db.saveDecision(decision);
    res.json(decision);
  } catch (error) {
    res.status(500).json({ error: 'Error al eliminar la alternativa.' });
  }
});

// POST /api/decisions/:id/chat - Conversational Elicitation (Use Case 2)
router.post('/:id/chat', async (req: Request, res: Response) => {
  try {
    const decision = await db.getDecision(req.params.id);
    if (!decision) return res.status(404).json({ error: 'Decisión no encontrada.' });

    const { message } = req.body;
    if (!message) return res.status(400).json({ error: 'Mensaje vacío.' });

    // Append user message
    const userMsg: ChatMessage = {
      id: genId(),
      role: 'user',
      content: message,
      timestamp: new Date().toISOString()
    };
    decision.chatHistory.push(userMsg);

    // Call Gemini to converse
    const result = await converseElicitation(
      decision.chatHistory,
      decision.goal,
      decision.criterios,
      decision.alternativas
    );

    // Append assistant response
    const assistantMsg: ChatMessage = {
      id: genId(),
      role: 'assistant',
      content: result.reply,
      timestamp: new Date().toISOString()
    };
    decision.chatHistory.push(assistantMsg);

    await db.saveDecision(decision);
    res.json(decision);
  } catch (error) {
    res.status(500).json({ error: 'Error en la interacción conversacional.' });
  }
});

// POST /api/decisions/:id/interpret-preference - NLP to Preference Formula (Use Case 2)
router.post('/:id/interpret-preference', async (req: Request, res: Response) => {
  try {
    const decision = await db.getDecision(req.params.id);
    if (!decision) return res.status(404).json({ error: 'Decisión no encontrada.' });

    const { criterionId, rawText } = req.body;
    if (!criterionId) return res.status(400).json({ error: 'ID de criterio es obligatorio.' });

    const criterion = decision.criterios.find(c => c.id === criterionId);
    if (!criterion) return res.status(404).json({ error: 'Criterio no encontrado en la decisión.' });

    // Call Gemini to translate to Utility Curve Config
    const interpretation = await interpretPreference(rawText, criterion.name, criterion.unit);

    // Find or create preference slot
    let prefIndex = decision.preferences.findIndex(p => p.criterionId === criterionId);
    const updatedPref: Preference = {
      criterionId,
      rawText,
      interpretation
    };

    if (prefIndex >= 0) {
      decision.preferences[prefIndex] = updatedPref;
    } else {
      decision.preferences.push(updatedPref);
    }

    // Auto-update the criterion utility settings as proposed by AI (pending user validation)
    const critIndex = decision.criterios.findIndex(c => c.id === criterionId);
    if (critIndex >= 0 && interpretation) {
      decision.criterios[critIndex].utilityType = interpretation.type;
      decision.criterios[critIndex].utilityConfig = interpretation.config;
    }

    await db.saveDecision(decision);
    res.json(decision);
  } catch (error) {
    res.status(500).json({ error: 'Error al interpretar la preferencia.' });
  }
});

// POST /api/decisions/:id/calculate - Deterministic calculations and AHP Ranking (Use Case 1)
router.post('/:id/calculate', async (req: Request, res: Response) => {
  try {
    const decision = await db.getDecision(req.params.id);
    if (!decision) return res.status(404).json({ error: 'Decisión no encontrada.' });

    const { criterios, alternativas } = decision;
    if (criterios.length === 0 || alternativas.length === 0) {
      return res.status(400).json({ error: 'Se requieren criterios y alternativas para ejecutar el cálculo.' });
    }

    // 1. Evaluate utility scores for all alternatives on each criterion
    const alternativeUtilityScores: Record<string, Record<string, number>> = {};
    for (const alt of alternativas) {
      alternativeUtilityScores[alt.id] = {};
      for (const crit of criterios) {
        const val = alt.values[crit.id];
        // Evaluate using the deterministic utility engine
        const score = evaluateUtility(val !== undefined ? val : 0, crit.utilityConfig);
        alternativeUtilityScores[alt.id][crit.id] = score;
      }
    }

    // 2. Build pairwise comparison matrices for alternatives under each criterion (Use Case 1: Formula-driven)
    const alternativesMatrices: Record<string, AHPMatrixResult> = {};
    for (const crit of criterios) {
      // Gather utility scores of all alternatives under this criterion
      const scores = alternativas.map(alt => alternativeUtilityScores[alt.id][crit.id] ?? 0);
      
      // Calculate pairwise comparison matrix based on scores: a_ij = 9^(u_i - u_j)
      const matrix = buildPairwiseMatrixFromUtilities(scores);
      
      // Analyze matrix to compute alternative local weights and consistency
      const matrixResult = analyzeMatrix(matrix);
      alternativesMatrices[crit.id] = matrixResult;
    }

    // 3. Resolve criteria weights
    // If the user hasn't specified criteria weights or comparisons, distribute them equally.
    // If they have, we normalize them. Let's make sure the sum is exactly 1.0.
    const rawWeights = criterios.map(c => c.weight || 0);
    const weightSum = rawWeights.reduce((a, b) => a + b, 0);
    const criteriaWeights: Record<string, number> = {};

    let criteriaMatrixResult: AHPMatrixResult;

    if (weightSum > 0) {
      // Normalize existing manual weights
      criterios.forEach(c => {
        const normalizedW = c.weight / weightSum;
        c.weight = normalizedW;
        criteriaWeights[c.id] = normalizedW;
      });

      // Construct a consistent matrix representing these manual weights (for reporting)
      const matrix = buildPairwiseMatrixFromUtilities(criterios.map(c => c.weight));
      criteriaMatrixResult = analyzeMatrix(matrix);
    } else {
      // Equal weights
      const eqWeight = 1 / criterios.length;
      criterios.forEach(c => {
        c.weight = eqWeight;
        criteriaWeights[c.id] = eqWeight;
      });

      const size = criterios.length;
      const matrix = Array(size).fill(0).map(() => Array(size).fill(1));
      criteriaMatrixResult = analyzeMatrix(matrix);
    }

    // 4. Calculate final ranking (combine weights & utilities)
    const ranking = rankAlternatives(
      alternativas,
      criterios,
      criteriaWeights,
      alternativeUtilityScores
    );

    // 5. Generate AI audit summary/explanation (Use Case 3)
    const calculationSummaryData = {
      criterias: criterios.map(c => ({ name: c.name, weight: c.weight, type: c.utilityType })),
      ranking: ranking.map(r => ({ name: r.name, rank: r.rank, score: r.score })),
      consistency: {
        criteriaCR: criteriaMatrixResult.consistencyRatio,
        alternativeCRs: Object.keys(alternativesMatrices).reduce((acc, cId) => {
          const crit = criterios.find(c => c.id === cId);
          if (crit) {
            acc[crit.name] = alternativesMatrices[cId].consistencyRatio;
          }
          return acc;
        }, {} as Record<string, number>)
      }
    };

    const aiSummary = await explainDecisionStep(
      'Resultados del Ranking AHP y Consistencia',
      calculationSummaryData
    );

    // Assemble full Result
    const newResult: DecisionResult = {
      ranking,
      criteriaWeights,
      consistency: {
        criteriaMatrix: criteriaMatrixResult,
        alternativesMatrices
      },
      summary: aiSummary,
      createdAt: new Date().toISOString()
    };

    decision.result = newResult;
    await db.saveDecision(decision);

    res.json(decision);
  } catch (error) {
    console.error('Calculation error:', error);
    res.status(500).json({ error: 'Error durante el procesamiento del AHP y utilidades.' });
  }
});

// GET /api/decisions/:id/report - Compile and export report (Use Case 3)
router.get('/:id/report', async (req: Request, res: Response) => {
  try {
    const decision = await db.getDecision(req.params.id);
    if (!decision) return res.status(404).json({ error: 'Decisión no encontrada.' });

    const markdown = generateMarkdownReport(decision);
    
    // Support response format queries (json vs md)
    const format = req.query.format || 'md';
    if (format === 'json') {
      return res.json({
        id: decision.id,
        goal: decision.goal,
        markdownReport: markdown,
        rawDecisionData: decision
      });
    }

    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.send(markdown);
  } catch (error) {
    res.status(500).json({ error: 'Error al exportar el reporte.' });
  }
});

export default router;
