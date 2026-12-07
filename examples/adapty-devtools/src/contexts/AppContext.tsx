import React, { createContext, useContext, useState, ReactNode } from 'react';
import {
  AdaptyProfile,
  AdaptyFlow,
  AdaptyPaywallProduct,
  AdaptyOnboarding,
  FlowViewController,
  OnboardingViewController,
} from '@adapty/capacitor';
import { getPlacementId, getOnboardingPlacementId } from '../helpers';
import {
  defaultFlowLocalizationConfig,
  FlowLocalizationConfig,
} from '../screens/app/native-presentation-controllers/flowLocalization';

// Types for the context state
interface AppState {
  // SDK activation
  isActivated: boolean;

  // Core Adapty data
  profile: AdaptyProfile | null;
  flow: AdaptyFlow | null;
  products: AdaptyPaywallProduct[];
  onboarding: AdaptyOnboarding | null;
  flowView: FlowViewController | null;
  onboardingView: OnboardingViewController | null;

  // User data
  customerUserId: string;
  transactionId: string;
  variationId: string;
  webPaywallUrl: string;

  // Integration settings
  integrationIdKey: string;
  integrationIdValue: string;

  // Refund settings
  collectingRefundDataConsent: boolean;
  refundPreferenceIdx: number;

  // Flow configuration
  placementId: string;
  onboardingPlacementId: string;
  locale: string;
  flowLocalization: FlowLocalizationConfig;
  flowViewLoadTimeout: string;
  timeout: string;
  maxAge: string;
  customTagsJson: string;
  fetchPolicyIndex: number;
}

// Types for the context actions
interface AppActions {
  // SDK activation
  setIsActivated: (value: boolean) => void;

  // Core Adapty data
  setProfile: (value: AdaptyProfile | null) => void;
  setFlow: (value: AdaptyFlow | null) => void;
  setProducts: (value: AdaptyPaywallProduct[]) => void;
  setOnboarding: (value: AdaptyOnboarding | null) => void;
  setFlowView: (value: FlowViewController | null) => void;
  setOnboardingView: (value: OnboardingViewController | null) => void;

  // User data
  setCustomerUserId: (value: string) => void;
  setTransactionId: (value: string) => void;
  setVariationId: (value: string) => void;
  setWebPaywallUrl: (value: string) => void;

  // Integration settings
  setIntegrationIdKey: (value: string) => void;
  setIntegrationIdValue: (value: string) => void;

  // Refund settings
  setCollectingRefundDataConsent: (value: boolean) => void;
  setRefundPreferenceIdx: (value: number) => void;

  // Flow configuration
  setPlacementId: (value: string) => void;
  setOnboardingPlacementId: (value: string) => void;
  setLocale: (value: string) => void;
  // Merges the patch into the current config
  setFlowLocalization: (patch: Partial<FlowLocalizationConfig>) => void;
  setFlowViewLoadTimeout: (value: string) => void;
  setLoadTimeout: (value: string) => void;
  setMaxAge: (value: string) => void;
  setCustomTagsJson: (value: string) => void;
  setFetchPolicyIndex: (value: number) => void;

  // Utility actions
  resetAllData: () => void;
}

// Combined context type
type AppContextType = AppState & AppActions;

// Default state values
const defaultState: AppState = {
  // SDK activation
  isActivated: false,

  // Core Adapty data
  profile: null,
  flow: null,
  products: [],
  onboarding: null,
  flowView: null,
  onboardingView: null,

  // User data
  customerUserId: '',
  transactionId: '',
  variationId: '',
  webPaywallUrl: '',

  // Integration settings
  integrationIdKey: 'one_signal_subscription_id',
  integrationIdValue: 'testOSSubId',

  // Refund settings
  collectingRefundDataConsent: false,
  refundPreferenceIdx: 0,

  // Flow configuration
  placementId: getPlacementId(),
  onboardingPlacementId: getOnboardingPlacementId(),
  locale: '',
  flowLocalization: defaultFlowLocalizationConfig,
  flowViewLoadTimeout: '',
  timeout: '6000',
  maxAge: '120',
  customTagsJson: '{"USER":"Bruce","CITY":"Philadelphia"}',
  fetchPolicyIndex: 0,
};

// Create the context
const AppContext = createContext<AppContextType | undefined>(undefined);

// Provider component props
interface AppProviderProps {
  children: ReactNode;
}

