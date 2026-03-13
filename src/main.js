import './style.css'
import {
  ACTIONS,
  createInitialState,
  reducer,
} from './state.js'
import {
  DEVICE_PRESETS,
  EXPORT_PRESETS,
  BACKGROUND_THEMES,
  getDefaultDeviceForPlatform,
  getDefaultExportForPlatform,
  getDevicePresetById,
  getExportPresetById,
} from './presets.js'
import { createScreenshotElement } from './renderCard.js'
import { exportAllScreenshots } from './exporter.js'

const POSITION_PRESETS = [
  { id: 'center', label: 'Center', x: 0, y: 4 },
  { id: 'top', label: 'Top', x: 0, y: -20 },
  { id: 'bottom', label: 'Bottom', x: 0, y: 24 },
  { id: 'left', label: 'Left Focus', x: -14, y: 8 },
  { id: 'right', label: 'Right Focus', x: 14, y: 8 },
  { id: 'custom', label: 'Custom', x: null, y: null },
]

const app = document.querySelector('#app')

app.innerHTML = `
  <div class="editor-app">
    <header class="global-header" id="global-header"></header>
    <div class="editor-grid">
      <aside class="panel-column left-sidebar" id="left-sidebar"></aside>
      <main class="workspace">
        <div class="workspace-toolbar" id="workspace-toolbar"></div>
        <div class="canvas-shell">
          <div class="canvas-ux" id="canvas-ux"></div>
          <div class="cards-canvas" id="cards-canvas"></div>
          <div class="canvas-dock" id="canvas-dock"></div>
        </div>
      </main>
      <aside class="panel-column right-sidebar" id="right-sidebar"></aside>
    </div>
  </div>

  <input id="screenshot-image-input" type="file" accept="image/*" hidden />
  <input id="overlay-image-input" type="file" accept="image/*" hidden />
  <div class="editor-context-menu" id="editor-context-menu" hidden></div>
`

const refs = {
  globalHeader: document.querySelector('#global-header'),
  leftSidebar: document.querySelector('#left-sidebar'),
  workspaceToolbar: document.querySelector('#workspace-toolbar'),
  canvasUx: document.querySelector('#canvas-ux'),
  cardsCanvas: document.querySelector('#cards-canvas'),
  canvasDock: document.querySelector('#canvas-dock'),
  rightSidebar: document.querySelector('#right-sidebar'),
  screenshotInput: document.querySelector('#screenshot-image-input'),
  overlayInput: document.querySelector('#overlay-image-input'),
  contextMenu: document.querySelector('#editor-context-menu'),
}

let state = createInitialState()

const contextMenuState = {
  open: false,
  x: 0,
  y: 0,
  screenshotId: null,
  targetField: null,
  targetHandle: null,
  targetKind: null,
}

function dispatch(action) {
  state = reducer(state, action)
  render()
}

function getActiveScreenshot(snapshot = state) {
  return snapshot.screenshots.find(
    (screenshot) => screenshot.id === snapshot.activeScreenshotId,
  )
}

function toNumber(value, fallback = 0) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

