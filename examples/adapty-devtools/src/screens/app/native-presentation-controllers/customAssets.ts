import type { AdaptyCustomAsset } from '@adapty/capacitor';
import { APPLE_ICON_IMAGE_BASE64 } from '../../../assets/base64-data.ts';

// Ported from pure-rn src/components/GroupFlow/customAssets.ts; keep in sync.
// Keys are the builder's custom_id. The SDK has no app-side dark variant: a config
// asset `<id>@dark` carries the same custom_id as its light asset, so a custom
// asset replaces both and the element no longer follows the theme.
const CUSTOM_ASSETS: Record<string, AdaptyCustomAsset> = {
  custom_image_walter_white: { type: 'image', relativeAssetPath: 'Walter_White.png' },
  hero_image: { type: 'image', relativeAssetPath: 'landscape.png' },
  custom_image_landscape: { type: 'image', relativeAssetPath: 'landscape.png' },
  custom_video_mp4: { type: 'video', relativeAssetPath: 'demo_video.mp4' },
  hero_video: { type: 'video', relativeAssetPath: 'demo_video.mp4' },
  apple_icon_image: { type: 'image', base64: APPLE_ICON_IMAGE_BASE64 },
  // Case 37890: the bridge passes only color and linear-gradient (no font, radial or conic).
  // accent_custom / my_gradient are the custom_ids of the gallery fixture SDK-986_color_asset_qa;
  // custom_color_orange / custom_bright_gradient are the ids the case text names.
  accent_custom: { type: 'color', rgba: 0xff800080 },
  custom_color_orange: { type: 'color', rgba: 0xff800080 },
  my_gradient: {
    type: 'linear-gradient',
    values: [
      { p: 0, rgba: 0x00c853ff },
      { p: 1, rgba: 0xff1744ff },
    ],
    points: { x0: 0, y0: 0, x1: 1, y1: 1 },
  },
  custom_bright_gradient: {
    type: 'linear-gradient',
    values: [
      { p: 0, rgba: 0xffffff00 },
      { p: 0.5, rgba: 0x00c85380 },
      { p: 1, rgba: 0xffeb3bff },
    ],
    points: { x0: 0.5, y0: 0, x1: 0.5, y1: 1 },
  },
};

export const CUSTOM_ASSET_IDS = Object.keys(CUSTOM_ASSETS);

// 'none' keeps every asset; an asset id leaves that one out (the view shows the builder content).
export const omitAssetOptions: string[] = ['none', ...CUSTOM_ASSET_IDS];

export function buildCustomAssets(omitId = 'none'): Record<string, AdaptyCustomAsset> {
  return Object.fromEntries(Object.entries(CUSTOM_ASSETS).filter(([id]) => id !== omitId));
}
