import { AHPMatrixResult, Alternative, Criterion, AlternativeRanking } from '@ahp-dashboard/shared';

// Random Consistency Index (RI) table for AHP (1-indexed for n)
const RANDOM_INDEX_TABLE: Record<number, number> = {
  1: 0.00,
  2: 0.00,
  3: 0.58,
  4: 0.90,
  5: 1.12,
  6: 1.24,
  7: 1.32,
  8: 1.41,
  9: 1.45,
  10: 1.49,
};

/**
 * Gets the Random Index (RI) for a matrix of size n.
 */
export function getRandomIndex(n: number): number {
  if (n <= 0) return 0;
  if (n in RANDOM_INDEX_TABLE) return RANDOM_INDEX_TABLE[n];
  return 1.51; // Approximation for large n
}

/**
 * Builds a pairwise comparison matrix from list of elements and custom comparison inputs.
 * Comparisons list contains entries like { i: number, j: number, value: number } where value is between 1 and 9.
 */
export function buildPairwiseMatrix(size: number, comparisons: { i: number; j: number; value: number }[]): number[][] {
  const matrix: number[][] = Array(size).fill(0).map(() => Array(size).fill(1));

  for (const comp of comparisons) {
    const { i, j, value } = comp;
    if (i >= 0 && i < size && j >= 0 && j < size) {
      matrix[i][j] = value;
      matrix[j][i] = 1 / value;
    }
  }

  // Ensure diagonal is strictly 1
  for (let d = 0; d < size; d++) {
    matrix[d][d] = 1;
  }

  return matrix;
}

/**
 * Mapea deterministamente la diferencia de utilidades a la escala AHP [1-9].
 * Utiliza un mapeo exponencial: a_ij = 9^(u_i - u_j).
 * Esto garantiza que la matriz resultante sea matemáticamente consistente (CR = 0).
 */
export function buildPairwiseMatrixFromUtilities(utilities: number[]): number[][] {
  const size = utilities.length;
  const matrix: number[][] = Array(size).fill(0).map(() => Array(size).fill(1));

  for (let i = 0; i < size; i++) {
    for (let j = 0; j < size; j++) {
      if (i === j) {
        matrix[i][j] = 1;
      } else {
        const diff = utilities[i] - utilities[j];
        // 9^diff ensures:
        // - if diff = 1 (1.0 vs 0.0), a_ij = 9
        // - if diff = 0 (equal), a_ij = 1
        // - if diff = -1, a_ij = 1/9
        // - a_ij * a_jk = 9^(u_i - u_j) * 9^(u_j - u_k) = 9^(u_i - u_k) = a_ik (perfectly consistent!)
        matrix[i][j] = Math.pow(9, diff);
      }
    }
  }

  return matrix;
}

/**
 * Normalizes a pairwise comparison matrix by dividing each element by its column's sum.
 */
export function normalizeMatrix(matrix: number[][]): number[][] {
  const size = matrix.length;
  const colSums = Array(size).fill(0);

  // Compute column sums
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      colSums[j] += matrix[i][j];
    }
  }

  // Create normalized matrix
  const normalized: number[][] = Array(size).fill(0).map(() => Array(size).fill(0));
  for (let i = 0; i < size; i++) {
    for (let j = 0; j < size; j++) {
      normalized[i][j] = colSums[j] === 0 ? 0 : matrix[i][j] / colSums[j];
    }
  }

  return normalized;
}

/**
 * Calculates weights from a normalized matrix by averaging each row.
 */
export function calculateWeights(normalizedMatrix: number[][]): number[] {
  const size = normalizedMatrix.length;
  const weights = Array(size).fill(0);

  for (let i = 0; i < size; i++) {
    let sum = 0;
    for (let j = 0; j < size; j++) {
      sum += normalizedMatrix[i][j];
    }
    weights[i] = sum / size;
  }

  return weights;
}

