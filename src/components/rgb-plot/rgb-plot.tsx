import { Canvas } from "@react-three/fiber"
import { Component, type ReactNode, useState } from "react"
import { ColorManagement, LinearSRGBColorSpace, NoToneMapping } from "three"
import { useAnalysis } from "@/state/analysis"
import { PLOT } from "@/lib/plot-theme"
import { RgbFallback } from "@/components/rgb-plot/rgb-fallback"
import { RgbScene, readViewHash } from "@/components/rgb-plot/rgb-scene"

ColorManagement.enabled = false

function detectWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas")
    const gl = canvas.getContext("webgl2") || canvas.getContext("webgl")
    if (!gl) return false
    gl.getExtension("WEBGL_lose_context")?.loseContext()
    return true
  } catch {
    return false
  }
}

class PlotBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }

  render() {
    if (this.state.failed) {
      return <RgbFallback reason="The 3D view could not start on this device." />
    }
    return this.props.children
  }
}

export function RgbPlot({
  keyboardActive,
  onContextLost,
}: {
  keyboardActive: boolean
  onContextLost?: () => void
}) {
  const [supported] = useState(detectWebGL)
  const select = useAnalysis((state) => state.select)

  if (!supported) {
    return <RgbFallback reason="This browser has no WebGL, so the rotatable cube is unavailable." />
  }

  return (
    <PlotBoundary>
      <Canvas
        className="plot-canvas"
        dpr={[1, 2]}
        camera={{ fov: 42, position: [-10.18, 9.62, 15.92], near: 0.08, far: 80 }}
        gl={{
          antialias: true,
          alpha: false,
          preserveDrawingBuffer: true,
          powerPreference: "default",
        }}
        onCreated={({ gl, camera }) => {
          gl.toneMapping = NoToneMapping
          gl.outputColorSpace = LinearSRGBColorSpace
          gl.setClearColor(PLOT.clear, 1)
          gl.domElement.addEventListener("webglcontextlost", (event) => {
            event.preventDefault()
            onContextLost?.()
          })
          const saved = readViewHash()
          if (saved) {
            camera.position.set(saved.position[0], saved.position[1], saved.position[2])
            camera.lookAt(saved.target[0], saved.target[1], saved.target[2])
          } else {
            camera.lookAt(3.66, 3.32, 3.74)
          }
        }}
        onPointerMissed={() => select(null)}
      >
        <RgbScene keyboardActive={keyboardActive} />
      </Canvas>
    </PlotBoundary>
  )
}
