import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

const textureLoader = new THREE.TextureLoader()

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

function applyTextureDefaults(texture) {
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  texture.wrapS = THREE.ClampToEdgeWrapping
  texture.wrapT = THREE.ClampToEdgeWrapping
  texture.needsUpdate = true
  return texture
}

function makeScreenPlaceholderTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 2048
  const ctx = canvas.getContext('2d')

  if (ctx) {
    const bg = ctx.createLinearGradient(0, 0, 0, canvas.height)
    bg.addColorStop(0, '#1a2333')
    bg.addColorStop(1, '#0a0f19')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    const glow = ctx.createRadialGradient(
      canvas.width * 0.52,
      canvas.height * 0.22,
      canvas.width * 0.08,
      canvas.width * 0.52,
      canvas.height * 0.22,
      canvas.width * 0.55,
    )
    glow.addColorStop(0, 'rgba(116, 190, 255, 0.42)')
    glow.addColorStop(1, 'rgba(12, 18, 28, 0)')
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    ctx.fillStyle = 'rgba(238, 245, 255, 0.52)'
    ctx.font = '600 78px Manrope, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('No image', canvas.width / 2, canvas.height * 0.52)
  }

  return applyTextureDefaults(new THREE.CanvasTexture(canvas))
}

function makeGlareTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 2048
  const ctx = canvas.getContext('2d')

  if (ctx) {
    const streak = ctx.createLinearGradient(0, 0, canvas.width, canvas.height)
    streak.addColorStop(0, 'rgba(255, 255, 255, 0.46)')
    streak.addColorStop(0.24, 'rgba(255, 255, 255, 0.16)')
    streak.addColorStop(0.4, 'rgba(255, 255, 255, 0)')
    ctx.fillStyle = streak
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    const spot = ctx.createRadialGradient(
      canvas.width * 0.84,
      canvas.height * 0.08,
      canvas.width * 0.03,
      canvas.width * 0.84,
      canvas.height * 0.08,
      canvas.width * 0.34,
    )
    spot.addColorStop(0, 'rgba(255, 255, 255, 0.45)')
    spot.addColorStop(1, 'rgba(255, 255, 255, 0)')
    ctx.fillStyle = spot
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }

  return applyTextureDefaults(new THREE.CanvasTexture(canvas))
}

async function loadTextureSafe(src) {
  if (!src) {
    return null
  }

  try {
    const texture = await textureLoader.loadAsync(src)
    return applyTextureDefaults(texture)
  } catch {
    return null
  }
}

function disposeMaterial(material) {
  if (!material) {
    return
  }

  if (Array.isArray(material)) {
    material.forEach((item) => disposeMaterial(item))
    return
  }

  Object.values(material).forEach((value) => {
    if (value?.isTexture) {
      value.dispose()
    }
  })

  material.dispose()
}

function disposeScene(scene) {
  scene.traverse((node) => {
    if (!node.isMesh) {
      return
    }
    node.geometry?.dispose()
    disposeMaterial(node.material)
  })
}

function createLens(position) {
  const lens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.115, 0.115, 0.04, 48),
    new THREE.MeshPhysicalMaterial({
      color: '#09111d',
      roughness: 0.08,
      metalness: 0.2,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      transmission: 0.12,
    }),
  )
  lens.rotation.x = Math.PI / 2
  lens.position.set(position.x, position.y, position.z)
  return lens
}

