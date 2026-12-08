import type {
  CreateFlowViewParamsInput,
  FlowCustomLocalizationResolver,
  FlowLocalizationResolver,
  FlowLocalizationSource,
  FlowLocalizationStrategy,
} from '@adapty/capacitor';

/** `omit` = no built-in resolver (SDK default `auto`); with a custom resolver it is the `fallbackResolver`. */
export type ResolverOption = 'omit' | FlowLocalizationResolver;
export const resolverOptions: readonly ResolverOption[] = ['omit', 'auto', 'system', 'legacy'];

/** What the stub `customResolver` returns; `off` = no `customResolver`. */
export type CustomResolverMode = 'off' | 'value' | 'null' | 'undefined' | 'throw';
export const customResolverModes: readonly CustomResolverMode[] = ['off', 'value', 'null', 'undefined', 'throw'];

/** Upper bound of the stub delay: the resolver is synchronous, so the delay blocks the JS thread. */
export const MAX_CUSTOM_DELAY_MS = 10_000;

export interface FlowLocalizationConfig {
  /** Stand-only `locale` input (the SDK removed it), see {@link resolvePreferredLocales}. */
  locale: string;
  /** Raw input, see {@link parsePreferredLocales}. */
  preferredLocales: string;
  resolver: ResolverOption;
  customMode: CustomResolverMode;
  /** Returned in `value` mode as typed, untrimmed. */
  customValue: string;
  /** Busy-wait before the answer, ms, clamped to {@link MAX_CUSTOM_DELAY_MS}; the native side waits ~2 s. */
  customDelayMs: string;
}

export const defaultFlowLocalizationConfig: FlowLocalizationConfig = {
  locale: '',
  preferredLocales: '',
  resolver: 'omit',
  customMode: 'off',
  customValue: '',
  customDelayMs: '0',
};

/** App logger used by the stub resolver. */
export type FlowLocalizationLog = (message: string, params: Record<string, unknown>) => void;

/**
 * `''` → not given, `[]` → empty list, otherwise split by `,` with entries kept
 * untrimmed, so `' es , ,fr'` checks the SDK's own trimming.
 */
export function parsePreferredLocales(raw: string): string[] | undefined {
  if (raw === '') return undefined;
  if (raw.trim() === '[]') return [];
  return raw.split(',');
}

/**
 * Boundary rule for the required `preferredLocales`: a given `preferredLocales` (incl. `[]`) wins,
 * else a non-empty stand `locale` becomes `[locale]`, else `[]` (the flow default).
 */
export function resolvePreferredLocales(config: Pick<FlowLocalizationConfig, 'locale' | 'preferredLocales'>): string[] {
  const given = parsePreferredLocales(config.preferredLocales);
  if (given !== undefined) return given;
  return config.locale !== '' ? [config.locale] : [];
}

/** `customDelayMs` as a finite delay in `[0, MAX_CUSTOM_DELAY_MS]`; digits overflowing to `Infinity` hit the cap. */
export function parseCustomDelayMs(raw: string): number {
  const parsed = parseInt(raw, 10);
  if (parsed === Infinity) return MAX_CUSTOM_DELAY_MS;
  return Number.isFinite(parsed) ? Math.min(MAX_CUSTOM_DELAY_MS, Math.max(0, parsed)) : 0;
}

export interface CustomResolverCall {
  index: number;
  preferredLocales: string[];
  source: FlowLocalizationSource;
  mode: Exclude<CustomResolverMode, 'off'>;
  delayMs: number;
  /** Epoch ms when the SDK called the resolver. */
  calledAt: number;
  /** Epoch ms when it answered or threw; absent while pending. */
  answeredAt?: number;
  answer?: string | null;
  threw?: true;
}

type CallPatch = Pick<CustomResolverCall, 'answer' | 'threw'>;