function parseControlValue(target) {
  const valueType = target.dataset.valueType
  if (valueType === 'number') {
    return toNumber(target.value)
  }
  if (valueType === 'boolean') {
    return Boolean(target.checked)
  }
  return target.value
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function optionList(options, selectedId) {
  return options
    .map(
      (option) =>
        `<option value="${option.id}" ${
          selectedId === option.id ? 'selected' : ''
        }>${escapeHtml(option.label)}</option>`,
    )
    .join('')
}

function getPositionPresetId(screenshot) {
  if (screenshot.transform.positionPreset && screenshot.transform.positionPreset !== 'custom') {
    return screenshot.transform.positionPreset
  }

  const match = POSITION_PRESETS.find(
    (preset) =>
      preset.x !== null &&
      Math.abs(preset.x - screenshot.transform.x) < 0.5 &&
      Math.abs(preset.y - screenshot.transform.y) < 0.5,
  )

  return match?.id ?? 'custom'
}

function setActiveCardPath(path, value) {
  const active = getActiveScreenshot()
  if (!active) {
    return
  }

  dispatch({
    type: ACTIONS.UPDATE_CARD,
    id: active.id,
    path,
    value,
  })
}

function setActiveCardPatch(patch) {
  const active = getActiveScreenshot()
  if (!active) {
    return
  }

  dispatch({
    type: ACTIONS.UPDATE_CARD,
    id: active.id,
    patch,
  })
}

function getScreenshotById(id, snapshot = state) {
  return snapshot.screenshots.find((screenshot) => screenshot.id === id)
}

function closeContextMenu() {
  if (!contextMenuState.open) {
    return
  }

  contextMenuState.open = false
  contextMenuState.screenshotId = null
  contextMenuState.targetField = null
  contextMenuState.targetHandle = null
  contextMenuState.targetKind = null

  refs.contextMenu.hidden = true
  refs.contextMenu.innerHTML = ''
}

function resolveContextTarget(sourceElement) {
  if (!(sourceElement instanceof Element)) {
    return 'card'
  }

  if (
    sourceElement.closest('[data-edit-field="title"]') ||
    sourceElement.closest('[data-drag-handle="title-text"]')
  ) {
    return 'title'
  }

  if (
    sourceElement.closest('[data-edit-field="description"]') ||
    sourceElement.closest('[data-drag-handle="description-text"]')
  ) {
    return 'description'
  }

  if (sourceElement.closest('.shot-card__overlay')) {
    return 'overlay'
  }

  if (sourceElement.closest('.shot-card__screen-image, .shot-card__screen-empty')) {
    return 'image'
  }

  if (
    sourceElement.closest('[data-drag-handle="device"]') ||
    sourceElement.closest('.shot-card__device')
  ) {
    return 'device'
  }

  return 'card'
}

function getContextMenuItems(screenshot) {
  const targetKind = contextMenuState.targetKind ?? 'card'
  const items = [
    {
      action: 'ctx-duplicate',
      label: 'Öğeyi kopyala',
      shortcut: 'Ctrl/Cmd + D',
    },
  ]

  if (state.screenshots.length > 1) {
    items.push({
      action: 'ctx-focus',
      label: 'Odağa al (öne getir)',
      shortcut: 'F',
    })
  }

  if (targetKind === 'device') {
    items.push({
      action: 'ctx-reset-position',
      label: 'Telefon konumunu sıfırla',
    })
    if (state.viewMode === '3d') {
      items.push({
        action: 'ctx-reset-tilt',
        label: '3D açıyı sıfırla',
      })
    }
  }

  const isTitleTarget = targetKind === 'title'
  const isDescriptionTarget = targetKind === 'description'

  if (isTitleTarget) {
    items.push({
      action: 'ctx-edit-title',
      label: 'Title düzenle',
      shortcut: 'Dbl Click',
    })
    items.push({
      action: 'ctx-toggle-title',
      label:
        screenshot.text.showTitle === false
          ? 'Title göster'
          : 'Title gizle',
    })
    items.push({
      action: 'ctx-delete-title',
      label: 'Title öğesini sil',
      danger: true,
    })
  }

  if (isDescriptionTarget) {
    items.push({
      action: 'ctx-edit-description',
      label: 'Description düzenle',
      shortcut: 'Dbl Click',
    })
    items.push({
      action: 'ctx-toggle-description',
      label:
        screenshot.text.showDescription === false
          ? 'Description göster'
          : 'Description gizle',
    })
    items.push({
      action: 'ctx-delete-description',
      label: 'Description öğesini sil',
      danger: true,
    })
  }

  if (targetKind === 'overlay') {
    items.push({
      action: 'ctx-clear-overlay',
      label: screenshot.overlaySrc ? 'Overlay sil' : 'Overlay yok',
      danger: true,
      disabled: !screenshot.overlaySrc,
    })
  }

  if (targetKind === 'image' || targetKind === 'device') {
    items.push({
      action: 'ctx-clear-image',
      label: screenshot.imageSrc ? 'Görseli sil' : 'Görsel yok',
      danger: true,
      disabled: !screenshot.imageSrc,
    })
  }

  if (!isTitleTarget && !isDescriptionTarget) {
    items.push({
      action: 'ctx-toggle-title',
      label:
        screenshot.text.showTitle === false ? 'Title göster' : 'Title gizle',
    })
    items.push({
      action: 'ctx-toggle-description',
      label:
        screenshot.text.showDescription === false
          ? 'Description göster'
          : 'Description gizle',
    })
  }

  items.push({ separator: true })
  items.push(
    state.screenshots.length > 1
      ? {
          action: 'ctx-delete-screenshot',
          label: 'Ekran görüntüsünü sil',
          shortcut: 'Del',
          danger: true,
        }
      : {
          action: 'ctx-delete-screenshot',
          label: 'Son ekran görüntüsü silinemez',
          disabled: true,
        },
  )

  return items
}

function renderContextMenu() {
  if (!contextMenuState.open) {
    return
  }

  const screenshot = getScreenshotById(contextMenuState.screenshotId)
  if (!screenshot) {
    closeContextMenu()
    return
  }

  const items = getContextMenuItems(screenshot)
  refs.contextMenu.innerHTML = items
    .map((item) => {
      if (item.separator) {
        return '<div class="editor-context-menu__separator"></div>'
      }

      const dangerClass = item.danger ? ' editor-context-menu__item--danger' : ''
      const disabledClass = item.disabled ? ' editor-context-menu__item--disabled' : ''
      const disabledAttr = item.disabled ? 'disabled' : ''
      const shortcut = item.shortcut
        ? `<span class="editor-context-menu__shortcut">${escapeHtml(item.shortcut)}</span>`
        : ''

      return `
        <button type="button" class="editor-context-menu__item${dangerClass}${disabledClass}" data-menu-action="${item.action}" ${disabledAttr}>
          <span>${escapeHtml(item.label)}</span>
          ${shortcut}
        </button>
      `
    })
    .join('')

  refs.contextMenu.hidden = false

  const rect = refs.contextMenu.getBoundingClientRect()
  const viewportPadding = 8
  let left = contextMenuState.x
  let top = contextMenuState.y

  if (left + rect.width > window.innerWidth - viewportPadding) {
    left = window.innerWidth - rect.width - viewportPadding
  }
  if (top + rect.height > window.innerHeight - viewportPadding) {
    top = window.innerHeight - rect.height - viewportPadding
  }

  refs.contextMenu.style.left = `${Math.max(viewportPadding, left)}px`
  refs.contextMenu.style.top = `${Math.max(viewportPadding, top)}px`
}

function openContextMenu({
  x,
  y,
  screenshotId,
  targetField = null,
  targetHandle = null,
  targetKind = null,
}) {
  contextMenuState.open = true
  contextMenuState.x = x
  contextMenuState.y = y
  contextMenuState.screenshotId = screenshotId
  contextMenuState.targetField = targetField
  contextMenuState.targetHandle = targetHandle
  contextMenuState.targetKind = targetKind
  renderContextMenu()
}

function runContextMenuAction(action, screenshotId) {
  const screenshot = getScreenshotById(screenshotId)
  if (!screenshot) {
    return
  }

  if (screenshotId !== state.activeScreenshotId) {
    dispatch({
      type: ACTIONS.SELECT_SCREENSHOT,
      id: screenshotId,
    })
  }

  if (action === 'ctx-duplicate') {
    duplicateScreenshotById(screenshotId)
    return
  }

  if (action === 'ctx-focus') {
    if (state.screenshots.length > 1 && !state.focusMode) {
      dispatch({
        type: ACTIONS.UPDATE_GLOBAL,
        key: 'focusMode',
        value: true,
      })
    }
    requestAnimationFrame(() => focusActiveCard('smooth'))
    return
  }

  if (action === 'ctx-reset-position') {
    dispatch({
      type: ACTIONS.UPDATE_CARD,
      id: screenshotId,
      path: 'transform',
      value: {
        ...screenshot.transform,
        x: 0,
        y: 4,
        positionPreset: 'center',
      },
    })
    return
  }

  if (action === 'ctx-reset-tilt') {
    dispatch({
      type: ACTIONS.UPDATE_CARD,
      id: screenshotId,
      path: 'transform',
      value: {
        ...screenshot.transform,
        tiltX: 15,
        tiltY: -21,
      },
    })
    return
  }

  if (action === 'ctx-edit-title') {
    requestAnimationFrame(() => focusEditableField('title'))
    return
  }

  if (action === 'ctx-edit-description') {
    requestAnimationFrame(() => focusEditableField('description'))
    return
  }

  if (action === 'ctx-toggle-title') {
    dispatch({
      type: ACTIONS.UPDATE_CARD,
      id: screenshotId,
      path: 'text.showTitle',
      value: screenshot.text.showTitle === false,
    })
    return
  }

  if (action === 'ctx-toggle-description') {
    dispatch({
      type: ACTIONS.UPDATE_CARD,
      id: screenshotId,
      path: 'text.showDescription',
      value: screenshot.text.showDescription === false,
    })
    return
  }

  if (action === 'ctx-delete-title') {
    dispatch({
      type: ACTIONS.UPDATE_CARD,
      id: screenshotId,
      path: 'text.showTitle',
      value: false,
    })
    return
  }

  if (action === 'ctx-delete-description') {
    dispatch({
      type: ACTIONS.UPDATE_CARD,
      id: screenshotId,
      path: 'text.showDescription',
      value: false,
    })
    return
  }

  if (action === 'ctx-clear-image') {
    dispatch({
      type: ACTIONS.UPDATE_CARD,
      id: screenshotId,
      path: 'imageSrc',
      value: null,
    })
    return
  }

  if (action === 'ctx-clear-overlay') {
    dispatch({
      type: ACTIONS.UPDATE_CARD,
      id: screenshotId,
      path: 'overlaySrc',
      value: null,
    })
    dispatch({
      type: ACTIONS.UPDATE_CARD,
      id: screenshotId,
      path: 'extras.overlayEnabled',
      value: false,
    })
    return
  }

  if (action === 'ctx-delete-screenshot') {
    if (state.screenshots.length <= 1) {
      return
    }
    dispatch({
      type: ACTIONS.REMOVE_SCREENSHOT,
      id: screenshotId,
    })
  }
}

function renderGlobalHeader() {
  const status = state.exporting
    ? `${state.exportProgress.current}/${state.exportProgress.total} ${escapeHtml(
        state.exportProgress.message,
      )}`
    : state.exportProgress.message
      ? escapeHtml(state.exportProgress.message)
      : `${state.screenshots.length} screenshot`

  refs.globalHeader.innerHTML = `
    <div class="brand-wrap">
      <span class="dot"></span>
      <div>
        <p class="brand-title">Free App Store Screenshot Generator</p>
        <p class="brand-sub">Desktop editor for iOS + Android screenshots</p>
      </div>
    </div>

    <div class="header-actions">
      <span class="status-pill">${status}</span>
      <button class="btn btn-ghost" data-action="reset-editor" ${
        state.exporting ? 'disabled' : ''
      }>
        Reset
      </button>
      <button class="btn btn-primary" data-action="export-all" ${
        state.exporting ? 'disabled' : ''
      }>
        Export All (${state.screenshots.length})
      </button>
    </div>
  `
}

function renderLeftSidebar() {
  const deviceOptions =
    state.storeTarget === 'both'
      ? DEVICE_PRESETS
      : DEVICE_PRESETS.filter((preset) => preset.platform === state.storeTarget)

  const exportOptions =
    state.storeTarget === 'both'
      ? EXPORT_PRESETS
      : EXPORT_PRESETS.filter((preset) => preset.platform === state.storeTarget)

  refs.leftSidebar.innerHTML = `
    <section class="panel-card">
      <h2>Device</h2>
      <label class="field">
        <span>Store Target</span>
        <select data-global-key="storeTarget">
          <option value="both" ${state.storeTarget === 'both' ? 'selected' : ''}>iOS + Android</option>
          <option value="ios" ${state.storeTarget === 'ios' ? 'selected' : ''}>iOS</option>
          <option value="android" ${state.storeTarget === 'android' ? 'selected' : ''}>Android</option>
        </select>
      </label>

      <label class="field">
        <span>Preview Device</span>
        <select data-global-key="devicePreset">
          ${optionList(deviceOptions, state.devicePreset)}
        </select>
      </label>
    </section>

    <section class="panel-card">
      <h2>Export Size</h2>
      <label class="field">
        <span>Default Preset</span>
        <select data-global-key="exportPreset">
          ${optionList(exportOptions, state.exportPreset)}
        </select>
      </label>

      <button class="btn btn-primary btn-block" data-action="export-all" ${
        state.exporting ? 'disabled' : ''
      }>
        Export All (${state.screenshots.length})
      </button>
    </section>

    <button class="btn btn-ghost btn-block" data-action="reset-editor" ${
      state.exporting ? 'disabled' : ''
    }>
      Clear All Data
    </button>

    <section class="panel-card panel-card--promo">
      <p class="kicker">AI APP DESIGN TOOL</p>
      <h3>Turn ideas into app visuals</h3>
      <ol>
        <li>Create screenshots</li>
        <li>Customize look</li>
        <li>Export ZIP bundle</li>
      </ol>
    </section>
  `
}

function renderWorkspaceToolbar() {
  const active = getActiveScreenshot()
  refs.workspaceToolbar.innerHTML = `
    <div class="toolbar-start">
      <button class="btn" data-action="add-screenshot" ${
        state.exporting ? 'disabled' : ''
      }>
        + Add Screenshot
      </button>
      <div class="segmented">
        <button class="segmented-btn ${
          state.viewMode === 'flat' ? 'is-active' : ''
        }" data-action="set-view-mode" data-value="flat">
          Flat
        </button>
        <button class="segmented-btn ${
          state.viewMode === '3d' ? 'is-active' : ''
        }" data-action="set-view-mode" data-value="3d">
          3D
        </button>
      </div>
    </div>

    <div class="toolbar-end">
      <button class="btn" data-action="duplicate-active" ${
        state.exporting || !active ? 'disabled' : ''
      }>
        Duplicate
      </button>
      <button class="btn" data-action="trigger-image-upload" ${
        state.exporting ? 'disabled' : ''
      }>
        Change Image
      </button>
      <span class="count-label">${state.screenshots.length} screenshots • Del: remove • Ctrl/Cmd+E: export</span>
    </div>
  `
}

function renderCanvasUx() {
  const active = getActiveScreenshot()
  const activeIndex = state.screenshots.findIndex(
    (screenshot) => screenshot.id === state.activeScreenshotId,
  )
  const zoomPercent = Math.round(state.canvasZoom * 100)

  refs.canvasUx.innerHTML = `
    <div class="canvas-ux__meta">
      <span class="canvas-pill">Active ${Math.max(activeIndex + 1, 0)}/${state.screenshots.length}</span>
      <span class="canvas-hint">Tip: double-click text to edit, drag phone/text to reposition</span>
    </div>

    <div class="canvas-ux__controls">
      <button class="btn btn-small" data-action="canvas-zoom-step" data-step="-0.05">-</button>
      <label class="canvas-zoom">
        <span>Zoom ${zoomPercent}%</span>
        <input
          type="range"
          min="0.7"
          max="1.25"
          step="0.01"
          value="${state.canvasZoom}"
          data-global-key="canvasZoom"
          data-value-type="number"
        />
      </label>
      <button class="btn btn-small" data-action="canvas-zoom-step" data-step="0.05">+</button>
      <button class="btn btn-small" data-action="canvas-zoom-reset">Fit</button>
      <div class="canvas-inline-tools">
        <button
          class="btn btn-small ${active?.text.align === 'left' ? 'btn-inline-active' : ''}"
          data-action="set-text-align"
          data-value="left"
          ${active ? '' : 'disabled'}
        >
          Left
        </button>
        <button
          class="btn btn-small ${active?.text.align === 'center' ? 'btn-inline-active' : ''}"
          data-action="set-text-align"
          data-value="center"
          ${active ? '' : 'disabled'}
        >
          Center
        </button>
        <button
          class="btn btn-small ${active?.text.align === 'right' ? 'btn-inline-active' : ''}"
          data-action="set-text-align"
          data-value="right"
          ${active ? '' : 'disabled'}
        >
          Right
        </button>
        <button class="btn btn-small" data-action="focus-title" ${active?.text.showTitle !== false ? '' : 'disabled'}>
          Edit Title
        </button>
        <button class="btn btn-small" data-action="focus-description" ${active?.text.showDescription !== false ? '' : 'disabled'}>
          Edit Text
        </button>
      </div>
      <label class="canvas-guide-toggle">
        <input
          type="checkbox"
          ${state.showCanvasGuides ? 'checked' : ''}
          data-global-key="showCanvasGuides"
          data-value-type="boolean"
        />
        Guides
      </label>
      <button class="btn btn-small" data-action="focus-active" ${
        state.screenshots.length > 0 ? '' : 'disabled'
      }>
        Focus Active
      </button>
    </div>
  `
}

function renderCanvasDock() {
  const active = getActiveScreenshot()
  const focusEnabled = state.focusMode && state.screenshots.length > 1

  refs.canvasDock.innerHTML = `
    <button class="btn btn-small ${state.interactionMode === 'move' ? 'btn-inline-active' : ''}" data-action="set-interaction-mode" data-value="move" ${
      active ? '' : 'disabled'
    }>
      Move
    </button>
    <button class="btn btn-small ${state.interactionMode === 'orbit' ? 'btn-inline-active' : ''}" data-action="set-interaction-mode" data-value="orbit" ${
      active && state.viewMode === '3d' ? '' : 'disabled'
    }>
      3D Orbit
    </button>
    <button class="btn btn-small ${active?.extras.badgeEnabled ? 'btn-inline-active' : ''}" data-action="toggle-badge" ${
      active ? '' : 'disabled'
    }>
      + Badge
    </button>
    <button class="btn btn-small ${active?.extras.blobEnabled ? 'btn-inline-active' : ''}" data-action="toggle-blob" ${
      active ? '' : 'disabled'
    }>
      + Glow
    </button>
    <button class="btn btn-small ${focusEnabled ? 'btn-inline-active' : ''}" data-action="toggle-focus-mode" ${
      state.screenshots.length > 1 ? '' : 'disabled'
    }>
      Focus
    </button>
  `
}

function resolveCardDevicePreset(screenshot) {
  const globalDevice = getDevicePresetById(state.devicePreset)
  if (globalDevice && globalDevice.platform === screenshot.platform) {
    return globalDevice
  }

  return getDefaultDeviceForPlatform(screenshot.platform)
}

function resolveCardExportPreset(screenshot) {
  const byCard = getExportPresetById(screenshot.exportPresetId)
  if (byCard) {
    return byCard
  }

  const byGlobal = getExportPresetById(state.exportPreset)
  if (byGlobal && byGlobal.platform === screenshot.platform) {
    return byGlobal
  }

  return getDefaultExportForPlatform(screenshot.platform)
}

function renderCardsCanvas() {
  refs.cardsCanvas.querySelectorAll('.shot-card__phone3d').forEach((node) => {
    if (typeof node.dispose3d === 'function') {
      node.dispose3d()
    }
  })

  refs.cardsCanvas.innerHTML = ''
  refs.cardsCanvas.classList.toggle('has-guides', state.showCanvasGuides)
  refs.cardsCanvas.classList.toggle(
    'is-focus-mode',
    state.focusMode && state.screenshots.length > 1,
  )

  state.screenshots.forEach((screenshot, index) => {
    const wrapper = document.createElement('article')
    wrapper.className = 'preview-card'
    wrapper.id = `preview-${screenshot.id}`
    if (screenshot.id === state.activeScreenshotId) {
      wrapper.classList.add('is-active')
    }

    wrapper.dataset.action = 'select-screenshot'
    wrapper.dataset.id = screenshot.id

    const header = document.createElement('div')
    header.className = 'preview-card__header'

    const title = document.createElement('button')
    title.type = 'button'
    title.className = 'preview-card__title-btn'
    title.dataset.action = 'select-screenshot'
    title.dataset.id = screenshot.id
    title.textContent = screenshot.title?.trim() || `Screenshot ${index + 1}`

    const meta = document.createElement('span')
    meta.className = 'platform-pill'
    meta.textContent = screenshot.platform.toUpperCase()

    const removeButton = document.createElement('button')
    removeButton.type = 'button'
    removeButton.className = 'icon-btn'
    removeButton.dataset.action = 'remove-screenshot'
    removeButton.dataset.id = screenshot.id
    removeButton.ariaLabel = 'Remove screenshot'
    removeButton.textContent = '×'
    removeButton.disabled = state.screenshots.length <= 1

    const duplicateButton = document.createElement('button')
    duplicateButton.type = 'button'
    duplicateButton.className = 'icon-btn'
    duplicateButton.dataset.action = 'duplicate-screenshot'
    duplicateButton.dataset.id = screenshot.id
    duplicateButton.ariaLabel = 'Duplicate screenshot'
    duplicateButton.textContent = '+'

    header.append(title, meta, duplicateButton, removeButton)

    const card = createScreenshotElement({
      screenshot,
      devicePreset: resolveCardDevicePreset(screenshot),
      exportPreset: resolveCardExportPreset(screenshot),
      viewMode: state.viewMode,
      mode: 'preview',
      previewScale: state.canvasZoom,
      useReal3D: state.viewMode === '3d',
    })

    wrapper.append(header, card)
    refs.cardsCanvas.appendChild(wrapper)
  })
}

function renderGroup(title, content) {
  return `
    <details class="control-group" open>
      <summary>${title}</summary>
      <div class="control-group__body">${content}</div>
    </details>
  `
}

function renderRightSidebar() {
  const active = getActiveScreenshot()
  if (!active) {
    refs.rightSidebar.innerHTML = '<section class="panel-card"><p>No screenshot selected.</p></section>'
    return
  }

  const positionPresetId = getPositionPresetId(active)
  const exportOptions = EXPORT_PRESETS.filter(
    (preset) => preset.platform === active.platform,
  )

  refs.rightSidebar.innerHTML = `
    ${renderGroup(
      'Position Presets',
      `
      <label class="field">
        <span>Preset</span>
        <select data-action="set-position-preset">
          ${POSITION_PRESETS.map(
            (preset) =>
              `<option value="${preset.id}" ${
                preset.id === positionPresetId ? 'selected' : ''
              }>${preset.label}</option>`,
          ).join('')}
        </select>
      </label>
      `,
    )}

    ${renderGroup(
      'Spin the Device',
      `
      <label class="field field--range">
        <div>
          <span>Rotate</span>
          <strong>${active.transform.rotate.toFixed(1)}°</strong>
        </div>
        <input type="range" min="-35" max="35" step="0.1" value="${active.transform.rotate}" data-card-path="transform.rotate" data-value-type="number" />
      </label>
      `,
    )}

    ${renderGroup(
      'Size & Position',
      `
      <label class="field field--range">
        <div>
          <span>Scale</span>
          <strong>${active.transform.scale.toFixed(2)}x</strong>
        </div>
        <input type="range" min="0.55" max="1.4" step="0.01" value="${active.transform.scale}" data-card-path="transform.scale" data-value-type="number" />
      </label>

      <label class="field field--range">
        <div>
          <span>Offset X</span>
          <strong>${active.transform.x.toFixed(1)}%</strong>
        </div>
        <input type="range" min="-40" max="40" step="0.1" value="${active.transform.x}" data-card-path="transform.x" data-value-type="number" />
      </label>

      <label class="field field--range">
        <div>
          <span>Offset Y</span>
          <strong>${active.transform.y.toFixed(1)}%</strong>
        </div>
        <input type="range" min="-40" max="40" step="0.1" value="${active.transform.y}" data-card-path="transform.y" data-value-type="number" />
      </label>
      `,
    )}

    ${renderGroup(
      'Shadow & Extras',
      `
      <label class="field field--range">
        <div>
          <span>Shadow Opacity</span>
          <strong>${active.extras.shadowOpacity.toFixed(2)}</strong>
        </div>
        <input type="range" min="0" max="1" step="0.01" value="${active.extras.shadowOpacity}" data-card-path="extras.shadowOpacity" data-value-type="number" />
      </label>

      <label class="field field--range">
        <div>
          <span>Shadow Blur</span>
          <strong>${active.extras.shadowBlur.toFixed(0)}</strong>
        </div>
        <input type="range" min="20" max="280" step="1" value="${active.extras.shadowBlur}" data-card-path="extras.shadowBlur" data-value-type="number" />
      </label>

      <label class="field field--switch">
        <span>Device Glare</span>
        <input type="checkbox" ${active.extras.deviceGlare ? 'checked' : ''} data-card-path="extras.deviceGlare" data-value-type="boolean" />
      </label>

      <label class="field field--switch">
        <span>Show Notch</span>
        <input type="checkbox" ${active.extras.showNotch ? 'checked' : ''} data-card-path="extras.showNotch" data-value-type="boolean" />
      </label>
      `,
    )}

    ${renderGroup(
      'Text Size',
      `
      <label class="field field--range">
        <div>
          <span>Title Size</span>
          <strong>${active.text.titleSize.toFixed(0)}px</strong>
        </div>
        <input type="range" min="120" max="320" step="1" value="${active.text.titleSize}" data-card-path="text.titleSize" data-value-type="number" />
      </label>

      <label class="field field--range">
        <div>
          <span>Description Size</span>
          <strong>${active.text.descriptionSize.toFixed(0)}px</strong>
        </div>
        <input type="range" min="50" max="160" step="1" value="${active.text.descriptionSize}" data-card-path="text.descriptionSize" data-value-type="number" />
      </label>
      `,
    )}

    ${renderGroup(
      'Text Box Width',
      `
      <label class="field field--range">
        <div>
          <span>Width</span>
          <strong>${active.text.boxWidth.toFixed(0)}%</strong>
        </div>
        <input type="range" min="40" max="95" step="1" value="${active.text.boxWidth}" data-card-path="text.boxWidth" data-value-type="number" />
      </label>
      `,
    )}

    ${renderGroup(
      'Content',
      `
      <label class="field">
        <span>Title</span>
        <input
          type="text"
          value="${escapeHtml(active.title)}"
          data-card-path="title"
          data-value-type="string"
          ${active.text.showTitle === false ? 'disabled' : ''}
        />
      </label>

      <label class="field">
        <span>Description</span>
        <textarea
          rows="3"
          data-card-path="description"
          data-value-type="string"
          ${active.text.showDescription === false ? 'disabled' : ''}
        >${escapeHtml(active.description)}</textarea>
      </label>

      <label class="field field--switch">
        <span>Show Title</span>
        <input type="checkbox" ${active.text.showTitle !== false ? 'checked' : ''} data-card-path="text.showTitle" data-value-type="boolean" />
      </label>

      <label class="field field--switch">
        <span>Show Description</span>
        <input type="checkbox" ${active.text.showDescription !== false ? 'checked' : ''} data-card-path="text.showDescription" data-value-type="boolean" />
      </label>

      <label class="field">
        <span>Platform</span>
        <select data-action="set-card-platform">
          <option value="ios" ${active.platform === 'ios' ? 'selected' : ''}>iOS</option>
          <option value="android" ${active.platform === 'android' ? 'selected' : ''}>Android</option>
        </select>
      </label>

      <label class="field">
        <span>Export Preset</span>
        <select data-action="set-card-export-preset">
          ${optionList(exportOptions, active.exportPresetId)}
        </select>
      </label>

      <div class="field-inline-actions">
        <button class="btn" data-action="trigger-image-upload">Replace Image</button>
        <button class="btn btn-ghost" data-action="clear-image">Clear</button>
      </div>
      `,
    )}

    ${renderGroup(
      'Appearance',
      `
      <label class="field">
        <span>Background</span>
        <select data-card-path="appearance.theme" data-value-type="string">
          ${optionList(BACKGROUND_THEMES, active.appearance.theme)}
        </select>
      </label>

      <label class="field field--color">
        <span>Text Color</span>
        <input type="color" value="${active.appearance.textColor}" data-card-path="appearance.textColor" data-value-type="string" />
      </label>

      <label class="field field--range">
        <div>
          <span>Card Glow</span>
          <strong>${active.appearance.cardGlow.toFixed(2)}</strong>
        </div>
        <input type="range" min="0" max="1" step="0.01" value="${active.appearance.cardGlow}" data-card-path="appearance.cardGlow" data-value-type="number" />
      </label>
      `,
    )}

    ${renderGroup(
      'Overlay Images',
      `
      <label class="field field--switch">
        <span>Enable Overlay</span>
        <input type="checkbox" ${active.extras.overlayEnabled ? 'checked' : ''} data-card-path="extras.overlayEnabled" data-value-type="boolean" />
      </label>

      <label class="field field--range">
        <div>
          <span>Opacity</span>
          <strong>${active.extras.overlayOpacity.toFixed(2)}</strong>
        </div>
        <input type="range" min="0" max="1" step="0.01" value="${active.extras.overlayOpacity}" data-card-path="extras.overlayOpacity" data-value-type="number" />
      </label>

      <div class="field-inline-actions">
        <button class="btn" data-action="trigger-overlay-upload">Upload Overlay</button>
        <button class="btn btn-ghost" data-action="clear-overlay">Clear</button>
      </div>
      `,
    )}
  `
}

function render() {
  renderGlobalHeader()
  renderLeftSidebar()
  renderWorkspaceToolbar()
  renderCanvasUx()
  renderCardsCanvas()
  renderCanvasDock()
  renderRightSidebar()
  renderContextMenu()
}

function handleSetPositionPreset(value) {
  const active = getActiveScreenshot()
  if (!active) {
    return
  }

  const preset = POSITION_PRESETS.find((item) => item.id === value)
  if (!preset) {
    return
  }

  dispatch({
    type: ACTIONS.UPDATE_CARD,
    id: active.id,
    path: 'transform.positionPreset',
    value,
  })

  if (preset.x !== null && preset.y !== null) {
    dispatch({
      type: ACTIONS.UPDATE_CARD,
      id: active.id,
      path: 'transform.x',
      value: preset.x,
    })

    dispatch({
      type: ACTIONS.UPDATE_CARD,
      id: active.id,
      path: 'transform.y',
      value: preset.y,
    })
  }
}

function handlePlatformChange(platform) {
  const active = getActiveScreenshot()
  if (!active) {
    return
  }

  const nextExportPreset = getDefaultExportForPlatform(platform)
  setActiveCardPatch({
    platform,
    exportPresetId: nextExportPreset.id,
  })
}

function focusActiveCard(behavior = 'smooth') {
  const active = getActiveScreenshot()
  if (!active) {
    return
  }

  const card = refs.cardsCanvas.querySelector(`#preview-${active.id}`)
  card?.scrollIntoView({
    behavior,
    block: 'nearest',
    inline: 'center',
  })
}

function moveCaretToEnd(element) {
  const selection = window.getSelection()
  if (!selection) {
    return
  }

  const range = document.createRange()
  range.selectNodeContents(element)
  range.collapse(false)
  selection.removeAllRanges()
  selection.addRange(range)
}

function focusEditableField(field) {
  const active = getActiveScreenshot()
  if (!active) {
    return
  }

  const element = refs.cardsCanvas.querySelector(
    `#preview-${active.id} [data-edit-field="${field}"]`,
  )

  if (!(element instanceof HTMLElement)) {
    return
  }

  element.focus()
  moveCaretToEnd(element)
}

function duplicateScreenshotById(id) {
  if (!id) {
    return
  }

  dispatch({
    type: ACTIONS.DUPLICATE_SCREENSHOT,
    id,
  })

  requestAnimationFrame(() => focusActiveCard('smooth'))
}

function setCanvasZoom(nextZoom) {
  dispatch({
    type: ACTIONS.UPDATE_GLOBAL,
    key: 'canvasZoom',
    value: clamp(nextZoom, 0.7, 1.25),
  })
}

async function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()

    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Failed to read file.'))

    reader.readAsDataURL(file)
  })
}

