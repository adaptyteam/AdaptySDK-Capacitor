import {
  AdaptyAndroidSubscriptionUpdateReplacementMode,
  type AdaptyFlow,
  type MakePurchaseParamsInput,
  type ProductPurchaseParams,
} from '@adapty/capacitor';

export type ReplacementMode = AdaptyAndroidSubscriptionUpdateReplacementMode;

export const REPLACEMENT_MODES: readonly ReplacementMode[] = Object.values(
  AdaptyAndroidSubscriptionUpdateReplacementMode,
);

// Android-only makePurchase params; sent on every platform, so iOS shows how its native side ignores them
export type PurchaseParamsConfig = {
  // Empty = no subscriptionUpdateParams
  oldSubVendorProductId: string;
  replacementMode: ReplacementMode;
  isOfferPersonalized: boolean;
};

export const defaultPurchaseParamsConfig: PurchaseParamsConfig = {
  oldSubVendorProductId: '',
  replacementMode: AdaptyAndroidSubscriptionUpdateReplacementMode.ChargeProratedPrice,
  isOfferPersonalized: false,
};

// undefined = nothing to send, the call stays `{ product }`
export function buildPurchaseParams(config: PurchaseParamsConfig): MakePurchaseParamsInput | undefined {
  const android: NonNullable<MakePurchaseParamsInput['android']> = {};
  const oldSub = config.oldSubVendorProductId.trim();
  if (oldSub) {
    android.subscriptionUpdateParams = { oldSubVendorProductId: oldSub, prorationMode: config.replacementMode };
  }
  if (config.isOfferPersonalized) {
    android.isOfferPersonalized = true;
  }
  return Object.keys(android).length > 0 ? { android } : undefined;
}

// The same params for every product of the flow, for purchases made inside the flow view
export function buildProductPurchaseParams(
  flow: AdaptyFlow,
  config: PurchaseParamsConfig,
): ProductPurchaseParams | undefined {
  const params = buildPurchaseParams(config);
  if (!params) return undefined;
  return flow.paywalls.flatMap((paywall) => paywall.productIdentifiers).map((productId) => ({ productId, params }));
}
