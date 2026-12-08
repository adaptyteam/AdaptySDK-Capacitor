import { FLOW_ASK_LOCALIZATION_EVENT_ID, parseFlowLocalizationEvent } from '@adapty/core';
import type { FlowDidAskLocalizationEvent } from '@adapty/core';

import type { Adapty } from '../adapty';
import { AdaptyCapacitorPlugin } from '../bridge/plugin';
import { Log, LogContext } from '../logger';
import type { components } from '../types/api';

import { flowLocalizationRegistry } from './flow-localization-registry';

type Req = components['requests'];

/**
 * Answers `flow_view_did_ask_localization` from {@link flowLocalizationRegistry}.
 *
 * @remarks
 * Subscribes directly, not through `AdaptyEmitter`: the subscription must
 * outlive `removeAllListeners()`, since an unanswered ask stalls view creation
 * until timeout.
 * @internal
 */
export class FlowLocalizationResponder {
  private subscribed = false;
  private pendingSubscription: Promise<void> | null = null;

  constructor(private readonly adapty: Adapty) {}

  /** Idempotent under concurrency; a failed attempt is retried by the next call. */
  async subscribe(): Promise<void> {
    if (this.subscribed) return;

    if (!this.pendingSubscription) {
      this.pendingSubscription = AdaptyCapacitorPlugin.addListener(FLOW_ASK_LOCALIZATION_EVENT_ID, ({ data }) =>
        this.answer(data),
      ).then(
        () => {
          this.subscribed = true;
          this.pendingSubscription = null;
        },
        (error: unknown) => {
          this.pendingSubscription = null;
          throw error;
        },
      );
    }

    await this.pendingSubscription;
  }

  private answer(json: string): void {
    const ctx = new LogContext();
    const log = ctx.event({ methodName: FLOW_ASK_LOCALIZATION_EVENT_ID });

    log.start(() => ({ json }));

    let event: FlowDidAskLocalizationEvent | null;
    try {
      event = parseFlowLocalizationEvent(json);
    } catch (error) {
      log.failed(() => ({ error }));
      return;
    }
    if (!event) {
      log.failed(() => ({ reason: 'unexpected_event', json }));
      return;
    }
    const ask = event;

    const resolution = flowLocalizationRegistry.resolve(ask);
    const result = resolution.locale;
    if (
      resolution.locale === undefined &&
      resolution.reason !== 'no_answer' &&
      resolution.reason !== 'unknown_resolver'
    ) {
      const { reason, error } = resolution;
      Log.warn(
        FLOW_ASK_LOCALIZATION_EVENT_ID,
        () =>
          `Custom localization resolver gave no localization (${reason}); the fallback resolver is used. It must synchronously return a localization id or undefined.`,
        () => ({ reason, error, eventId: ask.eventId }),
      );
    }

    const body: Req['FlowViewDidAnswerLocalization.Request'] = {
      method: 'flow_view_did_answer_localization',
      event_id: ask.eventId,
      ...(result !== undefined && { result }),
    };

    this.adapty.handleMethodCall('flow_view_did_answer_localization', JSON.stringify(body), ctx, log).then(
      () => log.success(() => ({ eventId: ask.eventId, result })),
      (error: unknown) => log.failed(() => ({ error, eventId: ask.eventId })),
    );
  }
}