async function handleExportAll() {
  if (state.exporting || state.screenshots.length === 0) {
    return
  }

  const snapshot = structuredClone(state)

  dispatch({
    type: ACTIONS.START_EXPORT,
    total: snapshot.screenshots.length,
  })

  try {
    await exportAllScreenshots({
      snapshot,
      onProgress(progress) {
        dispatch({
          type: ACTIONS.SET_EXPORT_PROGRESS,
          current: progress.current,
          total: progress.total,
          message: progress.message,
        })
      },
    })

    dispatch({
      type: ACTIONS.FINISH_EXPORT,
      message: `Exported ${snapshot.screenshots.length} screenshot(s).`,
    })
  } catch (error) {
    console.error(error)
    dispatch({
      type: ACTIONS.FINISH_EXPORT,
      message: 'Export failed. Check console for details.',
    })
    window.alert('Export failed. Please try again with fewer screenshots.')
  }
}

app.addEventListener('click', async (event) => {
  const sourceElement =
    event.target instanceof Element ? event.target : event.target.parentElement
  if (!sourceElement) {
    return
  }

  if (sourceElement.closest('#editor-context-menu')) {
    return
  }

  if (contextMenuState.open) {
    closeContextMenu()
  }

  if (sourceElement.closest('[data-edit-field]')) {
    return
  }

  if (sourceElement.closest('[data-drag-handle]')) {
    return
  }

  const target = sourceElement.closest('[data-action]')
  if (!target) {
    return
  }

  const action = target.dataset.action

  if (action === 'add-screenshot') {
    dispatch({
      type: ACTIONS.ADD_SCREENSHOT,
      exportPresetId: state.exportPreset,
    })
    requestAnimationFrame(() => focusActiveCard('smooth'))
    return
  }

  if (action === 'duplicate-active') {
    duplicateScreenshotById(state.activeScreenshotId)
    return
  }

  if (action === 'duplicate-screenshot') {
    duplicateScreenshotById(target.dataset.id)
    return
  }

  if (action === 'canvas-zoom-step') {
    setCanvasZoom(state.canvasZoom + toNumber(target.dataset.step, 0))
    return
  }

  if (action === 'canvas-zoom-reset') {
    setCanvasZoom(1)
    return
  }

  if (action === 'focus-active') {
    focusActiveCard('smooth')
    return
  }

  if (action === 'toggle-focus-mode') {
    dispatch({
      type: ACTIONS.UPDATE_GLOBAL,
      key: 'focusMode',
      value: !state.focusMode,
    })
    requestAnimationFrame(() => focusActiveCard('smooth'))
    return
  }

  if (action === 'set-interaction-mode') {
    dispatch({
      type: ACTIONS.UPDATE_GLOBAL,
      key: 'interactionMode',
      value: target.dataset.value,
    })
    return
  }

  if (action === 'toggle-badge') {
    const active = getActiveScreenshot()
    if (!active) {
      return
    }
    setActiveCardPath('extras.badgeEnabled', !active.extras.badgeEnabled)
    return
  }

  if (action === 'toggle-blob') {
    const active = getActiveScreenshot()
    if (!active) {
      return
    }
    setActiveCardPath('extras.blobEnabled', !active.extras.blobEnabled)
    return
  }

  if (action === 'set-text-align') {
    setActiveCardPath('text.align', target.dataset.value)
    return
  }

  if (action === 'focus-title') {
    focusEditableField('title')
    return
  }

  if (action === 'focus-description') {
    focusEditableField('description')
    return
  }

  if (action === 'set-view-mode') {
    dispatch({
      type: ACTIONS.UPDATE_GLOBAL,
      key: 'viewMode',
      value: target.dataset.value,
    })
    if (target.dataset.value !== '3d' && state.interactionMode === 'orbit') {
      dispatch({
        type: ACTIONS.UPDATE_GLOBAL,
        key: 'interactionMode',
        value: 'move',
      })
    }
    return
  }

  if (action === 'select-screenshot') {
    dispatch({
      type: ACTIONS.SELECT_SCREENSHOT,
      id: target.dataset.id,
    })
    requestAnimationFrame(() => focusActiveCard('smooth'))
    return
  }

  if (action === 'remove-screenshot') {
    if (state.screenshots.length <= 1) {
      return
    }
    dispatch({
      type: ACTIONS.REMOVE_SCREENSHOT,
      id: target.dataset.id,
    })
    return
  }

  if (action === 'reset-editor') {
    dispatch({ type: ACTIONS.RESET_EDITOR })
    return
  }

  if (action === 'export-all') {
    await handleExportAll()
    return
  }

  if (action === 'trigger-image-upload') {
    refs.screenshotInput.click()
    return
  }

  if (action === 'trigger-overlay-upload') {
    refs.overlayInput.click()
    return
  }

  if (action === 'clear-image') {
    setActiveCardPath('imageSrc', null)
    return
  }

  if (action === 'clear-overlay') {
    setActiveCardPatch({ overlaySrc: null })
    setActiveCardPath('extras.overlayEnabled', false)
    return
  }
})

