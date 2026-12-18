import React, { useState, useSyncExternalStore } from 'react';
import type { AdaptyFlow, AdaptyPaywallProduct, FlowViewController } from '@adapty/capacitor';
import styles from '../App.module.css';
import { elementIds } from '../../../elementIds';
import { describeFlowUiSchema } from './describeUiSchema';
import { PurchaseParamsControls } from './PurchaseParamsControls';
import { omitAssetOptions } from '../native-presentation-controllers/customAssets';
import { START_PAYLOAD_PLACEHOLDER } from '../native-presentation-controllers/startPayload';
import type { PurchaseParamsConfig } from '../../../services/purchaseParams';
import {
  customResolverLog,
  customResolverModes,
  CustomResolverMode,
  describeCallAnswer,
  FlowLocalizationConfig,
  resolverOptions,
  ResolverOption,
} from '../native-presentation-controllers/flowLocalization';

type Props = {
  isActivated: boolean;
  isLoadingFlow: boolean;
  flow: AdaptyFlow | null;
  products: AdaptyPaywallProduct[];
  placementId: string;
  flowLocalization: FlowLocalizationConfig;
  flowViewLoadTimeout: string;
  timeout: string;
  maxAge: string;
  customTagsJson: string;
  fetchPolicyIndex: number;
  fetchPolicies: readonly string[];
  webPaywallOpenInIdx: number;
  webPresentations: readonly string[];
  flowView: FlowViewController | null;
  webPaywallUrl: string;
  purchaseParams: PurchaseParamsConfig;
  setPurchaseParams: (patch: Partial<PurchaseParamsConfig>) => void;
  omitAssetId: string;
  setOmitAssetId: (v: string) => void;
  appMessageJson: string;
  appMessageOnAppear: boolean;
  appMessageOnCustomAction: boolean;
  appMessageBeforePresent: boolean;
  setAppMessageJson: (v: string) => void;
  setAppMessageOnAppear: (v: boolean) => void;
  setAppMessageOnCustomAction: (v: boolean) => void;
  setAppMessageBeforePresent: (v: boolean) => void;
  sendAppMessage: () => Promise<void>;
  // createFlowView startPayload JSON; empty = omitted
  startPayloadJson: string;
  setStartPayloadJson: (v: string) => void;
  setPlacementId: (v: string) => void;
  setFlowLocalization: (patch: Partial<FlowLocalizationConfig>) => void;
  setFlowViewLoadTimeout: (v: string) => void;
  setLoadTimeout: (v: string) => void;
  setMaxAge: (v: string) => void;
  setCustomTagsJson: (v: string) => void;
  setFetchPolicyIndex: (v: number) => void;
  setWebPaywallOpenInIdx: (v: number) => void;
  fetchFlow: (forDefaultAudience?: boolean) => Promise<void>;
  preloadFlows: (forDefaultAudience?: boolean) => Promise<void>;
  presentFlow: () => Promise<void>;
  dismissFlowKeepingView: () => Promise<void>;
  destroyFlow: () => Promise<void>;
  presentExistingFlow: () => Promise<void>;
  dismissFlow: () => Promise<void>;
  logFlowShown: () => Promise<void>;
  openWebPaywall: () => Promise<void>;
  createWebPaywallUrl: () => Promise<void>;
  makePurchase: (product: AdaptyPaywallProduct) => Promise<void>;
  openWebPaywallForProduct: (product: AdaptyPaywallProduct) => Promise<void>;
  createWebPaywallUrlForProduct: (product: AdaptyPaywallProduct) => Promise<void>;
};

