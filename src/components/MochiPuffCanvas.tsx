import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Sparkles, Sliders, Activity, Hand } from 'lucide-react';
import { getMochiPuffPresets, MochiPuffPreset } from '../utils/rules';

interface MochiPuffCanvasProps {
  currentPresetId?: string;
  onPresetChange?: (presetId: string) => void;
  interactive?: boolean;
}

export const MochiPuffCanvas: React.FC<MochiPuffCanvasProps> = ({
  currentPresetId = 'sakura-mochi',
  onPresetChange,
  interactive = true,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [selectedPresetId, setSelectedPresetId] = useState(currentPresetId);
  const [enableFur, setEnableFur] = useState(true);
  const [boopCount, setBoopCount] = useState(0);
  const [fps, setFps] = useState(60);
  const [drawCalls, setDrawCalls] = useState(8);
  const [isBooping, setIsBooping] = useState(false);

  const presets = getMochiPuffPresets();
  const currentPreset = presets.find((p) => p.id === selectedPresetId) || presets[0];

  // Ref to hold simulation state so render loop does not recreate
  const simState = useRef({
    boopScale: 1.0,
    boopVelocity: 0,
    rotation: 0,
    preset: currentPreset,
    enableFur: true,
  });

  useEffect(() => {
    setSelectedPresetId(currentPresetId);
  }, [currentPresetId]);

  useEffect(() => {
    simState.current.preset = currentPreset;
  }, [currentPreset]);

  useEffect(() => {
    simState.current.enableFur = enableFur;
  }, [enableFur]);

  const triggerBoop = () => {
    setBoopCount((prev) => prev + 1);
    setIsBooping(true);
    simState.current.boopScale = 0.65;
    simState.current.boopVelocity = 0.15;
    setTimeout(() => setIsBooping(false), 800);
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 400;
    const height = container.clientHeight || 350;

    // 1. Scene, Camera, Renderer
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(
      currentPreset.id === 'midnight-velvet' ? 0x090d16 : 0x0f172a
    );

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.set(0, 0.2, 3.8);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'low-power',
      alpha: true,
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    container.appendChild(renderer.domElement);

    // 2. Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, currentPreset.ambientLight);
    scene.add(ambientLight);

    const dirLight1 = new THREE.DirectionalLight(0xfff0f5, 1.2);
    dirLight1.position.set(2, 3, 3);
    scene.add(dirLight1);

    const dirLight2 = new THREE.DirectionalLight(0xe0e7ff, 0.8);
    dirLight2.position.set(-2, -1, 2);
    scene.add(dirLight2);

    // 3. Mochi Group
    const mochiGroup = new THREE.Group();
    scene.add(mochiGroup);

    // Core body geometry
    const bodyGeometry = new THREE.SphereGeometry(0.9, 32, 32);
    const bodyMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color(currentPreset.bodyColor),
      roughness: 0.5,
      metalness: 0.05,
    });
    const bodyMesh = new THREE.Mesh(bodyGeometry, bodyMaterial);
    mochiGroup.add(bodyMesh);

    // Concentric fur shell layers
    const furLayers: THREE.Mesh[] = [];
    const layerCount = 6;
    for (let i = 1; i <= layerCount; i++) {
      const scale = 1.0 + (i * 0.025);
      const furGeo = new THREE.SphereGeometry(0.9 * scale, 24, 24);
      const furMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(currentPreset.furColor),
        transparent: true,
        opacity: (1 - i / (layerCount + 1)) * 0.45,
        roughness: 0.8,
        wireframe: i % 2 === 1,
      });
      const furMesh = new THREE.Mesh(furGeo, furMat);
      mochiGroup.add(furMesh);
      furLayers.push(furMesh);
    }

    // Expressive Eyes
    const eyeGeo = new THREE.SphereGeometry(0.08, 16, 16);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x09090b });

    const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
    leftEye.position.set(-0.28, 0.12, 0.84);
    leftEye.scale.set(1, 1.2, 0.5);
    mochiGroup.add(leftEye);

    const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
    rightEye.position.set(0.28, 0.12, 0.84);
    rightEye.scale.set(1, 1.2, 0.5);
    mochiGroup.add(rightEye);

    // Eye Highlights
    const highlightGeo = new THREE.SphereGeometry(0.03, 8, 8);
    const highlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const leftHighlight = new THREE.Mesh(highlightGeo, highlightMat);
    leftHighlight.position.set(-0.26, 0.15, 0.88);
    mochiGroup.add(leftHighlight);

    const rightHighlight = new THREE.Mesh(highlightGeo, highlightMat);
    rightHighlight.position.set(0.3, 0.15, 0.88);
    mochiGroup.add(rightHighlight);

    // Cute Cheeks
    const cheekGeo = new THREE.SphereGeometry(0.09, 12, 12);
    const cheekMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(currentPreset.accentColor),
      transparent: true,
      opacity: 0.6,
    });
    const leftCheek = new THREE.Mesh(cheekGeo, cheekMat);
    leftCheek.position.set(-0.42, -0.02, 0.78);
    leftCheek.scale.set(1.2, 0.6, 0.5);
    mochiGroup.add(leftCheek);

    const rightCheek = new THREE.Mesh(cheekGeo, cheekMat);
    rightCheek.position.set(0.42, -0.02, 0.78);
    rightCheek.scale.set(1.2, 0.6, 0.5);
    mochiGroup.add(rightCheek);

    // Fluffy Ears
    const earGeo = new THREE.ConeGeometry(0.25, 0.45, 16);
    const earMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(currentPreset.bodyColor),
      roughness: 0.6,
    });
    const leftEar = new THREE.Mesh(earGeo, earMat);
    leftEar.position.set(-0.5, 0.8, 0.1);
    leftEar.rotation.z = 0.35;
    leftEar.rotation.x = -0.15;
    mochiGroup.add(leftEar);

    const rightEar = new THREE.Mesh(earGeo, earMat);
    rightEar.position.set(0.5, 0.8, 0.1);
    rightEar.rotation.z = -0.35;
    rightEar.rotation.x = -0.15;
    mochiGroup.add(rightEar);

    // Floating Sparkle Particles
    const particleCount = 20;
    const particleGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount * 3; i += 3) {
      positions[i] = (Math.random() - 0.5) * 3;
      positions[i + 1] = (Math.random() - 0.5) * 2.5;
      positions[i + 2] = (Math.random() - 0.5) * 2;
    }
    particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const particleMat = new THREE.PointsMaterial({
      size: 0.05,
      color: 0xfef08a,
      transparent: true,
      opacity: 0.8,
    });
    const particleSystem = new THREE.Points(particleGeo, particleMat);
    scene.add(particleSystem);

    // 4. Animation & Physics Loop
    let animationFrameId: number;
    let lastTime = performance.now();
    let frameCount = 0;
    let fpsTimer = performance.now();

    const animate = (time: number) => {
      animationFrameId = requestAnimationFrame(animate);

      // FPS tracking: only trigger React state updates when interactive HUD is active and changed
      frameCount++;
      if (time - fpsTimer >= 1000) {
        if (interactive) {
          setFps((prev) => (Math.abs(prev - frameCount) >= 2 ? frameCount : prev));
          const calls = renderer.info.render.calls;
          setDrawCalls((prev) => (prev !== calls ? calls : prev));
        }
        frameCount = 0;
        fpsTimer = time;
      }

      // Update preset colors if changed
      const currentConfig = simState.current.preset;
      bodyMaterial.color.set(currentConfig.bodyColor);
      earMat.color.set(currentConfig.bodyColor);
      cheekMat.color.set(currentConfig.accentColor);
      ambientLight.intensity = currentConfig.ambientLight;

      furLayers.forEach((layer, idx) => {
        layer.visible = simState.current.enableFur;
        (layer.material as THREE.MeshStandardMaterial).color.set(currentConfig.furColor);
      });

      // Squash and stretch spring physics for "Boop"
      const springConstant = 0.18;
      const damping = 0.82;
      const displacement = 1.0 - simState.current.boopScale;
      simState.current.boopVelocity += displacement * springConstant;
      simState.current.boopVelocity *= damping;
      simState.current.boopScale += simState.current.boopVelocity;

      // Gentle floating hover
      const hover = Math.sin(time * 0.002) * 0.06;
      mochiGroup.position.y = hover;

      // Gentle rotation & spring scale
      const sY = simState.current.boopScale;
      const sXZ = 1.0 / Math.sqrt(Math.max(sY, 0.1));
      mochiGroup.scale.set(sXZ, sY, sXZ);
      mochiGroup.rotation.y = Math.sin(time * 0.001) * 0.15;

      // Rotate sparkles
      particleSystem.rotation.y = time * 0.0003;

      renderer.render(scene, camera);
    };

    animationFrameId = requestAnimationFrame(animate);

    // Resize handler
    const handleResize = () => {
      if (!container) return;
      const newW = container.clientWidth;
      const newH = container.clientHeight;
      camera.aspect = newW / newH;
      camera.updateProjectionMatrix();
      renderer.setSize(newW, newH);
    };
    window.addEventListener('resize', handleResize);

    // Cleanup
    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', handleResize);
      if (container && renderer.domElement) {
        container.removeChild(renderer.domElement);
      }
      bodyGeometry.dispose();
      bodyMaterial.dispose();
      furLayers.forEach((l) => {
        l.geometry.dispose();
        (l.material as THREE.Material).dispose();
      });
      eyeGeo.dispose();
      eyeMat.dispose();
      highlightGeo.dispose();
      highlightMat.dispose();
      cheekGeo.dispose();
      cheekMat.dispose();
      earGeo.dispose();
      earMat.dispose();
      particleGeo.dispose();
      particleMat.dispose();
      renderer.dispose();
    };
  }, [selectedPresetId]);

  return (
    <div className={`relative w-full h-full ${interactive ? 'min-h-[340px]' : ''} flex flex-col items-center justify-center rounded-2xl overflow-hidden bg-slate-900/60 border border-slate-800 shadow-xl backdrop-blur-sm`}>
      {/* Three.js Canvas Container */}
      <div
        ref={mountRef}
        onClick={triggerBoop}
        className="w-full h-full absolute inset-0 cursor-pointer select-none"
        title="Click to Boop Mochi-Puff!"
        data-testid="mochi-puff-canvas"
        role="img"
        aria-label="3D Mochi-Puff Companion Viewport. Click to Boop."
      />

      {/* Floating HUD controls */}
      {interactive && (
        <>
          {/* Top Diagnostics HUD */}
          <div className="absolute top-3 left-3 flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-950/70 border border-slate-800 text-[10px] font-mono text-slate-300 pointer-events-none backdrop-blur-md">
            <Activity className="w-3 h-3 text-emerald-400" />
            <span>{fps} FPS</span>
            <span className="text-slate-600">|</span>
            <span>{drawCalls} Calls</span>
            <span className="text-slate-600">|</span>
            <span className="text-pink-400">{currentPreset.name}</span>
          </div>

          {/* Top Right Boop Indicator */}
          <div className="absolute top-3 right-3 flex items-center gap-2">
            <button
              onClick={triggerBoop}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold tracking-wide border transition-all cursor-pointer ${
                isBooping
                  ? 'bg-pink-500 text-white border-pink-400 scale-95 shadow-lg shadow-pink-500/50'
                  : 'bg-slate-950/80 hover:bg-pink-500/20 text-pink-300 border-pink-500/40'
              }`}
              aria-label="Boop Mochi"
            >
              <Hand className="w-3.5 h-3.5" />
              <span>Boop Mochi!</span>
              {boopCount > 0 && (
                <span className="ml-1 px-1.5 py-0.2 rounded-full bg-pink-500/40 text-[10px]">
                  {boopCount}
                </span>
              )}
            </button>
          </div>

          {/* Bottom Presets Quick Bar */}
          <div className="absolute bottom-3 inset-x-3 flex items-center justify-between gap-2 overflow-x-auto p-1.5 rounded-xl bg-slate-950/80 border border-slate-800/90 backdrop-blur-md">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
              {presets.map((preset) => (
                <button
                  key={preset.id}
                  onClick={() => {
                    setSelectedPresetId(preset.id);
                    onPresetChange?.(preset.id);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap transition-all cursor-pointer ${
                    selectedPresetId === preset.id
                      ? 'bg-pink-500 text-white font-semibold shadow-md shadow-pink-500/30'
                      : 'bg-slate-900/90 text-slate-300 hover:text-white hover:bg-slate-800'
                  }`}
                  aria-label={`Select ${preset.name} Theme`}
                >
                  {preset.name}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 pl-2 border-l border-slate-800">
              <button
                onClick={() => setEnableFur(!enableFur)}
                className={`px-2 py-1 rounded-lg text-[10px] font-mono whitespace-nowrap transition-colors cursor-pointer ${
                  enableFur
                    ? 'bg-pink-500/20 text-pink-300 border border-pink-500/30'
                    : 'bg-slate-900 text-slate-400 border border-slate-800'
                }`}
                title="Toggle GPU Shell Fur"
                aria-label="Toggle GPU Shell Fur"
              >
                {enableFur ? 'GPU Fur ON' : 'Fur OFF'}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
