import { useEffect, useRef, useState, useSyncExternalStore } from 'react'

import { cn } from '@/lib/utils'

import {
  buildFragmentShaderSource,
  causticsDefaults,
  compileShader,
  vertexShaderSource,
  type CausticsOptions,
} from './storefront-hero-12-caustics-shader'

export type { CausticsOptions }

/** Beyond this the caustic loop costs more per frame than the extra pixels show. */
const maxPixelRatio = 1.75

/**
 * Seconds a step change takes to cross-fade, under the burst of turbulence that hides the cut.
 *
 * Short. This fade is not the reward for pressing a step — the new product is — so it has to be
 * over before it is noticed. Anything approaching a second reads as the section thinking about it.
 */
const fadeSeconds = 0.45

type Rgb = [number, number, number]

/**
 * Resolves any CSS colour — including `var(--primary)` and `color-mix(...)` — to sRGB floats.
 *
 * It paints the colour and reads the pixel back rather than parsing the string, because the theme
 * tokens are `oklch` and every colour space serialises differently. The probe is mounted inside
 * the stage first, so custom properties resolve in this section's cascade rather than the root's.
 *
 * Copied in shape from `cta-section-13-wave-field.tsx`, which is where the technique was worked
 * out; it is the only way to get a themed token into a shader.
 */
function resolveCssColor(host: HTMLElement, color: string): Rgb {
  const probe = document.createElement('span')
  probe.style.display = 'none'
  probe.style.color = color
  host.appendChild(probe)

  const computed = window.getComputedStyle(probe).color
  probe.remove()

  const canvas = document.createElement('canvas')
  canvas.width = 1
  canvas.height = 1

  const context = canvas.getContext('2d', { willReadFrequently: true })

  if (!context) {
    return [1, 1, 1]
  }

  context.fillStyle = computed
  context.fillRect(0, 0, 1, 1)

  const [red, green, blue] = context.getImageData(0, 0, 1, 1).data

  return [red / 255, green / 255, blue / 255]
}

type Runtime = {
  gl: WebGL2RenderingContext
  program: WebGLProgram
  buffer: WebGLBuffer | null
  currentTexture: WebGLTexture
  nextTexture: WebGLTexture
  uniforms: {
    plane: WebGLUniformLocation | null
    image: WebGLUniformLocation | null
    nextImage: WebGLUniformLocation | null
    time: WebGLUniformLocation | null
    fade: WebGLUniformLocation | null
    tint: WebGLUniformLocation | null
    plate: WebGLUniformLocation | null
    tintAmount: WebGLUniformLocation | null
    plateAmount: WebGLUniformLocation | null
  }
  /** Natural size of whatever is bound to each unit, for the cover-fit maths in the shader. */
  currentSize: [number, number]
  nextSize: [number, number]
  hasCurrent: boolean
  /** Null when nothing is cross-fading; otherwise the elapsed time the fade began at. */
  fadeStartSeconds: number | null
  pendingImage: HTMLImageElement | null
}

const reducedMotionQuery = '(prefers-reduced-motion: reduce)'

function subscribeToReducedMotion(onChange: () => void) {
  const media = window.matchMedia(reducedMotionQuery)
  media.addEventListener('change', onChange)

  return () => media.removeEventListener('change', onChange)
}

/**
 * The live reduced-motion preference.
 *
 * Read here rather than through motion's `useReducedMotion`, which samples the query once at
 * mount, so a preference changed while the page is open would never reach the shader.
 */
function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeToReducedMotion,
    () => window.matchMedia(reducedMotionQuery).matches,
    () => false
  )
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    // Set before `src`, or the fetch starts without CORS and the texture upload taints later.
    image.crossOrigin = 'anonymous'
    image.decoding = 'async'
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error(`Could not load ${src}`))
    image.src = src
  })
}

function uploadTexture(gl: WebGL2RenderingContext, texture: WebGLTexture, image: HTMLImageElement): boolean {
  gl.bindTexture(gl.TEXTURE_2D, texture)

  try {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
  } catch {
    // A cross-origin image that arrived without the header would taint the context here.
    // Better to fall back to the plain photograph than to run a shader on a dead texture.
    return false
  }

  return true
}