export const FlowSection: React.FC<Props> = ({
  isActivated,
  isLoadingFlow,
  flow,
  products,
  placementId,
  flowLocalization,
  flowViewLoadTimeout,
  timeout,
  maxAge,
  customTagsJson,
  fetchPolicyIndex,
  fetchPolicies,
  webPaywallOpenInIdx,
  webPresentations,
  flowView,
  webPaywallUrl,
  purchaseParams,
  setPurchaseParams,
  omitAssetId,
  setOmitAssetId,
  appMessageJson,
  appMessageOnAppear,
  appMessageOnCustomAction,
  appMessageBeforePresent,
  setAppMessageJson,
  setAppMessageOnAppear,
  setAppMessageOnCustomAction,
  setAppMessageBeforePresent,
  sendAppMessage,
  startPayloadJson,
  setStartPayloadJson,
  setPlacementId,
  setFlowLocalization,
  setFlowViewLoadTimeout,
  setLoadTimeout,
  setMaxAge,
  setCustomTagsJson,
  setFetchPolicyIndex,
  setWebPaywallOpenInIdx,
  fetchFlow,
  preloadFlows,
  presentFlow,
  dismissFlowKeepingView,
  destroyFlow,
  presentExistingFlow,
  dismissFlow,
  logFlowShown,
  openWebPaywall,
  createWebPaywallUrl,
  makePurchase,
  openWebPaywallForProduct,
  createWebPaywallUrlForProduct,
}) => {
  const remoteConfig = flow?.remoteConfigs?.[0];
  const [hasPreloaded, setHasPreloaded] = useState(false);
  const resolverCalls = useSyncExternalStore(customResolverLog.subscribe, customResolverLog.get);
  const lastResolverCall = resolverCalls[resolverCalls.length - 1];

  const handlePreload = (forDefaultAudience: boolean) => {
    setHasPreloaded(true);
    return preloadFlows(forDefaultAudience);
  };

  return (
    <div className={styles.Section}>
      <h3 className={styles.SectionTitle}>Flow Configuration</h3>

      <div className={styles.InputGroup}>
        <input
          id={elementIds.flow.placementInput}
          type="text"
          value={placementId}
          onChange={(e) => setPlacementId(e.target.value)}
          placeholder="Placement ID"
          className={styles.Input}
          disabled={!isActivated}
        />
      </div>

      <div className={styles.InputGroup}>
        <input
          id={elementIds.flow.timeoutInput}
          type="text"
          value={timeout}
          onChange={(e) => setLoadTimeout(e.target.value)}
          placeholder="Timeout (ms)"
          className={styles.Input}
          disabled={!isActivated}
        />
        <input
          id={elementIds.flow.maxAgeInput}
          type="text"
          value={maxAge}
          onChange={(e) => setMaxAge(e.target.value)}
          placeholder="Max age (seconds)"
          className={styles.Input}
          disabled={!isActivated}
        />
      </div>

      <div className={styles.InputGroup}>
        <select
          id={elementIds.flow.fetchPolicySelect}
          value={fetchPolicyIndex}
          onChange={(e) => setFetchPolicyIndex(parseInt(e.target.value))}
          className={styles.Input}
          disabled={!isActivated}
        >
          {fetchPolicies.map((policy, index) => (
            <option key={policy} value={index}>
              {policy.replace(/_/g, ' ')}
            </option>
          ))}
        </select>
      </div>

      <div className={styles.InputGroup}>
        <select
          id={elementIds.flow.webPaywallOpenInSelect}
          value={webPaywallOpenInIdx}
          onChange={(e) => setWebPaywallOpenInIdx(parseInt(e.target.value))}
          className={styles.Input}
          disabled={!isActivated}
        >
          {webPresentations.map((presentation, index) => (
            <option key={presentation} value={index}>
              {presentation.replace(/_/g, ' ')}
            </option>
          ))}
        </select>
      </div>

      <div className={styles.InputGroup}>
        <input
          id={elementIds.flow.viewLocaleInput}
          type="text"
          value={flowLocalization.locale}
          onChange={(e) => setFlowLocalization({ locale: e.target.value })}
          placeholder="Locale (stand-only: [locale] when preferred locales are empty)"
          className={styles.Input}
          disabled={!isActivated}
        />
        <input
          id={elementIds.flow.preferredLocalesInput}
          type="text"
          value={flowLocalization.preferredLocales}
          onChange={(e) => setFlowLocalization({ preferredLocales: e.target.value })}
          placeholder="Preferred locales (a,b; [] = empty list)"
          className={styles.Input}
          disabled={!isActivated}
        />
        <input
          id={elementIds.flow.viewLoadTimeoutInput}
          type="text"
          value={flowViewLoadTimeout}
          onChange={(e) => setFlowViewLoadTimeout(e.target.value)}
          placeholder="View load timeout (ms, default 5000)"
          className={styles.Input}
          disabled={!isActivated}
        />
      </div>

      <div className={styles.InputGroup}>
        <select
          id={elementIds.flow.localizationResolverSelect}
          value={flowLocalization.resolver}
          onChange={(e) => setFlowLocalization({ resolver: e.target.value as ResolverOption })}
          className={styles.Input}
          disabled={!isActivated}
        >
          {resolverOptions.map((option) => (
            <option key={option} value={option}>
              resolver: {option}
            </option>
          ))}
        </select>
        <select
          id={elementIds.flow.customResolverModeSelect}
          value={flowLocalization.customMode}
          onChange={(e) => setFlowLocalization({ customMode: e.target.value as CustomResolverMode })}
          className={styles.Input}
          disabled={!isActivated}
        >
          {customResolverModes.map((mode) => (
            <option key={mode} value={mode}>
              custom resolver: {mode}
            </option>
          ))}
        </select>
      </div>

      {flowLocalization.customMode !== 'off' && (
        <div className={styles.InputGroup}>
          {flowLocalization.customMode === 'value' && (
            <input
              id={elementIds.flow.customResolverValueInput}
              type="text"
              value={flowLocalization.customValue}
              onChange={(e) => setFlowLocalization({ customValue: e.target.value })}
              placeholder="Custom resolver answer (as typed)"
              className={styles.Input}
              disabled={!isActivated}
            />
          )}
          <input
            id={elementIds.flow.customResolverDelayInput}
            type="text"
            value={flowLocalization.customDelayMs}
            onChange={(e) => setFlowLocalization({ customDelayMs: e.target.value })}
            placeholder="Custom resolver delay (ms)"
            className={styles.Input}
            disabled={!isActivated}
          />
        </div>
      )}

      <div className={styles.InfoBox}>
        <div id={elementIds.flow.customResolverCallsValue}>
          <strong>Custom resolver calls:</strong> {resolverCalls.length}
          {lastResolverCall &&
            `, last: ${JSON.stringify({
              preferredLocales: lastResolverCall.preferredLocales,
              locales: lastResolverCall.source.locales,
              defaultLocale: lastResolverCall.source.defaultLocale ?? null,
              answer: describeCallAnswer(lastResolverCall),
            })}`}
        </div>
      </div>

      <div className={styles.ButtonGroup}>
        <button
          id={elementIds.flow.customResolverResetBtn}
          onClick={() => customResolverLog.reset()}
          className={`${styles.Button} ${styles.ButtonSecondary}`}
        >
          Reset custom resolver calls
        </button>
      </div>

      <div className={styles.InputGroup}>
        <select
          id={elementIds.flow.omitAssetSelect}
          value={omitAssetId}
          onChange={(e) => setOmitAssetId(e.target.value)}
          className={styles.Input}
          disabled={!isActivated}
        >
          {omitAssetOptions.map((id) => (
            <option key={id} value={id}>
              omit custom asset: {id}
            </option>
          ))}
        </select>
      </div>

      <div className={styles.InputGroup}>
        <textarea
          id={elementIds.flow.customTagsTextarea}
          value={customTagsJson}
          onChange={(e) => setCustomTagsJson(e.target.value)}
          placeholder="Custom tags (JSON)"
          className={styles.Input}
          rows={2}
          disabled={!isActivated}
        />
      </div>

      <div className={styles.InputGroup}>
        <textarea
          id={elementIds.flow.startPayloadInput}
          value={startPayloadJson}
          onChange={(e) => setStartPayloadJson(e.target.value)}
          placeholder={START_PAYLOAD_PLACEHOLDER}
          className={styles.Input}
          rows={2}
          disabled={!isActivated}
        />
      </div>

      <div className={styles.ButtonGroup}>
        <button
          id={elementIds.flow.loadBtn}
          onClick={() => fetchFlow(false)}
          disabled={isLoadingFlow || !isActivated}
          className={`${styles.Button} ${styles.ButtonPrimary} ${isLoadingFlow || !isActivated ? styles.Loading : ''}`}
        >
          {isLoadingFlow ? 'Loading...' : 'Load Flow'}
        </button>
        <button
          id={elementIds.flow.loadDefaultAudienceBtn}
          onClick={() => fetchFlow(true)}
          disabled={isLoadingFlow || !isActivated}
          className={`${styles.Button} ${styles.ButtonSecondary} ${isLoadingFlow || !isActivated ? styles.Loading : ''}`}
        >
          {isLoadingFlow ? 'Loading...' : 'Load (Default Audience)'}
        </button>
      </div>

      <div className={styles.ButtonGroup}>
        <button
          id={elementIds.flow.preloadBtn}
          onClick={() => handlePreload(false)}
          disabled={isLoadingFlow || !isActivated}
          className={`${styles.Button} ${styles.ButtonSecondary} ${isLoadingFlow || !isActivated ? styles.Loading : ''}`}
        >
          {isLoadingFlow ? 'Loading...' : 'Preload Flows'}
        </button>
        <button
          id={elementIds.flow.preloadDefaultAudienceBtn}
          onClick={() => handlePreload(true)}
          disabled={isLoadingFlow || !isActivated}
          className={`${styles.Button} ${styles.ButtonSecondary} ${isLoadingFlow || !isActivated ? styles.Loading : ''}`}
        >
          {isLoadingFlow ? 'Loading...' : 'Preload (Default Audience)'}
        </button>
      </div>

      {hasPreloaded && (
        <div className={styles.InfoBox}>
          Preload warms the placement cache only — the UI schema and images still load on first present. A later Load
          reads that cache only with a `return_cache_data*` fetch policy. Comma-separate the placement field to preload
          several at once.
        </div>
      )}

      <PurchaseParamsControls
        isActivated={isActivated}
        products={products}
        purchaseParams={purchaseParams}
        setPurchaseParams={setPurchaseParams}
      />

      <div className={styles.InfoBox}>
        {flow ? (
          <div>
            <div id={elementIds.flow.nameValue}>
              <strong>Flow name:</strong> {flow.name}
            </div>
            <div id={elementIds.flow.variationIdValue}>
              <strong>Variation ID:</strong> {flow.variationId}
            </div>
            <div id={elementIds.flow.variationNameValue}>
              <strong>Variation name:</strong> {flow.variationName ?? '—'}
            </div>
            <div id={elementIds.flow.revisionValue}>
              <strong>Revision:</strong> {flow.placement.revision}
            </div>
            <div id={elementIds.flow.paywallsCountValue}>
              <strong>Paywalls in flow:</strong> {flow.paywalls.length}
            </div>
            <div id={elementIds.flow.uiSchemaValue}>
              <strong>UI schema:</strong> {describeFlowUiSchema(flow.uiSchema)}
            </div>
            <div id={elementIds.flow.hasViewConfigurationValue}>
              <strong>Has View Configuration:</strong> {flow.hasViewConfiguration ? '✅ Yes' : '❌ No'}
            </div>
            <div id={elementIds.flow.hasRemoteConfigValue}>
              <strong>Has Remote Config:</strong> {remoteConfig ? '✅ Yes' : '❌ No'}
            </div>
            <div id={elementIds.flow.productsCountValue}>
              <strong>Products Count:</strong> {products.length}
            </div>
            {remoteConfig && (
              <div>
                <div id={elementIds.flow.configLocaleValue}>
                  <strong>Config Locale:</strong> {remoteConfig.lang}
                </div>
                <div id={elementIds.flow.configDataValue}>
                  <strong>Config Data:</strong> {remoteConfig.dataString}
                </div>
              </div>
            )}

            {products.length > 0 && (
              <div className={styles.ProductsList}>
                <strong>Products:</strong>
                {products.map((product, index) => (
                  <div
                    key={`${index}-${product.vendorProductId}`}
                    id={elementIds.flow.productItem(index)}
                    data-vendor-product-id={product.vendorProductId}
                    className={styles.ProductItem}
                  >
                    <div id={elementIds.flow.productTitleValue(index)} className={styles.ProductTitle}>
                      {product.localizedTitle}
                    </div>
                    <div id={elementIds.flow.productPriceValue(index)} className={styles.ProductPrice}>
                      Price: {product.price?.localizedString || 'N/A'}
                    </div>
                    <div className={styles.ProductId}>ID: {product.vendorProductId}</div>
                    <div className={styles.ProductId}>Access Level: {product.accessLevelId || 'N/A'}</div>
                    <div className={styles.ProductId}>Product Type: {product.productType || 'N/A'}</div>
                    <div className={styles.ProductActionsComment}>Actions for this specific product:</div>

                    <div className={styles.ProductButtons}>
                      <button
                        id={elementIds.flow.productPurchaseBtn(index)}
                        onClick={() => makePurchase(product)}
                        className={`${styles.Button} ${styles.ButtonPrimary} ${styles.ButtonSmall}`}
                      >
                        Purchase
                      </button>
                      <button
                        id={elementIds.flow.productOpenWebPaywallBtn(index)}
                        onClick={() => openWebPaywallForProduct(product)}
                        className={`${styles.Button} ${styles.ButtonSecondary} ${styles.ButtonSmall}`}
                      >
                        Open Web Paywall for product (iOS)
                      </button>
                      <button
                        id={elementIds.flow.productCreateWebUrlBtn(index)}
                        onClick={() => createWebPaywallUrlForProduct(product)}
                        className={`${styles.Button} ${styles.ButtonSecondary} ${styles.ButtonSmall}`}
                      >
                        Create Web URL (iOS)
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div id={elementIds.flow.emptyValue}>No flow loaded</div>
        )}
      </div>

      <div className={styles.ButtonGroup}>
        <button
          id={elementIds.flow.presentBtn}
          onClick={presentFlow}
          disabled={!flow || !flow.hasViewConfiguration}
          className={`${styles.Button} ${styles.ButtonPrimary}`}
        >
          Present Flow
        </button>

        <button
          id={elementIds.flow.presentExistingBtn}
          onClick={presentExistingFlow}
          disabled={!flowView}
          className={`${styles.Button} ${styles.ButtonSecondary}`}
        >
          Present Existing
        </button>

        <button
          id={elementIds.flow.dismissBtn}
          onClick={dismissFlow}
          disabled={!flowView}
          className={`${styles.Button} ${styles.ButtonSecondary}`}
        >
          Dismiss (destroy)
        </button>

        <button
          id={elementIds.flow.dismissKeepBtn}
          onClick={dismissFlowKeepingView}
          disabled={!flowView}
          className={`${styles.Button} ${styles.ButtonSecondary}`}
        >
          Dismiss (keep alive)
        </button>

        <button
          id={elementIds.flow.destroyBtn}
          onClick={destroyFlow}
          disabled={!flowView}
          className={`${styles.Button} ${styles.ButtonSecondary}`}
        >
          Destroy
        </button>

        <button
          id={elementIds.flow.logShownBtn}
          onClick={logFlowShown}
          disabled={!flow}
          className={`${styles.Button} ${styles.ButtonPrimary}`}
        >
          Log Custom Flow Shown
        </button>

        <button
          id={elementIds.flow.openWebPaywallBtn}
          onClick={openWebPaywall}
          disabled={!flow}
          className={`${styles.Button} ${styles.ButtonPrimary}`}
        >
          Open Web Paywall
        </button>
      </div>

      <div className={styles.InputGroup}>
        <textarea
          id={elementIds.flow.appMessageTextarea}
          value={appMessageJson}
          onChange={(e) => setAppMessageJson(e.target.value)}
          placeholder="App message (JSON object)"
          className={styles.Input}
          rows={2}
        />
      </div>

      <div className={styles.ButtonGroup}>
        <button
          id={elementIds.flow.sendAppMessageBtn}
          onClick={sendAppMessage}
          disabled={!flowView}
          className={`${styles.Button} ${styles.ButtonSecondary}`}
        >
          Send app message
        </button>
      </div>

      <div
        id={elementIds.flow.appMessageOnAppearToggle}
        className={styles.ClickableParam}
        onClick={() => setAppMessageOnAppear(!appMessageOnAppear)}
      >
        <span>Send on appear (once per view)</span>
        <span className={styles.ParamValue}>{appMessageOnAppear.toString()}</span>
      </div>
      <div
        id={elementIds.flow.appMessageOnCustomActionToggle}
        className={styles.ClickableParam}
        onClick={() => setAppMessageOnCustomAction(!appMessageOnCustomAction)}
      >
        <span>Reply to custom actions</span>
        <span className={styles.ParamValue}>{appMessageOnCustomAction.toString()}</span>
      </div>
      <div
        id={elementIds.flow.appMessageBeforePresentToggle}
        className={styles.ClickableParam}
        onClick={() => setAppMessageBeforePresent(!appMessageBeforePresent)}
      >
        <span>Send before present (diagnostic: dropped on Android)</span>
        <span className={styles.ParamValue}>{appMessageBeforePresent.toString()}</span>
      </div>

      {flowView && (
        <div className={styles.InfoBox}>
          <div id={elementIds.flow.viewLocaleValue}>
            <strong>View Locale:</strong> {flowView.locale ?? 'not reported by native'}
          </div>
        </div>
      )}

      <div className={styles.WebUrlContainer}>
        <button
          id={elementIds.flow.createWebUrlBtn}
          onClick={createWebPaywallUrl}
          disabled={!flow}
          className={styles.WebUrlButton}
        >
          Create Web URL
        </button>
        <input
          id={elementIds.flow.webUrlInput}
          type="text"
          value={webPaywallUrl}
          placeholder="Generated URL will appear here..."
          readOnly
          className={`${styles.WebUrlInput} ${webPaywallUrl ? styles.WebUrlInputHasValue : ''}`}
          onClick={(e) => webPaywallUrl && (e.target as HTMLInputElement).select()}
          title={webPaywallUrl ? 'Click to select URL for copying' : 'No URL generated yet'}
        />
      </div>
    </div>
  );
};
