import type { AdaptyError } from '@adapty/core';
import type { PluginListenerHandle } from '@capacitor/core';

import type { LoggerConfig } from '../logger';

import type {
  AdaptyExternalAttributionProvider,
  AdaptyFlow,
  AdaptyFlowPaywall,
  AdaptyPaywallProduct,
  AdaptyPromotedProduct,
  AdaptyOnboarding,
  AdaptyProfile,
  AdaptyPurchaseResult,
  AdaptyProfileParameters,
  RefundPreference,
  AdaptyInstallationStatus,
  AdaptyInstallationDetails,
  AdaptyStoreMessageType,
  AdaptyRefundSaverSettings,
  WebPresentation,
} from './index';
import type {
  ActivateParamsInput,
  GetPlacementParamsInput,
  GetPlacementForDefaultAudienceParamsInput,
  IdentifyParamsInput,
  MakePurchaseParamsInput,
  PreloadPlacementsParamsInput,
  ReportTransactionParamsInput,
  FileLocation,
  LogLevel,
} from './inputs';

export interface AdaptyPlugin {
  /**
   * Initializes the Adapty SDK.
   * This method must be called in order for the SDK to work.
   */
  activate(options: { apiKey: string; params?: ActivateParamsInput }): Promise<void>;

  /**
   * Gets a flow by placement ID.
   */
  getFlow(options: { placementId: string; params?: GetPlacementParamsInput }): Promise<AdaptyFlow>;

  /**
   * Gets a flow for default audience by placement ID.
   */
  getFlowForDefaultAudience(options: {
    placementId: string;
    params?: GetPlacementForDefaultAudienceParamsInput;
  }): Promise<AdaptyFlow>;

  /**
   * Gets products for a specific flow.
   */
  getPaywallProducts(options: { flow: AdaptyFlow }): Promise<AdaptyPaywallProduct[]>;

  /**
   * Gets an onboarding by placement ID.
   *
   * @deprecated Since 4.0.0. Migrate onboardings to the Flow Builder API.
   */
  getOnboarding(options: {
    placementId: string;
    locale?: string;
    params?: GetPlacementParamsInput;
  }): Promise<AdaptyOnboarding>;

  /**
   * Gets an onboarding for default audience by placement ID.
   *
   * @deprecated Since 4.0.0. Migrate onboardings to the Flow Builder API.
   */
  getOnboardingForDefaultAudience(options: {
    placementId: string;
    locale?: string;
    params?: GetPlacementForDefaultAudienceParamsInput;
  }): Promise<AdaptyOnboarding>;

  /**
   * Warms the cache for the given flow placements.
   */
  preloadFlows(options: { placementIds: string[]; params?: PreloadPlacementsParamsInput }): Promise<void>;

  /**
   * Warms the cache for the given flow placements using the **All Users** audience.
   */
  preloadFlowsForDefaultAudience(options: { placementIds: string[] }): Promise<void>;

  /**
   * Gets the current user profile.
   */
  getProfile(): Promise<AdaptyProfile>;

  /**
   * Identifies the user with a customer user ID.
   */
  identify(options: { customerUserId: string; params?: IdentifyParamsInput }): Promise<void>;

  /**
   * Logs that a flow was shown to the user.
   */
  logShowFlow(options: { flow: AdaptyFlow }): Promise<void>;

  /**
   * Opens a web paywall.
   */
  openWebPaywall(options: {
    paywallOrProduct: AdaptyFlowPaywall | AdaptyPaywallProduct;
    openIn?: WebPresentation;
  }): Promise<void>;

  /**
   * Creates a URL for web paywall.
   */
  createWebPaywallUrl(options: { paywallOrProduct: AdaptyFlowPaywall | AdaptyPaywallProduct }): Promise<string>;

  /**
   * Opens a URL using the native browser.
   */
  openWebUrl(options: { url: string; openIn?: WebPresentation }): Promise<void>;

  /**
   * Requests the native app-review prompt.
   */
  requestAppReview(): Promise<void>;

  /**
   * Logs out the current user.
   */
  logout(): Promise<void>;

  /**
   * Makes a purchase of a product.
   */
  makePurchase(options: {
    product: AdaptyPaywallProduct;
    params?: MakePurchaseParamsInput;
  }): Promise<AdaptyPurchaseResult>;

  /**
   * Purchases a product promoted in the App Store.
   */
  makePromotedPurchase(options: { product: AdaptyPromotedProduct }): Promise<AdaptyPurchaseResult>;

