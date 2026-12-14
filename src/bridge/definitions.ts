import type { NativeEventIdType } from '@adapty/core';
import type { PluginListenerHandle } from '@capacitor/core';

/** Every native event id the plugin can subscribe to, from `@adapty/core`. */
export type NativeEventId = NativeEventIdType;

export interface AdaptyCapacitorPlugin {
  /**
   * Handles crossplatform method calls
   */
  handleMethodCall(options: { methodName: string; args: string }): Promise<any>;

  /**
   * Adds event listener
   */
  addListener(eventName: NativeEventId, listenerFunc: (data: { data: string }) => void): Promise<PluginListenerHandle>;
}
