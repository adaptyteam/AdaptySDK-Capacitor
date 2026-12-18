import { adapty } from '../adapty-instance';
import type { AdaptyFlow } from '../types';

import { FlowViewController } from './flow-view-controller';
import type { CreateFlowViewParamsInput } from './types';

/**
 * Creates a flow view controller. Use it to further configure a view or present it.
 *
 * @remarks
 * Flow views need iOS 16+.
 *
 * @see {@link https://adapty.io/docs/capacitor-present-paywalls | [DOC] Creating a flow view}
 *
 * @param {AdaptyFlow} flow - flow to present (from `adapty.getFlow(...)`).
 * @param {CreateFlowViewParamsInput} params - view params; `preferredLocales`
 * is required (`[]` uses the flow's default localization).
 * @returns {Promise<FlowViewController>}
 * @throws {AdaptyError} `encodingFailed` before the view is created for invalid
 * `preferredLocales`, `localizationStrategy` or a `startPayload` that is not an
 * object, such as `null` or an array (untyped JS input). `startPayload` must be
 * a JSON-serializable plain object without cycles; this is not checked. Also
 * thrown if the flow has no view configured or view creation fails.
 */
export async function createFlowView(flow: AdaptyFlow, params: CreateFlowViewParamsInput): Promise<FlowViewController> {
  return FlowViewController.create(flow, params, adapty);
}