function handleControlInput(target) {
  if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement)) {
    return
  }

  if (target.dataset.action === 'set-position-preset') {
    handleSetPositionPreset(target.value)
    return
  }

  if (target.dataset.action === 'set-card-platform') {
    handlePlatformChange(target.value)
    return
  }

  if (target.dataset.action === 'set-card-export-preset') {
    setActiveCardPath('exportPresetId', target.value)
    return
  }

  if (target.dataset.globalKey) {
    dispatch({
      type: ACTIONS.UPDATE_GLOBAL,
      key: target.dataset.globalKey,
      value: parseControlValue(target),
    })
    return
  }

  if (!target.dataset.cardPath) {
    return
  }

  setActiveCardPath(target.dataset.cardPath, parseControlValue(target))

  if (
    target.dataset.cardPath === 'transform.x' ||
    target.dataset.cardPath === 'transform.y'
  ) {
    setActiveCardPath('transform.positionPreset', 'custom')
  }
}

app.addEventListener('change', (event) => {
  handleControlInput(event.target)
})

app.addEventListener('input', (event) => {
  const target = event.target
  if (target.dataset.valueType === 'number') {
    handleControlInput(target)
  }
})

refs.screenshotInput.addEventListener('change', async (event) => {
  const [file] = event.target.files ?? []
  if (!file) {
    return
  }

  try {
    const dataUrl = await readFileAsDataUrl(file)
    setActiveCardPath('imageSrc', dataUrl)
  } catch (error) {
    console.error(error)
    window.alert('Could not read selected image file.')
  } finally {
    refs.screenshotInput.value = ''
  }
})

