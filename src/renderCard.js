import { getThemeById } from './presets.js'
import { createPhone3DMockElement } from './phone3d.js'

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

function textOrFallback(value, fallback) {
  const trimmed = String(value ?? '').trim()
  return trimmed.length > 0 ? trimmed : fallback
}

export function createScreenshotElement({
  screenshot,
  devicePreset,
  exportPreset,
  viewMode = '3d',
  mode = 'preview',
  previewScale = 1,
  useReal3D = false,
}) {
  const theme = getThemeById(screenshot.appearance.theme)
  const isExport = mode === 'export'

  const baseHeight = isExport
    ? exportPreset.canvasHeight
    : Math.round(640 * clamp(previewScale, 0.7, 1.25))
  const baseWidth = isExport
    ? exportPreset.canvasWidth
    : Math.round(baseHeight * (exportPreset.canvasWidth / exportPreset.canvasHeight))

  const scale = baseHeight / exportPreset.canvasHeight
  const safeArea = exportPreset.safeArea

  const titleSize = clamp(screenshot.text.titleSize * scale, 20, 320)
  const descriptionSize = clamp(screenshot.text.descriptionSize * scale, 14, 180)
  const textTop = Math.max(36 * scale, safeArea.top * scale * 0.54)
  const legacyTextX = screenshot.text.x ?? 0
  const legacyTextY = screenshot.text.y ?? 0
  const titleOffsetX = ((screenshot.text.titleX ?? legacyTextX) / 100) * baseWidth
  const titleOffsetY = ((screenshot.text.titleY ?? legacyTextY) / 100) * baseHeight
  const descriptionOffsetX = ((screenshot.text.descriptionX ?? legacyTextX) / 100) * baseWidth
  const descriptionOffsetY = ((screenshot.text.descriptionY ?? (legacyTextY + 10)) / 100) * baseHeight
  const showTitle = screenshot.text.showTitle !== false
  const showDescription = screenshot.text.showDescription !== false

  const maxDeviceHeight = baseHeight * 0.7
  let deviceWidth = baseWidth * (devicePreset.deviceWidthRatio ?? 0.72)
  let deviceHeight = deviceWidth * (devicePreset.screenHeight / devicePreset.screenWidth)

  if (deviceHeight > maxDeviceHeight) {
    const ratio = maxDeviceHeight / deviceHeight
    deviceHeight *= ratio
    deviceWidth *= ratio
  }

  const tx = (screenshot.transform.x / 100) * baseWidth
  const ty = (screenshot.transform.y / 100) * baseHeight

  const frameRadius =
    (devicePreset.cornerRadius / devicePreset.screenWidth) * deviceWidth
  const notchWidth = (devicePreset.notchWidthRatio ?? 0.3) * deviceWidth
  const notchHeight = (devicePreset.notchHeightRatio ?? 0.03) * deviceHeight
  const shouldUseReal3D = !isExport && viewMode === '3d' && useReal3D

  const root = document.createElement('article')
  root.className = `shot-card shot-card--${mode}`
  root.style.width = `${baseWidth}px`
  root.style.height = `${baseHeight}px`

  const surface = document.createElement('div')
  surface.className = 'shot-card__surface'
  surface.style.background = theme.gradient
  surface.style.color = screenshot.appearance.textColor
  surface.style.boxShadow = `inset 0 0 ${Math.max(
    40 * scale,
    screenshot.appearance.cardGlow * 420 * scale,
  )}px rgba(255,255,255,${0.04 + screenshot.appearance.cardGlow * 0.16})`

  const noise = document.createElement('div')
  noise.className = 'shot-card__noise'
  surface.appendChild(noise)

  if (screenshot.extras.blobEnabled) {
    const blob = document.createElement('div')
    blob.className = 'shot-card__blob'
    surface.appendChild(blob)
  }

  const guideLayer = document.createElement('div')
  guideLayer.className = 'shot-card__guides'
  guideLayer.innerHTML = `
    <span class="shot-card__guide shot-card__guide--v-left"></span>
    <span class="shot-card__guide shot-card__guide--v-center"></span>
    <span class="shot-card__guide shot-card__guide--v-right"></span>
    <span class="shot-card__guide shot-card__guide--h-top"></span>
    <span class="shot-card__guide shot-card__guide--h-center"></span>
    <span class="shot-card__guide shot-card__guide--h-bottom"></span>
  `
  surface.appendChild(guideLayer)

  if (showTitle) {
    const titleLayer = document.createElement('div')
    titleLayer.className = 'shot-card__text-layer shot-card__text-layer--title'
    titleLayer.style.width = `${clamp(screenshot.text.boxWidth, 40, 95)}%`
    titleLayer.style.top = `${textTop}px`
    titleLayer.style.textAlign = screenshot.text.align
    titleLayer.style.transform =
      `translate(-50%, 0) translate(${titleOffsetX}px, ${titleOffsetY}px)`

    const title = document.createElement('h3')
    title.className = 'shot-card__title'
    title.textContent = textOrFallback(screenshot.title, 'New Screenshot')
    title.style.fontSize = `${titleSize}px`

    if (!isExport) {
      titleLayer.dataset.dragHandle = 'title-text'
      title.dataset.editField = 'title'
      title.contentEditable = 'true'
      title.classList.add('shot-card__editable')
      title.spellcheck = true
    }

    titleLayer.appendChild(title)
    surface.appendChild(titleLayer)
  }

  if (showDescription) {
    const descriptionBaseTop = textTop + titleSize * 1.08 + 12 * scale

    const descriptionLayer = document.createElement('div')
    descriptionLayer.className = 'shot-card__text-layer shot-card__text-layer--description'
    descriptionLayer.style.width = `${clamp(screenshot.text.boxWidth, 40, 95)}%`
    descriptionLayer.style.top = `${descriptionBaseTop}px`
    descriptionLayer.style.textAlign = screenshot.text.align
    descriptionLayer.style.transform =
      `translate(-50%, 0) translate(${descriptionOffsetX}px, ${descriptionOffsetY}px)`

    const description = document.createElement('p')
    description.className = 'shot-card__description'
    description.textContent = textOrFallback(screenshot.description, 'Add your description here')
    description.style.fontSize = `${descriptionSize}px`

    if (!isExport) {
      descriptionLayer.dataset.dragHandle = 'description-text'
      description.dataset.editField = 'description'
      description.contentEditable = 'true'
      description.classList.add('shot-card__editable')
      description.spellcheck = true
    }

    descriptionLayer.appendChild(description)
    surface.appendChild(descriptionLayer)
  }

  const deviceStage = document.createElement('div')
  deviceStage.className = 'shot-card__device-stage'
  deviceStage.style.transform = `translate(-50%, -50%) translate(${tx}px, ${ty}px) rotate(${screenshot.transform.rotate}deg) scale(${screenshot.transform.scale})`
  if (!isExport) {
    deviceStage.dataset.dragHandle = 'device'
  }

  const device = document.createElement('div')
  device.className = 'shot-card__device'

  device.style.width = `${deviceWidth}px`
  device.style.height = `${deviceHeight}px`
  device.style.borderRadius = `${frameRadius}px`
  device.style.boxShadow = `0 32px ${Math.max(
    20 * scale,
    screenshot.extras.shadowBlur * scale,
  )}px rgba(0,0,0,${clamp(screenshot.extras.shadowOpacity, 0, 1)})`

  const screenInset = Math.max(2, Math.round(deviceWidth * 0.012))
  const screen = document.createElement('div')
  screen.className = 'shot-card__screen'
  screen.style.inset = `${screenInset}px`
  screen.style.borderRadius = `${Math.max(frameRadius - screenInset, 8 * scale)}px`

  if (screenshot.extras.showNotch) {
    const notch = document.createElement('div')
    notch.className = 'shot-card__notch'
    notch.style.width = `${notchWidth}px`
    notch.style.height = `${notchHeight}px`
    screen.appendChild(notch)
  } else if (viewMode === '3d') {
    const cameraDot = document.createElement('span')
    cameraDot.className = 'shot-card__camera-dot'
    screen.appendChild(cameraDot)
  }

  if (screenshot.imageSrc) {
    const image = document.createElement('img')
    image.className = 'shot-card__screen-image'
    image.alt = 'App screenshot'
    image.src = screenshot.imageSrc
    image.draggable = false
    screen.appendChild(image)
  } else {
    const empty = document.createElement('div')
    empty.className = 'shot-card__screen-empty'
    empty.textContent = 'No image'
    screen.appendChild(empty)
  }

  if (screenshot.extras.deviceGlare) {
    const glare = document.createElement('div')
    glare.className = 'shot-card__glare'
    screen.appendChild(glare)
  }

  if (screenshot.extras.overlayEnabled && screenshot.overlaySrc) {
    const overlay = document.createElement('img')
    overlay.className = 'shot-card__overlay'
    overlay.alt = 'Overlay'
    overlay.src = screenshot.overlaySrc
    overlay.style.opacity = clamp(screenshot.extras.overlayOpacity, 0, 1)
    overlay.draggable = false
    screen.appendChild(overlay)
  }

  if (shouldUseReal3D) {
    const phone3D = createPhone3DMockElement({
      width: deviceWidth,
      height: deviceHeight,
      tiltX: screenshot.transform.tiltX ?? 15,
      tiltY: screenshot.transform.tiltY ?? -21,
      imageSrc: screenshot.imageSrc,
      overlaySrc: screenshot.overlaySrc,
      overlayEnabled: screenshot.extras.overlayEnabled,
      overlayOpacity: screenshot.extras.overlayOpacity,
      showNotch: screenshot.extras.showNotch,
      deviceGlare: screenshot.extras.deviceGlare,
    })
    if (phone3D) {
      device.classList.add('shot-card__device--real3d')
      device.appendChild(phone3D)
    }
  }

  if (!device.querySelector('.shot-card__phone3d') && viewMode === '3d') {
    device.classList.add('shot-card__device--3d')
    const tiltX = clamp(screenshot.transform.tiltX ?? 15, -75, 75)
    const tiltY = clamp(screenshot.transform.tiltY ?? -21, -170, 170)
    device.style.setProperty('--tilt-x', `${tiltX}deg`)
    device.style.setProperty('--tilt-y', `${tiltY}deg`)

    const shell = document.createElement('div')
    shell.className = 'shot-card__device-shell'

    const depth = Math.max(10 * scale, deviceWidth * 0.042)
    device.style.setProperty('--device-depth', `${depth}px`)

    const frontFace = document.createElement('div')
    frontFace.className = 'shot-card__device-face shot-card__device-face--front'
    frontFace.appendChild(screen)

    const backFace = document.createElement('div')
    backFace.className = 'shot-card__device-face shot-card__device-face--back'
    backFace.innerHTML = `
      <span class="shot-card__back-logo"></span>
      <span class="shot-card__camera-bump">
        <span class="shot-card__camera-lens shot-card__camera-lens--a"></span>
        <span class="shot-card__camera-lens shot-card__camera-lens--b"></span>
        <span class="shot-card__camera-lens shot-card__camera-lens--c"></span>
        <span class="shot-card__camera-flash"></span>
      </span>
    `

    const sideLeft = document.createElement('span')
    sideLeft.className = 'shot-card__device-side shot-card__device-side--left'

    const sideRight = document.createElement('span')
    sideRight.className = 'shot-card__device-side shot-card__device-side--right'

    const sideTop = document.createElement('span')
    sideTop.className = 'shot-card__device-side shot-card__device-side--top'

    const sideBottom = document.createElement('span')
    sideBottom.className = 'shot-card__device-side shot-card__device-side--bottom'

    const buttons = document.createElement('span')
    buttons.className = 'shot-card__device-buttons'
    buttons.innerHTML = `
      <span class="shot-card__device-button shot-card__device-button--a"></span>
      <span class="shot-card__device-button shot-card__device-button--b"></span>
      <span class="shot-card__device-button shot-card__device-button--c"></span>
    `

    shell.append(
      frontFace,
      backFace,
      sideLeft,
      sideRight,
      sideTop,
      sideBottom,
      buttons,
    )
    device.appendChild(shell)
  } else if (viewMode !== '3d') {
    device.style.removeProperty('--device-depth')
    device.appendChild(screen)
  }

  if (screenshot.extras.badgeEnabled) {
    const badge = document.createElement('span')
    badge.className = 'shot-card__badge'
    badge.textContent = textOrFallback(screenshot.extras.badgeText, 'NEW')
    surface.appendChild(badge)
  }

  deviceStage.appendChild(device)
  surface.appendChild(deviceStage)
  root.appendChild(surface)

  return root
}
