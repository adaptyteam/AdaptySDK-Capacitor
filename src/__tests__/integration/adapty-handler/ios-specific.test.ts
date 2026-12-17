import { AdaptyError, RefundPreference } from '@adapty/core';
import { Capacitor } from '@capacitor/core';
import { Adapty } from 'adapty';
import type { components } from 'types/api';

import {
  ACTIVATE_RESPONSE_SUCCESS,
  GET_SERVER_REFUND_SAVER_SETTINGS_REQUEST,
  GET_SERVER_REFUND_SAVER_SETTINGS_RESPONSE_ERROR,
  GET_SERVER_REFUND_SAVER_SETTINGS_RESPONSE_SUCCESS,
  PRESENT_CODE_REDEMPTION_SHEET_REQUEST,
  PRESENT_CODE_REDEMPTION_SHEET_RESPONSE,
  UPDATE_COLLECTING_REFUND_DATA_CONSENT_REQUEST,
  UPDATE_COLLECTING_REFUND_DATA_CONSENT_RESPONSE_SUCCESS,
  UPDATE_REFUND_PREFERENCE_REQUEST,
  UPDATE_REFUND_PREFERENCE_RESPONSE_SUCCESS,
} from '../shared/bridge-samples';
import {
  createNativeModuleMock,
  expectNativeCall,
  extractNativeRequest,
  resetNativeModuleMock,
  type MockNativeModule,
} from '../shared/native-module-mock.utils';

import { cleanupAdapty } from './setup.utils';

// Save original getPlatform
const originalGetPlatform = Capacitor.getPlatform;

