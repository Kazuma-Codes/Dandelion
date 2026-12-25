import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { CinematicLensShader } from '../shaders/cinematicPost';
import { Meadow } from '../environment/Meadow';
import { GrassSystem } from '../vegetation/GrassSystem';
import { DandelionSystem } from '../vegetation/DandelionSystem';
import { Timeline, MeadowPhase } from '../animation/Timeline';
import { WindField } from '../animation/WindField';
import { InteractionController } from '../animation/InteractionController';
import { AudioManager, AudioStateSnapshot } from '../audio/AudioManager';
import { AdaptiveResolutionController, detectQualityProfile } from '../utils/performance';
import { useScrollProgress } from '../hooks/useScrollProgress';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { IntroScreen } from './IntroScreen';
import { AudioControls } from './AudioControls';
import { ScrollIndicator } from './ScrollIndicator';
import { ReplayControl } from './ReplayControl';

export const Experience: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useScrollProgress();
  const reducedMotion = useReducedMotion();

  const [entered, setEntered] = useState(false);
  const [motionPaused, setMotionPaused] = useState(false);
  const [webglError, setWebglError] = useState(false);
  const [hudState, setHudState] = useState<{ progress: number; phase: MeadowPhase }>({
    progress: 0,
    phase: 'morning',
  });

  const audioManagerRef = useRef<AudioManager | null>(null);
  const [audioSnapshot, setAudioSnapshot] = useState<AudioStateSnapshot>({
    musicStatus: 'idle',
    musicMuted: false,
    musicVolume: 0.72,
    ambientEnabled: true,
    ambientVolume: 0.55,
  });

  const motionPausedRef = useRef(motionPaused);
  const reducedMotionRef = useRef(reducedMotion);
  useEffect(() => {
    motionPausedRef.current = motionPaused;
  }, [motionPaused]);
  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    const manager = new AudioManager();
    audioManagerRef.current = manager;
    const unsub = manager.subscribe(setAudioSnapshot);
    return () => {
      unsub();
      manager.dispose();
      audioManagerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const quality = detectQualityProfile();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !quality.isMobile,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setWebglError(true);
      return;
    }
    renderer.setPixelRatio(quality.pixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(
      45,
      window.innerWidth / window.innerHeight,
      0.1,
      260
    );
    camera.position.set(0, 1.15, 7.2);

    // Soft highlight halation + photographic lens finishing + ACES filmic tone mapping
    const initW = window.innerWidth;
    const initH = window.innerHeight;
    const composer = new EffectComposer(renderer);
    composer.setPixelRatio(quality.pixelRatio);
    composer.setSize(initW, initH);

    const renderPass = new RenderPass(scene, camera);
    const bloomPass = quality.enableBloom
      ? new UnrealBloomPass(
          new THREE.Vector2(Math.floor(initW * 0.5), Math.floor(initH * 0.5)),
          0.2,
          0.58,
          0.86
        )
      : null;
    const lensPass = new ShaderPass(CinematicLensShader);
    lensPass.uniforms.uResolution.value.set(initW * quality.pixelRatio, initH * quality.pixelRatio);
    const outputPass = new OutputPass();

    composer.addPass(renderPass);
    if (bloomPass) composer.addPass(bloomPass);
    composer.addPass(lensPass);
    composer.addPass(outputPass);

    // Core world systems
    const timeline = new Timeline();
    const wind = new WindField();
    const meadow = new Meadow(quality);
    const grass = new GrassSystem(quality.grassCount, quality.farGrassCount);
    const dandelions = new DandelionSystem(quality);
    const adaptiveRes = new AdaptiveResolutionController(quality.pixelRatio, 0.85);

    scene.add(meadow.group);
    scene.add(grass.group);
    scene.add(dandelions.group);

    let elapsed = 0;
    const interaction = new InteractionController(renderer.domElement, camera, (worldPoint, ray) => {
      const outcome = dandelions.handleTap(worldPoint, ray, wind, elapsed);
      if (outcome === 'burst') {
        audioManagerRef.current?.ambient.playSeedDispersal();
      }
    });

    const handleResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer.setSize(w, h);
      if (bloomPass) bloomPass.setSize(Math.floor(w * 0.5), Math.floor(h * 0.5));
      const pr = renderer.getPixelRatio();
      lensPass.uniforms.uResolution.value.set(w * pr, h * pr);
    };
    window.addEventListener('resize', handleResize, { passive: true });

    const handleContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost, false);

    const clock = new THREE.Clock();
    const lookTarget = new THREE.Vector3(0, 0.85, -4);
    let lastHudUpdate = 0;
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (document.hidden) {
        clock.getDelta();
        return;
      }
      const rawDelta = Math.min(0.05, clock.getDelta());
      const motionScale = motionPausedRef.current ? 0.0 : reducedMotionRef.current ? 0.25 : 1.0;
      const simDelta = rawDelta * (motionPausedRef.current ? 0.05 : 1.0);
      elapsed += simDelta * (reducedMotionRef.current ? 0.4 : 1.0);

      // Frame-rate independent silky exponential damping for scroll & camera motion
      const sp = scrollRef.current;
      sp.current += (sp.target - sp.current) * (1 - Math.exp(-5.4 * rawDelta));
      const tState = timeline.update(sp.current);

      // Update adaptive DPR on slow devices
      const nextRatio = adaptiveRes.update(rawDelta);
      if (nextRatio !== null) {
        renderer.setPixelRatio(nextRatio);
        composer.setPixelRatio(nextRatio);
        lensPass.uniforms.uResolution.value.set(window.innerWidth * nextRatio, window.innerHeight * nextRatio);
      }

      // Gentle breathing camera parallax + subtle scroll drift
      const parallaxX = interaction.pointer.active ? interaction.pointer.ndc.x * 0.22 * motionScale : 0;
      const parallaxY = interaction.pointer.active ? interaction.pointer.ndc.y * 0.08 * motionScale : 0;
      const breathX = Math.sin(elapsed * 0.22) * 0.08 * motionScale;
      const breathY = Math.cos(elapsed * 0.31) * 0.03 * motionScale;

      const camPosEase = 1 - Math.exp(-4.2 * rawDelta);
      const camZoomEase = 1 - Math.exp(-4.8 * rawDelta);
      camera.position.x = THREE.MathUtils.lerp(camera.position.x, parallaxX + breathX, camPosEase);
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, tState.cameraHeight + parallaxY + breathY, camPosEase);
      camera.position.z = THREE.MathUtils.lerp(camera.position.z, tState.cameraZ, camZoomEase);

      // Adapt FOV gracefully on portrait mobile screens so foreground blooms stay framed
      const portraitBoost = camera.aspect < 1.0 ? Math.min(18, (1.0 - camera.aspect) * 26) : 0;
      const targetFov = tState.cameraFov + portraitBoost;
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov = targetFov;
        camera.updateProjectionMatrix();
      }

      lookTarget.set(parallaxX * 0.6, tState.cameraLookY + parallaxY * 0.4, -3.5);
      camera.lookAt(lookTarget);

      // Update simulation layers
      wind.update(elapsed, rawDelta, tState.windStrength, motionScale);
      interaction.update(rawDelta);
      meadow.update(tState, elapsed, renderer, scene);
      grass.update(tState, wind, interaction.pointer.smoothWorld, interaction.pointer.active, elapsed);
      dandelions.update(
        Math.max(0.008, simDelta),
        elapsed,
        tState,
        wind,
        interaction.pointer.smoothWorld,
        interaction.pointer.velocity,
        interaction.pointer.ray,
        interaction.pointer.active
      );

      // Keep daytime flowers crisp; gentle soft bloom at sunset & night moonlight
      if (bloomPass) {
        bloomPass.strength = 0.13 + (1 - Math.max(0, tState.sunDirection.y)) * 0.18;
      }
      lensPass.uniforms.uTime.value = elapsed;

      audioManagerRef.current?.ambient.update(tState.ambientAudioWind, tState.ambientAudioRustle, elapsed);

      composer.render();

      // Throttle React HUD updates (~10Hz) so rendering never stalls on React state
      const now = performance.now();
      if (now - lastHudUpdate > 90) {
        lastHudUpdate = now;
        setHudState((prev) =>
          Math.abs(prev.progress - tState.progress) > 0.002 || prev.phase !== tState.phase
            ? { progress: tState.progress, phase: tState.phase }
            : prev
        );
      }
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      interaction.dispose();
      meadow.dispose();
      grass.dispose();
      dandelions.dispose();
      composer.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [scrollRef]);

  const handleEnter = (withAudio: boolean) => {
    setEntered(true);
    audioManagerRef.current?.startExperience(withAudio);
  };

  const handleReplay = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const showEnding = entered && hudState.progress > 0.92;

  if (webglError) {
    return (
      <main className="webgl-fallback">
        <h1>DANDELIONS</h1>
        <p>Your browser could not start 3D graphics (WebGL). Try opening this link in Safari or Chrome.</p>
      </main>
    );
  }

  return (
    <div className="experience-root">
      {/* Fixed fullscreen WebGL living meadow canvas */}
      <div ref={containerRef} className="canvas-host" aria-hidden="true" />

      {/* Gentle atmospheric vignette for cinematic depth */}
      <div className="cinematic-vignette" aria-hidden="true" />

      {/* Minimal opening screen */}
      <IntroScreen visible={!entered} onEnter={handleEnter} />

      {/* Minimal scroll progress & whisper-quiet phase label */}
      <ScrollIndicator progress={hudState.progress} phase={hudState.phase} entered={entered} />

      {/* Compact corner audio & motion controls */}
      {entered && audioManagerRef.current && (
        <AudioControls
          manager={audioManagerRef.current}
          snapshot={audioSnapshot}
          motionPaused={motionPaused}
          onToggleMotion={() => setMotionPaused((v) => !v)}
        />
      )}

      {/* Peaceful night ending message + discreet replay control */}
      <ReplayControl visible={showEnding} onReplay={handleReplay} />

      {/* Native scroll runway driving the continuous 0 -> 1 life cycle */}
      <main className="scroll-runway" aria-label="Scroll through the dandelion meadow lifecycle" />
    </div>
  );
};