function buildPhoneMesh({
  screenTexture,
  overlayTexture,
  overlayOpacity,
  showNotch,
  deviceGlare,
}) {
  const phone = new THREE.Group()

  const phoneWidth = 2.22
  const phoneHeight = 4.72
  const phoneDepth = 0.24
  const cornerRadius = 0.26
  const screenWidth = phoneWidth - 0.25
  const screenHeight = phoneHeight - 0.31

  const frame = new THREE.Mesh(
    new RoundedBoxGeometry(phoneWidth, phoneHeight, phoneDepth, 20, cornerRadius),
    new THREE.MeshPhysicalMaterial({
      color: '#8b96ab',
      metalness: 1,
      roughness: 0.23,
      clearcoat: 1,
      clearcoatRoughness: 0.18,
      envMapIntensity: 1.2,
    }),
  )
  phone.add(frame)

  const frontPlate = new THREE.Mesh(
    new RoundedBoxGeometry(phoneWidth - 0.06, phoneHeight - 0.06, 0.018, 12, 0.24),
    new THREE.MeshPhysicalMaterial({
      color: '#171e2b',
      roughness: 0.42,
      metalness: 0.15,
      clearcoat: 0.2,
      envMapIntensity: 0.6,
    }),
  )
  frontPlate.position.z = phoneDepth * 0.5 + 0.01
  phone.add(frontPlate)

  const screen = new THREE.Mesh(
    new RoundedBoxGeometry(screenWidth, screenHeight, 0.003, 10, 0.16),
    new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      map: screenTexture,
      roughness: 0.08,
      metalness: 0.04,
      clearcoat: 0.6,
      clearcoatRoughness: 0.08,
    }),
  )
  screen.position.z = phoneDepth * 0.5 + 0.021
  screen.userData.phone3dRole = 'screen'
  phone.add(screen)

  if (overlayTexture) {
    const overlay = new THREE.Mesh(
      new RoundedBoxGeometry(screenWidth, screenHeight, 0.001, 10, 0.16),
      new THREE.MeshBasicMaterial({
        map: overlayTexture,
        transparent: true,
        opacity: clamp(overlayOpacity, 0, 1),
      }),
    )
    overlay.position.z = phoneDepth * 0.5 + 0.023
    overlay.userData.phone3dRole = 'overlay'
    phone.add(overlay)
  }

  if (showNotch) {
    const notch = new THREE.Mesh(
      new RoundedBoxGeometry(screenWidth * 0.36, 0.16, 0.06, 8, 0.06),
      new THREE.MeshStandardMaterial({
        color: '#060a12',
        roughness: 0.75,
        metalness: 0.1,
      }),
    )
    notch.position.set(0, screenHeight * 0.5 - 0.02, phoneDepth * 0.5 + 0.04)
    phone.add(notch)
  } else {
    const cameraDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.036, 22, 22),
      new THREE.MeshPhysicalMaterial({
        color: '#0a1420',
        roughness: 0.08,
        metalness: 0.2,
        clearcoat: 1,
        clearcoatRoughness: 0.05,
        emissive: '#79bdf6',
        emissiveIntensity: 0.2,
      }),
    )
    cameraDot.position.set(0, screenHeight * 0.5 - 0.02, phoneDepth * 0.5 + 0.035)
    phone.add(cameraDot)
  }

  const back = new THREE.Mesh(
    new RoundedBoxGeometry(phoneWidth - 0.05, phoneHeight - 0.05, 0.012, 12, 0.24),
    new THREE.MeshPhysicalMaterial({
      color: '#61708a',
      roughness: 0.22,
      metalness: 0.68,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.4,
    }),
  )
  back.position.z = -phoneDepth * 0.5 - 0.01
  phone.add(back)

  const logo = new THREE.Mesh(
    new THREE.CircleGeometry(0.17, 40),
    new THREE.MeshStandardMaterial({
      color: '#d2d9e6',
      roughness: 0.28,
      metalness: 0.58,
      transparent: true,
      opacity: 0.62,
    }),
  )
  logo.position.set(0, -0.2, -phoneDepth * 0.5 - 0.016)
  phone.add(logo)

  const bumpBase = new THREE.Mesh(
    new RoundedBoxGeometry(0.92, 0.92, 0.09, 10, 0.19),
    new THREE.MeshPhysicalMaterial({
      color: '#5c677e',
      roughness: 0.2,
      metalness: 0.8,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
    }),
  )
  bumpBase.position.set(-0.58, 1.44, -phoneDepth * 0.5 - 0.062)
  phone.add(bumpBase)

  const lensGroup = new THREE.Group()
  lensGroup.add(
    createLens({ x: -0.73, y: 1.56, z: -phoneDepth * 0.5 - 0.1 }),
    createLens({ x: -0.43, y: 1.56, z: -phoneDepth * 0.5 - 0.1 }),
    createLens({ x: -0.58, y: 1.29, z: -phoneDepth * 0.5 - 0.1 }),
  )
  phone.add(lensGroup)

  const flash = new THREE.Mesh(
    new THREE.SphereGeometry(0.042, 20, 20),
    new THREE.MeshPhysicalMaterial({
      color: '#f3e6b0',
      roughness: 0.25,
      metalness: 0.2,
      emissive: '#fff4c1',
      emissiveIntensity: 0.3,
    }),
  )
  flash.position.set(-0.39, 1.28, -phoneDepth * 0.5 - 0.091)
  phone.add(flash)

  const sideButtonMaterial = new THREE.MeshPhysicalMaterial({
    color: '#a2adbf',
    roughness: 0.18,
    metalness: 1,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
  })
  const sideButtonA = new THREE.Mesh(
    new RoundedBoxGeometry(0.03, 0.28, 0.05, 6, 0.01),
    sideButtonMaterial,
  )
  sideButtonA.position.set(phoneWidth * 0.5 + 0.014, 0.68, 0.02)

  const sideButtonB = new THREE.Mesh(
    new RoundedBoxGeometry(0.03, 0.42, 0.05, 6, 0.01),
    sideButtonMaterial,
  )
  sideButtonB.position.set(phoneWidth * 0.5 + 0.014, 0.12, 0.02)
  phone.add(sideButtonA, sideButtonB)

  if (deviceGlare) {
    const glareTexture = makeGlareTexture()
    const glare = new THREE.Mesh(
      new THREE.PlaneGeometry(screenWidth, screenHeight),
      new THREE.MeshBasicMaterial({
        map: glareTexture,
        transparent: true,
        opacity: 0.6,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    )
    glare.position.z = phoneDepth * 0.5 + 0.03
    glare.userData.phone3dRole = 'glare'
    phone.add(glare)
  }

  phone.userData.screenWidth = screenWidth
  phone.userData.screenHeight = screenHeight
  phone.userData.screenZ = phoneDepth * 0.5 + 0.023

  return phone
}

export function createPhone3DMockElement({
  width,
  height,
  tiltX,
  tiltY,
  imageSrc,
  overlaySrc,
  overlayEnabled,
  overlayOpacity,
  showNotch,
  deviceGlare,
}) {
  const wrapper = document.createElement('div')
  wrapper.className = 'shot-card__phone3d'

  const canvas = document.createElement('canvas')
  canvas.className = 'shot-card__phone3d-canvas'
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  wrapper.appendChild(canvas)

  let renderer
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    })
  } catch {
    return null
  }
  renderer.setPixelRatio(clamp(window.devicePixelRatio || 1, 1, 2))
  renderer.setSize(Math.max(1, Math.round(width)), Math.max(1, Math.round(height)), false)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.1

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(
    29,
    Math.max(1, width) / Math.max(1, height),
    0.1,
    60,
  )
  camera.position.set(0, 0, 8.2)
  camera.lookAt(0, 0, 0)

  const pmrem = new THREE.PMREMGenerator(renderer)
  const envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environment = envMap

  scene.add(
    new THREE.HemisphereLight('#dce7ff', '#1c2333', 0.95),
    Object.assign(new THREE.DirectionalLight('#ffffff', 1.05), {
      position: new THREE.Vector3(3.6, 4.2, 4.9),
    }),
    Object.assign(new THREE.DirectionalLight('#8ab6ff', 0.62), {
      position: new THREE.Vector3(-4.2, 1.9, -3.2),
    }),
  )

  const placeholderTexture = makeScreenPlaceholderTexture()
  const phone = buildPhoneMesh({
    screenTexture: placeholderTexture,
    overlayTexture: null,
    overlayOpacity,
    showNotch,
    deviceGlare,
  })
  const setTilt = (nextTiltX, nextTiltY) => {
    phone.rotation.x = THREE.MathUtils.degToRad(clamp(nextTiltX ?? 15, -75, 75))
    phone.rotation.y = THREE.MathUtils.degToRad(clamp(nextTiltY ?? -21, -170, 170))
    render()
  }
  setTilt(tiltX, tiltY)
  scene.add(phone)

  let disposed = false
  const render = () => {
    if (disposed || !canvas.isConnected) {
      return
    }
    renderer.render(scene, camera)
  }

  render()

  const syncScreenTexture = async () => {
    const imageTexture = await loadTextureSafe(imageSrc)
    if (!imageTexture || disposed || !canvas.isConnected) {
      imageTexture?.dispose()
      return
    }

    phone.traverse((node) => {
      if (
        node.isMesh &&
        node.material?.isMeshPhysicalMaterial &&
        node.userData.phone3dRole === 'screen'
      ) {
        if (node.material.map) {
          node.material.map.dispose()
        }
        node.material.map = imageTexture
        node.material.needsUpdate = true
      }
    })
    render()
  }

  const syncOverlayTexture = async () => {
    if (!overlayEnabled || !overlaySrc) {
      return
    }

    const overlayTexture = await loadTextureSafe(overlaySrc)
    if (!overlayTexture || disposed || !canvas.isConnected) {
      overlayTexture?.dispose()
      return
    }

    const overlayMesh = new THREE.Mesh(
      new RoundedBoxGeometry(
        phone.userData.screenWidth ?? 1.97,
        phone.userData.screenHeight ?? 4.41,
        0.001,
        10,
        0.16,
      ),
      new THREE.MeshBasicMaterial({
        map: overlayTexture,
        transparent: true,
        opacity: clamp(overlayOpacity, 0, 1),
      }),
    )
    overlayMesh.userData.phone3dRole = 'overlay'
    overlayMesh.position.z = phone.userData.screenZ ?? 0.143
    phone.add(overlayMesh)
    render()
  }

  void syncScreenTexture()
  void syncOverlayTexture()

  const dispose = () => {
    if (disposed) {
      return
    }
    disposed = true

    disposeScene(scene)
    envMap.dispose()
    pmrem.dispose()
    renderer.dispose()
    canvas.width = 0
    canvas.height = 0
  }

  wrapper.setTilt = setTilt
  wrapper.dispose3d = dispose
  return wrapper
}
