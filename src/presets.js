export const DEVICE_PRESETS = [
  {
    id: 'iphone-15-pro-max',
    label: 'iPhone 15 Pro Max',
    platform: 'ios',
    screenWidth: 430,
    screenHeight: 932,
    cornerRadius: 56,
    notchWidthRatio: 0.36,
    notchHeightRatio: 0.038,
    deviceWidthRatio: 0.72,
  },
  {
    id: 'iphone-15',
    label: 'iPhone 15',
    platform: 'ios',
    screenWidth: 393,
    screenHeight: 852,
    cornerRadius: 54,
    notchWidthRatio: 0.36,
    notchHeightRatio: 0.038,
    deviceWidthRatio: 0.72,
  },
  {
    id: 'pixel-8-pro',
    label: 'Pixel 8 Pro',
    platform: 'android',
    screenWidth: 448,
    screenHeight: 998,
    cornerRadius: 52,
    notchWidthRatio: 0.26,
    notchHeightRatio: 0.02,
    deviceWidthRatio: 0.71,
  },
  {
    id: 'galaxy-s24-ultra',
    label: 'Galaxy S24 Ultra',
    platform: 'android',
    screenWidth: 516,
    screenHeight: 1116,
    cornerRadius: 42,
    notchWidthRatio: 0.2,
    notchHeightRatio: 0.018,
    deviceWidthRatio: 0.7,
  },
]

export const EXPORT_PRESETS = [
  {
    id: 'ios-67',
    label: 'iOS 6.7" (1290 x 2796)',
    platform: 'ios',
    canvasWidth: 1290,
    canvasHeight: 2796,
    safeArea: { top: 224, right: 94, bottom: 182, left: 94 },
  },
  {
    id: 'ios-65',
    label: 'iOS 6.5" (1242 x 2688)',
    platform: 'ios',
    canvasWidth: 1242,
    canvasHeight: 2688,
    safeArea: { top: 206, right: 88, bottom: 170, left: 88 },
  },
  {
    id: 'android-phone',
    label: 'Android Phone (1242 x 2688)',
    platform: 'android',
    canvasWidth: 1242,
    canvasHeight: 2688,
    safeArea: { top: 210, right: 88, bottom: 170, left: 88 },
  },
  {
    id: 'android-tall',
    label: 'Android Tall (1440 x 3120)',
    platform: 'android',
    canvasWidth: 1440,
    canvasHeight: 3120,
    safeArea: { top: 245, right: 100, bottom: 196, left: 100 },
  },
]

export const BACKGROUND_THEMES = [
  {
    id: 'midnight-metal',
    label: 'Midnight Metal',
    gradient:
      'radial-gradient(120% 60% at 80% 0%, rgba(52, 67, 96, 0.52), rgba(14, 16, 21, 0.96)), linear-gradient(180deg, #2b2d33 0%, #15181f 42%, #0d1016 100%)',
  },
  {
    id: 'ocean-neon',
    label: 'Ocean Neon',
    gradient:
      'radial-gradient(130% 90% at 14% 0%, rgba(30, 107, 148, 0.85), rgba(8, 14, 21, 0.95)), linear-gradient(150deg, #132331 0%, #0c1624 48%, #070a12 100%)',
  },
  {
    id: 'slate-glow',
    label: 'Slate Glow',
    gradient:
      'radial-gradient(100% 100% at 24% 10%, rgba(80, 89, 106, 0.7), rgba(18, 20, 28, 0.96)), linear-gradient(180deg, #32343b 0%, #1d212b 45%, #11141d 100%)',
  },
  {
    id: 'ember-night',
    label: 'Ember Night',
    gradient:
      'radial-gradient(120% 100% at 86% 0%, rgba(143, 66, 37, 0.55), rgba(14, 13, 16, 0.95)), linear-gradient(180deg, #2f2a29 0%, #1d1a1f 50%, #101015 100%)',
  },
]

export function getDevicePresetById(id) {
  return DEVICE_PRESETS.find((preset) => preset.id === id)
}

export function getExportPresetById(id) {
  return EXPORT_PRESETS.find((preset) => preset.id === id)
}

export function getThemeById(id) {
  return BACKGROUND_THEMES.find((theme) => theme.id === id) ?? BACKGROUND_THEMES[0]
}

export function getDefaultDeviceForPlatform(platform) {
  return DEVICE_PRESETS.find((preset) => preset.platform === platform) ?? DEVICE_PRESETS[0]
}

export function getDefaultExportForPlatform(platform) {
  return EXPORT_PRESETS.find((preset) => preset.platform === platform) ?? EXPORT_PRESETS[0]
}