/**
 * Calculates the Consistency Index (CI) and Consistency Ratio (CR) for a matrix.
 */
export function calculateConsistency(matrix: number[][], weights: number[]): {
  lambdaMax: number;
  consistencyIndex: number;
  consistencyRatio: number;
  isConsistent: boolean;
} {
  const size = matrix.length;
  if (size <= 2) {
    return {
      lambdaMax: size,
      consistencyIndex: 0,
      consistencyRatio: 0,
      isConsistent: true,
    };
  }

  // Multiply matrix by weights to get weighted sum vector
  const weightedSum = Array(size).fill(0);
  for (let i = 0; i < size; i++) {
    for (let j = 0; j < size; j++) {
      weightedSum[i] += matrix[i][j] * weights[j];
    }
  }

  // Divide weighted sum elements by corresponding weights and average them to find lambda_max
  let lambdaMaxSum = 0;
  for (let i = 0; i < size; i++) {
    lambdaMaxSum += weights[i] === 0 ? size : weightedSum[i] / weights[i];
  }
  const lambdaMax = lambdaMaxSum / size;

  // Compute Consistency Index (CI)
  const consistencyIndex = (lambdaMax - size) / (size - 1);

  // Compute Consistency Ratio (CR)
  const ri = getRandomIndex(size);
  const consistencyRatio = ri === 0 ? 0 : consistencyIndex / ri;

  // Standard threshold in AHP: CR < 0.1 is considered acceptable/consistent
  const isConsistent = consistencyRatio < 0.1;

  return {
    lambdaMax,
    consistencyIndex: Math.max(0, consistencyIndex), // Clamp negative floats due to floating point inaccuracies
    consistencyRatio: Math.max(0, consistencyRatio),
    isConsistent,
  };
}

/**
 * Performs full AHP matrix analysis (normalization, weight calculation, and consistency check).
 */
export function analyzeMatrix(matrix: number[][]): AHPMatrixResult {
  const size = matrix.length;
  if (size === 0) {
    return { matrix, weights: [], consistencyRatio: 0, consistencyIndex: 0, isConsistent: true };
  }

  const normalized = normalizeMatrix(matrix);
  const weights = calculateWeights(normalized);
  const { consistencyIndex, consistencyRatio, isConsistent } = calculateConsistency(matrix, weights);

  return {
    matrix,
    weights,
    consistencyIndex,
    consistencyRatio,
    isConsistent,
  };
}

/**
 * Combines criteria weights and alternative utility scores to rank alternatives.
 * 
 * @param alternatives List of alternatives
 * @param criteria List of criteria (with weights already defined/calculated)
 * @param criteriaWeights Map of criterionId to its weight
 * @param alternativeUtilityScores Map of alternativeId -> (criterionId -> score)
 * @returns Sorted list of alternative rankings
 */
export function rankAlternatives(
  alternatives: Alternative[],
  criteria: Criterion[],
  criteriaWeights: Record<string, number>,
  alternativeUtilityScores: Record<string, Record<string, number>>
): AlternativeRanking[] {
  const rankings: AlternativeRanking[] = alternatives.map((alt) => {
    let globalScore = 0;
    const utilityScores: Record<string, number> = {};

    for (const criterion of criteria) {
      const weight = criteriaWeights[criterion.id] || 0;
      const score = (alternativeUtilityScores[alt.id] && alternativeUtilityScores[alt.id][criterion.id]) ?? 0;
      utilityScores[criterion.id] = score;
      globalScore += score * weight;
    }

    return {
      alternativeId: alt.id,
      name: alt.name,
      score: globalScore,
      utilityScores,
      rank: 0, // Filled later after sorting
    };
  });

  // Sort by score descending
  rankings.sort((a, b) => b.score - a.score);

  // Assign ranks
  rankings.forEach((ranking, idx) => {
    ranking.rank = idx + 1;
  });

  return rankings;
}