refs.overlayInput.addEventListener('change', async (event) => {
  const [file] = event.target.files ?? []
  if (!file) {
    return
  }

  try {
    const dataUrl = await readFileAsDataUrl(file)
    setActiveCardPatch({ overlaySrc: dataUrl })
    setActiveCardPath('extras.overlayEnabled', true)
  } catch (error) {
    console.error(error)
    window.alert('Could not read selected overlay file.')
  } finally {
    refs.overlayInput.value = ''
  }
})

refs.contextMenu.addEventListener('click', (event) => {
  const sourceElement =
    event.target instanceof Element ? event.target : event.target.parentElement
  const item = sourceElement?.closest('[data-menu-action]')
  if (!(item instanceof HTMLElement)) {
    return
  }

  event.preventDefault()
  event.stopPropagation()

  const action = item.dataset.menuAction
  const screenshotId = contextMenuState.screenshotId
  closeContextMenu()

  if (!action || !screenshotId) {
    return
  }

  runContextMenuAction(action, screenshotId)
})

refs.contextMenu.addEventListener('contextmenu', (event) => {
  event.preventDefault()
})

refs.cardsCanvas.addEventListener('contextmenu', (event) => {
  const sourceElement =
    event.target instanceof Element ? event.target : event.target.parentElement
  event.preventDefault()

  const wrapper = sourceElement?.closest('.preview-card')
  if (!(wrapper instanceof HTMLElement)) {
    closeContextMenu()
    return
  }

  const screenshotId = wrapper.dataset.id
  if (!screenshotId) {
    return
  }

  if (screenshotId !== state.activeScreenshotId) {
    dispatch({
      type: ACTIONS.SELECT_SCREENSHOT,
      id: screenshotId,
    })
  }

  const editable = sourceElement?.closest('[data-edit-field]')
  const dragHandle = sourceElement?.closest('[data-drag-handle]')
  const targetKind = resolveContextTarget(sourceElement)
  openContextMenu({
    x: event.clientX,
    y: event.clientY,
    screenshotId,
    targetField: editable?.dataset.editField ?? null,
    targetHandle: dragHandle?.dataset.dragHandle ?? null,
    targetKind,
  })
})

