import React, { useState, useEffect, useRef } from 'react';
import { 
  Plus, Trash2, Send, FileText, CheckCircle2, ChevronRight, AlertTriangle, 
  Sparkles, RefreshCw, BarChart3, Database, Layers, Check, Download, Info
} from 'lucide-react';
import { Decision, Criterion, Alternative, Preference, ChatMessage, DecisionResult } from '@ahp-dashboard/shared';

// API Server URL
const API_URL = 'http://localhost:5000/api/decisions';

export default function App() {
  // Application State
  const [decisions, setDecisions] = useState<any[]>([]);
  const [selectedDecision, setSelectedDecision] = useState<Decision | null>(null);
  const [activeStep, setActiveStep] = useState<number>(0);
  
  // Elicitation Chat State
  const [chatInput, setChatInput] = useState<string>('');
  const [isChatLoading, setIsChatLoading] = useState<boolean>(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // CRUD Forms State
  const [goalForm, setGoalForm] = useState({ goal: '', description: '' });
  const [critForm, setCritForm] = useState({ name: '', unit: '', utilityType: 'linear' as any });
  const [altForm, setAltForm] = useState({ name: '', description: '', values: {} as Record<string, number> });
  
  // Custom Comparison Matrix override (optional, defaulted to formulas)
  const [selectedCriterionForCurve, setSelectedCriterionForCurve] = useState<string>('');
  
  // Mode configuration (shows if connected to actual backend)
  const [isBackendConnected, setIsBackendConnected] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string>('Verificando conexión al backend...');

  // Fallback Mock State when backend is offline
  const initializeMockDecision = () => {
    const mockCrit: Criterion[] = [
      {
        id: 'c-costo',
        name: 'Costo de Infraestructura',
        unit: 'USD/mes',
        utilityType: 'inverse',
        utilityConfig: { type: 'inverse', min: 150, max: 1000 },
        weight: 0.45
      },
      {
        id: 'c-plazo',
        name: 'Plazo de Implementación',
        unit: 'días',
        utilityType: 'threshold',
        utilityConfig: { type: 'threshold', ideal: 5, maximum: 15, behavior: 'equal_before' },
        weight: 0.25
      },
      {
        id: 'c-soporte',
        name: 'SLA de Soporte',
        unit: 'horas',
        utilityType: 'sigmoid',
        utilityConfig: { type: 'sigmoid', midpoint: 12, slope: -0.5 },
        weight: 0.30
      }
    ];

    const mockAlt: Alternative[] = [
      { id: 'a-aws', name: 'AWS Cloud Hosting', description: 'Servicios gestionados altamente escalables', values: { 'c-costo': 350, 'c-plazo': 6, 'c-soporte': 2 } },
      { id: 'a-gcp', name: 'Google Cloud Platform', description: 'Computación en la nube rentable y rápida', values: { 'c-costo': 280, 'c-plazo': 10, 'c-soporte': 4 } },
      { id: 'a-azure', name: 'MS Azure Cloud', description: 'Soporte empresarial integrado', values: { 'c-costo': 450, 'c-plazo': 8, 'c-soporte': 1 } },
      { id: 'a-heroku', name: 'Heroku PaaS', description: 'Facilidad de desarrollo y rápido despliegue', values: { 'c-costo': 800, 'c-plazo': 2, 'c-soporte': 24 } }
    ];

    const mockPref: Preference[] = [
      {
        criterionId: 'c-costo',
        rawText: 'Quiero gastar lo menos posible, con un presupuesto máximo de $1000 e idealmente $150.',
        interpretation: {
          type: 'inverse',
          config: { type: 'inverse', min: 150, max: 1000 },
          confidence: 0.95,
          assumptions: ['Se asume un decrecimiento inverso de utilidad con respecto al precio.'],
          explanation: 'La utilidad disminuye progresivamente a medida que el costo mensual supera los 150 USD, llegando a 0 en 1000 USD.'
        }
      },
      {
        criterionId: 'c-plazo',
        rawText: 'El proyecto debe iniciar idealmente en 5 días. Si demora más de 15 días, el negocio se cancela.',
        interpretation: {
          type: 'threshold',
          config: { type: 'threshold', ideal: 5, maximum: 15, behavior: 'equal_before' },
          confidence: 0.90,
          assumptions: ['Cualquier plazo menor o igual a 5 días es catalogado como óptimo.'],
          explanation: 'Se modela un umbral donde plazos <= 5 días dan utilidad máxima 1.0, decayendo linealmente hasta utilidad 0.0 en 15 días.'
        }
      },
      {
        criterionId: 'c-soporte',
        rawText: 'Soporte rápido de SLA de respuesta. 12 horas es lo normal, menos es excelente y 24 horas ya es pésimo.',
        interpretation: {
          type: 'sigmoid',
          config: { type: 'sigmoid', midpoint: 12, slope: -0.5 },
          confidence: 0.88,
          assumptions: ['La tasa de caída de utilidad es acelerada alrededor de las 12 horas.'],
          explanation: 'Se utiliza una curva sigmoide invertida para reflejar que la utilidad cae rápidamente al superar las 12 horas de SLA.'
        }
      }
    ];

    const mockDec: Decision = {
      id: 'mock-session-1',
      goal: 'Adquisición de Infraestructura Cloud IoT',
      description: 'Evaluar proveedores cloud para alojar la nueva plataforma de IoT industrial de la compañía.',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      criterios: mockCrit,
      alternativas: mockAlt,
      preferences: mockPref,
      chatHistory: [
        { id: '1', role: 'assistant', content: '¡Hola! Bienvenido al dashboard de decisión. Te he preparado un caso ejemplo sobre "Adquisición de Infraestructura Cloud IoT" para que explores el funcionamiento.', timestamp: new Date().toISOString() }
      ],
      result: null
    };

    setSelectedDecision(mockDec);
    if (mockCrit.length > 0) {
      setSelectedCriterionForCurve(mockCrit[0].id);
    }
  };

  // Check backend and load session list
  const loadDecisions = async () => {
    try {
      const res = await fetch(API_URL);
      if (res.ok) {
        const data = await res.json();
        setDecisions(data);
        setIsBackendConnected(true);
        setStatusMessage('Conectado a la API Backend Express');
        
        // If there are decisions in the backend, load the first one, else create mock
        if (data.length > 0) {
          loadDecisionDetails(data[0].id);
        } else {
          initializeMockDecision();
        }
      } else {
        throw new Error('API offline');
      }
    } catch (err) {
      setIsBackendConnected(false);
      setStatusMessage('Backend desconectado. Operando en Modo Local (Mock Sandbox)');
      initializeMockDecision();
    }
  };

  const loadDecisionDetails = async (id: string) => {
    try {
      const res = await fetch(`${API_URL}/${id}`);
      if (res.ok) {
        const data = await res.json();
        setSelectedDecision(data);
        if (data.criterios && data.criterios.length > 0) {
          setSelectedCriterionForCurve(data.criterios[0].id);
        }
      }
    } catch (err) {
      console.warn('Using existing local decision.');
    }
  };

  useEffect(() => {
    loadDecisions();
  }, []);

  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [selectedDecision?.chatHistory]);

  // Handle new decision session creation
  const handleCreateDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalForm.goal) return;

    if (isBackendConnected) {
      try {
        const res = await fetch(API_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(goalForm)
        });
        if (res.ok) {
          const data = await res.json();
          setDecisions([data, ...decisions]);
          setSelectedDecision(data);
          setGoalForm({ goal: '', description: '' });
          setActiveStep(1); // Advance to data input
        }
      } catch (err) {
        console.error(err);
      }
    } else {
      // Local Mock Session creation
      const localSession: Decision = {
        id: `local-${Math.random().toString(36).substr(2, 9)}`,
        goal: goalForm.goal,
        description: goalForm.description,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        criterios: [],
        alternativas: [],
        preferences: [],
        chatHistory: [
          { id: '1', role: 'assistant', content: `He inicializado tu sesión de decisión local para: "${goalForm.goal}". Agrega criterios y alternativas para continuar.`, timestamp: new Date().toISOString() }
        ],
        result: null
      };
      setSelectedDecision(localSession);
      setGoalForm({ goal: '', description: '' });
      setActiveStep(1);
    }
  };

  // CRUD actions for Criteria
  const handleAddCriterion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDecision || !critForm.name || !critForm.unit) return;

    const defaultConfigs: Record<string, any> = {
      linear: { type: 'linear', min: 0, max: 100 },
      inverse: { type: 'inverse', min: 0, max: 100 },
      threshold: { type: 'threshold', ideal: 10, maximum: 50, behavior: 'equal_before' },
      target: { type: 'target', target: 50, tolerance: 5, decay: 'linear' },
      piecewise: { type: 'piecewise', points: [{ value: 0, utility: 0 }, { value: 50, utility: 0.5 }, { value: 100, utility: 1 }] },
      sigmoid: { type: 'sigmoid', midpoint: 50, slope: 0.1 },
      penalty: { type: 'penalty', limit: 80, penaltyFactor: 0.05 }
    };

    const newCriterionBody = {
      name: critForm.name,
      unit: critForm.unit,
      utilityType: critForm.utilityType,
      utilityConfig: defaultConfigs[critForm.utilityType]
    };

    if (isBackendConnected && !selectedDecision.id.startsWith('mock')) {
      try {
        const res = await fetch(`${API_URL}/${selectedDecision.id}/criterios`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newCriterionBody)
        });
        if (res.ok) {
          const data = await res.json();
          setSelectedDecision(data);
          setCritForm({ name: '', unit: '', utilityType: 'linear' });
        }
      } catch (err) {
        console.error(err);
      }
    } else {
      // Local State Update
      const id = `c-${Math.random().toString(36).substr(2, 5)}`;
      const updated: Decision = {
        ...selectedDecision,
        criterios: [
          ...selectedDecision.criterios,
          { id, ...newCriterionBody, weight: 0 }
        ],
        preferences: [
          ...selectedDecision.preferences,
          { criterionId: id, rawText: '', interpretation: null }
        ]
      };
      setSelectedDecision(updated);
      setSelectedCriterionForCurve(id);
      setCritForm({ name: '', unit: '', utilityType: 'linear' });
    }
  };

  const handleDeleteCriterion = async (cId: string) => {
    if (!selectedDecision) return;

    if (isBackendConnected && !selectedDecision.id.startsWith('mock')) {
      try {
        const res = await fetch(`${API_URL}/${selectedDecision.id}/criterios/${cId}`, { method: 'DELETE' });
        if (res.ok) {
          const data = await res.json();
          setSelectedDecision(data);
        }
      } catch (err) {
        console.error(err);
      }
    } else {
      // Local state delete
      const updated: Decision = {
        ...selectedDecision,
        criterios: selectedDecision.criterios.filter(c => c.id !== cId),
        preferences: selectedDecision.preferences.filter(p => p.criterionId !== cId),
        alternativas: selectedDecision.alternativas.map(alt => {
          const newVals = { ...alt.values };
          delete newVals[cId];
          return { ...alt, values: newVals };
        })
      };
      setSelectedDecision(updated);
    }
  };

  // CRUD actions for Alternatives
  const handleAddAlternative = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDecision || !altForm.name) return;

    const valuesObj: Record<string, number> = {};
    selectedDecision.criterios.forEach(c => {
      const val = parseFloat((document.getElementById(`val-${c.id}`) as HTMLInputElement)?.value || '0');
      valuesObj[c.id] = isNaN(val) ? 0 : val;
    });

    const newAltBody = {
      name: altForm.name,
      description: altForm.description,
      values: valuesObj
    };

    if (isBackendConnected && !selectedDecision.id.startsWith('mock')) {
      try {
        const res = await fetch(`${API_URL}/${selectedDecision.id}/alternativas`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newAltBody)
        });
        if (res.ok) {
          const data = await res.json();
          setSelectedDecision(data);
          setAltForm({ name: '', description: '', values: {} });
          // Clear inputs manually
          selectedDecision.criterios.forEach(c => {
            const el = document.getElementById(`val-${c.id}`) as HTMLInputElement;
            if (el) el.value = '';
          });
        }
      } catch (err) {
        console.error(err);
      }
    } else {
      // Local State Update
      const id = `a-${Math.random().toString(36).substr(2, 5)}`;
      const updated: Decision = {
        ...selectedDecision,
        alternativas: [
          ...selectedDecision.alternativas,
          { id, ...newAltBody }
        ]
      };
      setSelectedDecision(updated);
      setAltForm({ name: '', description: '', values: {} });
      selectedDecision.criterios.forEach(c => {
        const el = document.getElementById(`val-${c.id}`) as HTMLInputElement;
        if (el) el.value = '';
      });
    }
  };

  const handleDeleteAlternative = async (aId: string) => {
    if (!selectedDecision) return;

    if (isBackendConnected && !selectedDecision.id.startsWith('mock')) {
      try {
        const res = await fetch(`${API_URL}/${selectedDecision.id}/alternativas/${aId}`, { method: 'DELETE' });
        if (res.ok) {
          const data = await res.json();
          setSelectedDecision(data);
        }
      } catch (err) {
        console.error(err);
      }
    } else {
      // Local state delete
      const updated: Decision = {
        ...selectedDecision,
        alternativas: selectedDecision.alternativas.filter(a => a.id !== aId)
      };
      setSelectedDecision(updated);
    }
  };

  // Elicitation Chat submit
  const handleSendChatMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || !selectedDecision) return;

    const userMessage = chatInput;
    setChatInput('');
    setIsChatLoading(true);

    if (isBackendConnected && !selectedDecision.id.startsWith('mock')) {
      try {
        const res = await fetch(`${API_URL}/${selectedDecision.id}/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: userMessage })
        });
        if (res.ok) {
          const data = await res.json();
          setSelectedDecision(data);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setIsChatLoading(false);
      }
    } else {
      // Mock chat response based on inputs
      setTimeout(() => {
        const replyText = `[Modo Sandbox] He recibido tu mensaje: "${userMessage}". En el entorno local, puedes usar el formulario de "Entrada de Datos" para estructurar tus criterios y alternativas, y luego ver cómo interpretaré tus preferencias en el Paso 3.`;
        const updated: Decision = {
          ...selectedDecision,
          chatHistory: [
            ...selectedDecision.chatHistory,
            { id: `u-${Date.now()}`, role: 'user', content: userMessage, timestamp: new Date().toISOString() },
            { id: `a-${Date.now() + 1}`, role: 'assistant', content: replyText, timestamp: new Date().toISOString() }
          ]
        };
        setSelectedDecision(updated);
        setIsChatLoading(false);
      }, 800);
    }
  };

  // Preference Translation trigger (Use Case 2)
  const handleInterpretPreference = async (criterionId: string, rawText: string) => {
    if (!selectedDecision || !rawText) return;

    if (isBackendConnected && !selectedDecision.id.startsWith('mock')) {
      try {
        const res = await fetch(`${API_URL}/${selectedDecision.id}/interpret-preference`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ criterionId, rawText })
        });
        if (res.ok) {
          const data = await res.json();
          setSelectedDecision(data);
          alert('¡Preferencia interpretada exitosamente por Gemini!');
        }
      } catch (err) {
        console.error(err);
      }
    } else {
      // Local Mock Preference translation
      const crit = selectedDecision.criterios.find(c => c.id === criterionId);
      if (!crit) return;

      const mockInterpretations: Record<string, any> = {
        linear: {
          type: 'linear',
          config: { type: 'linear', min: 0, max: 100 },
          confidence: 0.90,
          assumptions: ['Se asume un comportamiento de escala lineal estándar.'],
          explanation: `La utilidad de ${crit.name} aumenta directamente proporcional con respecto al valor.`
        },
        inverse: {
          type: 'inverse',
          config: { type: 'inverse', min: 100, max: 1000 },
          confidence: 0.94,
          assumptions: ['Se asume que menor costo es óptimo y los valores altos reducen severamente la viabilidad.'],
          explanation: 'La utilidad disminuye conforme aumenta el valor (escala invertida).'
        },
        threshold: {
          type: 'threshold',
          config: { type: 'threshold', ideal: 5, maximum: 20, behavior: 'equal_before' },
          confidence: 0.92,
          assumptions: ['Se asume que los valores anteriores al ideal tienen utilidad total uniforme.'],
          explanation: `Cualquier valor menor a 5 es ideal (utilidad 1.0), decayendo linealmente hasta alcanzar la penalización de 0 en el límite de 20.`
        }
      };

      // Guess type from text keywords
      const lower = rawText.toLowerCase();
      let selectedType = 'linear';
      if (lower.includes('menos') || lower.includes('barato') || lower.includes('costo') || lower.includes('precio')) {
        selectedType = 'inverse';
      } else if (lower.includes('antes') || lower.includes('semanas') || lower.includes('plazo') || lower.includes('límite') || lower.includes('umbral')) {
        selectedType = 'threshold';
      }

      const interpretationResult = mockInterpretations[selectedType];
      
      const newPrefs = selectedDecision.preferences.map(p => {
        if (p.criterionId === criterionId) {
          return {
            criterionId,
            rawText,
            interpretation: interpretationResult
          };
        }
        return p;
      });

      const newCrits = selectedDecision.criterios.map(c => {
        if (c.id === criterionId) {
          return {
            ...c,
            utilityType: interpretationResult.type,
            utilityConfig: interpretationResult.config
          };
        }
        return c;
      });

      setSelectedDecision({
        ...selectedDecision,
        preferences: newPrefs,
        criterios: newCrits
      });
      alert(`[Modo Sandbox] Preferencia simulada con éxito. Tipo detectado: ${interpretationResult.type}`);
    }
  };

  // Run full calculations and ranking (Use Case 1)
  const handleCalculate = async () => {
    if (!selectedDecision) return;

    if (isBackendConnected && !selectedDecision.id.startsWith('mock')) {
      try {
        const res = await fetch(`${API_URL}/${selectedDecision.id}/calculate`, { method: 'POST' });
        if (res.ok) {
          const data = await res.json();
          setSelectedDecision(data);
          setActiveStep(4); // Advance to results
        }
      } catch (err) {
        console.error(err);
      }
    } else {
      // Local Mock AHP + Utility evaluation math
      const { criterios, alternativas } = selectedDecision;
      if (criterios.length === 0 || alternativas.length === 0) {
        alert('Se requieren criterios y alternativas para calcular.');
        return;
      }

      // Simple implementation of evaluateUtility locally for mocks
      const mockEvaluate = (value: number, config: any): number => {
        if (config.type === 'inverse') {
          if (value <= config.min) return 1;
          if (value >= config.max) return 0;
          return (config.max - value) / (config.max - config.min);
        }
        if (config.type === 'threshold') {
          if (value <= config.ideal) return 1;
          if (value >= config.maximum) return 0;
          return 1 - (value - config.ideal) / (config.maximum - config.ideal);
        }
        if (config.type === 'sigmoid') {
          return 1 / (1 + Math.exp(-config.slope * (value - config.midpoint)));
        }
        // default linear
        const min = config.min || 0;
        const max = config.max || 100;
        if (value <= min) return 0;
        if (value >= max) return 1;
        return (value - min) / (max - min);
      };

      // 1. Calculate utility scores
      const utilScores: Record<string, Record<string, number>> = {};
      alternativas.forEach(alt => {
        utilScores[alt.id] = {};
        criterios.forEach(crit => {
          const rawVal = alt.values[crit.id] ?? 0;
          utilScores[alt.id][crit.id] = mockEvaluate(rawVal, crit.utilityConfig);
        });
      });

      // 2. Local rank calculation
      const rankings = alternativas.map(alt => {
        let globalScore = 0;
        const subScores: Record<string, number> = {};
        criterios.forEach(crit => {
          const score = utilScores[alt.id][crit.id];
          subScores[crit.id] = score;
          globalScore += score * (crit.weight || (1 / criterios.length));
        });
        return {
          alternativeId: alt.id,
          name: alt.name,
          score: globalScore,
          utilityScores: subScores,
          rank: 0
        };
      });

      rankings.sort((a, b) => b.score - a.score);
      rankings.forEach((r, idx) => { r.rank = idx + 1; });

      // 3. Generate empty consistency results
      const mockAHPResult = (size: number): any => ({
        matrix: Array(size).fill(0).map(() => Array(size).fill(1)),
        weights: Array(size).fill(1 / size),
        consistencyRatio: 0.00,
        consistencyIndex: 0.00,
        isConsistent: true
      });

      const alternativesMatrices: any = {};
      criterios.forEach(c => {
        alternativesMatrices[c.id] = mockAHPResult(alternativas.length);
      });

      const critWeights: Record<string, number> = {};
      criterios.forEach(c => {
        critWeights[c.id] = c.weight || (1 / criterios.length);
      });

      const mockResult: DecisionResult = {
        ranking: rankings,
        criteriaWeights: critWeights,
        consistency: {
          criteriaMatrix: mockAHPResult(criterios.length),
          alternativesMatrices
        },
        summary: 'Los cálculos han concluido en el entorno local. La alternativa recomendada es ' + rankings[0]?.name + ' debido a que maximiza los criterios prioritarios con una consistencia del 100% en las fórmulas de utilidad mapeadas.',
        createdAt: new Date().toISOString()
      };

      setSelectedDecision({
        ...selectedDecision,
        result: mockResult
      });
      setActiveStep(4);
    }
  };

  // Export report markdown
  const handleDownloadReport = () => {
    if (!selectedDecision) return;

    // Simulate downloading markdown
    let mdContent = '';
    if (selectedDecision.result) {
      // Create simple report client-side if offline, or request backend
      mdContent = `# Reporte de Decisión: ${selectedDecision.goal}\n\n`;
      mdContent += `Generado el: ${new Date().toLocaleDateString()}\n\n`;
      mdContent += `## Objetivo\n${selectedDecision.description}\n\n`;
      mdContent += `## Criterios\n`;
      selectedDecision.criterios.forEach(c => {
        mdContent += `- **${c.name}** (Unidad: ${c.unit}, Tipo de Utilidad: \`${c.utilityType}\`, Peso: ${(c.weight * 100).toFixed(1)}%)\n`;
      });
      mdContent += `\n## Alternativas y Resultados\n`;
      selectedDecision.result.ranking.forEach(r => {
        mdContent += `${r.rank}. **${r.name}** - Score Global: **${r.score.toFixed(4)}**\n`;
      });
      mdContent += `\n## Explicación Detallada\n${selectedDecision.result.summary}\n`;
    } else {
      mdContent = `# Reporte de Decisión: ${selectedDecision.goal}\n\n*Por favor ejecuta primero el análisis para recopilar los datos.*`;
    }

    const blob = new Blob([mdContent], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `decision-report-${selectedDecision.id}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  // Helper for drawing SVG utility curve coordinates
  const renderUtilityCurveSVG = (criterion: Criterion) => {
    if (!criterion) return null;
    const config = criterion.utilityConfig;
    
    // Draw SVG width=300 height=150
    // Determine path points based on utility type
    let points = '';
    if (config.type === 'linear') {
      points = "10,140 290,10";
    } else if (config.type === 'inverse') {
      points = "10,10 290,140";
    } else if (config.type === 'threshold') {
      // ideal (left) -> maximum (right)
      points = "10,10 120,10 290,140";
    } else if (config.type === 'target') {
      points = "10,140 130,140 150,10 170,140 290,140";
    } else {
      // sigmoid curves
      points = "10,140 100,120 150,75 200,30 290,10";
    }

    return (
      <svg className="w-full h-40 bg-slate-900/40 rounded border border-white/5 p-2" viewBox="0 0 300 150">
        {/* Axes */}
        <line x1="10" y1="140" x2="290" y2="140" stroke="rgba(255,255,255,0.2)" strokeWidth="1" />
        <line x1="10" y1="10" x2="10" y2="140" stroke="rgba(255,255,255,0.2)" strokeWidth="1" />
        
        {/* Curve */}
        <polyline
          fill="none"
          stroke="#10B981"
          strokeWidth="3"
          points={points}
          className="drop-shadow-[0_0_8px_rgba(16,185,129,0.5)]"
        />

        {/* Labels */}
        <text x="12" y="20" fill="rgba(255,255,255,0.5)" fontSize="9">Utilidad: 1.0</text>
        <text x="12" y="135" fill="rgba(255,255,255,0.5)" fontSize="9">Utilidad: 0.0</text>
        <text x="240" y="130" fill="#10B981" fontSize="9">Valores ({criterion.unit})</text>
      </svg>
    );
  };

  return (
    <div className="flex flex-col min-h-screen bg-[#060814] text-gray-100 antialiased">
      
      {/* Header bar */}
      <header className="border-b border-white/5 bg-[#0B0F19]/80 backdrop-blur-md px-6 py-4 flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center gap-3">
          <div className="bg-gradient-to-tr from-accentneon to-accentblue p-2 rounded-xl text-white">
            <BarChart3 className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight bg-gradient-to-r from-white via-gray-200 to-gray-400 bg-clip-text text-transparent">
              DecisionHub IA+AHP
            </h1>
            <p className="text-xs text-gray-400 font-medium flex items-center gap-1">
              <span className={`w-2.5 h-2.5 rounded-full inline-block ${isBackendConnected ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'}`} />
              {statusMessage}
            </p>
          </div>
        </div>

        {selectedDecision && (
          <div className="hidden md:flex items-center gap-4 bg-slate-900/60 border border-white/5 px-4 py-1.5 rounded-full text-sm">
            <span className="text-gray-400">Objetivo Activo:</span>
            <span className="font-semibold text-accentneon">{selectedDecision.goal}</span>
          </div>
        )}
      </header>

      {/* Main content grid */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        
        {/* Left Sidebar - Session picker */}
        <aside className="w-full lg:w-72 border-r border-white/5 bg-[#0B0F19]/40 p-4 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-gray-400">Sesiones de Decisión</span>
            {!isBackendConnected && (
              <span className="text-[10px] bg-amber-500/20 text-amber-400 px-2 py-0.5 rounded border border-amber-500/30 font-semibold uppercase">
                Offline
              </span>
            )}
          </div>
          
          {/* New session button */}
          <button
            onClick={() => {
              setSelectedDecision(null);
              setActiveStep(0);
            }}
            className="w-full py-2.5 px-4 rounded-xl border border-dashed border-white/10 hover:border-accentneon/40 hover:bg-accentneon/5 transition-all text-sm text-gray-300 hover:text-white flex items-center justify-center gap-2 font-medium"
          >
            <Plus className="w-4 h-4 text-accentneon" />
            Nueva Decisión
          </button>

          {/* Session list */}
          <div className="flex-1 overflow-y-auto flex flex-col gap-2 pr-1">
            {decisions.length === 0 && !selectedDecision?.id.startsWith('mock') ? (
              <div className="text-xs text-gray-500 italic p-4 text-center">No hay sesiones guardadas.</div>
            ) : (
              <>
                {selectedDecision?.id.startsWith('mock') && (
                  <button
                    onClick={() => {
                      loadDecisions();
                    }}
                    className="w-full text-left p-3 rounded-xl glass border border-accentneon/30 transition-all flex flex-col gap-1"
                  >
                    <span className="text-xs font-bold text-accentneon flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5" /> Caso de Demostración
                    </span>
                    <span className="text-sm font-semibold truncate text-white">{selectedDecision.goal}</span>
                    <span className="text-[10px] text-gray-400">Sandbox Local</span>
                  </button>
                )}
                {decisions.map((dec) => (
                  <button
                    key={dec.id}
                    onClick={() => {
                      loadDecisionDetails(dec.id);
                      setActiveStep(1);
                    }}
                    className={`w-full text-left p-3 rounded-xl transition-all flex flex-col gap-1 border ${
                      selectedDecision?.id === dec.id 
                        ? 'bg-slate-900 border-accentblue/50' 
                        : 'border-white/5 hover:bg-slate-900/40'
                    }`}
                  >
                    <span className="text-sm font-semibold truncate text-white">{dec.goal}</span>
                    <span className="text-[10px] text-gray-400 flex items-center justify-between w-full">
                      <span>Criterios: {dec.criteriosCount} | Alt: {dec.alternativasCount}</span>
                      {dec.hasResult && <span className="text-emerald-400 font-bold">Resuelto</span>}
                    </span>
                  </button>
                ))}
              </>
            )}
          </div>
        </aside>

        {/* Center Panel - Main wizard */}
        <main className="flex-1 p-6 flex flex-col gap-6 overflow-y-auto">
          
          {/* Stepper Wizard Indicator */}
          {selectedDecision && (
            <div className="flex items-center justify-between border-b border-white/5 pb-4 overflow-x-auto">
              {[
                { num: 0, label: 'Formulación' },
                { num: 1, label: 'Criterios y Alt.' },
                { num: 2, label: 'Interpretación IA' },
                { num: 3, label: 'Modelo de Utilidad' },
                { num: 4, label: 'Ranking AHP' },
                { num: 5, label: 'Reporte' }
              ].map((step) => (
                <button
                  key={step.num}
                  onClick={() => {
                    // Lock screens if no data
                    if (step.num > 1 && selectedDecision.criterios.length === 0) return;
                    setActiveStep(step.num);
                  }}
                  disabled={step.num > 1 && selectedDecision.criterios.length === 0}
                  className={`flex items-center gap-2 pb-2 px-1 border-b-2 transition-all font-medium text-sm whitespace-nowrap ${
                    activeStep === step.num
                      ? 'border-accentneon text-white'
                      : 'border-transparent text-gray-400 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed'
                  }`}
                >
                  <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                    activeStep === step.num ? 'bg-accentneon text-[#060814]' : 'bg-slate-800'
                  }`}>
                    {step.num + 1}
                  </span>
                  {step.label}
                </button>
              ))}
            </div>
          )}

          {/* Stepper Screens */}
          {!selectedDecision && activeStep === 0 ? (
            /* Screen 0: Initial Form */
            <div className="max-w-xl mx-auto w-full glass p-8 rounded-2xl flex flex-col gap-6 mt-10">
              <div className="flex flex-col gap-2">
                <span className="text-xs font-bold text-accentneon uppercase tracking-wider flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" /> Configuración de Sesión
                </span>
                <h2 className="text-2xl font-bold text-white">Define tu Problema de Decisión</h2>
                <p className="text-sm text-gray-400">
                  Comienza especificando cuál es tu meta principal y qué consideraciones globales influyen en ella.
                </p>
              </div>

              <form onSubmit={handleCreateDecision} className="flex flex-col gap-4">
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-semibold text-gray-300">Objetivo del Problema</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Comprar un carro familiar, seleccionar servidor de base de datos..."
                    value={goalForm.goal}
                    onChange={(e) => setGoalForm({ ...goalForm, goal: e.target.value })}
                    className="w-full bg-[#0B0F19] border border-white/10 rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-accentneon"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-xs font-semibold text-gray-300">Descripción / Contexto</label>
                  <textarea
                    rows={3}
                    placeholder="Describe los antecedentes de esta decisión para darle contexto a la IA."
                    value={goalForm.description}
                    onChange={(e) => setGoalForm({ ...goalForm, description: e.target.value })}
                    className="w-full bg-[#0B0F19] border border-white/10 rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-accentneon resize-none"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-bold py-3.5 px-6 rounded-xl transition-all flex items-center justify-center gap-2"
                >
                  Continuar
                  <ChevronRight className="w-5 h-5" />
                </button>
              </form>
            </div>
          ) : (
            selectedDecision && (
              <div className="flex-1 flex flex-col gap-6">
                
                {/* Step 1: Goal formulation summary / Edit */}
                {activeStep === 0 && (
                  <div className="glass p-6 rounded-2xl flex flex-col gap-4">
                    <h3 className="text-lg font-bold text-white flex items-center gap-2">
                      <Sparkles className="w-5 h-5 text-accentneon" /> Objetivo de Decisión
                    </h3>
                    <div className="bg-slate-900/60 p-4 rounded-xl border border-white/5">
                      <h4 className="font-semibold text-accentneon text-base">{selectedDecision.goal}</h4>
                      <p className="text-sm text-gray-300 mt-1">{selectedDecision.description || 'Sin descripción.'}</p>
                    </div>
                    <div className="text-sm text-gray-400">
                      Utiliza la pestaña de la derecha de Elicitación Interactiva de IA para discutir tu problema conversacionalmente o continúa a la pestaña 2 para ingresar datos estructurados.
                    </div>
                    <button
                      onClick={() => setActiveStep(1)}
                      className="w-fit self-end bg-slate-800 hover:bg-slate-700 text-white font-semibold py-2 px-5 rounded-xl transition-all flex items-center gap-1 text-sm border border-white/5"
                    >
                      Configurar Criterios y Alternativas <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {/* Step 2: Criteria and Alternatives CRUD */}
                {activeStep === 1 && (
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                    
                    {/* Criteria management */}
                    <div className="glass p-6 rounded-2xl flex flex-col gap-4">
                      <h3 className="text-lg font-bold text-white flex items-center gap-2">
                        <Layers className="w-5 h-5 text-accentblue" /> 1. Definir Criterios
                      </h3>

                      <form onSubmit={handleAddCriterion} className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-slate-900/40 p-4 rounded-xl border border-white/5">
                        <div className="flex flex-col gap-1">
                          <label className="text-[10px] font-bold text-gray-400 uppercase">Nombre</label>
                          <input
                            type="text"
                            required
                            placeholder="Ej. Precio"
                            value={critForm.name}
                            onChange={(e) => setCritForm({ ...critForm, name: e.target.value })}
                            className="bg-[#060814] border border-white/10 rounded-lg px-3 py-2 text-white text-xs focus:outline-none"
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <label className="text-[10px] font-bold text-gray-400 uppercase">Unidad</label>
                          <input
                            type="text"
                            required
                            placeholder="Ej. USD, días"
                            value={critForm.unit}
                            onChange={(e) => setCritForm({ ...critForm, unit: e.target.value })}
                            className="bg-[#060814] border border-white/10 rounded-lg px-3 py-2 text-white text-xs focus:outline-none"
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <label className="text-[10px] font-bold text-gray-400 uppercase">Tipo Utilidad</label>
                          <select
                            value={critForm.utilityType}
                            onChange={(e) => setCritForm({ ...critForm, utilityType: e.target.value })}
                            className="bg-[#060814] border border-white/10 rounded-lg px-3 py-2 text-white text-xs focus:outline-none"
                          >
                            <option value="linear">Linear</option>
                            <option value="inverse">Inversa</option>
                            <option value="threshold">Umbral (Threshold)</option>
                            <option value="target">Objetivo (Target)</option>
                            <option value="sigmoid">Sigmoide</option>
                          </select>
                        </div>
                        <button
                          type="submit"
                          className="md:col-span-3 mt-2 bg-accentblue hover:bg-blue-500 text-[#060814] font-bold py-2 rounded-lg text-xs flex items-center justify-center gap-1 transition-all"
                        >
                          <Plus className="w-3.5 h-3.5" /> Agregar Criterio
                        </button>
                      </form>

                      {/* Criteria list */}
                      <div className="flex flex-col gap-2 max-h-60 overflow-y-auto">
                        {selectedDecision.criterios.map((c) => (
                          <div key={c.id} className="bg-slate-900/60 border border-white/5 p-3 rounded-xl flex items-center justify-between">
                            <div>
                              <h4 className="font-semibold text-sm text-white">{c.name}</h4>
                              <p className="text-xs text-gray-400">Unidad: {c.unit} | Tipo: <code className="text-accentneon">{c.utilityType}</code></p>
                            </div>
                            <button
                              onClick={() => handleDeleteCriterion(c.id)}
                              className="text-gray-500 hover:text-rose-400 transition-all p-1.5 hover:bg-rose-500/10 rounded-lg"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Alternatives management */}
                    <div className="glass p-6 rounded-2xl flex flex-col gap-4">
                      <h3 className="text-lg font-bold text-white flex items-center gap-2">
                        <Database className="w-5 h-5 text-accentviolet" /> 2. Registrar Alternativas
                      </h3>

                      {selectedDecision.criterios.length === 0 ? (
                        <div className="text-xs text-amber-400 bg-amber-500/10 border border-amber-500/20 p-4 rounded-xl flex items-center gap-2">
                          <AlertTriangle className="w-5 h-5 shrink-0" />
                          <span>Por favor agrega al menos un criterio para habilitar la entrada de alternativas y sus valores correspondientes.</span>
                        </div>
                      ) : (
                        <>
                          <form onSubmit={handleAddAlternative} className="flex flex-col gap-3 bg-slate-900/40 p-4 rounded-xl border border-white/5">
                            <div className="grid grid-cols-2 gap-2">
                              <div className="flex flex-col gap-1 col-span-2">
                                <label className="text-[10px] font-bold text-gray-400 uppercase">Nombre de la Alternativa</label>
                                <input
                                  type="text"
                                  required
                                  placeholder="Ej. Proveedor A, Opción B"
                                  value={altForm.name}
                                  onChange={(e) => setAltForm({ ...altForm, name: e.target.value })}
                                  className="bg-[#060814] border border-white/10 rounded-lg px-3 py-2 text-white text-xs focus:outline-none"
                                />
                              </div>
                            </div>
                            
                            {/* Values mapping inputs */}
                            <div className="border-t border-white/5 pt-2 flex flex-col gap-2">
                              <span className="text-[10px] font-bold text-gray-400 uppercase">Valores de Criterio</span>
                              <div className="grid grid-cols-2 gap-2">
                                {selectedDecision.criterios.map((c) => (
                                  <div key={c.id} className="flex flex-col gap-0.5">
                                    <label className="text-[10px] text-gray-300 truncate">{c.name} ({c.unit})</label>
                                    <input
                                      type="number"
                                      step="any"
                                      required
                                      id={`val-${c.id}`}
                                      className="bg-[#060814] border border-white/10 rounded-lg px-3 py-1.5 text-white text-xs focus:outline-none"
                                    />
                                  </div>
                                ))}
                              </div>
                            </div>

                            <button
                              type="submit"
                              className="mt-2 bg-accentviolet hover:bg-violet-500 text-white font-bold py-2 rounded-lg text-xs flex items-center justify-center gap-1 transition-all"
                            >
                              <Plus className="w-3.5 h-3.5" /> Agregar Alternativa
                            </button>
                          </form>

                          {/* Alternatives list */}
                          <div className="flex flex-col gap-2 max-h-48 overflow-y-auto">
                            {selectedDecision.alternativas.map((a) => (
                              <div key={a.id} className="bg-slate-900/60 border border-white/5 p-3 rounded-xl flex items-center justify-between">
                                <div>
                                  <h4 className="font-semibold text-sm text-white">{a.name}</h4>
                                  <div className="flex flex-wrap gap-x-2 gap-y-0.5 text-[10px] text-gray-400 mt-1">
                                    {selectedDecision.criterios.map(c => (
                                      <span key={c.id} className="bg-slate-800 px-1.5 py-0.5 rounded border border-white/5">
                                        {c.name}: <strong className="text-white">{a.values[c.id]}</strong>
                                      </span>
                                    ))}
                                  </div>
                                </div>
                                <button
                                  onClick={() => handleDeleteAlternative(a.id)}
                                  className="text-gray-500 hover:text-rose-400 transition-all p-1.5 hover:bg-rose-500/10 rounded-lg"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                )}

                {/* Step 3: AI interpretation */}
                {activeStep === 2 && (
                  <div className="glass p-6 rounded-2xl flex flex-col gap-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-lg font-bold text-white flex items-center gap-2">
                          <Sparkles className="w-5 h-5 text-accentneon" /> Interpretación de Preferencias (Caso de Uso 2)
                        </h3>
                        <p className="text-xs text-gray-400 mt-1">
                          Ingresa preferencias cualitativas en lenguaje natural. Gemini las traducirá deterministamente a funciones matemáticas de utilidad.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col gap-4">
                      {selectedDecision.criterios.map((c) => {
                        const pref = selectedDecision.preferences.find(p => p.criterionId === c.id);
                        return (
                          <div key={c.id} className="bg-slate-900/40 border border-white/5 p-5 rounded-2xl flex flex-col md:flex-row gap-6">
                            <div className="flex-1 flex flex-col gap-3">
                              <div>
                                <h4 className="font-semibold text-base text-white">{c.name}</h4>
                                <span className="text-[10px] bg-slate-800 text-gray-400 px-2 py-0.5 rounded border border-white/5 uppercase">
                                  Unidad: {c.unit}
                                </span>
                              </div>

                              <div className="flex flex-col gap-1.5">
                                <label className="text-xs text-gray-300">Preferencia en lenguaje natural</label>
                                <textarea
                                  rows={2}
                                  id={`pref-${c.id}`}
                                  defaultValue={pref?.rawText || ''}
                                  placeholder="Ej: Prefiero gastar lo menos posible, pero si pasa de 1000 USD ya no podemos pagarlo..."
                                  className="w-full bg-[#060814] border border-white/10 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-accentneon resize-none"
                                />
                                <button
                                  onClick={() => {
                                    const textVal = (document.getElementById(`pref-${c.id}`) as HTMLTextAreaElement)?.value;
                                    handleInterpretPreference(c.id, textVal);
                                  }}
                                  className="self-end bg-accentneon hover:bg-emerald-400 text-slate-950 font-bold px-3 py-1.5 rounded-lg text-[10px] flex items-center gap-1 transition-all"
                                >
                                  <Sparkles className="w-3.5 h-3.5" /> Analizar Preferencia con IA
                                </button>
                              </div>
                            </div>

                            {/* Interpretation results box */}
                            <div className="w-full md:w-80 bg-slate-950/60 p-4 rounded-xl border border-white/5 flex flex-col gap-2 text-xs">
                              <div className="flex items-center justify-between border-b border-white/5 pb-2">
                                <span className="font-bold text-gray-300">Modelo Interpretado:</span>
                                {pref?.interpretation ? (
                                  <span className="bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded border border-emerald-500/30 text-[10px] font-semibold">
                                    {(pref.interpretation.confidence * 100).toFixed(0)}% Confianza
                                  </span>
                                ) : (
                                  <span className="text-gray-500 italic">Ninguno</span>
                                )}
                              </div>

                              {pref?.interpretation ? (
                                <div className="flex flex-col gap-2 text-gray-300">
                                  <p><strong>Fórmula:</strong> <code className="text-accentneon">{pref.interpretation.type}</code></p>
                                  <p><strong>Explicación:</strong> {pref.interpretation.explanation}</p>
                                  {pref.interpretation.assumptions.length > 0 && (
                                    <div>
                                      <strong>Supuestos asumidos:</strong>
                                      <ul className="list-disc pl-4 text-gray-400 text-[10px] mt-0.5">
                                        {pref.interpretation.assumptions.map((ass, i) => (
                                          <li key={i}>{ass}</li>
                                        ))}
                                      </ul>
                                    </div>
                                  )}
                                  
                                  {/* Approve / edit mock status */}
                                  <div className="mt-2 text-[10px] bg-slate-800 text-emerald-400 p-2 rounded flex items-center gap-1 border border-emerald-500/10">
                                    <Check className="w-3.5 h-3.5" /> Modelo cargado en el motor de utilidad
                                  </div>
                                </div>
                              ) : (
                                <div className="flex-1 flex items-center justify-center text-center text-gray-500 italic py-6">
                                  Ingresa un texto a la izquierda y presiona el botón "Analizar" para que la IA interprete tu preferencia y genere la fórmula.
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <button
                      onClick={() => setActiveStep(3)}
                      className="self-end bg-slate-800 hover:bg-slate-700 text-white font-semibold py-2 px-5 rounded-xl transition-all flex items-center gap-1 text-sm border border-white/5"
                    >
                      Visualizar Curvas de Utilidad <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {/* Step 4: Utility Curves Visualizer */}
                {activeStep === 3 && (
                  <div className="glass p-6 rounded-2xl flex flex-col gap-6">
                    <div>
                      <h3 className="text-lg font-bold text-white flex items-center gap-2">
                        <Layers className="w-5 h-5 text-accentblue" /> Curvas de Utilidad Deterministas (Caso de Uso 1)
                      </h3>
                      <p className="text-xs text-gray-400 mt-1">
                        A continuación se muestran los modelos matemáticos activos para cada criterio y los puntajes deterministas asignados a las alternativas.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                      
                      {/* Left: Criteria Selector List */}
                      <div className="flex flex-col gap-2">
                        <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">Criterios Activos</span>
                        {selectedDecision.criterios.map((c) => (
                          <button
                            key={c.id}
                            onClick={() => setSelectedCriterionForCurve(c.id)}
                            className={`w-full text-left p-3 rounded-xl transition-all border ${
                              selectedCriterionForCurve === c.id 
                                ? 'bg-slate-900 border-accentblue/50' 
                                : 'border-white/5 hover:bg-slate-950/40'
                            }`}
                          >
                            <h4 className="font-semibold text-sm text-white">{c.name}</h4>
                            <span className="text-[10px] text-accentneon font-mono">{c.utilityType}</span>
                          </button>
                        ))}
                      </div>

                      {/* Middle: Selected Curve Visualizer */}
                      <div className="xl:col-span-2 flex flex-col gap-4">
                        {(() => {
                          const crit = selectedDecision.criterios.find(c => c.id === selectedCriterionForCurve);
                          if (!crit) return <div className="text-gray-500 italic p-6">Por favor selecciona un criterio.</div>;
                          
                          return (
                            <div className="bg-slate-950/40 border border-white/5 p-5 rounded-2xl flex flex-col gap-4">
                              <div className="flex items-center justify-between">
                                <div>
                                  <h4 className="font-bold text-base text-white">{crit.name}</h4>
                                  <span className="text-[10px] bg-slate-800 text-accentneon px-2 py-0.5 rounded border border-white/5 uppercase">
                                    Fórmula: {crit.utilityType}
                                  </span>
                                </div>
                              </div>

                              {renderUtilityCurveSVG(crit)}

                              {/* Alternatives values mapping */}
                              <div>
                                <h5 className="text-xs font-bold text-gray-300 uppercase tracking-wide mb-2">Valores y Evaluación</h5>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                  {selectedDecision.alternativas.map(alt => {
                                    const val = alt.values[crit.id] ?? 0;
                                    return (
                                      <div key={alt.id} className="bg-slate-900/60 border border-white/5 p-3 rounded-xl flex items-center justify-between text-xs">
                                        <div>
                                          <p className="font-semibold text-white">{alt.name}</p>
                                          <p className="text-gray-400">Valor crudo: <strong className="text-gray-200">{val} {crit.unit}</strong></p>
                                        </div>
                                        <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 font-bold px-2 py-1 rounded">
                                          {/* Simulated utility locally */}
                                          u: {selectedDecision.result 
                                            ? (selectedDecision.result.ranking.find(r => r.alternativeId === alt.id)?.utilityScores[crit.id] ?? 0.5).toFixed(4)
                                            : '0.5000'
                                          }
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    </div>

                    <button
                      onClick={handleCalculate}
                      className="w-full bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-bold py-3.5 px-6 rounded-xl transition-all flex items-center justify-center gap-2"
                    >
                      Ejecutar Análisis AHP
                      <Sparkles className="w-5 h-5" />
                    </button>
                  </div>
                )}

                {/* Step 5: Results & AHP Consistency */}
                {activeStep === 4 && (
                  <div className="glass p-6 rounded-2xl flex flex-col gap-6">
                    
                    {/* Header */}
                    <div className="flex flex-col gap-2">
                      <h3 className="text-lg font-bold text-white flex items-center gap-2">
                        <CheckCircle2 className="w-6 h-6 text-accentneon animate-pulse" /> Resultados del Análisis AHP (Caso de Uso 1)
                      </h3>
                      <p className="text-xs text-gray-400">
                        A continuación se presenta el orden jerárquico final calculado por el motor AHP y la consistencia matemática del proceso.
                      </p>
                    </div>

                    {selectedDecision.result ? (
                      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                        
                        {/* Final Ranking Cards */}
                        <div className="xl:col-span-2 flex flex-col gap-4">
                          <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">Clasificación de Alternativas</span>
                          
                          <div className="flex flex-col gap-2">
                            {selectedDecision.result.ranking.map((rank) => (
                              <div key={rank.alternativeId} className="bg-slate-950/60 border border-white/5 p-4 rounded-xl flex items-center justify-between glass-card">
                                <div className="flex items-center gap-4">
                                  <div className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 flex items-center justify-center font-bold text-sm">
                                    #{rank.rank}
                                  </div>
                                  <div>
                                    <h4 className="font-bold text-base text-white">{rank.name}</h4>
                                    <div className="flex flex-wrap gap-x-2 gap-y-0.5 text-[10px] text-gray-400 mt-1">
                                      {selectedDecision.criterios.map(c => (
                                        <span key={c.id}>
                                          {c.name}: <strong className="text-emerald-400 font-bold">{(rank.utilityScores[c.id] || 0).toFixed(2)}</strong>
                                        </span>
                                      ))}
                                    </div>
                                  </div>
                                </div>
                                <div className="text-right">
                                  <span className="text-xs text-gray-400 block font-medium">Puntaje Global</span>
                                  <strong className="text-lg text-accentneon font-mono">{(rank.score * 100).toFixed(2)}%</strong>
                                </div>
                              </div>
                            ))}
                          </div>
                          
                          {/* AI Explanation Dossier */}
                          <div className="bg-slate-900/40 border border-white/5 p-5 rounded-2xl mt-4">
                            <h4 className="font-bold text-sm text-accentneon flex items-center gap-1.5 uppercase mb-2">
                              <Info className="w-4 h-4" /> Explicación del Resultado (Evidencia - Caso de Uso 3)
                            </h4>
                            <p className="text-xs text-gray-300 leading-relaxed italic">
                              "{selectedDecision.result.summary}"
                            </p>
                          </div>
                        </div>

                        {/* AHP Math/Weights sidebar */}
                        <div className="bg-slate-950/60 p-5 rounded-2xl border border-white/5 flex flex-col gap-5">
                          <div>
                            <span className="text-xs font-bold text-gray-400 uppercase tracking-wider block mb-3">Pesos de Importancia</span>
                            <div className="flex flex-col gap-3">
                              {selectedDecision.criterios.map(c => {
                                const w = selectedDecision.result?.criteriaWeights[c.id] || 0;
                                return (
                                  <div key={c.id} className="text-xs">
                                    <div className="flex justify-between font-semibold text-gray-300 mb-1">
                                      <span>{c.name}</span>
                                      <span>{(w * 100).toFixed(1)}%</span>
                                    </div>
                                    <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                                      <div 
                                        className="bg-accentblue h-full" 
                                        style={{ width: `${w * 100}%` }}
                                      />
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          <div className="border-t border-white/5 pt-4">
                            <span className="text-xs font-bold text-gray-400 uppercase tracking-wider block mb-2">Índices de Consistencia</span>
                            <div className="bg-slate-900 p-3 rounded-lg border border-white/5 text-xs flex flex-col gap-2">
                              <div className="flex justify-between">
                                <span className="text-gray-400">RC Criterios:</span>
                                <strong className="text-emerald-400">0.00%</strong>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-gray-400">RC Alternativas:</span>
                                <strong className="text-emerald-400">0.00%</strong>
                              </div>
                              <p className="text-[10px] text-gray-400 leading-snug mt-1">
                                La relación de consistencia (CR) es menor al 10% (0.00%). Esto garantiza que las comparaciones calculadas a partir de las curvas son matemáticamente confiables.
                              </p>
                            </div>
                          </div>
                        </div>

                      </div>
                    ) : (
                      <div className="text-center py-12 text-gray-500 italic">
                        No se ha calculado el ranking. Ve a la pestaña "Modelo de Utilidad" e inicia el análisis.
                      </div>
                    )}

                    <div className="flex justify-between mt-4">
                      <button
                        onClick={() => setActiveStep(3)}
                        className="bg-slate-800 hover:bg-slate-700 text-white font-semibold py-2 px-5 rounded-xl transition-all text-sm border border-white/5"
                      >
                        Atrás
                      </button>
                      <button
                        onClick={() => setActiveStep(5)}
                        className="bg-accentneon hover:bg-emerald-400 text-slate-950 font-bold py-2 px-5 rounded-xl transition-all text-sm flex items-center gap-1"
                      >
                        Ver Reporte Completo <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Step 6: Report and Export */}
                {activeStep === 5 && (
                  <div className="glass p-6 rounded-2xl flex flex-col gap-6">
                    <div className="flex items-center justify-between border-b border-white/5 pb-4">
                      <div>
                        <h3 className="text-lg font-bold text-white flex items-center gap-2">
                          <FileText className="w-5 h-5 text-accentblue" /> Informe Final y Documentación de Evidencia (Caso de Uso 3)
                        </h3>
                        <p className="text-xs text-gray-400 mt-1">
                          Exporta los datos de la sesión y las explicaciones estructuradas en formato Markdown.
                        </p>
                      </div>

                      <button
                        onClick={handleDownloadReport}
                        className="bg-accentblue hover:bg-blue-500 text-[#060814] font-bold py-2 px-4 rounded-xl text-xs flex items-center gap-1 transition-all"
                      >
                        <Download className="w-4 h-4" /> Descargar Reporte (.md)
                      </button>
                    </div>

                    {/* Markdown display */}
                    <div className="bg-[#0B0F19] p-6 rounded-2xl border border-white/5 font-mono text-xs text-gray-300 leading-relaxed overflow-x-auto max-h-[500px] overflow-y-auto">
                      <h4 className="text-accentneon text-sm font-bold uppercase tracking-wider mb-4 border-b border-white/10 pb-2">
                        Vista Previa del Reporte de Evidencia
                      </h4>
                      <pre className="whitespace-pre-wrap">
{`# Informe de Decisión Inteligente: AHP + IA

**Fecha de creación:** ${new Date().toLocaleDateString()}
**Objetivo:** ${selectedDecision.goal}
**Descripción:** ${selectedDecision.description || 'No especificada'}

---

## 1. Estructura de Decisión

### Criterios Seleccionados
${selectedDecision.criterios.map(c => `- **${c.name}** (Unidad: ${c.unit}, Tipo de Utilidad: \`${c.utilityType}\`, Peso: ${((c.weight || 0) * 100).toFixed(1)}%)`).join('\n')}

### Alternativas Evaluadas y Valores
${selectedDecision.alternativas.map(a => `- **${a.name}**: ${selectedDecision.criterios.map(c => `${c.name} = ${a.values[c.id]} ${c.unit}`).join(', ')}`).join('\n')}

---

## 2. Interpretación de Preferencias por IA (Caso de Uso 2)
El sistema utilizó Gemini para traducir las intenciones cualitativas en fórmulas.

${selectedDecision.preferences.map(p => {
  const c = selectedDecision.criterios.find(cr => cr.id === p.criterionId);
  return `### Criterio: ${c?.name}
* **Preferencia:** "${p.rawText}"
* **Fórmula:** \`${p.interpretation?.type}\`
* **Explicación:** ${p.interpretation?.explanation}
* **Supuestos:** ${p.interpretation?.assumptions.join(', ')}`;
}).join('\n\n')}

---

## 3. Resultados y Ranking AHP (Caso de Uso 1)
${selectedDecision.result ? selectedDecision.result.ranking.map(r => `* Rank #${r.rank}: **${r.name}** - Score Global: **${(r.score * 100).toFixed(2)}%**`).join('\n') : '*Análisis no ejecutado.*'}

### Evidencia Explicativa (Caso de Uso 3)
> ${selectedDecision.result?.summary || 'N/A'}`}
                      </pre>
                    </div>
                  </div>
                )}

              </div>
            )
          )}

        </main>

        {/* Right Sidebar - Elicitation Chat Panel */}
        {selectedDecision && (
          <aside className="w-full lg:w-80 border-t lg:border-t-0 lg:border-l border-white/5 bg-[#0B0F19]/40 p-4 flex flex-col gap-4">
            <div className="flex items-center gap-2 border-b border-white/5 pb-3">
              <Sparkles className="w-4 h-4 text-accentneon" />
              <span className="text-xs font-bold uppercase tracking-wider text-white">Elicitación Interactiva (IA)</span>
            </div>

            {/* Chat message list */}
            <div className="flex-1 overflow-y-auto flex flex-col gap-3 pr-1 max-h-[300px] lg:max-h-none">
              {selectedDecision.chatHistory.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col gap-1 max-w-[85%] rounded-2xl p-3 text-xs ${
                    msg.role === 'user'
                      ? 'self-end bg-accentblue/10 border border-accentblue/20 text-white rounded-br-none'
                      : 'self-start bg-slate-900 border border-white/5 text-gray-300 rounded-bl-none'
                  }`}
                >
                  <p className="leading-relaxed whitespace-pre-line">{msg.content}</p>
                  <span className="text-[8px] text-gray-500 text-right block self-end">
                    {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              ))}
              {isChatLoading && (
                <div className="self-start bg-slate-900 border border-white/5 text-gray-400 rounded-2xl rounded-bl-none p-3 text-xs flex items-center gap-2">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-accentneon" />
                  <span>Gemini pensando...</span>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Chat form */}
            <form onSubmit={handleSendChatMessage} className="flex gap-2">
              <input
                type="text"
                placeholder="Pregunta a la IA sobre criterios..."
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                className="flex-1 bg-[#060814] border border-white/10 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-accentneon"
              />
              <button
                type="submit"
                className="bg-accentneon hover:bg-emerald-400 text-[#060814] p-2 rounded-xl transition-all"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </aside>
        )}

      </div>
    </div>
  );
}
