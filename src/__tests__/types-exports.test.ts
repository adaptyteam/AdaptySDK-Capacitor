/**
 * Guards the public type surface: src/types/index.ts is an explicit
 * allowlist, so a new core model is invisible to consumers until it is
 * listed there. These are compile-time assertions — the runtime body only
 * exists so Jest has something to run.
 */
import type {
  AdaptyExternalAttributionProvider,
  AdaptyFlow,
  AdaptyFlowUiSchema,
  AdaptyFlowUiSchemaGrid,
  AdaptyFlowUiSchemaLayout,
  AdaptyProfileSubscriptionCommitmentInfo,
  AdaptyPromotedProduct,
  AdaptyStoreMessageType,
  AdaptySubscriptionCommitmentInfo,
  AdaptySubscriptionPricingTerms,
  ReportTransactionParamsInput,
} from 'types';
import { SubscriptionBillingPlan } from 'types';

import type {
  AdaptyFlowMessage,
  AdaptyFlowMessageValue,
  FlowCustomLocalizationResolver,
  FlowLocalizationResolver,
  FlowLocalizationSource,
  FlowLocalizationStrategy,
} from '../index';

describe('public type exports', () => {
  it('exposes AdaptyPromotedProduct', () => {
    const product: AdaptyPromotedProduct = {
      vendorProductId: 'yearly.premium.6999',
      localizedDescription: 'Premium',
      localizedTitle: 'Yearly Premium',
    };

    expect(product.vendorProductId).toBe('yearly.premium.6999');
  });

  it('exposes AdaptyExternalAttributionProvider, including unlisted providers', () => {
    const known: AdaptyExternalAttributionProvider = 'appsflyer';
    // The backend may add providers without an SDK release, so any string stays valid.
    const unknown: AdaptyExternalAttributionProvider = 'some_future_provider';

    expect([known, unknown]).toStrictEqual(['appsflyer', 'some_future_provider']);
  });

  it('exposes AdaptyStoreMessageType, including opaque StoreKit reasons', () => {
    const known: AdaptyStoreMessageType = 'price_increase_consent';
    // StoreKit reasons unknown to the SDK arrive as storekit_<rawValue>.
    const opaque: AdaptyStoreMessageType = 'storekit_-42';

    expect([known, opaque]).toStrictEqual(['price_increase_consent', 'storekit_-42']);
  });

  it('exposes subscription pricing terms, including unknown billing plans', () => {
    const commitmentInfo: AdaptySubscriptionCommitmentInfo = {
      price: { amount: 83.88, currencyCode: 'USD', localizedString: '$83.88' },
      period: { unit: 'year', numberOfUnits: 1 },
    };
    const terms: AdaptySubscriptionPricingTerms = {
      billingPlan: SubscriptionBillingPlan.Monthly,
      billingPrice: {
        amount: 6.99,
        currencyCode: 'USD',
        localizedString: '$6.99',
      },
      billingPeriod: { unit: 'month', numberOfUnits: 1 },
      commitmentInfo,
    };
    const upFront: SubscriptionBillingPlan = SubscriptionBillingPlan.UpFront;
    // Native SDKs pass through billing plans unknown to this version.
    const unknown: SubscriptionBillingPlan = 'some_future_plan';

    expect([terms.billingPlan, upFront, unknown]).toStrictEqual(['monthly', 'up_front', 'some_future_plan']);
  });

  it('exposes ReportTransactionParamsInput', () => {
    const params: ReportTransactionParamsInput = {
      transactionId: 'transaction_12345',
      ios: { jwsTransaction: 'eyJhbGciOiJFUzI1NiJ9.jws.sig' },
    };

    expect(params.ios?.jwsTransaction).toBe('eyJhbGciOiJFUzI1NiJ9.jws.sig');
  });

  it('exposes AdaptyProfileSubscriptionCommitmentInfo', () => {
    const info: AdaptyProfileSubscriptionCommitmentInfo = {
      billingPeriodNumber: 3,
      totalBillingPeriods: 12,
      expiresAt: new Date('2027-01-01T00:00:00.000Z'),
    };

    expect(info.totalBillingPeriods).toBe(12);
  });

  it('exposes the flow ui schema types', () => {
    const layout: AdaptyFlowUiSchemaLayout = { flowLayoutId: 'layout1' };
    const grid: AdaptyFlowUiSchemaGrid = {
      platforms: 'all',
      devices: ['phone'],
      cells: [0, 1],
    };
    const uiSchema: AdaptyFlowUiSchema = { layouts: [layout], grids: [grid] };

    expect(uiSchema.grids[0]?.cells).toStrictEqual([0, 1]);
  });

  it('exposes uiSchema on AdaptyFlow', () => {
    const uiSchema: AdaptyFlow['uiSchema'] = {
      layouts: [],
      grids: [{ cells: [] }],
    };

    expect(uiSchema?.grids).toHaveLength(1);
  });

  it('exposes AdaptyFlowMessage and AdaptyFlowMessageValue', () => {
    const value: AdaptyFlowMessageValue = ['a', 1, null];
    const message: AdaptyFlowMessage = { coins: 10, tags: value, nested: { ok: true } };

    expect(message.coins).toBe(10);
  });

  it('exposes the flow localization types', () => {
    const resolver: FlowCustomLocalizationResolver = (preferred, source) => preferred[0] ?? source.defaultLocale;
    const builtIn: FlowLocalizationResolver = 'legacy';
    const system: FlowLocalizationStrategy = 'system';
    const custom: FlowLocalizationStrategy = { customResolver: resolver, fallbackResolver: 'legacy' };
    const source: FlowLocalizationSource = { locales: ['en'], defaultLocale: 'en' };

    expect([system, builtIn, typeof custom === 'object' && custom.fallbackResolver]).toStrictEqual([
      'system',
      'legacy',
      'legacy',
    ]);
    expect(resolver([], source)).toBe('en');
  });
});
