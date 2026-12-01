import { Billboard, OrbitControls, Text } from "@react-three/drei"
import { useFrame, useThree } from "@react-three/fiber"
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from "react"
import { TOUCH, type PerspectiveCamera, type Vector3 } from "three"
import * as THREE from "three"
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib"
import labelFont from "@fontsource/source-sans-3/files/source-sans-3-latin-600-normal.woff?url"
import type { Domain, Mode, Sample } from "@/data/samples"
import { domainFor } from "@/data/samples"
import {
  AXIS_COLOR,
  CUBE,
  boxEdgeSegments,
  floorGridSegments,
  samplePosition,
  tickMarkSegments,
  visibleSamples,
  worldLabels,
  type WorldLabel,
} from "@/lib/plot-geometry"
import type { Shot, ShotLabel } from "@/lib/plot-export"
import { PLOT } from "@/lib/plot-theme"
import { plotCapture, useAnalysis, useCatalog } from "@/state/analysis"
import { readViewHash, setViewParam, type ViewPose } from "@/lib/url-state"

export type { ViewPose }
export { readViewHash }

const CAMERA_HOME = new THREE.Vector3(-10.18, 9.62, 15.92)
const LOOK = new THREE.Vector3(3.66, 3.32, 3.74)

function poseNearHome(pose: ViewPose): boolean {
  const position = new THREE.Vector3(...pose.position)
  const target = new THREE.Vector3(...pose.target)
  return position.distanceTo(CAMERA_HOME) < 0.08 && target.distanceTo(LOOK) < 0.08
}

function writeLiveView(camera: THREE.Camera, controls: OrbitControlsImpl) {
  const pose: ViewPose = {
    position: [camera.position.x, camera.position.y, camera.position.z],
    target: [controls.target.x, controls.target.y, controls.target.z],
  }
  setViewParam(poseNearHome(pose) ? null : pose)
}

function applyPose(camera: PerspectiveCamera, controls: OrbitControlsImpl, pose: ViewPose) {
  camera.position.set(pose.position[0], pose.position[1], pose.position[2])
  camera.up.set(0, 1, 0)
  camera.lookAt(pose.target[0], pose.target[1], pose.target[2])
  camera.updateProjectionMatrix()
  controls.target.set(pose.target[0], pose.target[1], pose.target[2])
  controls.update()
}

function frameCamera(camera: PerspectiveCamera, controls: OrbitControlsImpl | null) {
  camera.position.copy(CAMERA_HOME)
  camera.near = 0.08
  camera.far = 80
  camera.fov = 42
  camera.up.set(0, 1, 0)
  camera.lookAt(LOOK)
  camera.updateProjectionMatrix()
  if (!controls) return
  controls.target.copy(LOOK)
  controls.update()
}

function CameraRig({ resetToken }: { resetToken: number }) {
  const camera = useThree((state) => state.camera)
  const controls = useThree((state) => state.controls) as OrbitControlsImpl | null
  const seenReset = useRef<number | null>(null)

  useLayoutEffect(() => {
    if (!(camera instanceof THREE.PerspectiveCamera) || !controls) return
    if (seenReset.current === null) {
      seenReset.current = resetToken
      const saved = readViewHash()
      if (saved) applyPose(camera, controls, saved)
      else frameCamera(camera, controls)
      return
    }
    if (seenReset.current !== resetToken) {
      seenReset.current = resetToken
      frameCamera(camera, controls)
      setViewParam(null)
    }
  }, [camera, controls, resetToken])

  useEffect(() => {
    if (!(camera instanceof THREE.PerspectiveCamera) || !controls) return
    const onHash = () => {
      const saved = readViewHash()
      if (!saved) return
      applyPose(camera, controls, saved)
    }
    window.addEventListener("hashchange", onHash)
    return () => window.removeEventListener("hashchange", onHash)
  }, [camera, controls])

  return null
}