// Provider component
export const AppProvider: React.FC<AppProviderProps> = ({ children }) => {
  // SDK activation
  const [isActivated, setIsActivated] = useState<boolean>(defaultState.isActivated);

  // Core Adapty data
  const [profile, setProfile] = useState<AdaptyProfile | null>(defaultState.profile);
  const [flow, setFlow] = useState<AdaptyFlow | null>(defaultState.flow);
  const [products, setProducts] = useState<AdaptyPaywallProduct[]>(defaultState.products);
  const [onboarding, setOnboarding] = useState<AdaptyOnboarding | null>(defaultState.onboarding);
  const [flowView, setFlowView] = useState<FlowViewController | null>(defaultState.flowView);
  const [onboardingView, setOnboardingView] = useState<OnboardingViewController | null>(defaultState.onboardingView);

  // User data
  const [customerUserId, setCustomerUserId] = useState<string>(defaultState.customerUserId);
  const [transactionId, setTransactionId] = useState<string>(defaultState.transactionId);
  const [variationId, setVariationId] = useState<string>(defaultState.variationId);
  const [webPaywallUrl, setWebPaywallUrl] = useState<string>(defaultState.webPaywallUrl);

  // Integration settings
  const [integrationIdKey, setIntegrationIdKey] = useState<string>(defaultState.integrationIdKey);
  const [integrationIdValue, setIntegrationIdValue] = useState<string>(defaultState.integrationIdValue);

  // Refund settings
  const [collectingRefundDataConsent, setCollectingRefundDataConsent] = useState<boolean>(
    defaultState.collectingRefundDataConsent,
  );
  const [refundPreferenceIdx, setRefundPreferenceIdx] = useState<number>(defaultState.refundPreferenceIdx);

  // Flow configuration
  const [placementId, setPlacementId] = useState<string>(defaultState.placementId);
  const [onboardingPlacementId, setOnboardingPlacementId] = useState<string>(defaultState.onboardingPlacementId);
  const [locale, setLocale] = useState<string>(defaultState.locale);
  const [flowLocalization, setFlowLocalizationState] = useState<FlowLocalizationConfig>(defaultState.flowLocalization);
  const setFlowLocalization = (patch: Partial<FlowLocalizationConfig>) =>
    setFlowLocalizationState((current) => ({ ...current, ...patch }));
  const [flowViewLoadTimeout, setFlowViewLoadTimeout] = useState<string>(defaultState.flowViewLoadTimeout);
  const [timeout, setLoadTimeout] = useState<string>(defaultState.timeout);
  const [maxAge, setMaxAge] = useState<string>(defaultState.maxAge);
  const [customTagsJson, setCustomTagsJson] = useState<string>(defaultState.customTagsJson);
  const [fetchPolicyIndex, setFetchPolicyIndex] = useState<number>(defaultState.fetchPolicyIndex);

  // Utility function to reset all data
  const resetAllData = () => {
    setIsActivated(defaultState.isActivated);
    setProfile(defaultState.profile);
    setFlow(defaultState.flow);
    setProducts(defaultState.products);
    setOnboarding(defaultState.onboarding);
    setFlowView(defaultState.flowView);
    setOnboardingView(defaultState.onboardingView);
    setCustomerUserId(defaultState.customerUserId);
    setTransactionId(defaultState.transactionId);
    setVariationId(defaultState.variationId);
    setWebPaywallUrl(defaultState.webPaywallUrl);
    setIntegrationIdKey(defaultState.integrationIdKey);
    setIntegrationIdValue(defaultState.integrationIdValue);
    setCollectingRefundDataConsent(defaultState.collectingRefundDataConsent);
    setRefundPreferenceIdx(defaultState.refundPreferenceIdx);
    setPlacementId(getPlacementId());
    setOnboardingPlacementId(getOnboardingPlacementId());
    setLocale(defaultState.locale);
    setFlowLocalizationState(defaultState.flowLocalization);
    setFlowViewLoadTimeout(defaultState.flowViewLoadTimeout);
    setLoadTimeout(defaultState.timeout);
    setMaxAge(defaultState.maxAge);
    setCustomTagsJson(defaultState.customTagsJson);
    setFetchPolicyIndex(defaultState.fetchPolicyIndex);
  };

  const value: AppContextType = {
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
    resetAllData,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

// Custom hook to use the app context
export const useAppContext = (): AppContextType => {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useAppContext must be used within an AppProvider');
  }
  return context;
};
