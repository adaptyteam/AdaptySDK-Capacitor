import { forwardRef, useImperativeHandle, useRef } from 'react';
import {
  adapty,
  createFlowView,
  AdaptyError,
  ErrorCodeName,
  AdaptyFlow,
  AdaptyFlowMessage,
  FlowViewController,
  FlowEventHandlers,
} from '@adapty/capacitor';
import { showSuccessToast } from '../../../utils/toast.ts';
import {
  AppMessageSendResult,
  parseAppMessageJson,
  appMessageLogParams,
  presentWithMessage,
  sendAppMessageSafe,
  toFlowMessageValue,
} from './appMessage.ts';
import { buildLocalizationParams, describeLocalization, FlowLocalizationConfig } from './flowLocalization.ts';
import { buildProductPurchaseParams, PurchaseParamsConfig } from '../../../services/purchaseParams.ts';
import { buildCustomAssets } from './customAssets.ts';
import { parseStartPayloadJson } from './startPayload.ts';

// Custom action id reserved for diagnostics of edited bundle scripts: never answered.
const DIAG_CUSTOM_ACTION_ID = 'diag';

export type FlowControllerRef = {
  presentFlow: () => Promise<void>;
  // Sends the textarea JSON to the current flow view
  sendAppMessage: () => Promise<void>;
};

type Props = {
  flow: AdaptyFlow | null;
  customTagsJson: string;
  localization: FlowLocalizationConfig;
  // createFlowView loadTimeoutMs; empty keeps the SDK default
  loadTimeout: string;
  flowView: FlowViewController | null;
  purchaseParams: PurchaseParamsConfig;
  // Custom asset id left out of createFlowView; 'none' keeps all
  omitAssetId: string;
  appMessageJson: string;
  appMessageOnAppear: boolean;
  appMessageOnCustomAction: boolean;
  appMessageBeforePresent: boolean;
  // createFlowView startPayload JSON; empty = omitted
  startPayloadJson: string;
  setFlowView: (view: FlowViewController | null) => void;
  setResult: (value: string) => void;
  log: (
    level: 'info' | 'error' | 'warn',
    message: string,
    funcName: string,
    isSDK?: boolean,
    params?: Record<string, any>,
  ) => void;
};

