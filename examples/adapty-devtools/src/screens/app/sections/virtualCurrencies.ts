// Type-only import: Node loads this file with type stripping in scripts/start-payload.test.mts
import type { AdaptyProfile } from '@adapty/capacitor';

// One `<code>: <available>` per line, sorted by code; '—' when the profile has none
export function describeVirtualCurrencies(virtualCurrencies: AdaptyProfile['virtualCurrencies']): string {
  const entries = Object.entries(virtualCurrencies ?? {});
  if (entries.length === 0) return '—';
  return entries
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([code, balance]) => `${code}: ${balance.available}`)
    .join('\n');
}