  /**
   * Presents the code redemption sheet (iOS only).
   */
  presentCodeRedemptionSheet(): Promise<void>;

  /**
   * Gets the store message types waiting in the SDK queue (iOS 16+, manual mode).
   * Resolves `null` on Android, where the store cannot report pending messages.
   * @platform ios
   */
  getPendingStoreMessageTypes(): Promise<AdaptyStoreMessageType[] | null>;

  /**
   * Shows pending store messages. `ios.filter` is ignored on Android.
   * Rejects below iOS 16; on Android resolves right away without reporting Google Play errors.
   */
  showStoreMessages(options?: { ios?: { filter?: AdaptyStoreMessageType[] } }): Promise<void>;

  /**
   * Reports a transaction to Adapty.
   */
  reportTransaction(options: ReportTransactionParamsInput): Promise<void>;

  /**
   * Restores user purchases.
   */
  restorePurchases(): Promise<AdaptyProfile>;

  /**
   * Sets fallback paywalls from a file.
   */
  setFallback(options: { fileLocation: FileLocation }): Promise<void>;

  /**
   * Sets an integration identifier.
   */
  setIntegrationIdentifier(options: { key: string; value: string }): Promise<void>;

  /**
   * Sets the log level for the SDK or configures JS logger sinks.
   */
  setLogLevel(options: { logLevel?: LogLevel; logger?: LoggerConfig }): Promise<void>;

  /**
   * Updates attribution data from an external attribution provider for the current user.
   */
  updateExternalAttribution(options: {
    attribution: Record<string, any>;
    provider: AdaptyExternalAttributionProvider;
  }): Promise<void>;

  /**
   * Updates collecting refund data consent (iOS only).
   * Stored on the server at least 15 minutes after the call.
   */
  updateCollectingRefundDataConsent(options: { consent: boolean }): Promise<void>;

  /**
   * Updates refund preference (iOS only).
   * Stored on the server at least 15 minutes after the call.
   */
  updateRefundPreference(options: { refundPreference: RefundPreference }): Promise<void>;

  /**
   * Fetches the current user's Refund Saver settings as stored on the Adapty server.
   * Resolves `null` on Android, where Refund Saver is not available.
   * @platform ios
   */
  getServerRefundSaverSettings(): Promise<AdaptyRefundSaverSettings | null>;

  /**
   * Updates the user profile.
   */
  updateProfile(options: Partial<AdaptyProfileParameters>): Promise<void>;

  /**
   * Checks if the SDK is activated.
   */
  isActivated(): Promise<boolean>;

  /**
   * Gets the current installation status.
   */
  getCurrentInstallationStatus(): Promise<AdaptyInstallationStatus>;

  /**
   * Adds a strongly-typed event listener.
   *
   * Supported events:
   * - onLatestProfileLoad → { profile: AdaptyProfile }
   * - onPromotedPurchaseReceived → { product: AdaptyPromotedProduct }
   * - onInstallationDetailsSuccess → { details: AdaptyInstallationDetails }
   * - onInstallationDetailsFail → { error: AdaptyError }
   *
   * @remarks
   * Registering a listener for `'onPromotedPurchaseReceived'` replaces the
   * SDK's default behaviour, which is to complete the purchase automatically.
   * While a listener is registered you are responsible for completing the
   * purchase — call {@link AdaptyPlugin.makePromotedPurchase} with the product
   * you receive, or the purchase never happens. Removing the returned handle
   * restores the default.
   */
  addListener: AddListenerFn;

  /**
   * Removes all listeners.
   */
  removeAllListeners(): Promise<void>;
}

/**
 * Supported event names.
 */
export type AdaptyEventName =
  | 'onLatestProfileLoad'
  | 'onPromotedPurchaseReceived'
  | 'onInstallationDetailsSuccess'
  | 'onInstallationDetailsFail';

/**
 * Mapping between event names and their payload types.
 */
export type EventPayloadMap = {
  onLatestProfileLoad: { profile: AdaptyProfile };
  onPromotedPurchaseReceived: { product: AdaptyPromotedProduct };
  onInstallationDetailsSuccess: { details: AdaptyInstallationDetails };
  onInstallationDetailsFail: { error: AdaptyError };
};

/**
 * Strongly-typed event listener function using mapped types.
 */
export type AddListenerFn = <T extends keyof EventPayloadMap>(
  eventName: T,
  listenerFunc: (data: EventPayloadMap[T]) => void,
) => Promise<PluginListenerHandle>;
