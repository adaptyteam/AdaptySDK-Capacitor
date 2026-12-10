import type { ActivateParamsInput } from '@adapty/capacitor';

export interface DevtoolsActivateOptions {
  /** Activates the SDK in observer mode — purchases are made by the app. */
  observerMode?: boolean;
  /**
   * Enables the Adapty Attribution service (added in 4.1.0, defaults to
   * `false` in the SDK). Only takes effect at activation, which is why the
   * devtools UI has to set it before the Activate button is tapped.
   */
  adaptyAttributionEnabled?: boolean;
  /**
   * Who decides when store messages are shown. Activation-time only, like
   * adaptyAttributionEnabled. `'auto'` is the SDK default and is not sent.
   */
  storeMessagesHandling?: 'auto' | 'manual';
  /** Keeps the SDK activated across Vite HMR in dev builds. */
  ignoreActivationOnFastRefresh?: boolean;
  /** Sent only when non-empty. */
  customerUserId?: string;
  /** Android `android.obfuscatedAccountId`; sent only when non-empty. */
  obfuscatedAccountId?: string;
  /** iOS `ios.appAccountToken` (UUID); sent only when non-empty. */
  appAccountToken?: string;
}

export function buildActivateParams({
  observerMode = false,
  adaptyAttributionEnabled = false,
  storeMessagesHandling = 'auto',
  ignoreActivationOnFastRefresh = false,
  customerUserId = '',
  obfuscatedAccountId = '',
  appAccountToken = '',
}: DevtoolsActivateOptions = {}): ActivateParamsInput {
  return {
    // serverCluster: 'cn',
    // backendBaseUrl: 'http://localhost:8080',
    ...(customerUserId ? { customerUserId } : {}),
    ...(storeMessagesHandling === 'manual' ? { storeMessagesHandling } : {}),
    logLevel: 'verbose',
    observerMode,
    adaptyAttributionEnabled,
    __ignoreActivationOnFastRefresh: ignoreActivationOnFastRefresh,
    // Extra options worth toggling by hand while debugging — uncomment a line
    // here and rebuild. They live inside the returned object literal on purpose,
    // so that uncommenting stays valid TypeScript.
    // __debugDeferActivation: true,
    android: {
      ...(obfuscatedAccountId ? { obfuscatedAccountId } : {}),
      // adIdCollectionDisabled: true,
      // pendingPrepaidPlansEnabled: false,
      // localAccessLevelAllowed: false,
    },
    ios: {
      ...(appAccountToken ? { appAccountToken } : {}),
      // idfaCollectionDisabled: true,
      // clearDataOnBackup: true,
    },
  };
}