describe('Adapty - iOS-specific methods (Bridge Integration)', () => {
  let adapty: Adapty;
  let nativeMock: MockNativeModule;

  describe('iOS behavior', () => {
    beforeAll(() => {
      // Mock getPlatform to return 'ios'
      Capacitor.getPlatform = jest.fn(() => 'ios');
    });

    afterAll(() => {
      // Restore original
      Capacitor.getPlatform = originalGetPlatform;
    });

    beforeEach(async () => {
      adapty = new Adapty();

      nativeMock = createNativeModuleMock({
        activate: ACTIVATE_RESPONSE_SUCCESS,
        present_code_redemption_sheet: PRESENT_CODE_REDEMPTION_SHEET_RESPONSE,
        update_collecting_refund_data_consent: UPDATE_COLLECTING_REFUND_DATA_CONSENT_RESPONSE_SUCCESS,
        update_refund_preference: UPDATE_REFUND_PREFERENCE_RESPONSE_SUCCESS,
        get_server_refund_saver_settings: GET_SERVER_REFUND_SAVER_SETTINGS_RESPONSE_SUCCESS,
      });

      await adapty.activate({ apiKey: 'test_api_key', params: { logLevel: 'error' } });
      nativeMock.handleMethodCall.mockClear();
    });

    afterEach(() => {
      cleanupAdapty(adapty);
      resetNativeModuleMock(nativeMock);
    });

    it('presentCodeRedemptionSheet should call native on iOS', async () => {
      await adapty.presentCodeRedemptionSheet();

      expectNativeCall({
        nativeModule: nativeMock,
        method: 'present_code_redemption_sheet',
        expectedRequest: PRESENT_CODE_REDEMPTION_SHEET_REQUEST,
      });
    });

    it('updateCollectingRefundDataConsent should call native on iOS', async () => {
      await adapty.updateCollectingRefundDataConsent({ consent: true });

      expectNativeCall({
        nativeModule: nativeMock,
        method: 'update_collecting_refund_data_consent',
        expectedRequest: UPDATE_COLLECTING_REFUND_DATA_CONSENT_REQUEST,
      });
    });

    it('updateRefundPreference should call native on iOS', async () => {
      await adapty.updateRefundPreference({ refundPreference: 'grant' });

      expectNativeCall({
        nativeModule: nativeMock,
        method: 'update_refund_preference',
        expectedRequest: UPDATE_REFUND_PREFERENCE_REQUEST,
      });
    });
    it('updateRefundPreference should send grant_prorated', async () => {
      await adapty.updateRefundPreference({ refundPreference: RefundPreference.GrantProrated });

      const request = extractNativeRequest<components['requests']['UpdateRefundPreference.Request']>({
        nativeModule: nativeMock,
      });
      expect(request.refund_preference).toBe('grant_prorated');
    });

    it('getServerRefundSaverSettings should send the request and decode settings', async () => {
      const settings = await adapty.getServerRefundSaverSettings();

      expectNativeCall({
        nativeModule: nativeMock,
        method: 'get_server_refund_saver_settings',
        expectedRequest: GET_SERVER_REFUND_SAVER_SETTINGS_REQUEST,
      });
      expect(settings).toStrictEqual({
        appDefaultCollectingRefundDataConsent: true,
        refundPreference: 'grant_prorated',
      });
      expect(settings?.collectingRefundDataConsent).toBeUndefined();
    });

    it('getServerRefundSaverSettings should reject with AdaptyError on error', async () => {
      cleanupAdapty(adapty);
      resetNativeModuleMock(nativeMock);
      adapty = new Adapty();
      nativeMock = createNativeModuleMock({
        activate: ACTIVATE_RESPONSE_SUCCESS,
        get_server_refund_saver_settings: GET_SERVER_REFUND_SAVER_SETTINGS_RESPONSE_ERROR,
      });
      await adapty.activate({ apiKey: 'test_api_key', params: { logLevel: 'error' } });

      const error = await adapty.getServerRefundSaverSettings().catch((e: unknown) => e);

      expect(error).toBeInstanceOf(AdaptyError);
      expect((error as AdaptyError).adaptyCode).toBe(2002);
    });
  });

  describe('Android behavior for iOS-only methods', () => {
    beforeAll(() => {
      Capacitor.getPlatform = jest.fn(() => 'android');
    });

    afterAll(() => {
      Capacitor.getPlatform = originalGetPlatform;
    });

    beforeEach(async () => {
      adapty = new Adapty();

      nativeMock = createNativeModuleMock({
        activate: ACTIVATE_RESPONSE_SUCCESS,
        // Add mock response for presentCodeRedemptionSheet even on Android
        // because Capacitor implementation doesn't skip the bridge call
        present_code_redemption_sheet: PRESENT_CODE_REDEMPTION_SHEET_RESPONSE,
      });

      await adapty.activate({ apiKey: 'test_api_key', params: { logLevel: 'error' } });
      nativeMock.handleMethodCall.mockClear();
    });

    afterEach(() => {
      cleanupAdapty(adapty);
      resetNativeModuleMock(nativeMock);
    });

    it('presentCodeRedemptionSheet should call native even on Android (no platform guard)', async () => {
      await adapty.presentCodeRedemptionSheet();

      // Unlike RN SDK, Capacitor SDK doesn't have platform guard for this method
      // Native side should handle Android gracefully
      expectNativeCall({
        nativeModule: nativeMock,
        method: 'present_code_redemption_sheet',
        expectedRequest: PRESENT_CODE_REDEMPTION_SHEET_REQUEST,
      });
    });

    it('updateCollectingRefundDataConsent should resolve immediately on Android', async () => {
      await adapty.updateCollectingRefundDataConsent({ consent: true });

      expect(nativeMock.handleMethodCall).not.toHaveBeenCalled();
    });

    it('updateRefundPreference should resolve immediately on Android', async () => {
      await adapty.updateRefundPreference({ refundPreference: 'grant' });

      expect(nativeMock.handleMethodCall).not.toHaveBeenCalled();
    });
    it('getServerRefundSaverSettings should resolve null on Android', async () => {
      await expect(adapty.getServerRefundSaverSettings()).resolves.toBeNull();

      expect(nativeMock.handleMethodCall).not.toHaveBeenCalled();
    });
  });
});