function normalizeInlineText(value) {
  return value
    .replaceAll('\u00a0', ' ')
    .replace(/\s+\n/g, '\n')
    .trim()
}

function commitInlineEdit(element) {
  const field = element.dataset.editField
  if (!field) {
    return
  }

  const wrapper = element.closest('.preview-card')
  const screenshotId = wrapper?.dataset.id
  if (!screenshotId) {
    return
  }

  const nextValue = normalizeInlineText(element.textContent ?? '')
  const current = state.screenshots.find((screenshot) => screenshot.id === screenshotId)
  if (!current) {
    return
  }

  if (String(current[field] ?? '') === nextValue) {
    return
  }

  dispatch({
    type: ACTIONS.UPDATE_CARD,
    id: screenshotId,
    path: field,
    value: nextValue,
  })
}

refs.cardsCanvas.addEventListener('dblclick', (event) => {
  const sourceElement =
    event.target instanceof Element ? event.target : event.target.parentElement
  const editable = sourceElement?.closest('[data-edit-field]')
  if (!(editable instanceof HTMLElement)) {
    return
  }

  const field = editable.dataset.editField
  const wrapper = editable.closest('.preview-card')
  const screenshotId = wrapper?.dataset.id
  if (screenshotId && screenshotId !== state.activeScreenshotId) {
    dispatch({
      type: ACTIONS.SELECT_SCREENSHOT,
      id: screenshotId,
    })
    if (field) {
      requestAnimationFrame(() => focusEditableField(field))
    }
    return
  }

  event.preventDefault()
  event.stopPropagation()
  editable.focus()
  moveCaretToEnd(editable)
})

refs.cardsCanvas.addEventListener('focusout', (event) => {
  const sourceElement =
    event.target instanceof Element ? event.target : event.target.parentElement
  const editable = sourceElement?.closest('[data-edit-field]')
  if (!(editable instanceof HTMLElement)) {
    return
  }
  commitInlineEdit(editable)
})

