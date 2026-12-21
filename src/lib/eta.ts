/**
 * Estimates time left in an encoding pass from its average speed so far.
 * Returns undefined until there is enough progress for a stable guess.
 */
export function createEtaEstimator() {
  let startedAt = 0;

  return {
    /** Call when a new pass starts (e.g. a retry), so its speed is measured fresh. */
    reset() {
      startedAt = performance.now();
    },
    /** `fraction` is the pass completion, from 0 to 1. */
    update(fraction: number): number | undefined {
      if (!startedAt) startedAt = performance.now();
      const elapsed = (performance.now() - startedAt) / 1000;
      if (fraction < 0.02 || fraction >= 1 || elapsed < 1) return undefined;
      return Math.max(0, Math.round((elapsed * (1 - fraction)) / fraction));
    },
  };
}
