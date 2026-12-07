/**
 * Integration test for flow_view_did_ask_localization.
 *
 * A flow view being created asks the JS custom localization resolver; the SDK
 * answers with flow_view_did_answer_localization, omitting `result` whenever
 * there is no answer so native falls back to its own resolver.
 */
import { Adapty } from 'adapty';
import { Log } from 'logger';
import type { AdaptyFlow } from 'types';
import type { components } from 'types/api';
import { createFlowView } from 'ui-builder/create-flow-view';

import {
  ACTIVATE_RESPONSE_SUCCESS,
  ADAPTY_UI_CREATE_FLOW_VIEW_RESPONSE,
  EVENT_FLOW_VIEW_DID_ASK_LOCALIZATION,
  FLOW_VIEW_DID_ANSWER_LOCALIZATION_RESPONSE_SUCCESS,
  GET_FLOW_RESPONSE,
} from '../shared/bridge-samples';
import {
  createNativeModuleMock,
  emitNativeEvent,
  extractNativeRequest,
  getTestEmitter,
  resetNativeModuleMock,
  resetTestEmitter,
  type MockNativeModule,
} from '../shared/native-module-mock.utils';

import { cleanupAdapty } from './setup.utils';

type AnswerRequest = components['requests']['FlowViewDidAnswerLocalization.Request'];
type CreateFlowViewRequest = components['requests']['AdaptyUICreateFlowView.Request'];
type AskEvent = components['events']['FlowViewEvent.DidAskLocalization'];
type Listener = (data: { data: string }) => void;

const ASK = 'flow_view_did_ask_localization';
const WARNING = (reason: string) =>
  `Custom localization resolver gave no localization (${reason}); the fallback resolver is used. It must synchronously return a localization id or undefined.`;

/** Lets un-awaited promise chains settle. */
const flush = () => new Promise((resolve) => setTimeout(resolve, 10));

