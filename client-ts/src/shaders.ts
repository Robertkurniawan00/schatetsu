// ============================================================================
// SCHATETSU — Custom GLSL Shaders for Three.js WebGL Engine
// Animated Seigaiha (Sacred Wave) & Golden Aura Backdrop Shader
// ============================================================================

export const SHADERS = {
  sakuraWaveVertex: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,

  sakuraWaveFragment: /* glsl */ `
    uniform float uTime;
    uniform float uPulse;
    varying vec2 vUv;

    void main() {
      vec2 p = vUv * 2.0 - 1.0;
      float r = length(p);

      // Japanese Seigaiha concentric wave resonance
      float wave = sin(r * 14.0 - uTime * 1.4) * 0.5 + 0.5;
      float horiz = sin(p.x * 8.0 + uTime * 0.7) * cos(p.y * 6.0 - uTime * 0.5);

      vec3 navy = vec3(0.039, 0.055, 0.102);
      vec3 gold = vec3(1.0, 0.84, 0.0);
      vec3 sakura = vec3(0.95, 0.38, 0.62);

      float goldMask = smoothstep(0.75, 1.0, wave) * (1.0 - smoothstep(0.15, 1.1, r));
      float sakuraMask = smoothstep(0.4, 0.95, horiz) * 0.18;

      vec3 col = navy + gold * goldMask * (0.14 + uPulse * 0.08) + sakura * sakuraMask;
      gl_FragColor = vec4(col, 0.55);
    }
  `,
};