refs.cardsCanvas.addEventListener('keydown', (event) => {
  const sourceElement =
    event.target instanceof Element ? event.target : event.target.parentElement
  const editable = sourceElement?.closest('[data-edit-field]')
  if (!(editable instanceof HTMLElement)) {
    return
  }

  if (event.key === 'Escape') {
    event.preventDefault()
    editable.blur()
    return
  }

  if (
    editable.dataset.editField === 'title' &&
    event.key === 'Enter' &&
    !event.shiftKey
  ) {
    event.preventDefault()
    editable.blur()
  }
})

const DRAG_GUIDE_CLASSES = [
  'shot-card--dragging',
  'align-x-left',
  'align-x-center',
  'align-x-right',
  'align-y-top',
  'align-y-center',
  'align-y-bottom',
]

const dragState = {
  active: false,
  pointerId: null,
  screenshotId: null,
  handleType: null,
  mode: 'move',
  startClientX: 0,
  startClientY: 0,
  cardWidth: 1,
  cardHeight: 1,
  stageElement: null,
  textElement: null,
  deviceElement: null,
  cardElement: null,
  textLayerKey: null,
  startDeviceX: 0,
  startDeviceY: 0,
  lastDeviceX: 0,
  lastDeviceY: 0,
  startTextX: 0,
  startTextY: 0,
  lastTextX: 0,
  lastTextY: 0,
  textMinX: -45,
  textMaxX: 45,
  textMinY: -35,
  textMaxY: 35,
  startTiltX: 15,
  startTiltY: -21,
  lastTiltX: 15,
  lastTiltY: -21,
  rotate: 0,
  scale: 1,
  moved: false,
}

function clearGuideIndicators(cardElement) {
  if (!(cardElement instanceof HTMLElement)) {
    return
  }
  DRAG_GUIDE_CLASSES.forEach((className) => cardElement.classList.remove(className))
}

function updateGuideIndicators(cardElement, x, y) {
  if (!(cardElement instanceof HTMLElement)) {
    return
  }

  clearGuideIndicators(cardElement)
  if (!state.showCanvasGuides) {
    return
  }

  cardElement.classList.add('shot-card--dragging')

  if (Math.abs(x + 24) <= 2.4) {
    cardElement.classList.add('align-x-left')
  } else if (Math.abs(x) <= 2.4) {
    cardElement.classList.add('align-x-center')
  } else if (Math.abs(x - 24) <= 2.4) {
    cardElement.classList.add('align-x-right')
  }

  if (Math.abs(y + 18) <= 2.2) {
    cardElement.classList.add('align-y-top')
  } else if (Math.abs(y) <= 2.2) {
    cardElement.classList.add('align-y-center')
  } else if (Math.abs(y - 18) <= 2.2) {
    cardElement.classList.add('align-y-bottom')
  }
}

function applyStageTransform(element, x, y, rotate, scale) {
  element.style.transform =
    `translate(-50%, -50%) translate(${x}px, ${y}px) rotate(${rotate}deg) scale(${scale})`
}

function applyTextTransform(element, x, y) {
  element.style.transform = `translate(-50%, 0) translate(${x}px, ${y}px)`
}

function applyDeviceTilt(element, tiltX, tiltY) {
  const phone3D = element.querySelector('.shot-card__phone3d')
  if (phone3D && typeof phone3D.setTilt === 'function') {
    phone3D.setTilt(tiltX, tiltY)
    return
  }
  element.style.setProperty('--tilt-x', `${tiltX}deg`)
  element.style.setProperty('--tilt-y', `${tiltY}deg`)
}

function resolveTextDragBounds(textElement, cardWidth, cardHeight) {
  const layerWidth = Math.max(textElement.offsetWidth, 1)
  const layerHeight = Math.max(textElement.offsetHeight, 1)
  const baseTop = toNumber(textElement.style.top.replace('px', ''), 0)
  const edgePadding = Math.max(8, Math.min(cardWidth, cardHeight) * 0.02)

  const minCenterX = edgePadding + layerWidth / 2
  const maxCenterX = cardWidth - edgePadding - layerWidth / 2
  const minOffsetX = minCenterX - cardWidth / 2
  const maxOffsetX = maxCenterX - cardWidth / 2

  const minTop = edgePadding
  const maxTop = cardHeight - edgePadding - layerHeight
  const minOffsetY = minTop - baseTop
  const maxOffsetY = maxTop - baseTop

  return {
    minX: (Math.min(minOffsetX, maxOffsetX) / cardWidth) * 100,
    maxX: (Math.max(minOffsetX, maxOffsetX) / cardWidth) * 100,
    minY: (Math.min(minOffsetY, maxOffsetY) / cardHeight) * 100,
    maxY: (Math.max(minOffsetY, maxOffsetY) / cardHeight) * 100,
  }
}

refs.cardsCanvas.addEventListener('pointerdown', (event) => {
  closeContextMenu()

  const sourceElement =
    event.target instanceof Element ? event.target : event.target.parentElement
  const dragHandle = sourceElement?.closest('[data-drag-handle]')
  if (!(dragHandle instanceof HTMLElement) || event.button !== 0) {
    return
  }

  const handleType = dragHandle.dataset.dragHandle
  if (
    handleType !== 'device' &&
    handleType !== 'title-text' &&
    handleType !== 'description-text'
  ) {
    return
  }

  if (handleType !== 'device' && event.detail > 1) {
    return
  }

  const wrapper = dragHandle.closest('.preview-card')
  const screenshotId = wrapper?.dataset.id
  if (!screenshotId) {
    return
  }

  if (screenshotId !== state.activeScreenshotId) {
    dispatch({
      type: ACTIONS.SELECT_SCREENSHOT,
      id: screenshotId,
    })
    return
  }

  const screenshot = state.screenshots.find((item) => item.id === screenshotId)
  const cardElement = dragHandle.closest('.shot-card')
  if (!screenshot || !(cardElement instanceof HTMLElement)) {
    return
  }

  const deviceElement = cardElement.querySelector('.shot-card__device')
  const stageElement = cardElement.querySelector('.shot-card__device-stage')
  const textElement = handleType === 'device' ? null : dragHandle

  dragState.active = true
  dragState.pointerId = event.pointerId
  dragState.screenshotId = screenshotId
  dragState.handleType = handleType
  dragState.textLayerKey =
    handleType === 'title-text'
      ? 'title'
      : handleType === 'description-text'
        ? 'description'
        : null
  dragState.mode =
    handleType === 'device' &&
    state.viewMode === '3d' &&
    state.interactionMode === 'orbit'
      ? 'orbit'
      : 'move'
  dragState.startClientX = event.clientX
  dragState.startClientY = event.clientY
  dragState.cardWidth = cardElement.clientWidth || 1
  dragState.cardHeight = cardElement.clientHeight || 1
  dragState.stageElement = stageElement
  dragState.textElement = textElement
  dragState.deviceElement = deviceElement
  dragState.cardElement = cardElement
  dragState.startDeviceX = screenshot.transform.x
  dragState.startDeviceY = screenshot.transform.y
  dragState.lastDeviceX = screenshot.transform.x
  dragState.lastDeviceY = screenshot.transform.y
  dragState.startTextX = dragState.textLayerKey
    ? screenshot.text[`${dragState.textLayerKey}X`] ?? 0
    : 0
  dragState.startTextY = dragState.textLayerKey
    ? screenshot.text[`${dragState.textLayerKey}Y`] ?? 0
    : 0
  dragState.lastTextX = dragState.startTextX
  dragState.lastTextY = dragState.startTextY
  const textBounds =
    dragState.textLayerKey && textElement instanceof HTMLElement
      ? resolveTextDragBounds(
          textElement,
          dragState.cardWidth,
          dragState.cardHeight,
        )
      : null
  dragState.textMinX = textBounds?.minX ?? -45
  dragState.textMaxX = textBounds?.maxX ?? 45
  dragState.textMinY = textBounds?.minY ?? -35
  dragState.textMaxY = textBounds?.maxY ?? 35
  dragState.startTiltX = screenshot.transform.tiltX ?? 15
  dragState.startTiltY = screenshot.transform.tiltY ?? -21
  dragState.lastTiltX = screenshot.transform.tiltX ?? 15
  dragState.lastTiltY = screenshot.transform.tiltY ?? -21
  dragState.rotate = screenshot.transform.rotate
  dragState.scale = screenshot.transform.scale
  dragState.moved = false

  dragHandle.classList.add('is-dragging')
  dragHandle.setPointerCapture(event.pointerId)
  event.preventDefault()
})

