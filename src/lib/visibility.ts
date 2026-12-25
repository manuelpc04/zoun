export type VisibilityPhase = 'closed' | 'entering' | 'open' | 'leaving'
export type VisibilityEvent = 'show' | 'shown' | 'request-hide' | 'hidden'

export function reduceVisibility(
  phase: VisibilityPhase,
  event: VisibilityEvent,
): VisibilityPhase {
  if (phase === 'closed' && event === 'show') return 'entering'
  if (phase === 'entering' && event === 'shown') return 'open'
  if (phase === 'open' && event === 'request-hide') return 'leaving'
  if (phase === 'leaving' && event === 'hidden') return 'closed'
  return phase
}
