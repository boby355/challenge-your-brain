// The one shape of a Brain reply, whoever wrote it: the local provider today,
// an AI server later. Anything outside the limits is corrected here.
export const LIMITS = { delay: [0, 1500], speak: [600, 8000] };

const clamp = (value, [low, high], otherwise) =>
  Math.min(high, Math.max(low, Number.isFinite(value) ? value : otherwise));

// `expressions` is the list of real face names (assets/stickers/expressions.json).
// Returns null when there is nothing to say.
export function normalizeResponse(response, expressions) {
  const reply = typeof response?.reply === 'string' ? response.reply.trim() : '';
  if (!reply) return null;
  return {
    reply,
    expression: expressions.includes(response.expression) ? response.expression : 'NEUTRAL',
    delay_ms: clamp(response.delay_ms, LIMITS.delay, 400),
    speak_duration_ms: clamp(response.speak_duration_ms, LIMITS.speak, reply.length * 45),
  };
}
