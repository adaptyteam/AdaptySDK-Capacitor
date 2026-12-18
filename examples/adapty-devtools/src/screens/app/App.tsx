import React, { useEffect, useRef, useState } from 'react';
import {
  adapty,
  AdaptyFlow,
  AdaptyPaywallProduct,
  AdaptyOnboarding,
  FileLocation,
  RefundPreference,
  WebPresentation,
  ErrorCodeName,
  AdaptyError,
  type IdentifyParamsInput,
  type AdaptyRefundSaverSettings,
} from '@adapty/capacitor';
import { getApiKey, getIosBundle, getAndroidApplicationId, createLog, parsePlacementIds } from '../../helpers';
import { useAppContext } from '../../contexts/AppContext';
import { useLogs } from '../../contexts/LogsContext';
import { showSuccessToast, showErrorToast } from '../../utils/toast';
import styles from './App.module.css';
import { OnboardingController, OnboardingControllerRef } from './native-presentation-controllers/OnboardingController';
import { FlowController, FlowControllerRef } from './native-presentation-controllers/FlowController';
import { DEFAULT_APP_MESSAGE_JSON } from './native-presentation-controllers/appMessage';
import { FlowSection } from './sections/FlowSection';
import { OnboardingSection } from './sections/OnboardingSection';
import { ResultBanner } from './components/ResultBanner';
import { elementIds } from '../../elementIds';
import { CredentialsInfoSection } from './sections/CredentialsInfoSection';
import { ProfileSection } from './sections/ProfileSection';
import { SdkStatusSection } from './sections/SdkStatusSection';
import { OtherActionsSection } from './sections/OtherActionsSection';
import { RefundSection } from './sections/RefundSection';
import { IntegrationSection } from './sections/IntegrationSection';
import { ReportTransactionSection } from './sections/ReportTransactionSection';
import {
  buildAttributionPayload,
  CUSTOM_ATTRIBUTION_PAYLOAD,
  PROVIDER_ATTRIBUTION_PAYLOAD,
  sendCustomAttribution,
  sendProviderAttribution,
  type AttributionPayloadKind,
  type ExternalAttributionProvider,
} from '../../services/externalAttribution';
import { buildActivateParams } from '../../services/activateParams';
import {
  buildPurchaseParams,
  defaultPurchaseParamsConfig,
  type PurchaseParamsConfig,
} from '../../services/purchaseParams';
import type { AdaptyPromotedProduct, AdaptyStoreMessageType } from '@adapty/capacitor';
import { buyPromotedProduct, subscribeToPromotedPurchase } from '../../services/promotedPurchase';
import { PromotedPurchaseSection } from './sections/PromotedPurchaseSection';
import { StoreMessagesSection } from './sections/StoreMessagesSection';