export const FlowController = forwardRef<FlowControllerRef, Props>(function FlowController(
  {
    flow,
    customTagsJson,
    localization,
    loadTimeout,
    flowView,
    purchaseParams,
    omitAssetId,
    appMessageJson,
    appMessageOnAppear,
    appMessageOnCustomAction,
    appMessageBeforePresent,
    startPayloadJson,
    setFlowView,
    setResult,
    log,
  }: Props,
  ref,
) {
  // Handlers are registered at present time: they read the current toggles through this ref.
  const appMessageRef = useRef({ appMessageJson, appMessageOnAppear, appMessageOnCustomAction });
  appMessageRef.current = { appMessageJson, appMessageOnAppear, appMessageOnCustomAction };
  // View whose on-appear message is in flight or sent: a second present does not resend; a failed send clears it.
  const appMessageSentViewRef = useRef<FlowViewController | null>(null);

  const logAppMessageOutcome = (result: AppMessageSendResult, payload: AdaptyFlowMessage, funcName: string) => {
    if (result.ok) {
      log('info', 'Send app message ok (accepted by native)', funcName, false, appMessageLogParams(payload));
    } else {
      log('error', `Send app message failed: ${result.error}`, funcName, false, {
        ...appMessageLogParams(payload),
        error: result.error,
      });
    }
  };

  const sendAppMessage = async () => {
    const parsed = parseAppMessageJson(appMessageJson);
    if ('error' in parsed) {
      log('warn', 'Send app message: invalid JSON', 'sendAppMessage', false, { error: parsed.error });
      setResult(`❌ Send app message: invalid JSON (${parsed.error})`);
      return;
    }
    const result = await sendAppMessageSafe(flowView, parsed.payload);
    logAppMessageOutcome(result, parsed.payload, 'sendAppMessage');
    setResult(result.ok ? '✅ App message sent' : `❌ Failed to send app message: ${result.error}`);
  };

  const presentFlow = async () => {
    if (!flow) {
      setResult('❌ No flow loaded. Please load flow first.');
      return;
    }

    if (!flow.hasViewConfiguration) {
      setResult('❌ Flow does not have view configuration (no UI schema / flow version).');
      return;
    }

    const startPayloadResult = parseStartPayloadJson(startPayloadJson);
    if ('error' in startPayloadResult) {
      log('warn', 'Start payload: invalid JSON', 'presentFlow', false, { error: startPayloadResult.error });
      setResult(`❌ Start payload: ${startPayloadResult.error}`);
      return;
    }
    const startPayload = startPayloadResult.payload;

    try {
      setResult('Creating flow view...');

      let customTags: Record<string, string>;
      try {
        customTags = JSON.parse(customTagsJson);
      } catch (error) {
        customTags = {};
        log('warn', 'Invalid custom tags JSON, using empty object', 'presentFlow', false, {
          error: String(error),
          customTagsText: customTags,
        });
      }

      const customAssets = buildCustomAssets(omitAssetId);
      log('info', 'Custom assets', 'presentFlow', false, { ids: Object.keys(customAssets), omitted: omitAssetId });

      const productPurchaseParams = buildProductPurchaseParams(flow, purchaseParams);
      if (productPurchaseParams) {
        log('info', 'Flow view product purchase params', 'presentFlow', false, { productPurchaseParams });
      }

      const loadTimeoutMs = Number(loadTimeout);
      const view = await createFlowView(flow, {
        customTags,
        customAssets,
        ...(productPurchaseParams ? { productPurchaseParams } : {}),
        ...buildLocalizationParams(localization, (message, params) =>
          log('info', message, 'flow.customLocalizationResolver', false, params),
        ),
        ...(loadTimeout.trim() && Number.isFinite(loadTimeoutMs) ? { loadTimeoutMs } : {}),
        ...(startPayload ? { startPayload } : {}),
      });
      setFlowView(view);

      // `view.locale` is the localization the flow was actually built with
      log('info', 'Flow view created', 'presentFlow', false, {
        localization: describeLocalization(localization),
        locale: view.locale,
        ...(startPayload ? { startPayload } : {}),
      });

      const eventHandlers: Partial<FlowEventHandlers> = {
        onCloseButtonPress: () => {
          log('info', 'User pressed close button', 'flow.onCloseButtonPress');
          setResult('❌ User closed flow');
          // The default dismiss behind this handler releases the view; drop the reference.
          setFlowView(null);
          return true;
        },
        onAndroidSystemBack: () => {
          log('info', 'User pressed system back button', 'flow.onAndroidSystemBack');
          setResult('⬅️ User pressed back button');
          // Mirror the SDK default: keep the flow view open.
          return false;
        },
        onCustomAction: (actionId: string, args: Record<string, unknown>) => {
          log('info', 'User performed custom action', 'flow.onCustomAction', false, { actionId, args });
          setResult(`⚡ Custom action: ${actionId}`);
          // The presented flow covers the WebView, so this toggle is how the app replies meanwhile.
          if (appMessageRef.current.appMessageOnCustomAction && actionId !== DIAG_CUSTOM_ACTION_ID) {
            const payload: AdaptyFlowMessage = {
              action: 'confirmed',
              userCustomId: actionId,
              args: toFlowMessageValue(args) ?? null,
            };
            sendAppMessageSafe(view, payload).then((result) =>
              logAppMessageOutcome(result, payload, 'flow.onCustomAction'),
            );
          }
          return false;
        },
        onProductSelected: (productId: string) => {
          log('info', 'User selected product', 'flow.onProductSelected', false, { productId });
          setResult(`📦 Product selected: ${productId}`);
          return false;
        },
        onPurchaseStarted: (product) => {
          log('info', 'Purchase started for product', 'flow.onPurchaseStarted', false, { product });
          setResult(`🛒 Purchase started: ${product?.vendorProductId || 'unknown'}`);
          return false;
        },
        onPurchaseCompleted: (purchaseResult, product) => {
          log('info', 'Purchase completed', 'flow.onPurchaseCompleted', false, { purchaseResult, product });
          setResult(`✅ Purchase completed: ${purchaseResult?.type || 'unknown'}`);
          // Mirror the SDK default: keep the flow view open.
          return false;
        },
        onPurchaseFailed: (error, product) => {
          log('error', 'Purchase failed', 'flow.onPurchaseFailed', false, { error, product });
          setResult(`❌ Purchase failed: ${error?.message || 'unknown error'}`);
          return false;
        },
        onRestoreStarted: () => {
          log('info', 'Restore started', 'flow.onRestoreStarted');
          setResult('🔄 Restore started...');
          return false;
        },
        onRestoreCompleted: (profile) => {
          log('info', 'Restore completed', 'flow.onRestoreCompleted', false, { profile });
          setResult('✅ Restore completed successfully');
          // Mirror the SDK default: keep the flow view open.
          return false;
        },
        onRestoreFailed: (error) => {
          log('error', 'Restore failed', 'flow.onRestoreFailed', false, { error });
          setResult(`❌ Restore failed: ${error?.message || 'unknown error'}`);
          return false;
        },
        onAppeared: () => {
          log('info', 'Flow appeared', 'flow.onAppeared');
          setResult('👁️ Flow appeared');
          if (appMessageRef.current.appMessageOnAppear && appMessageSentViewRef.current !== view) {
            const parsed = parseAppMessageJson(appMessageRef.current.appMessageJson);
            if ('error' in parsed) {
              log('warn', 'Send app message: invalid JSON', 'flow.onAppeared', false, { error: parsed.error });
            } else {
              appMessageSentViewRef.current = view;
              sendAppMessageSafe(view, parsed.payload).then((result) => {
                if (!result.ok && appMessageSentViewRef.current === view) {
                  appMessageSentViewRef.current = null;
                }
                logAppMessageOutcome(result, parsed.payload, 'flow.onAppeared');
              });
            }
          }
          return false;
        },
        onDisappeared: () => {
          log('info', 'Flow disappeared', 'flow.onDisappeared');
          setResult('👋 Flow disappeared');
          return false;
        },
        onError: (error) => {
          log('error', 'Flow error', 'flow.onError', false, { error });
          setResult(`💥 Flow error: ${error?.message || 'unknown error'}`);
          // Keep the flow view open on error so the failure stays visible in this dev
          // tool (intentionally differs from the SDK default, which closes the view).
          return false;
        },
        onLoadingProductsFailed: (error) => {
          log('error', 'Loading products failed', 'flow.onLoadingProductsFailed', false, { error });
          setResult(`📦❌ Products loading failed: ${error?.message || 'unknown error'}`);
          return false;
        },
        onWebPaymentNavigationFinished: (product, error) => {
          log('info', 'Web payment navigation finished', 'flow.onWebPaymentNavigationFinished', false, {
            product,
            error,
          });
          setResult(`🌐 Web payment finished: ${error ? 'with error' : 'success'}`);
          return false;
        },
        // Delegate to the handler method, which opens the URL natively honoring
        // `openIn` (`browser_out_app` -> external browser, `browser_in_app` ->
        // in-app browser), same as the SDK's default onUrlPress handler.
        onUrlPress: (url, openIn) => {
          log('info', 'User pressed URL', 'flow.onUrlPress', false, { url, openIn });
          adapty
            .openWebUrl({ url, openIn })
            .catch((error) =>
              log('warn', 'Failed to open URL via native', 'flow.onUrlPress', false, { error: String(error) }),
            );
          return false;
        },
        // --- New Flow API 4.0 handlers (observer/permission: log only) ---
        onAnalytics: (name: string, params: Record<string, unknown>) => {
          log('info', 'Flow analytics event', 'flow.onAnalytics', false, { name, params });
          return false;
        },
        // Delegate to the handler method, which shows the platform app-review
        // prompt natively, same as the SDK's default onRequestAppReview handler.
        onRequestAppReview: () => {
          log('info', 'Flow requested app review', 'flow.onRequestAppReview');
          adapty
            .requestAppReview()
            .then(() => log('info', 'Requested app review', 'flow.onRequestAppReview'))
            .catch((error) =>
              log('warn', 'Failed to request app review', 'flow.onRequestAppReview', false, { error: String(error) }),
            );
          return false;
        },
        onRequestPermission: async (permission, customArgs) => {
          log('info', 'Flow requested permission', 'flow.onRequestPermission', false, { permission, customArgs });
          showSuccessToast(`Flow requested permission: ${permission}`);
          // devtools stub: always reply "granted" so the flow can continue.
          return { status: 'granted' as const };
        },
        onObserverPurchaseInitiated: (product, onStartPurchase, onFinishPurchase) => {
          log('info', 'Observer purchase initiated', 'flow.onObserverPurchaseInitiated', false, { product });
          showSuccessToast('Observer purchase initiated');
          // devtools stub: no real purchase — just drive the paywall loading cycle.
          onStartPurchase();
          onFinishPurchase();
          return false;
        },
        onObserverRestoreInitiated: (onStartRestore: () => void, onFinishRestore: () => void) => {
          log('info', 'Observer restore initiated', 'flow.onObserverRestoreInitiated');
          showSuccessToast('Observer restore initiated');
          // devtools stub: no real restore — just drive the paywall loading cycle.
          onStartRestore();
          onFinishRestore();
          return false;
        },
      };

      await view.setEventHandlers(eventHandlers);

      setResult(`✅ Flow view created (locale: ${view.locale ?? 'not reported'}). Presenting...`);
      // Diagnostic: the textarea message sent before present() (Android drops it; use on-appear to deliver)
      await presentWithMessage({
        view,
        json: appMessageJson,
        sendFirst: appMessageBeforePresent,
        log: (level, line, params) => log(level, line, 'presentFlow', false, params),
      });
      setResult('✅ Flow presented successfully!');
    } catch (error) {
      if (error instanceof AdaptyError && error.adaptyCode === ErrorCodeName.notActivated) {
        setResult('SDK not activated. Please activate first');
      } else {
        setResult(`❌ Failed to present flow: ${String(error)}`);
      }

      log('error', 'Failed to present flow', 'presentFlow', false, { error: String(error) });
    }
  };

  useImperativeHandle(ref, () => ({ presentFlow, sendAppMessage }), [
    flow,
    customTagsJson,
    localization,
    loadTimeout,
    flowView,
    purchaseParams,
    omitAssetId,
    appMessageJson,
    appMessageBeforePresent,
    startPayloadJson,
  ]);

  return null;
});
