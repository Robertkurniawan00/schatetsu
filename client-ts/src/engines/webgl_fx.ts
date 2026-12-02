// ============================================================================
// SCHATETSU — GPU WebGL Shader VFX Engine
// Compiles SHADERS.sakuraWaveVertex / Fragment onto a hardware-accelerated layer
// ============================================================================

import { SHADERS } from '../shaders';

/**
 * Hardware-accelerated WebGL backdrop shader renderer with graceful fallback.
 */
export class WebGLAuraEngine {
  private gl: WebGLRenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private uTimeLoc: WebGLUniformLocation | null = null;
  private uPulseLoc: WebGLUniformLocation | null = null;
  private active = false;

  mount(canvas: HTMLCanvasElement | null): boolean {
    if (!canvas) return false;
    try {
      const gl = canvas.getContext('webgl2', { alpha: true }) || canvas.getContext('webgl', { alpha: true });
      if (!gl) return false;

      const vs = this.compileShader(gl, gl.VERTEX_SHADER, SHADERS.sakuraWaveVertex);
      const fs = this.compileShader(gl, gl.FRAGMENT_SHADER, SHADERS.sakuraWaveFragment);
      if (!vs || !fs) return false;

      const prog = gl.createProgram();
      if (!prog) return false;
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;

      // Full-screen quad with position + vec2 UV compatible attributes
      const verts = new Float32Array([
        -1, -1, 0, 0,
        1, -1, 1, 0,
        -1, 1, 0, 1,
        1, 1, 1, 1,
      ]);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);

      gl.useProgram(prog);
      this.uTimeLoc = gl.getUniformLocation(prog, 'uTime');
      this.uPulseLoc = gl.getUniformLocation(prog, 'uPulse');

      const posAttr = gl.getAttribLocation(prog, 'position');
      const uvAttr = gl.getAttribLocation(prog, 'uv');
      if (posAttr >= 0) {
        gl.enableVertexAttribArray(posAttr);
        gl.vertexAttribPointer(posAttr, 2, gl.FLOAT, false, 16, 0);
      }
      if (uvAttr >= 0) {
        gl.enableVertexAttribArray(uvAttr);
        gl.vertexAttribPointer(uvAttr, 2, gl.FLOAT, false, 16, 8);
      }

      this.gl = gl;
      this.program = prog;
      this.active = true;
      return true;
    } catch {
      this.active = false;
      return false;
    }
  }

  private compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
    // Prefix standard attributes for raw WebGL context compatibility
    const fullSrc =
      type === gl.VERTEX_SHADER
        ? `attribute vec3 position;\nattribute vec2 uv;\nuniform mat4 projectionMatrix;\nuniform mat4 modelViewMatrix;\n` +
          src.replace(
            'gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
            'gl_Position = vec4(position.xy, 0.0, 1.0);',
          )
        : `precision mediump float;\n` + src;

    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, fullSrc);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  render(timeSec: number, pulse: number, width: number, height: number): void {
    if (!this.active || !this.gl || !this.program) return;
    const gl = this.gl;
    if (gl.canvas.width !== width || gl.canvas.height !== height) {
      gl.canvas.width = width;
      gl.canvas.height = height;
    }
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.program);
    if (this.uTimeLoc) gl.uniform1f(this.uTimeLoc, timeSec);
    if (this.uPulseLoc) gl.uniform1f(this.uPulseLoc, pulse);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  isActive(): boolean {
    return this.active;
  }
}
