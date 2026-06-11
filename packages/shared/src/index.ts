export type UtilityType =
  | 'linear'
  | 'inverse'
  | 'threshold'
  | 'target'
  | 'piecewise'
  | 'sigmoid'
  | 'penalty';

export interface BaseUtilityConfig {
  type: UtilityType;
}

export interface LinearConfig extends BaseUtilityConfig {
  type: 'linear';
  min: number;
  max: number;
}

export interface InverseConfig extends BaseUtilityConfig {
  type: 'inverse';
  min: number;
  max: number;
}

export interface ThresholdConfig extends BaseUtilityConfig {
  type: 'threshold';
  ideal: number;
  maximum: number;
  behavior: 'equal_before' | 'zero_after';
}

export interface TargetConfig extends BaseUtilityConfig {
  type: 'target';
  target: number;
  tolerance: number; // acceptable delta around target
  decay: 'linear' | 'gaussian'; // how utility decays as it deviates from target
}

export interface PiecewisePoint {
  value: number;
  utility: number; // must be between 0 and 1
}

export interface PiecewiseConfig extends BaseUtilityConfig {
  type: 'piecewise';
  points: PiecewisePoint[]; // ordered by value ascending
}

export interface SigmoidConfig extends BaseUtilityConfig {
  type: 'sigmoid';
  midpoint: number; // value where utility is 0.5
  slope: number;    // determines steepness (positive = higher values better, negative = lower values better)
}

export interface PenaltyConfig extends BaseUtilityConfig {
  type: 'penalty';
  limit: number;
  penaltyFactor: number; // factor multiplied to values exceeding limit
}

export type UtilityConfig =
  | LinearConfig
  | InverseConfig
  | ThresholdConfig
  | TargetConfig
  | PiecewiseConfig
  | SigmoidConfig
  | PenaltyConfig;

export interface Criterion {
  id: string;
  name: string;
  description?: string;
  unit: string; // e.g. "USD", "days", "km", "points"
  utilityType: UtilityType;
  utilityConfig: UtilityConfig;
  weight: number; // AHP computed weight (sum of all criteria weights = 1.0)
}

export interface Alternative {
  id: string;
  name: string;
  description?: string;
  values: Record<string, number>; // key: criterionId, value: numeric score/value
}

export interface PreferenceInterpretation {
  type: UtilityType;
  config: UtilityConfig;
  confidence: number;
  assumptions: string[];
  explanation: string;
}

export interface Preference {
  criterionId: string;
  rawText: string;
  interpretation: PreferenceInterpretation | null;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

export interface AlternativeRanking {
  alternativeId: string;
  name: string;
  score: number; // Global weighted utility score [0-1]
  utilityScores: Record<string, number>; // criterionId -> evaluated utility score [0-1]
  rank: number; // 1, 2, ...
}

export interface AHPMatrixResult {
  matrix: number[][];
  weights: number[];
  consistencyRatio: number;
  consistencyIndex: number;
  isConsistent: boolean;
}

export interface DecisionResult {
  ranking: AlternativeRanking[];
  criteriaWeights: Record<string, number>; // criterionId -> weight
  consistency: {
    criteriaMatrix: AHPMatrixResult;
    alternativesMatrices: Record<string, AHPMatrixResult>; // criterionId -> matrix result
  };
  summary: string; // AI generated final overview
  createdAt: string;
}

export interface Decision {
  id: string;
  goal: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  criterios: Criterion[];
  alternativas: Alternative[];
  preferences: Preference[];
  chatHistory: ChatMessage[];
  result: DecisionResult | null;
}