function ViewLink() {
  const camera = useThree((state) => state.camera)
  const controls = useThree((state) => state.controls) as OrbitControlsImpl | null
  const armed = useRef(false)

  useEffect(() => {
    if (!controls) return
    let timer = 0
    const publish = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        if (!armed.current) return
        writeLiveView(camera, controls)
      }, 160)
    }
    controls.addEventListener("change", publish)
    const arm = window.setTimeout(() => {
      armed.current = true
    }, 500)
    return () => {
      window.clearTimeout(timer)
      window.clearTimeout(arm)
      controls.removeEventListener("change", publish)
    }
  }, [camera, controls])

  return null
}

function KeyRotate({ active }: { active: boolean }) {
  const camera = useThree((state) => state.camera)
  const controls = useThree((state) => state.controls)
  const controlsRef = useRef(controls)
  controlsRef.current = controls

  useEffect(() => {
    if (!active) return
    const offset = new THREE.Vector3()
    const spherical = new THREE.Spherical()

    const onKey = (event: KeyboardEvent) => {
      const target = event.target
      if (target instanceof HTMLElement && target.closest("input, textarea, select, button, a, summary")) return
      const orbit = controlsRef.current as OrbitControlsImpl | null
      if (!orbit || !(camera instanceof THREE.PerspectiveCamera)) return
      const key = event.key
      const rotating = key === "ArrowLeft" || key === "ArrowRight" || key === "ArrowUp" || key === "ArrowDown"
      const zooming = key === "+" || key === "=" || key === "-" || key === "_"
      if (!rotating && !zooming) return
      event.preventDefault()
      offset.copy(camera.position).sub(orbit.target)
      if (zooming) {
        offset.multiplyScalar(key === "-" || key === "_" ? 1.14 : 0.88)
      } else {
        spherical.setFromVector3(offset)
        const step = 0.1
        if (key === "ArrowLeft") spherical.theta -= step
        if (key === "ArrowRight") spherical.theta += step
        if (key === "ArrowUp") spherical.phi = Math.max(0.08, spherical.phi - step)
        if (key === "ArrowDown") spherical.phi = Math.min(Math.PI - 0.08, spherical.phi + step)
        offset.setFromSpherical(spherical)
      }
      const distance = THREE.MathUtils.clamp(offset.length(), 2.2, 40)
      offset.setLength(distance)
      camera.position.copy(orbit.target).add(offset)
      camera.lookAt(orbit.target)
      orbit.update()
    }

    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [active, camera])

  return null
}

function Wire({ positions, color }: { positions: Float32Array; color: string }) {
  const geometry = useMemo(() => {
    const buffer = new THREE.BufferGeometry()
    buffer.setAttribute("position", new THREE.BufferAttribute(positions, 3))
    return buffer
  }, [positions])

  useEffect(() => () => geometry.dispose(), [geometry])

  return (
    <lineSegments geometry={geometry}>
      <lineBasicMaterial color={color} />
    </lineSegments>
  )
}

function AxisRod({ axis, color }: { axis: "x" | "y" | "z"; color: string }) {
  const head = 0.22
  const past = 0.16
  const end = CUBE + past + head / 2
  const shaft = end - head / 2
  const position: [number, number, number] =
    axis === "x" ? [shaft / 2, 0, 0] : axis === "y" ? [0, shaft / 2, 0] : [0, 0, shaft / 2]
  const rotation: [number, number, number] =
    axis === "x" ? [0, 0, -Math.PI / 2] : axis === "z" ? [Math.PI / 2, 0, 0] : [0, 0, 0]
  const tip: [number, number, number] = axis === "x" ? [end, 0, 0] : axis === "y" ? [0, end, 0] : [0, 0, end]
  return (
    <group>
      <mesh position={position} rotation={rotation}>
        <cylinderGeometry args={[0.028, 0.028, shaft, 12]} />
        <meshBasicMaterial color={color} />
      </mesh>
      <mesh position={tip} rotation={rotation}>
        <coneGeometry args={[0.08, head, 12]} />
        <meshBasicMaterial color={color} />
      </mesh>
    </group>
  )
}

function PlotLabels({ labels }: { labels: WorldLabel[] }) {
  return (
    <Suspense fallback={null}>
      {labels.map((label) =>
        label.kind === "sample" ? (
          <SampleNumber key={label.key} label={label} />
        ) : (
          <Billboard key={label.key} position={label.position}>
            <LabelText label={label} />
          </Billboard>
        ),
      )}
    </Suspense>
  )
}

const LABEL_GAP = 0.42
const screenDir = new THREE.Vector3()
const screenRight = new THREE.Vector3()
const screenUp = new THREE.Vector3()

function placeAbove(point: THREE.Vector3, camera: THREE.Camera, out: THREE.Vector3) {
  screenDir.copy(point).sub(camera.position)
  if (screenDir.lengthSq() < 1e-8) return out.copy(point)
  screenDir.normalize()
  screenRight.crossVectors(screenDir, camera.up)
  if (screenRight.lengthSq() < 1e-8) screenRight.set(1, 0, 0)
  else screenRight.normalize()
  screenUp.crossVectors(screenRight, screenDir).normalize()
  return out.copy(point).addScaledVector(screenUp, LABEL_GAP)
}

function LabelText({ label }: { label: WorldLabel }) {
  return (
    <Text
      font={labelFont}
      fontSize={label.kind === "tick" ? 0.36 : 0.52}
      color={label.kind === "tick" ? PLOT.muted : label.channel ? AXIS_COLOR[label.channel] : PLOT.ink}
      anchorX="center"
      anchorY="middle"
      outlineWidth={0.02}
      outlineColor={PLOT.clear}
      outlineOpacity={1}
    >
      {label.text}
    </Text>
  )
}

function SampleNumber({ label }: { label: WorldLabel }) {
  const group = useRef<THREE.Group>(null)
  const point = useMemo(() => new THREE.Vector3(...label.position), [label.position])
  const placed = useMemo(() => new THREE.Vector3(), [])

  useFrame(({ camera }) => {
    const node = group.current
    if (!node) return
    node.position.copy(placeAbove(point, camera, placed))
  })

  return (
    <group ref={group} position={label.position}>
      <Billboard>
        <LabelText label={label} />
      </Billboard>
    </group>
  )
}

function SampleMarker({
  sample,
  domain,
  mode,
  selected,
  onSelect,
}: {
  sample: Sample
  domain: Domain
  mode: Mode
  selected: boolean
  onSelect: (id: number) => void
}) {
  const position = samplePosition(sample, domain)
  const radius = mode === "full" ? 0.075 : 0.11
  const gl = useThree((state) => state.gl)
  const hit = mode === "full" ? 0.32 : 0.38

  return (
    <group position={position}>
      <Billboard>
        <mesh
          onClick={(event) => {
            event.stopPropagation()
            onSelect(sample.id)
          }}
          onPointerOver={(event) => {
            event.stopPropagation()
            gl.domElement.style.cursor = "pointer"
          }}
          onPointerOut={() => {
            gl.domElement.style.cursor = "grab"
          }}
        >
          <circleGeometry args={[hit, 24]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
        <mesh key={sample.hex}>
          <circleGeometry args={[radius, 48]} />
          <meshBasicMaterial color={sample.hex} />
        </mesh>
        {selected ? (
          <mesh>
            <ringGeometry args={[radius + 0.04, radius + 0.065, 32]} />
            <meshBasicMaterial color={PLOT.select} side={THREE.DoubleSide} />
          </mesh>
        ) : null}
      </Billboard>
    </group>
  )
}

const abovePoint = new THREE.Vector3()

function projectLabel(
  label: WorldLabel,
  camera: THREE.Camera,
  width: number,
  height: number,
  target: Vector3,
): ShotLabel | null {
  if (label.kind === "sample") {
    abovePoint.set(label.position[0], label.position[1], label.position[2])
    placeAbove(abovePoint, camera, abovePoint)
    target.copy(abovePoint).project(camera)
  } else {
    target.set(label.position[0], label.position[1], label.position[2]).project(camera)
  }
  if (target.z > 1) return null
  const color = label.channel ? AXIS_COLOR[label.channel] : PLOT.ink
  const [dx, dy] = label.screen ?? [0, 0]
  return {
    text: label.text,
    x: (target.x * 0.5 + 0.5) * width + dx,
    y: (-target.y * 0.5 + 0.5) * height + dy,
    kind: label.kind,
    color: label.kind === "tick" ? PLOT.muted : color,
    hex: label.hex,
  }
}

function CaptureBridge({
  domain,
  labels,
  samples,
  mode,
  hiddenCount,
}: {
  domain: Domain
  labels: WorldLabel[]
  samples: Sample[]
  mode: Mode
  hiddenCount: number
}) {
  const gl = useThree((state) => state.gl)
  const scene = useThree((state) => state.scene)
  const camera = useThree((state) => state.camera)
  const size = useThree((state) => state.size)
  const labelsRef = useRef(labels)
  const samplesRef = useRef(samples)
  labelsRef.current = labels
  samplesRef.current = samples

  useEffect(() => {
    const scratch = new THREE.Vector3()
    plotCapture.current = () => {
      gl.render(scene, camera)
      const projected = labelsRef.current
        .map((label) => projectLabel(label, camera, size.width, size.height, scratch))
        .filter((label): label is ShotLabel => label != null)
      return {
        dataUrl: gl.domElement.toDataURL("image/png"),
        cssWidth: size.width,
        cssHeight: size.height,
        labels: projected,
        legend: samplesRef.current.map((sample) => ({ text: `${sample.id}. ${sample.name}`, hex: sample.hex })),
        mode,
        domain,
        hiddenCount,
      }
    }
    return () => {
      plotCapture.current = null
    }
  }, [camera, domain, gl, hiddenCount, mode, scene, size.height, size.width])

  return null
}

export function RgbScene({ keyboardActive }: { keyboardActive: boolean }) {
  const mode = useAnalysis((state) => state.mode)
  const hidden = useAnalysis((state) => state.hidden)
  const selectedId = useAnalysis((state) => state.selectedId)
  const resetToken = useAnalysis((state) => state.resetToken)
  const select = useAnalysis((state) => state.select)
  const catalog = useCatalog()
  const domain = useMemo(() => domainFor(mode, catalog), [catalog, mode])
  const samples = useMemo(() => visibleSamples(catalog, hidden), [catalog, hidden])
  const labels = useMemo(() => worldLabels(domain, samples), [domain, samples])
  const grid = useMemo(() => floorGridSegments(domain), [domain])
  const edges = useMemo(() => boxEdgeSegments(), [])
  const ticks = useMemo(() => tickMarkSegments(domain), [domain])
  const hiddenCount = Object.values(hidden).filter(Boolean).length

  return (
    <>
      <color attach="background" args={[PLOT.clear]} />
      <CameraRig resetToken={resetToken} />
      <ViewLink />
      <KeyRotate active={keyboardActive} />
      <CaptureBridge domain={domain} labels={labels} samples={samples} mode={mode} hiddenCount={hiddenCount} />
      <AxisRod axis="x" color={PLOT.axisR} />
      <AxisRod axis="y" color={PLOT.axisG} />
      <AxisRod axis="z" color={PLOT.axisB} />
      <Wire positions={edges} color={PLOT.edge} />
      <Wire positions={grid} color={PLOT.grid} />
      <Wire positions={ticks} color={PLOT.muted} />
      <PlotLabels labels={labels} />
      {samples.map((sample) => (
        <SampleMarker
          key={sample.id}
          sample={sample}
          domain={domain}
          mode={mode}
          selected={selectedId === sample.id}
          onSelect={select}
        />
      ))}
      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.12}
        rotateSpeed={0.75}
        zoomSpeed={0.85}
        panSpeed={0.7}
        minDistance={2.2}
        maxDistance={40}
        touches={{ ONE: TOUCH.ROTATE, TWO: TOUCH.DOLLY_PAN }}
      />
    </>
  )
}
