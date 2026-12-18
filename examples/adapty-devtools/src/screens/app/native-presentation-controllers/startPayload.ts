import { hasNonFinite } from './appMessage.ts';

export const START_PAYLOAD_PLACEHOLDER = 'Start payload (json, e.g. {"userName":"Ann"}; empty = omitted)';

// `payload: undefined` = empty input, the param is omitted
export type StartPayloadParseResult = { payload: Record<string, unknown> | undefined } | { error: string };

// The payload must be a JSON object: arrays, primitives and null are rejected.
export function parseStartPayloadJson(json: string): StartPayloadParseResult {
  if (!json.trim()) {
    return { payload: undefined };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { error: 'not valid JSON' };
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { error: 'expected a JSON object' };
  }
  // JSON.parse turns 1e400 into Infinity, which would reach the flow as null
  if (hasNonFinite(parsed)) {
    return { error: 'non-finite number' };
  }
  return { payload: parsed as Record<string, unknown> };
}