/**
 * The product photograph, seen through moving water.
 *
 * The `<img>` is always in the document — it is the real content, it carries the alt text and it
 * is the element the browser treats as the largest paint. The canvas only paints over it once
 * WebGL2 has a live texture, so a blocked GPU, an older Safari, an image host without CORS and a
 * reduced-motion preference all land on the photograph rather than on an empty box.
 *
 * Nothing here answers the pointer, deliberately. The step list beside it is what the shopper is
 * meant to be using, and a second thing chasing the cursor would only compete with it.
 */
export function StorefrontHero12CausticStage({
  src,
  alt,
  className,
  options,
}: {
  src: string
  alt: string
  className?: string
  options?: CausticsOptions
}) {
  const settings = { ...causticsDefaults, ...options }
  const reduceMotion = usePrefersReducedMotion()
  const shouldRender = settings.enabled && !reduceMotion

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const runtimeRef = useRef<Runtime | null>(null)
  /** The selected step's photograph, kept so a restored context can re-upload it. */
  const imageRef = useRef<HTMLImageElement | null>(null)
  const elapsedRef = useRef(0)

  /**
   * The live theme's `[tint, plate]`, kept in a ref so the render loop reads it for free.
   *
   * Resolving it inside the frame would mean a `getComputedStyle` and a 1×1 canvas read sixty
   * times a second, which forces a style recalculation on every one of them. It is re-resolved
   * only when something up the tree actually changes.
   */
  const themeRef = useRef<[Rgb, Rgb]>([
    [1, 1, 1],
    [1, 1, 1],
  ])

  useEffect(() => {
    const canvas = canvasRef.current

    if (!canvas) {
      return
    }

    const sync = () => {
      themeRef.current = [resolveCssColor(canvas, 'var(--primary)'), resolveCssColor(canvas, 'var(--card)')]
    }

    sync()

    // A theme change swaps a class or restyles custom properties somewhere above this element
    // rather than on it, so watch the document for that and re-resolve; otherwise the water keeps
    // the colours of whichever theme was active when the section mounted.
    const observer = new MutationObserver(sync)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-theme', 'style'],
      subtree: true,
    })

    return () => observer.disconnect()
  }, [])

  const [isPainting, setIsPainting] = useState(false)

  // Compile once for the life of the section. A step change swaps a texture rather than
  // rebuilding the program, so the fade never restarts the context.
  useEffect(() => {
    const canvas = canvasRef.current

    if (!canvas || !shouldRender) {
      return
    }

    const gl = canvas.getContext('webgl2', {
      alpha: false,
      depth: false,
      stencil: false,
      antialias: false,
      // Without this the buffer is discarded after compositing, which leaves the photograph
      // missing from screenshots and visual-regression runs.
      preserveDrawingBuffer: true,
      powerPreference: 'low-power',
    })

    if (!gl) {
      return
    }

    const fragmentShaderSource = buildFragmentShaderSource(settings)

    /**
     * Builds every GPU resource the water needs. Runs on mount and again when a lost context is
     * restored, because a restored context comes back empty: no program, no textures, no state.
     */
    const createRuntime = (): Runtime | null => {
      const vertexShader = compileShader(gl, vertexShaderSource, gl.VERTEX_SHADER)
      const fragmentShader = compileShader(gl, fragmentShaderSource, gl.FRAGMENT_SHADER)

      if (!vertexShader || !fragmentShader) {
        return null
      }

      const program = gl.createProgram()

      if (!program) {
        return null
      }

      gl.attachShader(program, vertexShader)
      gl.attachShader(program, fragmentShader)
      gl.linkProgram(program)
      gl.deleteShader(vertexShader)
      gl.deleteShader(fragmentShader)

      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        gl.deleteProgram(program)
        return null
      }

      gl.useProgram(program)

      const buffer = gl.createBuffer()
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)

      const positionLocation = gl.getAttribLocation(program, 'position')
      gl.enableVertexAttribArray(positionLocation)
      gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0)

      // The image rows run top-down and the quad's UV runs bottom-up, so without this the
      // photograph paints upside down.
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)

      const createTexture = () => {
        const texture = gl.createTexture()
        gl.bindTexture(gl.TEXTURE_2D, texture)
        // Photographs are not power-of-two, so mipmaps and repeat wrapping are both off the table.
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
        return texture
      }

      const currentTexture = createTexture()
      const nextTexture = createTexture()

      if (!currentTexture || !nextTexture) {
        return null
      }

      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, currentTexture)
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, nextTexture)
      gl.uniform1i(gl.getUniformLocation(program, 'uTexture'), 0)
      gl.uniform1i(gl.getUniformLocation(program, 'uNextTexture'), 1)
      gl.viewport(0, 0, canvas.width, canvas.height)

      return {
        gl,
        program,
        buffer,
        currentTexture,
        nextTexture,
        uniforms: {
          plane: gl.getUniformLocation(program, 'uPlaneSize'),
          image: gl.getUniformLocation(program, 'uImageSize'),
          nextImage: gl.getUniformLocation(program, 'uNextImageSize'),
          time: gl.getUniformLocation(program, 'uTime'),
          fade: gl.getUniformLocation(program, 'uFade'),
          tint: gl.getUniformLocation(program, 'uTint'),
          plate: gl.getUniformLocation(program, 'uPlate'),
          tintAmount: gl.getUniformLocation(program, 'uTintAmount'),
          plateAmount: gl.getUniformLocation(program, 'uPlateAmount'),
        },
        currentSize: [1, 1],
        nextSize: [1, 1],
        hasCurrent: false,
        fadeStartSeconds: null,
        pendingImage: null,
      }
    }

    let isLost = gl.isContextLost()
    let runtime = isLost ? null : createRuntime()

    if (!isLost && !runtime) {
      return
    }

    runtimeRef.current = runtime

    /**
     * Opens a fresh runtime on the step already selected, if its photograph has arrived. A
     * restored context needs this, and so does a recompile, since the loader only runs on a
     * step change. Any fade that was in flight is dropped.
     */
    const showSelectedImage = () => {
      const image = imageRef.current

      if (!runtime || !image) {
        return
      }

      gl.activeTexture(gl.TEXTURE0)

      if (uploadTexture(gl, runtime.currentTexture, image)) {
        runtime.currentSize = [image.naturalWidth, image.naturalHeight]
        runtime.nextSize = runtime.currentSize
        runtime.hasCurrent = true
        setIsPainting(true)
      }
    }

    showSelectedImage()

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, maxPixelRatio)
      const rect = canvas.getBoundingClientRect()
      const width = Math.max(1, Math.floor(rect.width * ratio))
      const height = Math.max(1, Math.floor(rect.height * ratio))

      if (canvas.width === width && canvas.height === height) {
        return
      }

      canvas.width = width
      canvas.height = height
      gl.viewport(0, 0, width, height)
    }

    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    resize()

    let frameHandle = 0
    let lastTimestamp: number | null = null
    let isOnScreen = false

    const renderFrame = (timestamp: number) => {
      frameHandle = requestAnimationFrame(renderFrame)

      // The clock only advances while frames run, so the water resumes where it stopped.
      if (lastTimestamp !== null) {
        elapsedRef.current += (timestamp - lastTimestamp) / 1000
      }

      lastTimestamp = timestamp

      const elapsed = elapsedRef.current

      if (!runtime?.hasCurrent) {
        return
      }

      let fade = 0

      if (runtime.fadeStartSeconds !== null) {
        fade = Math.min(1, (elapsed - runtime.fadeStartSeconds) / fadeSeconds)

        if (fade >= 1 && runtime.pendingImage) {
          // The fade has fully landed: promote the incoming photo to unit 0 and stand down.
          gl.activeTexture(gl.TEXTURE0)

          if (uploadTexture(gl, runtime.currentTexture, runtime.pendingImage)) {
            runtime.currentSize = runtime.nextSize
          }

          runtime.fadeStartSeconds = null
          runtime.pendingImage = null
          fade = 0
        }
      }

      const [tint, plate] = themeRef.current

      gl.uniform3f(runtime.uniforms.tint, tint[0], tint[1], tint[2])
      gl.uniform3f(runtime.uniforms.plate, plate[0], plate[1], plate[2])
      gl.uniform1f(runtime.uniforms.tintAmount, settings.tint)
      gl.uniform1f(runtime.uniforms.plateAmount, settings.plate)
      gl.uniform2f(runtime.uniforms.plane, canvas.width, canvas.height)
      gl.uniform2f(runtime.uniforms.image, runtime.currentSize[0], runtime.currentSize[1])
      gl.uniform2f(runtime.uniforms.nextImage, runtime.nextSize[0], runtime.nextSize[1])
      gl.uniform1f(runtime.uniforms.time, elapsed)
      gl.uniform1f(runtime.uniforms.fade, fade)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }

    /**
     * Nothing is worth spending a caustic pass on while the hero is scrolled past, the tab is
     * hidden or the GPU has dropped the context, so the loop only runs while it can show.
     */
    const syncLoop = () => {
      const shouldRun = isOnScreen && !document.hidden && !isLost

      if (shouldRun && !frameHandle) {
        lastTimestamp = null
        frameHandle = requestAnimationFrame(renderFrame)
      } else if (!shouldRun && frameHandle) {
        cancelAnimationFrame(frameHandle)
        frameHandle = 0
      }
    }

    const onScreenObserver = new IntersectionObserver(
      entries => {
        entries.forEach(entry => {
          isOnScreen = entry.isIntersecting
        })
        syncLoop()
      },
      { rootMargin: '100px' }
    )
    onScreenObserver.observe(canvas)

    // While the context is lost the canvas fades out and the <img> underneath carries the hero.
    // The runtime is withdrawn too, so a step change in the meantime does not upload into it.
    const handleContextLost = (event: Event) => {
      // Without this the browser never offers the context back.
      event.preventDefault()
      isLost = true
      runtimeRef.current = null
      syncLoop()
      setIsPainting(false)
    }

    const handleContextRestored = () => {
      runtime = createRuntime()

      if (!runtime) {
        return
      }

      isLost = false
      runtimeRef.current = runtime
      showSelectedImage()
      syncLoop()
    }

    document.addEventListener('visibilitychange', syncLoop)
    canvas.addEventListener('webglcontextlost', handleContextLost)
    canvas.addEventListener('webglcontextrestored', handleContextRestored)

    return () => {
      cancelAnimationFrame(frameHandle)
      observer.disconnect()
      onScreenObserver.disconnect()
      document.removeEventListener('visibilitychange', syncLoop)
      canvas.removeEventListener('webglcontextlost', handleContextLost)
      canvas.removeEventListener('webglcontextrestored', handleContextRestored)
      runtimeRef.current = null
      setIsPainting(false)

      if (runtime) {
        gl.deleteTexture(runtime.currentTexture)
        gl.deleteTexture(runtime.nextTexture)
        gl.deleteBuffer(runtime.buffer)
        gl.deleteProgram(runtime.program)
      }
    }
    // Every setting is compiled into the shader, so a change means a rebuild.
  }, [
    shouldRender,
    settings.scale,
    settings.speed,
    settings.intensity,
    settings.response,
    settings.refraction,
    settings.shade,
  ])

  // Feeds the selected step into the runtime. The first photograph lands on unit 0 and reveals
  // the canvas; every one after it lands on unit 1 and cross-fades under the turbulence burst.
  useEffect(() => {
    if (!shouldRender) {
      return
    }

    let cancelled = false

    loadImage(src)
      .then(image => {
        if (cancelled) {
          return
        }

        // A runtime rebuilt after reduced motion is switched off already opens on this photo,
        // so seeing it again is not a step change and must not set off the cross-fade.
        const isShowing = imageRef.current?.src === image.src
        imageRef.current = image

        const runtime = runtimeRef.current

        if (!runtime || (isShowing && runtime.hasCurrent)) {
          return
        }

        const { gl } = runtime
        const size: [number, number] = [image.naturalWidth, image.naturalHeight]

        if (!runtime.hasCurrent) {
          gl.activeTexture(gl.TEXTURE0)

          if (uploadTexture(gl, runtime.currentTexture, image)) {
            runtime.currentSize = size
            runtime.nextSize = size
            runtime.hasCurrent = true
            setIsPainting(true)
          }

          return
        }

        gl.activeTexture(gl.TEXTURE1)

        if (!uploadTexture(gl, runtime.nextTexture, image)) {
          return
        }

        runtime.nextSize = size
        runtime.pendingImage = image
        runtime.fadeStartSeconds = elapsedRef.current
      })
      .catch(() => {
        // The <img> underneath is already showing this photograph; nothing more to do.
      })

    return () => {
      cancelled = true
    }
  }, [src, shouldRender])

  return (
    <div className={cn('relative isolate overflow-hidden', className)}>
      <img
        src={src}
        alt={alt}
        className='size-full object-cover'
        loading='eager'
        fetchPriority='high'
        decoding='async'
      />

      <canvas
        ref={canvasRef}
        aria-hidden='true'
        className={cn(
          'absolute inset-0 size-full transition-opacity duration-500',
          isPainting ? 'opacity-100' : 'opacity-0'
        )}
      />
    </div>
  )
}

export default StorefrontHero12CausticStage