// Light check for iOS appAccountToken, which StoreKit expects to be a UUID
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const App: React.FC = () => {
  // Get context state and actions
  const {
    // State
    isActivated,
    profile,
    flow,
    products,
    onboarding,
    flowView,
    onboardingView,
    customerUserId,
    transactionId,
    variationId,
    webPaywallUrl,
    integrationIdKey,
    integrationIdValue,
    collectingRefundDataConsent,
    refundPreferenceIdx,
    placementId,
    onboardingPlacementId,
    locale,
    flowLocalization,
    flowViewLoadTimeout,
    timeout,
    maxAge,
    customTagsJson,
    fetchPolicyIndex,

    // Actions
    setIsActivated,
    setProfile,
    setFlow,
    setProducts,
    setOnboarding,
    setFlowView,
    setOnboardingView,
    setCustomerUserId,
    setTransactionId,
    setVariationId,
    setWebPaywallUrl,
    setIntegrationIdKey,
    setIntegrationIdValue,
    setCollectingRefundDataConsent,
    setRefundPreferenceIdx,
    setPlacementId,
    setOnboardingPlacementId,
    setLocale,
    setFlowLocalization,
    setFlowViewLoadTimeout,
    setLoadTimeout,
    setMaxAge,
    setCustomTagsJson,
    setFetchPolicyIndex,
  } = useAppContext();

  const { append: appendLog } = useLogs();

  // Helper function for logging
  const log = (
    level: 'info' | 'error' | 'warn',
    message: string,
    funcName: string,
    isSDK: boolean = false,
    params: Record<string, any> = {},
  ) => {
    appendLog(createLog(level, message, funcName, isSDK, params));
  };

  // Local state for temporary/UI state that should not persist
  const [result, setResult] = useState<string>('');
  const [isLoadingProfile, setIsLoadingProfile] = useState(false);
  const [isLoadingFlow, setIsLoadingFlow] = useState(false);
  const [isLoadingOnboarding, setIsLoadingOnboarding] = useState(false);
  const [observerMode, setObserverMode] = useState(false);
  const [adaptyAttributionEnabled, setAdaptyAttributionEnabled] = useState(false);
  const [storeMessagesHandling, setStoreMessagesHandling] = useState<'auto' | 'manual'>('auto');
  const [pendingStoreMessageTypes, setPendingStoreMessageTypes] = useState<AdaptyStoreMessageType[] | null | undefined>(
    undefined,
  );
  const [appHandlesPromoted, setAppHandlesPromoted] = useState(false);
  const [jwsTransaction, setJwsTransaction] = useState('');
  const [promotedProduct, setPromotedProduct] = useState<AdaptyPromotedProduct | null>(null);

  const [purchaseParams, setPurchaseParamsState] = useState<PurchaseParamsConfig>(defaultPurchaseParamsConfig);
  const setPurchaseParams = (patch: Partial<PurchaseParamsConfig>) =>
    setPurchaseParamsState((prev) => ({ ...prev, ...patch }));
  const [attributionPayloadKind, setAttributionPayloadKind] = useState<AttributionPayloadKind>('valid');
  const [omitAssetId, setOmitAssetId] = useState('none');
  // Identify and activate params; empty = not sent
  const [obfuscatedAccountId, setObfuscatedAccountId] = useState('');
  const [appAccountToken, setAppAccountToken] = useState('');

  const [appMessageJson, setAppMessageJson] = useState(DEFAULT_APP_MESSAGE_JSON);
  const [appMessageOnAppear, setAppMessageOnAppear] = useState(false);
  const [appMessageOnCustomAction, setAppMessageOnCustomAction] = useState(false);
  const [appMessageBeforePresent, setAppMessageBeforePresent] = useState(false);
  // empty = startPayload omitted
  const [startPayloadJson, setStartPayloadJson] = useState('');

  const flowRef = useRef<FlowControllerRef>(null);
  const onboardingRef = useRef<OnboardingControllerRef>(null);

  const refundPreferences = [
    RefundPreference.NoPreference,
    RefundPreference.Grant,
    RefundPreference.Decline,
    RefundPreference.GrantProrated,
  ];

  const refundPreferenceLabels = ['No Preference', 'Grant', 'Decline', 'Grant Prorated'];
  const [serverRefundSettings, setServerRefundSettings] = useState<AdaptyRefundSaverSettings | null | undefined>(
    undefined,
  );

  const webPresentations = [WebPresentation.BrowserInApp, WebPresentation.BrowserOutApp] as const;
  const [webPaywallOpenInIdx, setWebPaywallOpenInIdx] = useState(0);
  const [onboardingExternalUrlsPresentationIdx, setOnboardingExternalUrlsPresentationIdx] = useState(0);

  const fetchPolicies = [
    'reload_revalidating_cache_data',
    'return_cache_data_else_load',
    'return_cache_data_if_not_expired_else_load',
  ] as const;

  // Registering our own handler switches the SDK out of its default behaviour
  // (which is to complete the promoted purchase itself), so this effect only
  // runs while the app explicitly claims ownership. Unsubscribing through the
  // function subscribeToPromotedPurchase returned — never
  // adapty.removeAllListeners() — restores that default without touching the
  // listeners EventListenersManager registered. That helper queues the
  // subscribe and the remove on one module-level chain, so no interleaving of
  // toggles, of resolutions, or of remounts of this screen can leave two app
  // handlers registered at once.
  useEffect(() => {
    if (!isActivated || !appHandlesPromoted) {
      return;
    }

    log('info', 'App now owns promoted purchases', 'promotedPurchase');
    const unsubscribe = subscribeToPromotedPurchase(
      (product) => {
        log('info', 'Event: promoted purchase received', 'onPromotedPurchaseReceived', false, { product });
        setPromotedProduct(product);
      },
      (error) => {
        log('error', 'Error switching promoted-purchase ownership', 'promotedPurchase', false, {
          error: String(error),
        });
      },
    );

    return () => {
      log('info', 'Restoring the SDK promoted-purchase default', 'promotedPurchase');
      void unsubscribe();
      setPromotedProduct(null);
    };
  }, [isActivated, appHandlesPromoted]);

  const testActivate = async () => {
    try {
      const trimmedCustomerUserId = customerUserId.trim();
      const trimmedObfuscatedAccountId = obfuscatedAccountId.trim();
      const trimmedAppAccountToken = appAccountToken.trim();
      if (trimmedAppAccountToken && !UUID_REGEX.test(trimmedAppAccountToken)) {
        setResult(`Activation Error: appAccountToken is not a UUID: ${trimmedAppAccountToken}`);
        return;
      }
      setResult(`Activating Adapty${observerMode ? ' (observer mode)' : ''}...`);

      const params = buildActivateParams({
        observerMode,
        adaptyAttributionEnabled,
        storeMessagesHandling,
        ignoreActivationOnFastRefresh: import.meta.env.DEV,
        customerUserId: trimmedCustomerUserId,
        obfuscatedAccountId: trimmedObfuscatedAccountId,
        appAccountToken: trimmedAppAccountToken,
      });
      log('info', 'Activating', 'activate', false, { params });
      await adapty.activate({ apiKey: getApiKey(), params });
      const customerIdMessage = trimmedCustomerUserId ? ` customer user id: ${trimmedCustomerUserId}` : '';
      setResult(`Adapty activated successfully!${customerIdMessage}`);
      setIsActivated(true);

      // Fetch initial profile; `isActivated` in this closure is still stale, so skip the guard
      await loadProfile();
    } catch (error) {
      setResult(`Activation Error: ${error}`);
      setIsActivated(false);
    }
  };

  const testIsActivated = async () => {
    try {
      const response = await adapty.isActivated();
      setResult(`Is Activated: ${response}`);
      setIsActivated(response);
    } catch (error) {
      setResult(`Error checking activation: ${error}`);
    }
  };

  const fetchProfile = async () => {
    if (!isActivated) return;
    await loadProfile();
  };

  const loadProfile = async () => {
    setIsLoadingProfile(true);
    try {
      const profile = await adapty.getProfile();

      log('info', 'Profile fetched', 'getProfile', false, { profile });
      setProfile(profile);
      setResult('Profile fetched successfully');
    } catch (error) {
      log('error', 'Error fetching user profile', 'getProfile', false, { error: String(error) });
      setResult(`Error fetching profile: ${error}`);
    } finally {
      setIsLoadingProfile(false);
    }
  };

  const fetchFlow = async (forDefaultAudience: boolean = false) => {
    if (!isActivated) return;

    setIsLoadingFlow(true);
    try {
      log('info', 'Fetching flow', forDefaultAudience ? 'getFlowForDefaultAudience' : 'getFlow', false, {
        placementId,
        forDefaultAudience,
      });
      const fetchPolicy = fetchPolicies[fetchPolicyIndex];

      let flow: AdaptyFlow;

      if (forDefaultAudience) {
        // Create params based on fetch policy
        let params: any = { fetchPolicy };

        if (fetchPolicy === 'return_cache_data_if_not_expired_else_load') {
          params.maxAgeSeconds = parseFloat(maxAge);
        }

        flow = await adapty.getFlowForDefaultAudience({
          placementId: placementId,
          params,
        });
      } else {
        // For regular getFlow, add timeout support
        let params: any = { fetchPolicy };

        if (fetchPolicy === 'return_cache_data_if_not_expired_else_load') {
          params.maxAgeSeconds = parseFloat(maxAge);
        }

        params.loadTimeoutMs = parseFloat(timeout);

        flow = await adapty.getFlow({
          placementId: placementId,
          params,
        });
      }

      log('info', 'Flow fetched', forDefaultAudience ? 'getFlowForDefaultAudience' : 'getFlow', false, {
        flow,
        forDefaultAudience,
      });
      setFlow(flow);

      // Products are optional: a failure (no billing, a flow without products) must not unload the flow
      let productsError: string | null = null;
      try {
        const productsResult = await adapty.getPaywallProducts({ flow });
        setProducts(productsResult);
      } catch (error) {
        setProducts([]);
        productsError =
          error instanceof AdaptyError ? `#${error.adaptyCode} ${error.localizedDescription}` : String(error);
        log('warn', 'Error fetching flow products, flow stays loaded', 'getPaywallProducts', false, {
          error: String(error),
        });
      }

      const audienceType = forDefaultAudience ? 'for default audience' : '';
      const productsSuffix = productsError ? ` (products failed: ${productsError})` : '';
      setResult(`Flow loaded ${audienceType}: ${flow.name}${productsSuffix}`);
    } catch (error) {
      log('error', 'Error fetching flow', forDefaultAudience ? 'getFlowForDefaultAudience' : 'getFlow', false, {
        error: String(error),
        forDefaultAudience,
      });

      if (error instanceof AdaptyError) {
        switch (error.adaptyCode) {
          case ErrorCodeName.notActivated:
            setResult('SDK not activated. Please activate first');
            break;
          case ErrorCodeName.networkFailed:
            setResult('Network error. Check your connection and try again');
            break;
          case ErrorCodeName.fetchTimeoutError:
            setResult('Request timeout. Please try again');
            break;
          case ErrorCodeName.serverError:
            setResult('Server error. Please try again later');
            break;
          default:
            setResult(`Error fetching flow: ${error.localizedDescription}`);
        }
      } else {
        setResult(`Error fetching flow: ${error}`);
      }
    } finally {
      setIsLoadingFlow(false);
    }
  };

  const restorePurchases = async () => {
    if (!isActivated) return;

    try {
      log('info', 'Restoring purchases', 'restorePurchases');
      const profile = await adapty.restorePurchases();
      setProfile(profile);
      setResult('Purchases restored successfully');
    } catch (error) {
      log('error', 'Error restoring purchases', 'restorePurchases', false, { error: String(error) });

      if (error instanceof AdaptyError) {
        switch (error.adaptyCode) {
          case ErrorCodeName.noPurchasesToRestore:
            setResult('No purchases found to restore');
            break;
          case ErrorCodeName.notActivated:
            setResult('SDK not activated. Please activate first');
            break;
          case ErrorCodeName.networkFailed:
            setResult('Network error. Check your connection and try again');
            break;
          default:
            setResult(`Error restoring purchases: ${error.localizedDescription}`);
        }
      } else {
        setResult(`Error restoring purchases: ${error}`);
      }
    }
  };

  // A payload JSON.stringify rejects (cyclic) fails in JS before the bridge call: no request
  const updateCustomAttribution = async () => {
    if (!isActivated) return;

    const payloadKind = attributionPayloadKind;
    try {
      const attribution = buildAttributionPayload(payloadKind, CUSTOM_ATTRIBUTION_PAYLOAD);
      log('info', 'Updating attribution', 'updateExternalAttribution', false, {
        provider: 'custom',
        payloadKind,
        attribution,
      });
      await sendCustomAttribution(attribution);
      log('info', 'Attribution updated', 'updateExternalAttribution', false, { provider: 'custom', payloadKind });
      setResult(`Attribution updated successfully (custom, payload: ${payloadKind})`);
    } catch (error) {
      log('error', 'Error updating attribution', 'updateExternalAttribution', false, {
        error: String(error),
        errorType: error instanceof AdaptyError ? `AdaptyError ${error.adaptyCode}` : (error as Error)?.name,
        provider: 'custom',
        payloadKind,
      });
      setResult(`Error updating attribution (custom, payload: ${payloadKind}): ${error}`);
    }
  };

  const updateProviderAttribution = async (provider: ExternalAttributionProvider) => {
    if (!isActivated) return;

    const payloadKind = attributionPayloadKind;
    try {
      const attribution = buildAttributionPayload(payloadKind, PROVIDER_ATTRIBUTION_PAYLOAD);
      log('info', 'Updating attribution', 'updateExternalAttribution', false, {
        provider,
        payloadKind,
        attribution,
      });
      await sendProviderAttribution(provider, attribution);
      log('info', 'Attribution updated', 'updateExternalAttribution', false, { provider, payloadKind });
      setResult(`Attribution updated successfully (${provider}, payload: ${payloadKind})`);
    } catch (error) {
      log('error', 'Error updating attribution', 'updateExternalAttribution', false, {
        error: String(error),
        errorType: error instanceof AdaptyError ? `AdaptyError ${error.adaptyCode}` : (error as Error)?.name,
        provider,
        payloadKind,
      });
      setResult(`Error updating attribution (${provider}, payload: ${payloadKind}): ${error}`);
    }
  };

  const buyLastPromotedProduct = async () => {
    if (!promotedProduct) return;

    try {
      log('info', 'Completing promoted purchase', 'makePromotedPurchase', false, { promotedProduct });
      const purchaseResult = await buyPromotedProduct(promotedProduct);
      log('info', 'Promoted purchase result', 'makePromotedPurchase', false, { purchaseResult });
      setResult(`Promoted purchase result: ${purchaseResult.type}`);
    } catch (error) {
      log('error', 'Error completing promoted purchase', 'makePromotedPurchase', false, { error: String(error) });
      setResult(`Error completing promoted purchase: ${error}`);
    }
  };

  const createWebPaywallUrl = async () => {
    if (!flow) {
      setResult('Error: Flow not loaded. Please load flow first.');
      return;
    }

    const flowPaywall = flow.paywalls[0];
    if (!flowPaywall) {
      setResult('Error: Flow has no paywall variations.');
      return;
    }

    try {
      log('info', 'Creating web paywall URL', 'createWebPaywallUrl');
      const url = await adapty.createWebPaywallUrl({ paywallOrProduct: flowPaywall });
      setWebPaywallUrl(url);
      setResult(`Web paywall URL created: ${url}`);
      log('info', 'Web paywall URL created', 'createWebPaywallUrl', false, { url });
    } catch (error) {
      log('error', 'Error creating web paywall URL', 'createWebPaywallUrl', false, { error: String(error) });
      setResult(`Error creating web paywall URL: ${error}`);
      setWebPaywallUrl('');
    }
  };

  const logFlowShown = async () => {
    if (!flow) {
      setResult('Error: Flow not loaded. Please load flow first.');
      return;
    }

    try {
      log('info', 'Logging custom flow shown', 'logShowFlow', true, { flowName: flow.name });
      await adapty.logShowFlow({ flow });
      setResult('Flow shown event logged');
    } catch (error) {
      log('error', 'Error logging flow shown', 'logShowFlow', false, { error: String(error) });
      setResult(`Error logging flow shown: ${error}`);
    }
  };

  const openWebPaywall = async () => {
    if (!flow) {
      setResult('Error: Flow not loaded. Please load flow first.');
      return;
    }

    const flowPaywall = flow.paywalls[0];
    if (!flowPaywall) {
      setResult('Error: Flow has no paywall variations.');
      return;
    }

    try {
      const openIn = webPresentations[webPaywallOpenInIdx];
      log('info', 'Opening web paywall', 'openWebPaywall', false, { openIn });
      await adapty.openWebPaywall({ paywallOrProduct: flowPaywall, openIn });
      setResult('Web paywall opened successfully');
    } catch (error) {
      log('error', 'Error opening web paywall', 'openWebPaywall', false, { error: String(error) });
      setResult(`Error opening web paywall: ${error}`);
    }
  };

  const createWebPaywallUrlForProduct = async (product: AdaptyPaywallProduct) => {
    try {
      log('info', 'Creating web paywall URL for product', 'createWebPaywallUrl', false, {
        productId: product.vendorProductId,
      });
      const url = await adapty.createWebPaywallUrl({ paywallOrProduct: product });
      setResult(`Web URL for ${product.vendorProductId}: ${url}`);
      alert(`Web paywall URL for ${product.vendorProductId}: ${url}`);
      log('info', 'Web paywall URL for product created', 'createWebPaywallUrl', false, {
        url,
        productId: product.vendorProductId,
      });
    } catch (error) {
      log('error', 'Error creating web paywall URL for product', 'createWebPaywallUrl', false, {
        error: String(error),
        productId: product.vendorProductId,
      });
      setResult(`Error creating web URL for product: ${error}`);
    }
  };

  const openWebPaywallForProduct = async (product: AdaptyPaywallProduct) => {
    try {
      const openIn = webPresentations[webPaywallOpenInIdx];
      log('info', 'Opening web paywall for product', 'openWebPaywall', false, {
        productId: product.vendorProductId,
        openIn,
      });
      await adapty.openWebPaywall({ paywallOrProduct: product, openIn });
      setResult(`Web paywall opened for: ${product.vendorProductId}`);
    } catch (error) {
      log('error', 'Error opening web paywall for product', 'openWebPaywall', false, {
        error: String(error),
        productId: product.vendorProductId,
      });
      setResult(`Error opening web paywall for product: ${error}`);
    }
  };

  const makePurchase = async (product: AdaptyPaywallProduct) => {
    if (!isActivated) return;

    try {
      const params = buildPurchaseParams(purchaseParams);
      log('info', 'Making purchase', 'makePurchase', false, {
        productId: product.vendorProductId,
        params: params ?? 'none',
        product,
      });
      const result = await adapty.makePurchase({ product, ...(params ? { params } : {}) });

      const purchaseResult = result;

      if (purchaseResult.type === 'success') {
        const transactionData: any = {};

        if (purchaseResult.ios?.jwsTransaction) {
          transactionData.iosJwsTransaction = purchaseResult.ios.jwsTransaction;
          log('info', 'iOS JWS Transaction received', 'makePurchase', false, {
            jwsTransaction: purchaseResult.ios.jwsTransaction,
          });
        }

        if (purchaseResult.android?.purchaseToken) {
          transactionData.androidPurchaseToken = purchaseResult.android.purchaseToken;
          log('info', 'Android Purchase Token received', 'makePurchase', false, {
            purchaseToken: purchaseResult.android.purchaseToken,
          });
        }

        log('info', 'Purchase completed successfully', 'makePurchase', false, {
          productId: product.vendorProductId,
          ...transactionData,
        });
        setProfile(purchaseResult.profile);
      } else if (purchaseResult.type === 'user_cancelled') {
        setResult('Purchase cancelled by user');
      } else if (purchaseResult.type === 'pending') {
        setResult('Purchase is pending');
      } else {
        setResult(`Purchase result: ${purchaseResult.type}`);
      }
    } catch (error) {
      log('error', 'Error making purchase', 'makePurchase', false, { error: String(error) });

      if (error instanceof AdaptyError) {
        switch (error.adaptyCode) {
          case ErrorCodeName.cantMakePayments:
            setResult('In-app purchases not allowed on this device');
            break;
          case ErrorCodeName.productPurchaseFailed:
            setResult(`Purchase failed: ${error.localizedDescription}`);
            break;
          case ErrorCodeName.itemAlreadyOwned:
            setResult('You already own this product');
            break;
          case ErrorCodeName.paymentNotAllowed:
            setResult('Payment not allowed for this account');
            break;
          default:
            setResult(`Error making purchase: ${error.localizedDescription}`);
        }
      } else {
        setResult(`Error making purchase: ${error}`);
      }
    }
  };

  const logout = async () => {
    try {
      log('info', 'Logging out', 'logout');
      await adapty.logout();
      setProfile(null);
      setFlow(null);
      setProducts([]);
      setOnboarding(null);
      setResult('Logged out successfully');
    } catch (error) {
      log('error', 'Error logging out', 'logout', false, { error: String(error) });
      setResult(`Error logging out: ${error}`);
    }
  };

  const presentFlow = async () => {
    await flowRef.current?.presentFlow();
  };

  const sendAppMessage = async () => {
    await flowRef.current?.sendAppMessage();
  };

  const presentExistingFlow = async () => {
    if (!flowView) {
      setResult('❌ No flow view created. Please create flow first.');
      return;
    }

    try {
      setResult('Presenting existing flow view...');
      await flowView.present();
      setResult('✅ Existing flow presented successfully!');
    } catch (error) {
      log('error', 'Failed to present existing flow', 'presentExistingFlow', false, {
        error: String(error),
      });
      setResult(`❌ Failed to present existing flow: ${String(error)}`);
    }
  };

  const dismissFlow = async () => {
    if (!flowView) {
      setResult('❌ No flow view to dismiss.');
      return;
    }

    try {
      await flowView.dismiss();
      // Default dismiss releases the native view, so the reference is dead.
      setFlowView(null);
      setResult('✅ Flow dismissed');
    } catch (error) {
      setResult(`❌ Failed to dismiss flow: ${String(error)}`);
      log('error', 'Failed to dismiss flow', 'dismissFlow', false, { error: String(error) });
    }
  };

  const dismissFlowKeepingView = async () => {
    if (!flowView) {
      setResult('❌ No flow view to dismiss.');
      return;
    }

    try {
      await flowView.dismiss({ destroy: false });
      // The view is held until a dismiss with destroy: true, so the reference stays valid.
      setResult('✅ Flow dismissed, view kept alive');
    } catch (error) {
      setResult(`❌ Failed to dismiss (keep alive) flow: ${String(error)}`);
      log('error', 'Failed to dismiss (keep alive) flow', 'dismissFlowKeepingView', false, { error: String(error) });
    }
  };

  const destroyFlow = async () => {
    if (!flowView) {
      setResult('❌ No flow view to destroy.');
      return;
    }

    try {
      await flowView.destroy();
      // Keep the reference on purpose: Present Existing afterwards shows what a released view does.
      setResult('✅ Flow view destroyed');
    } catch (error) {
      setResult(`❌ Failed to destroy flow view: ${String(error)}`);
      log('error', 'Failed to destroy flow view', 'destroyFlow', false, { error: String(error) });
    }
  };

  const presentOnboarding = async () => {
    await onboardingRef.current?.presentOnboarding();
  };

  const dismissOnboarding = async () => {
    if (!onboardingView) {
      setResult('❌ No onboarding view to dismiss.');
      return;
    }

    try {
      await onboardingView.dismiss();
      setOnboardingView(null);
      setResult('✅ Onboarding dismissed');
    } catch (error) {
      setResult(`❌ Failed to dismiss onboarding: ${String(error)}`);
      log('error', 'Failed to dismiss onboarding', 'dismissOnboarding', false, { error: String(error) });
    }
  };

  const renderIdentifySection = () => {
    return (
      <div className={styles.Section}>
        <h3 className={styles.SectionTitle}>Identify User</h3>
        <div className={styles.InputGroup}>
          <input
            id={elementIds.identify.obfuscatedAccountIdInput}
            type="text"
            value={obfuscatedAccountId}
            onChange={(e) => setObfuscatedAccountId(e.target.value)}
            placeholder="Android obfuscatedAccountId (identify + activate; empty = not sent)"
            className={styles.Input}
          />
        </div>
        <div className={styles.InputGroup}>
          <input
            id={elementIds.identify.appAccountTokenInput}
            type="text"
            value={appAccountToken}
            onChange={(e) => setAppAccountToken(e.target.value)}
            placeholder="iOS appAccountToken UUID (identify + activate; empty = not sent)"
            className={styles.Input}
          />
        </div>
        <div className={styles.InputGroup}>
          <input
            id={elementIds.identify.customerUserIdInput}
            type="text"
            value={customerUserId}
            onChange={(e) => setCustomerUserId(e.target.value)}
            placeholder="customer user ID"
            className={styles.Input}
          />
          <button
            id={elementIds.identify.submitBtn}
            onClick={identify}
            disabled={!customerUserId.trim()}
            className={`${styles.Button} ${styles.ButtonSecondary}`}
          >
            Identify User
          </button>
        </div>
      </div>
    );
  };

  const renderRefundDataSection = () => (
    <RefundSection
      isActivated={isActivated}
      refundPreferenceIdx={refundPreferenceIdx}
      refundPreferences={refundPreferences}
      refundPreferenceLabels={refundPreferenceLabels}
      collectingRefundDataConsent={collectingRefundDataConsent}
      setRefundPreferenceIdx={setRefundPreferenceIdx}
      setCollectingRefundDataConsent={setCollectingRefundDataConsent}
      updateRefundPreference={updateRefundPreference}
      updateRefundDataConsent={updateRefundDataConsent}
      serverRefundSettings={serverRefundSettings}
      getServerRefundSettings={getServerRefundSettings}
    />
  );

  const renderFlowSection = () => (
    <FlowSection
      isActivated={isActivated}
      isLoadingFlow={isLoadingFlow}
      flow={flow}
      products={products}
      placementId={placementId}
      flowLocalization={flowLocalization}
      flowViewLoadTimeout={flowViewLoadTimeout}
      timeout={timeout}
      maxAge={maxAge}
      customTagsJson={customTagsJson}
      fetchPolicyIndex={fetchPolicyIndex}
      fetchPolicies={fetchPolicies}
      webPaywallOpenInIdx={webPaywallOpenInIdx}
      webPresentations={webPresentations}
      flowView={flowView}
      webPaywallUrl={webPaywallUrl}
      purchaseParams={purchaseParams}
      setPurchaseParams={setPurchaseParams}
      omitAssetId={omitAssetId}
      setOmitAssetId={setOmitAssetId}
      appMessageJson={appMessageJson}
      appMessageOnAppear={appMessageOnAppear}
      appMessageOnCustomAction={appMessageOnCustomAction}
      appMessageBeforePresent={appMessageBeforePresent}
      setAppMessageJson={setAppMessageJson}
      setAppMessageOnAppear={setAppMessageOnAppear}
      setAppMessageOnCustomAction={setAppMessageOnCustomAction}
      setAppMessageBeforePresent={setAppMessageBeforePresent}
      sendAppMessage={sendAppMessage}
      startPayloadJson={startPayloadJson}
      setStartPayloadJson={setStartPayloadJson}
      setPlacementId={setPlacementId}
      setFlowLocalization={setFlowLocalization}
      setFlowViewLoadTimeout={setFlowViewLoadTimeout}
      setLoadTimeout={setLoadTimeout}
      setMaxAge={setMaxAge}
      setCustomTagsJson={setCustomTagsJson}
      setFetchPolicyIndex={setFetchPolicyIndex}
      setWebPaywallOpenInIdx={setWebPaywallOpenInIdx}
      fetchFlow={fetchFlow}
      preloadFlows={preloadFlows}
      presentFlow={presentFlow}
      dismissFlowKeepingView={dismissFlowKeepingView}
      destroyFlow={destroyFlow}
      presentExistingFlow={presentExistingFlow}
      dismissFlow={dismissFlow}
      logFlowShown={logFlowShown}
      openWebPaywall={openWebPaywall}
      createWebPaywallUrl={createWebPaywallUrl}
      makePurchase={makePurchase}
      openWebPaywallForProduct={openWebPaywallForProduct}
      createWebPaywallUrlForProduct={createWebPaywallUrlForProduct}
    />
  );

  const renderOnboardingSection = () => (
    <OnboardingSection
      isActivated={isActivated}
      isLoadingOnboarding={isLoadingOnboarding}
      onboarding={onboarding}
      onboardingPlacementId={onboardingPlacementId}
      locale={locale}
      timeout={timeout}
      maxAge={maxAge}
      fetchPolicyIndex={fetchPolicyIndex}
      fetchPolicies={fetchPolicies}
      onboardingExternalUrlsPresentationIdx={onboardingExternalUrlsPresentationIdx}
      webPresentations={webPresentations}
      setOnboardingPlacementId={setOnboardingPlacementId}
      setLocale={setLocale}
      setLoadTimeout={setLoadTimeout}
      setMaxAge={setMaxAge}
      setFetchPolicyIndex={setFetchPolicyIndex}
      setOnboardingExternalUrlsPresentationIdx={setOnboardingExternalUrlsPresentationIdx}
      fetchOnboarding={fetchOnboarding}
      presentOnboarding={presentOnboarding}
      onboardingView={onboardingView}
      dismissOnboarding={dismissOnboarding}
    />
  );

  const getPendingStoreMessageTypes = async () => {
    if (!isActivated) return;

    try {
      log('info', 'Getting pending store message types', 'getPendingStoreMessageTypes');
      const types = await adapty.getPendingStoreMessageTypes();
      setPendingStoreMessageTypes(types);
      setResult(`Pending store message types: ${JSON.stringify(types)}`);
    } catch (error) {
      log('error', 'Error getting pending store message types', 'getPendingStoreMessageTypes', false, {
        error: String(error),
      });
      setResult(`Error getting pending store message types: ${error}`);
    }
  };

  const showStoreMessages = async (filter?: AdaptyStoreMessageType[]) => {
    if (!isActivated) return;

    const filterLabel = filter ? JSON.stringify(filter) : 'none';
    try {
      log('info', `Showing store messages, filter: ${filterLabel}`, 'showStoreMessages', false, { filter });
      await adapty.showStoreMessages(filter ? { ios: { filter } } : undefined);
      setResult(`Store messages shown, filter: ${filterLabel}`);
    } catch (error) {
      log('error', 'Error showing store messages', 'showStoreMessages', false, { error: String(error), filter });
      setResult(`Error showing store messages (filter: ${filterLabel}): ${error}`);
    }
  };

  // The second call is expected to fail with operationInProgress (3201) while the first one is running
  const showStoreMessagesTwice = async () => {
    if (!isActivated) return;

    log('info', 'Showing store messages twice at once', 'showStoreMessages');
    const results = await Promise.allSettled([adapty.showStoreMessages(), adapty.showStoreMessages()]);
    const summary = results.map((r) => (r.status === 'fulfilled' ? 'ok' : String(r.reason))).join(' | ');
    log('info', `Show twice results: ${summary}`, 'showStoreMessages');
    setResult(`Show twice: ${summary}`);
  };

  const presentCodeRedemptionSheet = async () => {
    if (!isActivated) return;

    try {
      log('info', 'Presenting code redemption sheet (iOS only)', 'presentCodeRedemptionSheet');
      await adapty.presentCodeRedemptionSheet();
      setResult('Code redemption sheet presented successfully (iOS only)');
    } catch (error) {
      log('error', 'Error presenting code redemption sheet', 'presentCodeRedemptionSheet', false, {
        error: String(error),
      });
      setResult(`Error presenting code redemption sheet: ${error}`);
    }
  };

  const openAdaptyIoInApp = async () => {
    if (!isActivated) return;

    try {
      log('info', 'Opening adapty.io in in-app browser', 'openAdaptyIoInApp', false, {
        openIn: WebPresentation.BrowserInApp,
      });
      await adapty.openWebUrl({ url: 'https://adapty.io', openIn: WebPresentation.BrowserInApp });
      setResult('Opened adapty.io in in-app browser');
    } catch (error) {
      log('error', 'Error opening adapty.io in in-app browser', 'openAdaptyIoInApp', false, {
        error: String(error),
      });
      setResult(`Error opening adapty.io: ${error}`);
    }
  };

  const openAdaptyIoExternal = async () => {
    if (!isActivated) return;

    try {
      log('info', 'Opening adapty.io in external browser', 'openAdaptyIoExternal', false, {
        openIn: WebPresentation.BrowserOutApp,
      });
      await adapty.openWebUrl({ url: 'https://adapty.io', openIn: WebPresentation.BrowserOutApp });
      setResult('Opened adapty.io in external browser');
    } catch (error) {
      log('error', 'Error opening adapty.io in external browser', 'openAdaptyIoExternal', false, {
        error: String(error),
      });
      setResult(`Error opening adapty.io: ${error}`);
    }
  };

  const requestAppReview = async () => {
    if (!isActivated) return;

    try {
      log('info', 'Requesting app review', 'requestAppReview');
      await adapty.requestAppReview();
      setResult('App review requested');
    } catch (error) {
      log('error', 'Error requesting app review', 'requestAppReview', false, {
        error: String(error),
      });
      setResult(`Error requesting app review: ${error}`);
    }
  };

  const identify = async () => {
    if (!customerUserId.trim()) {
      setResult('Error: Customer User ID is required');
      return;
    }

    try {
      const obfuscated = obfuscatedAccountId.trim();
      const token = appAccountToken.trim();
      if (token && !UUID_REGEX.test(token)) {
        setResult(`Error: appAccountToken is not a UUID: ${token}`);
        return;
      }
      const params: IdentifyParamsInput | undefined =
        obfuscated || token
          ? {
              ...(obfuscated ? { android: { obfuscatedAccountId: obfuscated } } : {}),
              ...(token ? { ios: { appAccountToken: token } } : {}),
            }
          : undefined;
      log('info', 'Identifying user', 'identify', false, { customerUserId, params: params ?? 'none' });
      if (isActivated) {
        await adapty.identify({ customerUserId: customerUserId.trim(), ...(params ? { params } : {}) });
        setResult(`User identified successfully with ID: ${customerUserId.trim()}`);
        await fetchProfile();
      } else {
        setResult('Customer user Id will be set on activation');
      }
    } catch (error) {
      log('error', 'Error identifying user', 'identify', false, { error: String(error), customerUserId });
      setResult(`Error identifying user: ${error}`);
    }
  };

  const preloadFlows = async (forDefaultAudience: boolean = false) => {
    if (!isActivated) return;

    const methodName = forDefaultAudience ? 'preloadFlowsForDefaultAudience' : 'preloadFlows';
    const placementIds = parsePlacementIds(placementId);

    setIsLoadingFlow(true);
    try {
      log('info', 'Preloading flows', methodName, false, { placementIds, forDefaultAudience });

      if (forDefaultAudience) {
        await adapty.preloadFlowsForDefaultAudience({ placementIds });
      } else {
        await adapty.preloadFlows({ placementIds, params: { loadTimeoutMs: parseFloat(timeout) } });
      }

      log('info', 'Flows preloaded', methodName, false, { placementIds, forDefaultAudience });
      const audienceType = forDefaultAudience ? ' for default audience' : '';
      setResult(`Preloaded ${placementIds.length} flow placement(s)${audienceType}`);
    } catch (error) {
      log('error', 'Error preloading flows', methodName, false, { error: String(error), placementIds });
      setResult(`Error preloading flows: ${error}`);
    } finally {
      setIsLoadingFlow(false);
    }
  };

  const fetchOnboarding = async (forDefaultAudience: boolean = false) => {
    if (!isActivated) return;

    setIsLoadingOnboarding(true);
    try {
      log(
        'info',
        'Fetching onboarding',
        forDefaultAudience ? 'getOnboardingForDefaultAudience' : 'getOnboarding',
        false,
        { onboardingPlacementId, forDefaultAudience },
      );
      const fetchPolicy = fetchPolicies[fetchPolicyIndex];

      let onboardingResult: AdaptyOnboarding;

      if (forDefaultAudience) {
        let params: any = { fetchPolicy };
        if (fetchPolicy === 'return_cache_data_if_not_expired_else_load') {
          params.maxAgeSeconds = parseFloat(maxAge);
        }

        onboardingResult = await adapty.getOnboardingForDefaultAudience({
          placementId: onboardingPlacementId,
          ...(locale ? { locale } : {}),
          params,
        });
      } else {
        let params: any = { fetchPolicy };
        if (fetchPolicy === 'return_cache_data_if_not_expired_else_load') {
          params.maxAgeSeconds = parseFloat(maxAge);
        }
        params.loadTimeoutMs = parseFloat(timeout);

        onboardingResult = await adapty.getOnboarding({
          placementId: onboardingPlacementId,
          ...(locale ? { locale } : {}),
          params,
        });
      }

      setOnboarding(onboardingResult);

      const audienceType = forDefaultAudience ? 'for default audience' : '';
      setResult(`Onboarding loaded ${audienceType}: ${onboardingResult.name}`);
    } catch (error) {
      log(
        'error',
        'Error fetching onboarding',
        forDefaultAudience ? 'getOnboardingForDefaultAudience' : 'getOnboarding',
        false,
        { error: String(error), onboardingPlacementId, forDefaultAudience },
      );
      setResult(`Error fetching onboarding: ${error}`);
    } finally {
      setIsLoadingOnboarding(false);
    }
  };

  const setLogLevel = async () => {
    if (!isActivated) return;

    try {
      log('info', 'Setting log level to verbose', 'setLogLevel');
      await adapty.setLogLevel({ logLevel: 'verbose' });
      setResult('Log level set to verbose successfully');
    } catch (error) {
      log('error', 'Error setting log level', 'setLogLevel', false, { error: String(error) });
      setResult(`Error setting log level: ${error}`);
    }
  };

  const setIntegrationId = async () => {
    if (!isActivated) return;

    try {
      log('info', 'Setting integration identifier', 'setIntegrationIdentifier', false, {
        key: integrationIdKey,
        value: integrationIdValue,
      });
      await adapty.setIntegrationIdentifier({ key: integrationIdKey, value: integrationIdValue });
      setResult(`Integration identifier set successfully: ${integrationIdKey} = ${integrationIdValue}`);
    } catch (error) {
      log('error', 'Error setting integration identifier', 'setIntegrationIdentifier', false, {
        error: String(error),
        key: integrationIdKey,
        value: integrationIdValue,
      });
      setResult(`Error setting integration identifier: ${error}`);
    }
  };

  const updateRefundDataConsent = async () => {
    if (!isActivated) return;

    try {
      log('info', 'Updating collecting refund data consent', 'updateCollectingRefundDataConsent', false, {
        consent: collectingRefundDataConsent,
      });
      await adapty.updateCollectingRefundDataConsent({ consent: collectingRefundDataConsent });
      setResult(`Collecting refund data consent updated successfully: ${collectingRefundDataConsent}`);
    } catch (error) {
      log('error', 'Error updating collecting refund data consent', 'updateCollectingRefundDataConsent', false, {
        error: String(error),
        consent: collectingRefundDataConsent,
      });
      setResult(`Error updating collecting refund data consent: ${error}`);
    }
  };

  const updateRefundPreference = async () => {
    if (!isActivated) return;

    try {
      const refundPreference = refundPreferences[refundPreferenceIdx];
      log('info', 'Updating refund preference', 'updateRefundPreference', false, { preference: refundPreference });
      await adapty.updateRefundPreference({ refundPreference });
      setResult(`Refund preference updated successfully: ${refundPreference}`);
    } catch (error) {
      log('error', 'Error updating refund preference', 'updateRefundPreference', false, {
        error: String(error),
        preference: refundPreferences,
      });
      setResult(`Error updating refund preference: ${error}`);
    }
  };

  const getServerRefundSettings = async () => {
    if (!isActivated) return;

    try {
      log('info', 'Getting server refund saver settings', 'getServerRefundSaverSettings');
      const settings = await adapty.getServerRefundSaverSettings();
      log('info', 'Server refund saver settings', 'getServerRefundSaverSettings', false, { settings });
      setServerRefundSettings(settings);
      setResult(`Server refund saver settings: ${JSON.stringify(settings)}`);
    } catch (error) {
      log('error', 'Error getting server refund saver settings', 'getServerRefundSaverSettings', false, {
        error: String(error),
      });
      setResult(`Error getting server refund saver settings: ${error}`);
    }
  };

  const testSetFallback = async () => {
    if (!isActivated) return;

    try {
      log('info', 'Setting fallback paywalls', 'setFallback');

      const fileLocation: FileLocation = {
        ios: {
          fileName: 'ios_fallback.json',
        },
        android: {
          relativeAssetPath: 'android_fallback.json',
        },
      };

      await adapty.setFallback({ fileLocation });
      setResult('Fallback paywalls set successfully');
      log('info', 'Fallback paywalls set successfully', 'setFallback');
    } catch (error) {
      log('error', 'Error setting fallback paywalls', 'setFallback', false, { error: String(error) });
      setResult(`Error setting fallback paywalls: ${error}`);
    }
  };

  const renderOtherActionsSection = () => (
    <OtherActionsSection
      isActivated={isActivated}
      restorePurchases={restorePurchases}
      updateCustomAttribution={updateCustomAttribution}
      updateProviderAttribution={updateProviderAttribution}
      attributionPayloadKind={attributionPayloadKind}
      setAttributionPayloadKind={setAttributionPayloadKind}
      presentCodeRedemptionSheet={presentCodeRedemptionSheet}
      setLogLevel={setLogLevel}
      testSetFallback={testSetFallback}
      getCurrentInstallationStatus={getCurrentInstallationStatus}
      openAdaptyIoInApp={openAdaptyIoInApp}
      openAdaptyIoExternal={openAdaptyIoExternal}
      requestAppReview={requestAppReview}
      logout={logout}
    />
  );

  const reportTransaction = async () => {
    if (!isActivated || !transactionId.trim()) {
      setResult('Error: Transaction ID is required');
      return;
    }

    try {
      const jws = jwsTransaction.trim();
      log('info', 'Reporting transaction', 'reportTransaction', false, {
        transactionId,
        variationId,
        jwsTransaction: jws,
      });
      await adapty.reportTransaction({
        transactionId: transactionId.trim(),
        ...(variationId.trim() ? { variationId: variationId.trim() } : {}),
        ...(jws ? { ios: { jwsTransaction: jws } } : {}),
      });
      setResult(`Transaction reported successfully: ${transactionId.trim()}`);
    } catch (error) {
      log('error', 'Error reporting transaction', 'reportTransaction', false, {
        error: String(error),
        transactionId,
        variationId,
        jwsTransaction,
      });
      setResult(`Error reporting transaction: ${error}`);
    }
  };

  const getCurrentInstallationStatus = async () => {
    if (!isActivated) return;

    try {
      log('info', 'Getting current installation status', 'getCurrentInstallationStatus');
      const installationStatus = await adapty.getCurrentInstallationStatus();
      log('info', 'Installation status updated', 'getCurrentInstallationStatus', false, { installationStatus });
      setResult(`Installation status: ${JSON.stringify(installationStatus, null, 2)}`);

      await showSuccessToast('Installation status updated successfully!');
    } catch (error) {
      log('error', 'Error getting installation status', 'getCurrentInstallationStatus', false, {
        error: String(error),
      });
      setResult(`Error getting installation status: ${error}`);

      await showErrorToast('Failed to get installation status');
    }
  };

  return (
    <div className={styles.AppContainer}>
      <FlowController
        ref={flowRef}
        flow={flow}
        customTagsJson={customTagsJson}
        localization={flowLocalization}
        loadTimeout={flowViewLoadTimeout}
        flowView={flowView}
        purchaseParams={purchaseParams}
        omitAssetId={omitAssetId}
        appMessageJson={appMessageJson}
        appMessageOnAppear={appMessageOnAppear}
        appMessageOnCustomAction={appMessageOnCustomAction}
        appMessageBeforePresent={appMessageBeforePresent}
        startPayloadJson={startPayloadJson}
        setFlowView={setFlowView}
        setResult={setResult}
        log={log}
      />
      <OnboardingController
        ref={onboardingRef}
        onboarding={onboarding}
        externalUrlsPresentation={webPresentations[onboardingExternalUrlsPresentationIdx]}
        canShowFlow={() => Boolean(flow)}
        showFlow={presentFlow}
        setOnboardingView={setOnboardingView}
        setResult={setResult}
        log={log}
      />
      <main>
        <h1 className={styles.Title}>Adapty Capacitor Devtools</h1>
        <p className={styles.Description}>Devtools app for adapty plugin API.</p>

        <CredentialsInfoSection
          apiKey={getApiKey()}
          iosBundleId={getIosBundle()}
          androidApplicationId={getAndroidApplicationId()}
        />

        {renderIdentifySection()}

        {/* Activation Section */}
        <div className={styles.Section}>
          <h3 className={styles.SectionTitle}>SDK Activation</h3>
          <div
            id={elementIds.sdk.observerModeToggle}
            className={styles.ClickableParam}
            onClick={() => {
              if (!isActivated) {
                setObserverMode(!observerMode);
              }
            }}
          >
            <span>Observer Mode (activation-time only)</span>
            <span id={elementIds.sdk.observerModeValue} className={styles.ParamValue}>
              {observerMode.toString()}
            </span>
          </div>
          <div
            id={elementIds.sdk.adaptyAttributionToggle}
            className={styles.ClickableParam}
            onClick={() => {
              if (!isActivated) {
                setAdaptyAttributionEnabled(!adaptyAttributionEnabled);
              }
            }}
          >
            <span>Adapty Attribution (activation-time only)</span>
            <span id={elementIds.sdk.adaptyAttributionValue} className={styles.ParamValue}>
              {adaptyAttributionEnabled.toString()}
            </span>
          </div>
          <div
            id={elementIds.sdk.storeMessagesHandlingToggle}
            className={styles.ClickableParam}
            onClick={() => {
              if (!isActivated) {
                setStoreMessagesHandling(storeMessagesHandling === 'auto' ? 'manual' : 'auto');
              }
            }}
          >
            <span>Store messages handling (activation-time only)</span>
            <span id={elementIds.sdk.storeMessagesHandlingValue} className={styles.ParamValue}>
              {storeMessagesHandling}
            </span>
          </div>
          <div className={styles.ButtonGroup}>
            <button
              id={elementIds.sdk.activateBtn}
              onClick={testActivate}
              className={`${styles.Button} ${isActivated ? styles.ButtonSuccess : styles.ButtonPrimary}`}
            >
              {isActivated ? 'Activated' : 'Activate Adapty'}
            </button>
            <button
              id={elementIds.sdk.checkStatusBtn}
              onClick={testIsActivated}
              className={`${styles.Button} ${styles.ButtonSecondary}`}
            >
              Check Status
            </button>
          </div>
        </div>

        <ResultBanner id={elementIds.app.resultValue} result={result} />

        {/* Events Section */}
        {isActivated && (
          <div className={styles.Section}>
            <h3 className={styles.SectionTitle}>Event Listeners</h3>
            <p>Events will appear in Logs tab</p>
          </div>
        )}

        {/* Profile Section */}
        {isActivated && (
          <ProfileSection profile={profile} isLoadingProfile={isLoadingProfile} fetchProfile={fetchProfile} />
        )}

        {/* Flow Section */}
        {isActivated && renderFlowSection()}

        {/* Onboarding Section */}
        {isActivated && renderOnboardingSection()}

        {/* Report Transaction Section */}
        {isActivated && (
          <ReportTransactionSection
            isActivated={isActivated}
            transactionId={transactionId}
            variationId={variationId}
            jwsTransaction={jwsTransaction}
            setTransactionId={setTransactionId}
            setVariationId={setVariationId}
            setJwsTransaction={setJwsTransaction}
            reportTransaction={reportTransaction}
          />
        )}

        {/* Promoted Purchases Section */}
        {isActivated && (
          <PromotedPurchaseSection
            isActivated={isActivated}
            appHandlesPromoted={appHandlesPromoted}
            promotedProduct={promotedProduct}
            setAppHandlesPromoted={setAppHandlesPromoted}
            buyLastPromotedProduct={buyLastPromotedProduct}
          />
        )}

        {/* Store Messages Section */}
        {isActivated && (
          <StoreMessagesSection
            isActivated={isActivated}
            storeMessagesHandling={storeMessagesHandling}
            pendingTypes={pendingStoreMessageTypes}
            getPendingStoreMessageTypes={getPendingStoreMessageTypes}
            showStoreMessages={showStoreMessages}
            showStoreMessagesTwice={showStoreMessagesTwice}
          />
        )}

        {/* Integration Section */}
        {isActivated && (
          <IntegrationSection
            isActivated={isActivated}
            integrationIdKey={integrationIdKey}
            integrationIdValue={integrationIdValue}
            setIntegrationIdKey={setIntegrationIdKey}
            setIntegrationIdValue={setIntegrationIdValue}
            setIntegrationId={setIntegrationId}
          />
        )}

        {/* Refund Data Section */}
        {isActivated && renderRefundDataSection()}

        {/* Other Actions Section */}
        {isActivated && renderOtherActionsSection()}

        <SdkStatusSection isActivated={isActivated} profile={profile} flow={flow} onboarding={onboarding} />
      </main>
    </div>
  );
};

export default App;
