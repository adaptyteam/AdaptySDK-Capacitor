/**
 * Integration test for flow_view_did_ask_localization.
 *
 * A flow view being created asks the JS custom localization resolver; the SDK
 * answers with flow_view_did_answer_localization, omitting `result` whenever
 * there is no answer so native falls back to its own resolver.
 *
 * Views are created with `FlowViewController.create` on the activated instance,
 * so one instance both answers asks and creates views, as in production.
 */
import { Adapty } from 'adapty';
import { Log } from 'logger';
import type { AdaptyFlow } from 'types';
import type { components } from 'types/api';
import { flowLocalizationRegistry } from 'ui-builder/flow-localization-registry';
import { FlowViewController } from 'ui-builder/flow-view-controller';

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

/** A promise the test settles explicitly. */
const gate = () => {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { promise, release };
};

const isPending = (promise: Promise<unknown>) => Promise.race([promise.then(() => false), flush().then(() => true)]);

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

  const subscribeWarns = () =>
    warn.mock.calls.filter(([funcName]) => funcName === 'ensureFlowLocalizationSubscription');

  const resolverWarns = () => warn.mock.calls.filter(([funcName]) => funcName === ASK);

  const expectWarnedOnce = (reason: string) => {
    expect(resolverWarns()).toHaveLength(1);
    const [, message, params] = resolverWarns()[0]!;
    expect(message()).toBe(WARNING(reason));
    expect(params()).toMatchObject({ reason, eventId: 'evt-1' });
  };

  const createView = (flow: AdaptyFlow, params: Parameters<typeof FlowViewController.create>[1], on = adapty) =>
    FlowViewController.create(flow, params, on);

  /** Native asks the resolver of each create request before answering it. */
  const askOnCreate = (resolverIdToEventData: (resolverId: string) => Partial<AskEvent> = () => ({})) => {
    const respond = nativeMock.handleMethodCall.getMockImplementation()!;
    nativeMock.handleMethodCall.mockImplementation(async (options) => {
      if (options.methodName === 'adapty_ui_create_flow_view') {
        const resolverId = (JSON.parse(options.args) as CreateFlowViewRequest).localization_strategy.custom_id;
        if (resolverId) {
          emitAsk({ resolver_id: resolverId, ...resolverIdToEventData(resolverId) });
          await flush();
        }
      }
      return respond(options);
    });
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

    await createView(flow, { preferredLocales: ['pt-BR'], localizationStrategy: { customResolver } });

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

    await createView(flow, { preferredLocales: [], localizationStrategy: { customResolver: () => undefined } });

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

      await createView(flow, {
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
  ] as const)('subscribes once across racing activate calls: %s', async (path, params) => {
    const flow = await getFlow();
    resetTestEmitter();
    nativeMock.addListener.mockClear();

    const subscribeAck = gate();
    const activateAck = gate();
    nativeMock.addListener.mockImplementation(async (eventName, listener) => {
      const handle = await subscribe(eventName, listener);
      if (eventName === ASK) {
        await subscribeAck.promise;
      }
      return handle;
    });
    const respond = nativeMock.handleMethodCall.getMockImplementation()!;
    nativeMock.handleMethodCall.mockImplementation(async (options) => {
      if (options.methodName === 'activate') {
        await activateAck.promise;
      }
      return respond(options);
    });
    askOnCreate();

    const racingAdapty = new Adapty();
    const options = { apiKey: 'test_api_key', params: { logLevel: 'error' as const, ...params } };
    const first = racingAdapty.activate(options);
    await flush();
    const second = racingAdapty.activate(options);
    await flush();

    // Both calls wait on the one pending subscribe, before any activation branch
    expect(askSubscriptions()).toHaveLength(1);
    expect(callsOf('activate')).toHaveLength(0);

    subscribeAck.release();
    await flush();

    if (path === 'in-flight activation') {
      // The first call activates, the second waits for it
      expect(callsOf('activate')).toHaveLength(1);
      expect(await isPending(second)).toBe(true);
      activateAck.release();
      await Promise.all([first, second]);
      expect(callsOf('is_activated')).toHaveLength(0);
    } else if (path === '__ignoreActivationOnFastRefresh') {
      await Promise.all([first, second]);
      expect(callsOf('is_activated')).toHaveLength(2);
    } else {
      // Held until a blocked call; the later call replaces the held activation
      expect(callsOf('activate')).toHaveLength(0);
      expect(await isPending(first)).toBe(true);
      expect(await isPending(second)).toBe(true);
      activateAck.release();
    }

    const view = createView(
      flow,
      { preferredLocales: ['pt-BR'], localizationStrategy: { customResolver: () => 'pt' } },
      racingAdapty,
    );
    await expect(view).resolves.toBeInstanceOf(FlowViewController);
    if (path === 'deferred activation') {
      await expect(second).resolves.toBeUndefined();
      expect(await isPending(first)).toBe(true);
    }

    expect(callsOf('activate')).toHaveLength(path === '__ignoreActivationOnFastRefresh' ? 0 : 1);
    expect(askSubscriptions()).toHaveLength(1);
    expect(answers()).toStrictEqual([{ method: 'flow_view_did_answer_localization', event_id: 'evt-1', result: 'pt' }]);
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
    expect(subscribeWarns()).toHaveLength(1);

    await retryingAdapty.activate({ apiKey: 'test_api_key', params: { logLevel: 'error' } });
    expect(askSubscriptions()).toHaveLength(2);

    nativeMock.handleMethodCall.mockClear();
    emitAsk();
    await flush();

    expect(answers()).toHaveLength(1);
    await cleanupAdapty(retryingAdapty);
  });

  it('resubscribes before creating a view with a custom resolver', async () => {
    const flow = await getFlow();
    resetTestEmitter();
    nativeMock.addListener.mockClear();
    nativeMock.addListener.mockImplementation((eventName, listener) =>
      eventName === ASK && askSubscriptions().length === 1
        ? Promise.reject(new Error('subscribe failed'))
        : subscribe(eventName, listener),
    );

    const recoveringAdapty = new Adapty();
    await recoveringAdapty.activate({ apiKey: 'test_api_key', params: { logLevel: 'error' } });
    expect(subscribeWarns()).toHaveLength(1);
    nativeMock.handleMethodCall.mockClear();
    askOnCreate();

    const customResolver = jest.fn(() => 'pt');
    await createView(flow, { preferredLocales: ['pt-BR'], localizationStrategy: { customResolver } }, recoveringAdapty);

    expect(askSubscriptions()).toHaveLength(2);
    expect(callsOf('activate')).toHaveLength(0);
    expect(customResolver).toHaveBeenCalledTimes(1);
    expect(answers()).toStrictEqual([{ method: 'flow_view_did_answer_localization', event_id: 'evt-1', result: 'pt' }]);
    await cleanupAdapty(recoveringAdapty);
  });

  describe('when resubscribing fails at create', () => {
    let failingAdapty: Adapty;
    let flow: AdaptyFlow;
    let register: jest.SpyInstance;

    beforeEach(async () => {
      flow = await getFlow();
      resetTestEmitter();
      nativeMock.addListener.mockClear();
      nativeMock.addListener.mockImplementation((eventName, listener) =>
        eventName === ASK ? Promise.reject(new Error('subscribe failed')) : subscribe(eventName, listener),
      );
      failingAdapty = new Adapty();
      await failingAdapty.activate({ apiKey: 'test_api_key', params: { logLevel: 'error' } });
      nativeMock.handleMethodCall.mockClear();
      register = jest.spyOn(flowLocalizationRegistry, 'register');
    });

    afterEach(async () => {
      register.mockRestore();
      await cleanupAdapty(failingAdapty);
    });

    it.each([
      ['legacy', 'legacy'],
      [undefined, 'auto'],
    ] as const)('sends the fallback resolver (%s) without custom_id', async (fallbackResolver, expected) => {
      const customResolver = jest.fn(() => 'pt');

      await expect(
        createView(
          flow,
          {
            preferredLocales: [],
            localizationStrategy: { customResolver, ...(fallbackResolver && { fallbackResolver }) },
          },
          failingAdapty,
        ),
      ).resolves.toBeInstanceOf(FlowViewController);

      const [createCall] = callsOf('adapty_ui_create_flow_view');
      const request = extractNativeRequest<CreateFlowViewRequest>({ nativeModule: nativeMock, callIndex: createCall });
      expect(request.localization_strategy).toStrictEqual({ resolver: expected });
      expect(register).not.toHaveBeenCalled();
      expect(customResolver).not.toHaveBeenCalled();
      // One at activate, one at create
      expect(askSubscriptions()).toHaveLength(2);
      const skipped = warn.mock.calls.filter(([funcName]) => funcName === 'adapty_ui_create_flow_view');
      expect(skipped).toHaveLength(1);
      expect(skipped[0]![1]()).toBe(
        `Custom localization resolver is skipped: the SDK could not subscribe to flow localization asks; the ${expected} resolver is used.`,
      );
    });

    it('still rejects invalid preferredLocales with encodingFailed', async () => {
      await expect(
        createView(
          flow,
          { preferredLocales: [1] as never, localizationStrategy: { customResolver: () => 'pt' } },
          failingAdapty,
        ),
      ).rejects.toMatchObject({ adaptyCode: 2009 });
      expect(callsOf('adapty_ui_create_flow_view')).toHaveLength(0);
    });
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
      createView(flow, { preferredLocales: [], localizationStrategy: { customResolver: () => 'en' } }),
      createView(flow, { preferredLocales: [], localizationStrategy: { customResolver: () => 'es' } }),
    ]);

    expect(answers()).toStrictEqual([
      { method: 'flow_view_did_answer_localization', event_id: 'evt-es', result: 'es' },
      { method: 'flow_view_did_answer_localization', event_id: 'evt-en', result: 'en' },
    ]);
  });
});
