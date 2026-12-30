/** The way training goes round: what is behind, a plan for it, the work, what came of it, what to change, and again. */
export const STAGES = ['base', 'plan', 'train', 'results', 'advice'] as const;
export type Stage = (typeof STAGES)[number];
export interface Facts { /** Maxes and wanted ratios are there. */ base: boolean; plan: boolean; /** Pieces of advice waiting. */ advice: number; /** Days to the planned end. */ left: number | null }
const LAST = 7;
/** Where the next step is. A running plan is never held up by ratios that were not set. */
export function stageNow({ base, plan, advice, left }: Facts): Stage {
  if (!plan) return base ? 'plan' : 'base';
  if (advice) return 'advice';
  return left != null && left < LAST ? 'results' : 'train';
}
