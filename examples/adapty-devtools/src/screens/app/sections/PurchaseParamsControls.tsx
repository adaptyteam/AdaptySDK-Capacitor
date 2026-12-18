import React from 'react';
import type { AdaptyPaywallProduct } from '@adapty/capacitor';
import styles from '../App.module.css';
import { elementIds } from '../../../elementIds';
import {
  buildPurchaseParams,
  PurchaseParamsConfig,
  REPLACEMENT_MODES,
  ReplacementMode,
} from '../../../services/purchaseParams';

type Props = {
  isActivated: boolean;
  products: AdaptyPaywallProduct[];
  purchaseParams: PurchaseParamsConfig;
  setPurchaseParams: (patch: Partial<PurchaseParamsConfig>) => void;
};

export const PurchaseParamsControls: React.FC<Props> = ({
  isActivated,
  products,
  purchaseParams,
  setPurchaseParams,
}) => {
  // A flow may list one product twice; the select needs unique options
  const productIds = [...new Set(products.map((product) => product.vendorProductId))];
  // A choice made on a previously loaded flow stays selectable
  const oldSubOptions =
    purchaseParams.oldSubVendorProductId && !productIds.includes(purchaseParams.oldSubVendorProductId)
      ? [purchaseParams.oldSubVendorProductId, ...productIds]
      : productIds;
  const params = buildPurchaseParams(purchaseParams);

  return (
    <div className={styles.InfoBox}>
      <strong>Purchase params (Android; used by product Purchase and the flow view)</strong>
      <div className={styles.InputGroup}>
        <select
          id={elementIds.purchaseParams.oldSubSelect}
          value={purchaseParams.oldSubVendorProductId}
          onChange={(e) => setPurchaseParams({ oldSubVendorProductId: e.target.value })}
          className={styles.Input}
          disabled={!isActivated}
        >
          <option value="">old subscription: off</option>
          {oldSubOptions.map((id) => (
            <option key={id} value={id}>
              old subscription: {id}
            </option>
          ))}
        </select>
        <select
          id={elementIds.purchaseParams.replacementModeSelect}
          value={purchaseParams.replacementMode}
          onChange={(e) => setPurchaseParams({ replacementMode: e.target.value as ReplacementMode })}
          className={styles.Input}
          disabled={!isActivated || !purchaseParams.oldSubVendorProductId}
        >
          {REPLACEMENT_MODES.map((mode) => (
            <option key={mode} value={mode}>
              replacement mode: {mode}
            </option>
          ))}
        </select>
      </div>
      <div
        id={elementIds.purchaseParams.offerPersonalizedToggle}
        className={styles.ClickableParam}
        onClick={() => setPurchaseParams({ isOfferPersonalized: !purchaseParams.isOfferPersonalized })}
      >
        <span>isOfferPersonalized</span>
        <span id={elementIds.purchaseParams.offerPersonalizedValue} className={styles.ParamValue}>
          {purchaseParams.isOfferPersonalized.toString()}
        </span>
      </div>
      <div id={elementIds.purchaseParams.jsonValue}>
        <strong>Params sent:</strong> {params ? JSON.stringify(params) : 'none'}
      </div>
    </div>
  );
};
