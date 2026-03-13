import {
  getDefaultDeviceForPlatform,
  getDefaultExportForPlatform,
  getDevicePresetById,
  getExportPresetById,
} from './presets.js'

let sequence = 1

function nextId() {
  const id = `shot-${Date.now()}-${sequence}`
  sequence += 1
  return id
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

export const ACTIONS = {
  ADD_SCREENSHOT: 'add_screenshot',
  DUPLICATE_SCREENSHOT: 'duplicate_screenshot',
  SELECT_SCREENSHOT: 'select_screenshot',
  REMOVE_SCREENSHOT: 'remove_screenshot',
  UPDATE_GLOBAL: 'update_global',
  UPDATE_CARD: 'update_card',
  RESET_EDITOR: 'reset_editor',
  START_EXPORT: 'start_export',
  SET_EXPORT_PROGRESS: 'set_export_progress',
  FINISH_EXPORT: 'finish_export',
}

export function createScreenshotCard({ platform = 'ios', exportPresetId, title, description } = {}) {
  const preset = exportPresetId
    ? getExportPresetById(exportPresetId) ?? getDefaultExportForPlatform(platform)
    : getDefaultExportForPlatform(platform)

  return {
    id: nextId(),
    title: title ?? 'Showcase Your App',
    description: description ?? 'Add your description here',
    imageSrc: null,
    overlaySrc: null,
    platform,
    exportPresetId: preset.id,
    transform: {
      x: 0,
      y: 4,
      scale: 1,
      rotate: -5,
      tiltX: 15,
      tiltY: -21,
      positionPreset: 'center',
    },
    text: {
      titleSize: 220,
      descriptionSize: 84,
      boxWidth: 82,
      align: 'center',
      showTitle: true,
      showDescription: true,
      titleX: 0,
      titleY: 0,
      descriptionX: 0,
      descriptionY: 10,
    },
    appearance: {
      theme: 'midnight-metal',
      textColor: '#f4f7fb',
      cardGlow: 0.28,
    },
    extras: {
      shadowOpacity: 0.46,
      shadowBlur: 190,
      deviceGlare: true,
      showNotch: true,
      overlayEnabled: false,
      overlayOpacity: 0.55,
      badgeEnabled: false,
      badgeText: 'NEW',
      blobEnabled: false,
    },
  }
}

export function createInitialState() {
  const firstScreenshot = createScreenshotCard({
    platform: 'ios',
    title: 'Showcase Your App',
    description: 'Highlight your best feature with clean visuals.',
  })

  return {
    storeTarget: 'both',
    devicePreset: getDefaultDeviceForPlatform('ios').id,
    exportPreset: getDefaultExportForPlatform('ios').id,
    viewMode: '3d',
    canvasZoom: 1,
    showCanvasGuides: true,
    focusMode: false,
    interactionMode: 'move',
    screenshots: [firstScreenshot],
    activeScreenshotId: firstScreenshot.id,
    exporting: false,
    exportProgress: {
      current: 0,
      total: 0,
      message: '',
    },
  }
}

function setNestedValue(obj, path, value) {
  const segments = Array.isArray(path) ? path : String(path).split('.')

  if (segments.length === 1) {
    return {
      ...obj,
      [segments[0]]: value,
    }
  }

  const [head, ...rest] = segments

  return {
    ...obj,
    [head]: setNestedValue(obj[head] ?? {}, rest, value),
  }
}

function ensureFallbackScreenshot(state) {
  if (state.screenshots.length > 0) {
    return state
  }

  const fallbackPlatform =
    state.storeTarget === 'android' ? 'android' : 'ios'
  const screenshot = createScreenshotCard({ platform: fallbackPlatform })

  return {
    ...state,
    screenshots: [screenshot],
    activeScreenshotId: screenshot.id,
  }
}

export function reducer(state, action) {
  switch (action.type) {
    case ACTIONS.ADD_SCREENSHOT: {
      const platform =
        action.platform ??
        (state.storeTarget === 'android'
          ? 'android'
          : state.storeTarget === 'ios'
            ? 'ios'
            : state.screenshots.at(-1)?.platform ?? 'ios')

      const screenshot = createScreenshotCard({
        platform,
        exportPresetId: action.exportPresetId,
        title: action.title,
        description: action.description,
      })

      return {
        ...state,
        screenshots: [...state.screenshots, screenshot],
        activeScreenshotId: screenshot.id,
      }
    }

    case ACTIONS.DUPLICATE_SCREENSHOT: {
      const sourceIndex = state.screenshots.findIndex(
        (screenshot) => screenshot.id === action.id,
      )

      if (sourceIndex === -1) {
        return state
      }

      const source = state.screenshots[sourceIndex]
      const clone = structuredClone(source)
      clone.id = nextId()
      clone.title = `${source.title || 'Screenshot'} Copy`

      const screenshots = [...state.screenshots]
      screenshots.splice(sourceIndex + 1, 0, clone)

      return {
        ...state,
        screenshots,
        activeScreenshotId: clone.id,
      }
    }

    case ACTIONS.SELECT_SCREENSHOT:
      return {
        ...state,
        activeScreenshotId: action.id,
      }

    case ACTIONS.REMOVE_SCREENSHOT: {
      if (state.screenshots.length <= 1) {
        return state
      }

      const index = state.screenshots.findIndex(
        (screenshot) => screenshot.id === action.id,
      )

      if (index === -1) {
        return state
      }

      const screenshots = state.screenshots.filter(
        (screenshot) => screenshot.id !== action.id,
      )

      if (screenshots.length === 0) {
        return ensureFallbackScreenshot({
          ...state,
          screenshots,
          activeScreenshotId: null,
        })
      }

      const nextActive =
        state.activeScreenshotId === action.id
          ? screenshots[Math.max(index - 1, 0)].id
          : state.activeScreenshotId

      return {
        ...state,
        screenshots,
        activeScreenshotId: nextActive,
      }
    }

    case ACTIONS.UPDATE_GLOBAL: {
      const nextState = {
        ...state,
        [action.key]: action.value,
      }

      if (action.key === 'canvasZoom') {
        nextState.canvasZoom = clamp(Number(action.value) || 1, 0.7, 1.25)
      }

      if (action.key === 'showCanvasGuides') {
        nextState.showCanvasGuides = Boolean(action.value)
      }

      if (action.key === 'focusMode') {
        nextState.focusMode = Boolean(action.value)
      }

      if (action.key === 'interactionMode') {
        nextState.interactionMode =
          action.value === 'orbit' ? 'orbit' : 'move'
      }

      if (action.key === 'storeTarget' && action.value !== 'both') {
        const currentDevice = getDevicePresetById(nextState.devicePreset)
        const currentExport = getExportPresetById(nextState.exportPreset)

        if (!currentDevice || currentDevice.platform !== action.value) {
          nextState.devicePreset = getDefaultDeviceForPlatform(action.value).id
        }

        if (!currentExport || currentExport.platform !== action.value) {
          nextState.exportPreset = getDefaultExportForPlatform(action.value).id
        }
      }

      return nextState
    }

    case ACTIONS.UPDATE_CARD: {
      const screenshots = state.screenshots.map((screenshot) => {
        if (screenshot.id !== action.id) {
          return screenshot
        }

        let nextScreenshot = screenshot

        if (action.path !== undefined) {
          nextScreenshot = setNestedValue(nextScreenshot, action.path, action.value)
        }

        if (action.patch) {
          nextScreenshot = {
            ...nextScreenshot,
            ...action.patch,
          }
        }

        return nextScreenshot
      })

      return {
        ...state,
        screenshots,
      }
    }

    case ACTIONS.START_EXPORT:
      return {
        ...state,
        exporting: true,
        exportProgress: {
          current: 0,
          total: action.total ?? state.screenshots.length,
          message: 'Preparing export...',
        },
      }

    case ACTIONS.SET_EXPORT_PROGRESS:
      return {
        ...state,
        exportProgress: {
          current: action.current,
          total: action.total,
          message: action.message ?? state.exportProgress.message,
        },
      }

    case ACTIONS.FINISH_EXPORT:
      return {
        ...state,
        exporting: false,
        exportProgress: {
          current: state.exportProgress.total,
          total: state.exportProgress.total,
          message: action.message ?? 'Export complete',
        },
      }

    case ACTIONS.RESET_EDITOR:
      return createInitialState()

    default:
      return state
  }
}