function createCustomResolverLog() {
  let calls: CustomResolverCall[] = [];
  const listeners = new Set<() => void>();
  const notify = (): void => listeners.forEach((listener) => listener());
  return {
    get: (): CustomResolverCall[] => calls,
    reset: (): void => {
      calls = [];
      notify();
    },
    subscribe: (listener: () => void): (() => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    add: (base: Omit<CustomResolverCall, 'index'>): CustomResolverCall => {
      const call: CustomResolverCall = { index: calls.length + 1, ...base };
      calls = [...calls, call];
      notify();
      return call;
    },
    // Replaces the entry immutably; a call from before a reset is dropped
    complete: (call: CustomResolverCall, patch: CallPatch): void => {
      if (!calls.includes(call)) return;
      const completed: CustomResolverCall = { ...call, ...patch, answeredAt: Date.now() };
      calls = calls.map((entry) => (entry === call ? completed : entry));
      notify();
    },
  };
}

/** Cumulative log of every stub `customResolver` call since the last manual reset. */
export const customResolverLog = createCustomResolverLog();

/** For the UI: the answer, `threw` or `pending`. */
export function describeCallAnswer(call: CustomResolverCall): string | null {
  if (call.threw) return 'threw';
  if (call.answeredAt === undefined) return 'pending';
  return call.answer === undefined ? 'undefined' : call.answer;
}

// The SDK calls the resolver synchronously: a delay can only block the JS thread.
// Monotonic clock: a wall-clock jump back must not stretch the spin
function busyWait(ms: number): void {
  const until = performance.now() + ms;
  while (performance.now() < until) {
    // spin
  }
}

function buildCustomResolver(
  config: FlowLocalizationConfig,
  log: FlowLocalizationLog,
): FlowCustomLocalizationResolver | undefined {
  const mode = config.customMode;
  if (mode === 'off') return undefined;
  const delayMs = parseCustomDelayMs(config.customDelayMs);

  return (preferredLocales, source) => {
    const base = { preferredLocales, source, mode, delayMs, calledAt: Date.now() };
    const call = customResolverLog.add(base);
    log('customResolver called', { index: call.index, ...base });
    if (delayMs > 0) busyWait(delayMs);

    if (mode === 'throw') {
      customResolverLog.complete(call, { threw: true });
      log('customResolver throws', { index: call.index });
      throw new Error('devtools customResolver error');
    }
    const answer = mode === 'value' ? config.customValue : mode === 'null' ? null : undefined;
    customResolverLog.complete(call, answer === undefined ? {} : { answer });
    log('customResolver answered', { index: call.index, answer: answer === undefined ? 'undefined' : answer });
    // `null` is outside the type on purpose: the SDK must fall back and warn
    return answer as string | undefined;
  };
}

export function buildLocalizationParams(
  config: FlowLocalizationConfig,
  log: FlowLocalizationLog,
): Pick<CreateFlowViewParamsInput, 'preferredLocales' | 'localizationStrategy'> {
  const preferredLocales = resolvePreferredLocales(config);
  const customResolver = buildCustomResolver(config, log);

  let localizationStrategy: FlowLocalizationStrategy | undefined;
  if (customResolver) {
    localizationStrategy = {
      customResolver,
      ...(config.resolver !== 'omit' && { fallbackResolver: config.resolver }),
    };
  } else if (config.resolver !== 'omit') {
    localizationStrategy = config.resolver;
  }

  return { preferredLocales, ...(localizationStrategy && { localizationStrategy }) };
}

/** For logs: the config with the resolver function described by its mode. */
export function describeLocalization(config: FlowLocalizationConfig) {
  const { customMode, customValue } = config;
  return {
    locale: config.locale || '(none)',
    preferredLocales: resolvePreferredLocales(config),
    resolver: config.resolver,
    customResolver:
      customMode === 'off'
        ? 'off'
        : `${customMode}${customMode === 'value' ? `(${JSON.stringify(customValue)})` : ''}, delay ${parseCustomDelayMs(config.customDelayMs)} ms`,
  };
}
