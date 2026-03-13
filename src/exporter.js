import html2canvas from 'html2canvas'
import JSZip from 'jszip'
import {
  getDefaultDeviceForPlatform,
  getDefaultExportForPlatform,
  getDevicePresetById,
  getExportPresetById,
} from './presets.js'
import { createScreenshotElement } from './renderCard.js'

function pad(value) {
  return String(value).padStart(2, '0')
}

function formatZipFileName(now = new Date()) {
  const year = now.getFullYear()
  const month = pad(now.getMonth() + 1)
  const day = pad(now.getDate())
  const hour = pad(now.getHours())
  const minute = pad(now.getMinutes())
  return `screenshots-${year}${month}${day}-${hour}${minute}.zip`
}

function triggerDownload(blob, fileName) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  anchor.click()
  URL.revokeObjectURL(url)
}

function waitForImages(root) {
  const images = [...root.querySelectorAll('img')]
  if (images.length === 0) {
    return Promise.resolve()
  }

  return Promise.all(
    images.map((image) => {
      if (image.complete && image.naturalWidth > 0) {
        return Promise.resolve()
      }

      return new Promise((resolve) => {
        image.addEventListener('load', resolve, { once: true })
        image.addEventListener('error', resolve, { once: true })
      })
    }),
  )
}

function canvasToBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Failed to encode PNG blob.'))
        return
      }
      resolve(blob)
    }, 'image/png')
  })
}

function resolveExportPreset(snapshot, screenshot) {
  const byCard = getExportPresetById(screenshot.exportPresetId)
  if (byCard) {
    return byCard
  }

  const byGlobal = getExportPresetById(snapshot.exportPreset)
  if (byGlobal && byGlobal.platform === screenshot.platform) {
    return byGlobal
  }

  return getDefaultExportForPlatform(screenshot.platform)
}

function resolveDevicePreset(snapshot, screenshot) {
  const byGlobal = getDevicePresetById(snapshot.devicePreset)
  if (byGlobal && byGlobal.platform === screenshot.platform) {
    return byGlobal
  }

  return getDefaultDeviceForPlatform(screenshot.platform)
}

export async function exportAllScreenshots({ snapshot, onProgress }) {
  const zip = new JSZip()
  const offscreenRoot = document.createElement('div')
  offscreenRoot.className = 'offscreen-export-root'
  document.body.appendChild(offscreenRoot)

  try {
    for (let index = 0; index < snapshot.screenshots.length; index += 1) {
      const screenshot = snapshot.screenshots[index]
      const exportPreset = resolveExportPreset(snapshot, screenshot)
      const devicePreset = resolveDevicePreset(snapshot, screenshot)

      offscreenRoot.replaceChildren()

      const exportCard = createScreenshotElement({
        screenshot,
        devicePreset,
        exportPreset,
        viewMode: snapshot.viewMode,
        mode: 'export',
      })

      offscreenRoot.appendChild(exportCard)

      await waitForImages(exportCard)

      const canvas = await html2canvas(exportCard, {
        backgroundColor: null,
        width: exportPreset.canvasWidth,
        height: exportPreset.canvasHeight,
        scale: 1,
        useCORS: true,
        allowTaint: true,
        logging: false,
      })

      const blob = await canvasToBlob(canvas)
      const fileName = `${screenshot.platform}-${exportPreset.id}-${index + 1}.png`
      zip.file(fileName, blob)

      onProgress?.({
        current: index + 1,
        total: snapshot.screenshots.length,
        message: `Rendered ${index + 1}/${snapshot.screenshots.length}`,
      })
    }

    const zipBlob = await zip.generateAsync({
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    })

    const zipName = formatZipFileName()
    triggerDownload(zipBlob, zipName)

    return zipName
  } finally {
    offscreenRoot.remove()
  }
}