describe('Adapty - Flow Localization Event (Bridge Integration)', () => {
  let adapty: Adapty;
  let nativeMock: MockNativeModule;
  let warn: jest.SpyInstance;
  let askHandles: { remove: jest.Mock }[];

  /** Subscribes through the test emitter and records the ask handles. */
  const subscribe = (eventName: string, listener: Listener) => {
    const handle = getTestEmitter().addListener(eventName, listener);
    if (eventName !== ASK) {
      return Promise.resolve(handle);
    }
    const spy = { remove: jest.fn(handle.remove) };
    askHandles.push(spy);
    return Promise.resolve(spy);
  };

  const askSubscriptions = () => nativeMock.addListener.mock.calls.filter(([eventName]) => eventName === ASK);

  const emitAsk = (eventData: Partial<AskEvent> = {}) =>
    emitNativeEvent({ eventName: ASK, eventData: { ...EVENT_FLOW_VIEW_DID_ASK_LOCALIZATION, ...eventData } });

  const callsOf = (method: string) =>
    nativeMock.handleMethodCall.mock.calls
      .map(([{ methodName }], callIndex) => ({ methodName, callIndex }))
      .filter(({ methodName }) => methodName === method)
      .map(({ callIndex }) => callIndex);

  const answers = () =>
    callsOf('flow_view_did_answer_localization').map((callIndex) =>
      extractNativeRequest<AnswerRequest>({ nativeModule: nativeMock, callIndex }),
    );

  const resolverWarns = () => warn.mock.calls.filter(([funcName]) => funcName === ASK);

  const expectWarnedOnce = (reason: string) => {
    expect(resolverWarns()).toHaveLength(1);
    const [, message, params] = resolverWarns()[0]!;
    expect(message()).toBe(WARNING(reason));
    expect(params()).toMatchObject({ reason, eventId: 'evt-1' });
  };

  const getFlow = async (): Promise<AdaptyFlow> => {
    const flow = await adapty.getFlow({ placementId: 'test_placement' });
    nativeMock.handleMethodCall.mockClear();
    return flow;
  };

  beforeEach(async () => {
    askHandles = [];
    nativeMock = createNativeModuleMock({
      activate: ACTIVATE_RESPONSE_SUCCESS,
      is_activated: { success: true },
      get_flow: GET_FLOW_RESPONSE,
      adapty_ui_create_flow_view: ADAPTY_UI_CREATE_FLOW_VIEW_RESPONSE,
      flow_view_did_answer_localization: FLOW_VIEW_DID_ANSWER_LOCALIZATION_RESPONSE_SUCCESS,
    });
    nativeMock.addListener.mockImplementation(subscribe);

    adapty = new Adapty();
    await adapty.activate({ apiKey: 'test_api_key', params: { logLevel: 'error' } });
    nativeMock.handleMethodCall.mockClear();
    warn = jest.spyOn(Log, 'warn').mockImplementation(() => undefined);
  });

  afterEach(async () => {
    warn.mockRestore();
    await cleanupAdapty(adapty);
    resetNativeModuleMock(nativeMock);
  });

  it('subscribes on activate', () => {
    expect(askSubscriptions()).toHaveLength(1);
  });

  it("answers with the resolver's localization", async () => {
    const flow = await getFlow();
    const respond = nativeMock.handleMethodCall.getMockImplementation()!;
    const customResolver = jest.fn(() => 'pt-BR');
    // Native asks before it answers the create request
    nativeMock.handleMethodCall.mockImplementation(async (options) => {
      if (options.methodName === 'adapty_ui_create_flow_view') {
        const request = JSON.parse(options.args) as CreateFlowViewRequest;
        emitAsk({ resolver_id: request.localization_strategy.custom_id!, locales: ['en', 'pt-BR'] });
        await flush();
      }
      return respond(options);
    });

    await createFlowView(flow, { preferredLocales: ['pt-BR'], localizationStrategy: { customResolver } });

    expect(customResolver).toHaveBeenCalledWith(['pt-BR'], { locales: ['en', 'pt-BR'], defaultLocale: 'en' });
    expect(answers()).toStrictEqual([
      { method: 'flow_view_did_answer_localization', event_id: 'evt-1', result: 'pt-BR' },
    ]);
  });

  it('answers without result for undefined', async () => {
    const flow = await getFlow();
    const respond = nativeMock.handleMethodCall.getMockImplementation()!;
    nativeMock.handleMethodCall.mockImplementation(async (options) => {
      if (options.methodName === 'adapty_ui_create_flow_view') {
        const request = JSON.parse(options.args) as CreateFlowViewRequest;
        emitAsk({ resolver_id: request.localization_strategy.custom_id! });
        await flush();
      }
      return respond(options);
    });

    await createFlowView(flow, { preferredLocales: [], localizationStrategy: { customResolver: () => undefined } });

    expect(answers()).toStrictEqual([{ method: 'flow_view_did_answer_localization', event_id: 'evt-1' }]);
    expect(resolverWarns()).toHaveLength(0);
  });

  describe('answers without result and warns once', () => {
    const answerWith = async (customResolver: () => unknown) => {
      const flow = await getFlow();
      const respond = nativeMock.handleMethodCall.getMockImplementation()!;
      nativeMock.handleMethodCall.mockImplementation(async (options) => {
        if (options.methodName === 'adapty_ui_create_flow_view') {
          const request = JSON.parse(options.args) as CreateFlowViewRequest;
          emitAsk({ resolver_id: request.localization_strategy.custom_id! });
          await flush();
        }
        return respond(options);
      });

      await createFlowView(flow, {
        preferredLocales: [],
        localizationStrategy: { customResolver: customResolver as () => string },
      });

      expect(answers()).toStrictEqual([{ method: 'flow_view_did_answer_localization', event_id: 'evt-1' }]);
    };

    it('when the resolver throws', async () => {
      await answerWith(() => {
        throw new Error('boom');
      });

      expectWarnedOnce('threw');
    });

    it('when the resolver returns a rejected Promise', async () => {
      await answerWith(() => {
        const rejected = Promise.reject(new Error('boom'));
        rejected.catch(() => undefined);
        return rejected;
      });

      expectWarnedOnce('promise');
    });

    it('when the resolver returns a non-string', async () => {
      await answerWith(() => 42);

      expectWarnedOnce('invalid_answer');
    });
  });

  it('answers without result for an unknown resolver id, without a warning', async () => {
    // As after a failed createFlowView unregistered its resolver
    emitAsk({ resolver_id: 'unregistered' });
    await flush();

    expect(answers()).toStrictEqual([{ method: 'flow_view_did_answer_localization', event_id: 'evt-1' }]);
    expect(resolverWarns()).toHaveLength(0);
  });

  it.each([
    ['invalid JSON', 'not json'],
    ['a missing event_id', JSON.stringify({ ...EVENT_FLOW_VIEW_DID_ASK_LOCALIZATION, event_id: undefined })],
  ])('drops an unparsable ask without answering: %s', async (_name, data) => {
    getTestEmitter().emit(ASK, { data });
    await flush();

    expect(nativeMock.handleMethodCall).not.toHaveBeenCalled();
  });

  it('swallows a rejected answer', async () => {
    const unhandled = jest.fn();
    process.on('unhandledRejection', unhandled);
    try {
      nativeMock.handleMethodCall.mockRejectedValueOnce(new Error('bridge down'));

      emitAsk();
      await flush();
      await flush();

      expect(callsOf('flow_view_did_answer_localization')).toHaveLength(1);
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', unhandled);
    }
  });

  it.each([
    ['in-flight activation', {}],
    ['__ignoreActivationOnFastRefresh', { __ignoreActivationOnFastRefresh: true }],
    ['deferred activation', { __debugDeferActivation: true }],
  ])('subscribes once across racing activate calls: %s', async (_path, params) => {
    resetTestEmitter();
    nativeMock.addListener.mockClear();

    let releaseSubscribe!: () => void;
    const subscribeAcknowledged = new Promise<void>((resolve) => {
      releaseSubscribe = resolve;
    });
    nativeMock.addListener.mockImplementation(async (eventName, listener) => {
      const handle = await subscribe(eventName, listener);
      if (eventName === ASK) {
        await subscribeAcknowledged;
      }
      return handle;
    });

    const racingAdapty = new Adapty();
    const options = { apiKey: 'test_api_key', params: { logLevel: 'error' as const, ...params } };
    const first = racingAdapty.activate(options);
    await flush();
    const second = racingAdapty.activate(options);
    await flush();

    releaseSubscribe();
    if (!('__debugDeferActivation' in params)) {
      await Promise.all([first, second]);
    }
    await flush();

    expect(askSubscriptions()).toHaveLength(1);

    nativeMock.handleMethodCall.mockClear();
    emitAsk();
    await flush();

    expect(answers()).toHaveLength(1);
    await cleanupAdapty(racingAdapty);
  });

  it('retries the subscription after a failure', async () => {
    resetTestEmitter();
    nativeMock.addListener.mockClear();
    nativeMock.addListener.mockImplementation((eventName, listener) =>
      eventName === ASK && askSubscriptions().length === 1
        ? Promise.reject(new Error('subscribe failed'))
        : subscribe(eventName, listener),
    );

    const retryingAdapty = new Adapty();
    await expect(retryingAdapty.activate({ apiKey: 'test_api_key', params: { logLevel: 'error' } })).resolves.toBe(
      undefined,
    );
    expect(warn.mock.calls.filter(([funcName]) => funcName === 'activate')).toHaveLength(1);

    await retryingAdapty.activate({ apiKey: 'test_api_key', params: { logLevel: 'error' } });
    expect(askSubscriptions()).toHaveLength(2);

    nativeMock.handleMethodCall.mockClear();
    emitAsk();
    await flush();

    expect(answers()).toHaveLength(1);
    await cleanupAdapty(retryingAdapty);
  });

  it('keeps answering after removeAllListeners', async () => {
    await adapty.removeAllListeners();

    emitAsk();
    await flush();

    expect(answers()).toHaveLength(1);
    expect(askHandles).toHaveLength(1);
    expect(askHandles[0]!.remove).not.toHaveBeenCalled();
  });

  it('routes concurrent views by resolver_id', async () => {
    const flow = await getFlow();
    const respond = nativeMock.handleMethodCall.getMockImplementation()!;
    const resolverIds: string[] = [];
    let releaseCreates!: () => void;
    const bothRegistered = new Promise<void>((resolve) => {
      releaseCreates = resolve;
    });
    nativeMock.handleMethodCall.mockImplementation(async (options) => {
      if (options.methodName === 'adapty_ui_create_flow_view') {
        const request = JSON.parse(options.args) as CreateFlowViewRequest;
        resolverIds.push(request.localization_strategy.custom_id!);
        if (resolverIds.length === 2) {
          // Both resolvers are registered; ask in reverse order
          emitAsk({ event_id: 'evt-es', resolver_id: resolverIds[1]! });
          emitAsk({ event_id: 'evt-en', resolver_id: resolverIds[0]! });
          await flush();
          releaseCreates();
        }
        await bothRegistered;
      }
      return respond(options);
    });

    await Promise.all([
      createFlowView(flow, { preferredLocales: [], localizationStrategy: { customResolver: () => 'en' } }),
      createFlowView(flow, { preferredLocales: [], localizationStrategy: { customResolver: () => 'es' } }),
    ]);

    expect(answers()).toStrictEqual([
      { method: 'flow_view_did_answer_localization', event_id: 'evt-es', result: 'es' },
      { method: 'flow_view_did_answer_localization', event_id: 'evt-en', result: 'en' },
    ]);
  });
});
