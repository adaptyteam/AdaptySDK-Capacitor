import React from 'react';
import { Capacitor } from '@capacitor/core';
import type { AdaptyRefundSaverSettings } from '@adapty/capacitor';
import styles from '../App.module.css';
import { InfoBox, InfoRow } from '../components/InfoBox';
import { elementIds } from '../../../elementIds';

type Props = {
  isActivated: boolean;
  refundPreferenceIdx: number;
  refundPreferences: readonly string[];
  refundPreferenceLabels: readonly string[];
  collectingRefundDataConsent: boolean;
  setRefundPreferenceIdx: (v: number) => void;
  setCollectingRefundDataConsent: (v: boolean) => void;
  updateRefundPreference: () => Promise<void>;
  updateRefundDataConsent: () => Promise<void>;
  // undefined = not requested yet, null = the SDK resolved null (Android)
  serverRefundSettings: AdaptyRefundSaverSettings | null | undefined;
  getServerRefundSettings: () => Promise<void>;
};

export const RefundSection: React.FC<Props> = ({
  isActivated,
  refundPreferenceIdx,
  refundPreferences,
  refundPreferenceLabels,
  collectingRefundDataConsent,
  setRefundPreferenceIdx,
  setCollectingRefundDataConsent,
  updateRefundPreference,
  updateRefundDataConsent,
  serverRefundSettings,
  getServerRefundSettings,
}) => {
  const platform = Capacitor.getPlatform();
  const isIOS = platform === 'ios';

  return (
    <div className={styles.Section}>
      <h3 className={styles.SectionTitle}>Refund Saver (iOS only)</h3>

      {!isIOS && (
        <InfoBox>
          <InfoRow id={elementIds.refund.unavailableValue}>
            <strong>⚠️ Not available on {platform}</strong>
          </InfoRow>
        </InfoBox>
      )}

      {isIOS && (
        <div className={styles.RefundItem}>
          <label>Refund Preference:</label>
          <div
            id={elementIds.refund.preferenceToggle}
            className={styles.ClickableParam}
            onClick={() => setRefundPreferenceIdx((refundPreferenceIdx + 1) % refundPreferences.length)}
          >
            <span>{refundPreferenceLabels[refundPreferenceIdx]}</span>
            <span id={elementIds.refund.preferenceValue} className={styles.ParamValue}>
              {refundPreferences[refundPreferenceIdx]}
            </span>
          </div>
          <button
            id={elementIds.refund.updatePreferenceBtn}
            onClick={updateRefundPreference}
            disabled={!isActivated || !isIOS}
            className={`${styles.Button} ${styles.ButtonSecondary} ${styles.RefundButton}`}
          >
            Update Refund Preference
          </button>
        </div>
      )}

      {isIOS && (
        <div className={styles.RefundItem}>
          <label>Collecting Refund Data Consent:</label>
          <div
            id={elementIds.refund.consentToggle}
            className={styles.ClickableParam}
            onClick={() => setCollectingRefundDataConsent(!collectingRefundDataConsent)}
          >
            <span>Consent</span>
            <span id={elementIds.refund.consentValue} className={styles.ParamValue}>
              {collectingRefundDataConsent.toString()}
            </span>
          </div>
          <button
            id={elementIds.refund.updateConsentBtn}
            onClick={updateRefundDataConsent}
            disabled={!isActivated || !isIOS}
            className={`${styles.Button} ${styles.ButtonSecondary} ${styles.RefundButton}`}
          >
            Update Collecting Refund Data Consent
          </button>
        </div>
      )}

      {/* Shown on every platform: on Android the call resolves null without native */}
      <div className={styles.RefundItem}>
        <button
          id={elementIds.refund.getServerSettingsBtn}
          onClick={getServerRefundSettings}
          disabled={!isActivated}
          className={`${styles.Button} ${styles.ButtonSecondary} ${styles.RefundButton}`}
        >
          Get server refund saver settings
        </button>
        <InfoBox>
          <InfoRow id={elementIds.refund.serverSettingsValue}>
            <strong>Server settings:</strong>{' '}
            {serverRefundSettings === undefined ? '—' : JSON.stringify(serverRefundSettings)}
          </InfoRow>
        </InfoBox>
      </div>
    </div>
  );
};
