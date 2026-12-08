import { adapty } from '../adapty-instance';
import type { AdaptyFlow } from '../types';

import { FlowViewController } from './flow-view-controller';
import type { CreateFlowViewParamsInput } from './types';

/**
 * Creates a flow view controller. Use it to further configure a view or present it.
 *
 * @remarks
 * Flow views need iOS 16+: below it this rejects with `platformNotSupported` (4001),
 * though the package itself still supports iOS 15.
 *
 * @see {@link https://adapty.io/docs/capacitor-present-paywalls | [DOC] Creating a flow view}
 *
 * @param {AdaptyFlow} flow - flow to present (from `adapty.getFlow(...)`).
 * @param {CreateFlowViewParamsInput} params - view params; `preferredLocales`
 * is required (`[]` uses the flow's default localization).
 * @returns {Promise<FlowViewController>}
 * @throws {AdaptyError} `encodingFailed` for invalid `preferredLocales` or
 * `localizationStrategy` (untyped JS input); if the flow has no view configured
 * or view creation fails.
 */
export async function createFlowView(flow: AdaptyFlow, params: CreateFlowViewParamsInput): Promise<FlowViewController> {
  return FlowViewController.create(flow, params, adapty);
}