window.addEventListener('pointermove', (event) => {
  if (!dragState.active) {
    return
  }

  const deltaX = event.clientX - dragState.startClientX
  const deltaY = event.clientY - dragState.startClientY
  if (Math.abs(deltaX) > 1 || Math.abs(deltaY) > 1) {
    dragState.moved = true
  }

  if (dragState.handleType?.endsWith('text') && dragState.textElement instanceof HTMLElement) {
    const nextTextX = clamp(
      dragState.startTextX + (deltaX / dragState.cardWidth) * 100,
      dragState.textMinX,
      dragState.textMaxX,
    )
    const nextTextY = clamp(
      dragState.startTextY + (deltaY / dragState.cardHeight) * 100,
      dragState.textMinY,
      dragState.textMaxY,
    )
    dragState.lastTextX = nextTextX
    dragState.lastTextY = nextTextY
    applyTextTransform(
      dragState.textElement,
      (nextTextX / 100) * dragState.cardWidth,
      (nextTextY / 100) * dragState.cardHeight,
    )
    updateGuideIndicators(dragState.cardElement, nextTextX, nextTextY)
    return
  }

  if (dragState.mode === 'orbit' && dragState.deviceElement instanceof HTMLElement) {
    clearGuideIndicators(dragState.cardElement)
    dragState.cardElement?.classList.add('shot-card--dragging')
    const nextTiltY = clamp(
      dragState.startTiltY + (deltaX / dragState.cardWidth) * 290,
      -170,
      170,
    )
    const nextTiltX = clamp(
      dragState.startTiltX - (deltaY / dragState.cardHeight) * 190,
      -75,
      75,
    )
    dragState.lastTiltX = nextTiltX
    dragState.lastTiltY = nextTiltY
    applyDeviceTilt(dragState.deviceElement, nextTiltX, nextTiltY)
    return
  }

  if (dragState.stageElement instanceof HTMLElement) {
    const nextDeviceX = clamp(
      dragState.startDeviceX + (deltaX / dragState.cardWidth) * 100,
      -45,
      45,
    )
    const nextDeviceY = clamp(
      dragState.startDeviceY + (deltaY / dragState.cardHeight) * 100,
      -45,
      45,
    )
    dragState.lastDeviceX = nextDeviceX
    dragState.lastDeviceY = nextDeviceY
    applyStageTransform(
      dragState.stageElement,
      (nextDeviceX / 100) * dragState.cardWidth,
      (nextDeviceY / 100) * dragState.cardHeight,
      dragState.rotate,
      dragState.scale,
    )
    updateGuideIndicators(dragState.cardElement, nextDeviceX, nextDeviceY)
  }
})

function endDrag() {
  if (!dragState.active) {
    return
  }

  const dragElement =
    dragState.handleType?.endsWith('text') ? dragState.textElement : dragState.stageElement
  if (dragElement instanceof HTMLElement) {
    dragElement.classList.remove('is-dragging')
    if (dragState.pointerId !== null && dragElement.hasPointerCapture(dragState.pointerId)) {
      dragElement.releasePointerCapture(dragState.pointerId)
    }
  }

  clearGuideIndicators(dragState.cardElement)

  const current = state.screenshots.find(
    (screenshot) => screenshot.id === dragState.screenshotId,
  )

  if (current && dragState.moved) {
    if (dragState.handleType?.endsWith('text')) {
      const textLayerKey = dragState.textLayerKey
      if (textLayerKey) {
        dispatch({
          type: ACTIONS.UPDATE_CARD,
          id: dragState.screenshotId,
          path: 'text',
          value: {
            ...current.text,
            [`${textLayerKey}X`]: dragState.lastTextX,
            [`${textLayerKey}Y`]: dragState.lastTextY,
          },
        })
      }
    } else if (dragState.mode === 'orbit') {
      dispatch({
        type: ACTIONS.UPDATE_CARD,
        id: dragState.screenshotId,
        path: 'transform',
        value: {
          ...current.transform,
          tiltX: dragState.lastTiltX,
          tiltY: dragState.lastTiltY,
        },
      })
    } else {
      dispatch({
        type: ACTIONS.UPDATE_CARD,
        id: dragState.screenshotId,
        path: 'transform',
        value: {
          ...current.transform,
          x: dragState.lastDeviceX,
          y: dragState.lastDeviceY,
          positionPreset: 'custom',
        },
      })
    }
  }

  dragState.active = false
  dragState.pointerId = null
  dragState.screenshotId = null
  dragState.handleType = null
  dragState.textLayerKey = null
  dragState.mode = 'move'
  dragState.stageElement = null
  dragState.textElement = null
  dragState.deviceElement = null
  dragState.cardElement = null
  dragState.textMinX = -45
  dragState.textMaxX = 45
  dragState.textMinY = -35
  dragState.textMaxY = 35
  dragState.moved = false
}

window.addEventListener('pointerup', endDrag)
window.addEventListener('pointercancel', endDrag)
window.addEventListener('pointerdown', (event) => {
  if (!contextMenuState.open) {
    return
  }

  const sourceElement =
    event.target instanceof Element ? event.target : event.target.parentElement
  if (sourceElement?.closest('#editor-context-menu')) {
    return
  }

  closeContextMenu()
})
window.addEventListener('resize', () => {
  renderContextMenu()
})

refs.cardsCanvas.addEventListener(
  'wheel',
  (event) => {
    closeContextMenu()

    if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) {
      return
    }
    event.preventDefault()
    refs.cardsCanvas.scrollLeft += event.deltaY
  },
  { passive: false },
)

function isTypingTarget(target) {
  if (!(target instanceof HTMLElement)) {
    return false
  }
  return Boolean(target.closest('input, textarea, select, [contenteditable=\"true\"]'))
}

window.addEventListener('keydown', async (event) => {
  if (event.key === 'Escape' && contextMenuState.open) {
    event.preventDefault()
    closeContextMenu()
    return
  }

  if (isTypingTarget(event.target)) {
    return
  }

  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'e') {
    event.preventDefault()
    await handleExportAll()
    return
  }

  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'd') {
    event.preventDefault()
    duplicateScreenshotById(state.activeScreenshotId)
    return
  }

  if (event.key === 'Delete' || event.key === 'Backspace') {
    if (
      !state.activeScreenshotId ||
      state.exporting ||
      state.screenshots.length <= 1
    ) {
      return
    }
    event.preventDefault()
    dispatch({
      type: ACTIONS.REMOVE_SCREENSHOT,
      id: state.activeScreenshotId,
    })
    return
  }

  if (event.key === '=' || event.key === '+') {
    event.preventDefault()
    setCanvasZoom(state.canvasZoom + 0.05)
    return
  }

  if (event.key === '-' || event.key === '_') {
    event.preventDefault()
    setCanvasZoom(state.canvasZoom - 0.05)
    return
  }

  if (event.key === '0') {
    setCanvasZoom(1)
    return
  }

  if (event.key.toLowerCase() === 'f') {
    focusActiveCard('smooth')
  }
})

render()
