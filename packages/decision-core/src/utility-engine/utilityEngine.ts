import { UtilityConfig } from '@ahp-dashboard/shared';

/**
 * Evaluates a raw value against a utility configuration, returning a score between 0 and 1.
 * 
 * @param value The raw alternative value for the criterion
 * @param config The utility function configuration parameters
 * @returns A normalized utility score in the range [0, 1]
 */
export function evaluateUtility(value: number, config: UtilityConfig): number {
  if (isNaN(value) || value === null || value === undefined) {
    return 0;
  }

  switch (config.type) {
    case 'linear': {
      const { min, max } = config;
      if (min === max) return 1;
      if (min < max) {
        if (value <= min) return 0;
        if (value >= max) return 1;
        return (value - min) / (max - min);
      } else {
        // Lower is better (e.g. min = 10, max = 5)
        if (value >= min) return 0;
        if (value <= max) return 1;
        return (min - value) / (min - max);
      }
    }

    case 'inverse': {
      const { min, max } = config;
      // Inverse utility: u = (1/v - 1/max) / (1/min - 1/max)
      // Usually, lower is better. If value <= min, utility = 1. If value >= max, utility = 0.
      if (min === max) return 1;
      const actualMin = Math.min(min, max);
      const actualMax = Math.max(min, max);

      if (value <= actualMin) return 1;
      if (value >= actualMax) return 0;

      // Avoid division by zero
      const val = value === 0 ? 0.0001 : value;
      const rMin = actualMin === 0 ? 0.0001 : actualMin;
      const rMax = actualMax === 0 ? 0.0001 : actualMax;

      const score = (1 / val - 1 / rMax) / (1 / rMin - 1 / rMax);
      return Math.min(1, Math.max(0, score));
    }

    case 'threshold': {
      const { ideal, maximum, behavior } = config;
      if (ideal === maximum) return value >= ideal ? 1 : 0;

      if (ideal < maximum) {
        // Higher values are worse after ideal (e.g. starting project delay)
        if (value <= ideal) return 1;
        if (value >= maximum) return 0;
        // In between: decay from 1 to 0
        return 1 - (value - ideal) / (maximum - ideal);
      } else {
        // Lower values are worse (minimum threshold, ideal is larger than maximum)
        if (value >= ideal) return 1;
        if (value <= maximum) return 0;
        // In between: rise from 0 to 1
        return (value - maximum) / (ideal - maximum);
      }
    }

    case 'target': {
      const { target, tolerance, decay } = config;
      const diff = Math.abs(value - target);
      if (diff <= tolerance) return 1;

      const excess = diff - tolerance;
      // Define a scale factor for decay; default to using tolerance as a unit width
      const scale = tolerance === 0 ? 1 : tolerance;

      if (decay === 'linear') {
        const score = 1 - (excess / scale);
        return Math.max(0, score);
      } else {
        // Gaussian decay: exp(-excess^2 / (2 * scale^2))
        return Math.exp(-(excess * excess) / (2 * scale * scale));
      }
    }

    case 'piecewise': {
      const { points } = config;
      if (!points || points.length === 0) return 0;
      if (points.length === 1) return points[0].utility;

      // Sort points by value ascending
      const sortedPoints = [...points].sort((a, b) => a.value - b.value);

      if (value <= sortedPoints[0].value) {
        return sortedPoints[0].utility;
      }
      if (value >= sortedPoints[sortedPoints.length - 1].value) {
        return sortedPoints[sortedPoints.length - 1].utility;
      }

      // Find interval
      for (let i = 0; i < sortedPoints.length - 1; i++) {
        const p1 = sortedPoints[i];
        const p2 = sortedPoints[i + 1];
        if (value >= p1.value && value <= p2.value) {
          const ratio = (value - p1.value) / (p2.value - p1.value);
          return p1.utility + ratio * (p2.utility - p1.utility);
        }
      }
      return 0;
    }

    case 'sigmoid': {
      const { midpoint, slope } = config;
      // standard sigmoid: 1 / (1 + exp(-slope * (v - midpoint)))
      const score = 1 / (1 + Math.exp(-slope * (value - midpoint)));
      return Math.min(1, Math.max(0, score));
    }

    case 'penalty': {
      const { limit, penaltyFactor } = config;
      // Apply penalty if value exceeds limit (assuming lower is better, or standard penalty limit)
      if (value > limit) {
        const score = 1 - penaltyFactor * (value - limit);
        return Math.min(1, Math.max(0, score));
      }
      return 1;
    }

    default:
      return 0;
  }
}
