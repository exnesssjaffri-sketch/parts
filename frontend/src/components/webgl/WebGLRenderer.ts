/**
 * WebGLRenderer — Minimal WebGL renderer for the AutoMarts procedural engine.
 * No external dependencies. Pure WebGL 1.0.
 */

import { Mat4, Vec3, perspective, lookAt, rotateX, rotateY, rotateZ, translate, scale, multiply, identity, normalMat3 } from './Math3D';
import { MeshData } from './EngineGeometry';
import { VERT_SRC, FRAG_SRC } from './Shaders';

export interface Material {
  ambient: [number, number, number];
  diffuse: [number, number, number];
  specular: [number, number, number];
  shininess: number;
  opacity: number;
}

export const MATERIALS: Record<string, Material> = {
  graphite: {
    ambient: [0.15, 0.15, 0.16],
    diffuse: [0.22, 0.22, 0.24],
    specular: [0.4, 0.4, 0.42],
    shininess: 40,
    opacity: 1.0,
  },
  aluminum: {
    ambient: [0.25, 0.25, 0.28],
    diffuse: [0.55, 0.55, 0.6],
    specular: [0.7, 0.7, 0.75],
    shininess: 60,
    opacity: 1.0,
  },
  darkSteel: {
    ambient: [0.1, 0.1, 0.12],
    diffuse: [0.18, 0.18, 0.2],
    specular: [0.35, 0.35, 0.38],
    shininess: 30,
    opacity: 1.0,
  },
  redAccent: {
    ambient: [0.35, 0.05, 0.05],
    diffuse: [0.75, 0.12, 0.12],
    specular: [0.5, 0.15, 0.15],
    shininess: 50,
    opacity: 1.0,
  },
  boltMetal: {
    ambient: [0.2, 0.2, 0.22],
    diffuse: [0.4, 0.4, 0.45],
    specular: [0.6, 0.6, 0.65],
    shininess: 80,
    opacity: 1.0,
  },
};

export class WebGLRenderer {
  private gl: WebGLRenderingContext;
  private program: WebGLProgram;
  private posLoc: number;
  private nrmLoc: number;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};
  private vbo: WebGLBuffer | null = null;
  private nbo: WebGLBuffer | null = null;
  private ibo: WebGLBuffer | null = null;
  private indexCount = 0;
  private disposed = false;
  private rafId: number | null = null;
  private contextLost = false;

  constructor(canvas: HTMLCanvasElement) {
    const gl = (
      canvas.getContext('webgl', {
        antialias: true,
        alpha: false,
        depth: true,
        powerPreference: 'high-performance',
      }) || canvas.getContext('experimental-webgl', { antialias: true, alpha: false, depth: true })
    ) as WebGLRenderingContext;
    if (!gl) {
      throw new Error('WebGL not supported on this device');
    }
    this.gl = gl;

    // Context loss handling
    canvas.addEventListener('webglcontextlost', this.onContextLost);
    canvas.addEventListener('webglcontextrestored', this.onContextRestored);

    // Compile shaders
    const vs = this.compileShader(gl.VERTEX_SHADER, VERT_SRC);
    const fs = this.compileShader(gl.FRAGMENT_SHADER, FRAG_SRC);
    this.program = gl.createProgram()!;
    gl.attachShader(this.program, vs);
    gl.attachShader(this.program, fs);
    gl.linkProgram(this.program);
    if (!gl.getProgramParameter(this.program, gl.LINK_STATUS)) {
      throw new Error('Shader link failed: ' + gl.getProgramInfoLog(this.program));
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);

    gl.useProgram(this.program);

    // Get locations
    this.posLoc = gl.getAttribLocation(this.program, 'aPosition');
    this.nrmLoc = gl.getAttribLocation(this.program, 'aNormal');
    const uniformNames = [
      'uProjection', 'uModelView', 'uModel',
      'uLightDir', 'uCamPos',
      'uAmbient', 'uDiffuse', 'uSpecular', 'uShininess', 'uOpacity',
    ];
    for (const name of uniformNames) {
      this.uniforms[name] = gl.getUniformLocation(this.program, name);
    }

    // Enable depth test and culling
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.frontFace(gl.CCW);
  }

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  };

  private onContextRestored = () => {
    this.contextLost = false;
    this.setupBuffer();
  };

  private compileShader(type: number, src: string): WebGLShader {
    const gl = this.gl;
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error('Shader compile failed: ' + log);
    }
    return shader;
  }

  loadGeometry(mesh: MeshData): void {
    const gl = this.gl;
    this.indexCount = mesh.indices.length;

    if (this.vbo) gl.deleteBuffer(this.vbo);
    if (this.nbo) gl.deleteBuffer(this.nbo);
    if (this.ibo) gl.deleteBuffer(this.ibo);

    this.vbo = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.positions), gl.STATIC_DRAW);

    this.nbo = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.nbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.normals), gl.STATIC_DRAW);

    this.ibo = gl.createBuffer()!;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(mesh.indices), gl.STATIC_DRAW);

    this.setupBuffer();
  }

  private setupBuffer(): void {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.enableVertexAttribArray(this.posLoc);
    gl.vertexAttribPointer(this.posLoc, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.nbo);
    gl.enableVertexAttribArray(this.nrmLoc);
    gl.vertexAttribPointer(this.nrmLoc, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
  }

  render(
    projection: Mat4,
    view: Mat4,
    model: Mat4,
    camPos: Vec3,
    lightDir: Vec3,
    material: Material,
  ): void {
    if (this.contextLost || this.disposed) return;
    const gl = this.gl;
    gl.useProgram(this.program);

    // Set uniforms
    gl.uniformMatrix4fv(this.uniforms['uProjection'], false, new Float32Array(projection));
    const modelView = multiply(view, model);
    gl.uniformMatrix4fv(this.uniforms['uModelView'], false, new Float32Array(modelView));
    gl.uniformMatrix4fv(this.uniforms['uModel'], false, new Float32Array(model));
    gl.uniform3f(this.uniforms['uLightDir'], lightDir[0], lightDir[1], lightDir[2]);
    gl.uniform3f(this.uniforms['uCamPos'], camPos[0], camPos[1], camPos[2]);
    gl.uniform3f(this.uniforms['uAmbient'], material.ambient[0], material.ambient[1], material.ambient[2]);
    gl.uniform3f(this.uniforms['uDiffuse'], material.diffuse[0], material.diffuse[1], material.diffuse[2]);
    gl.uniform3f(this.uniforms['uSpecular'], material.specular[0], material.specular[1], material.specular[2]);
    gl.uniform1f(this.uniforms['uShininess'], material.shininess);
    gl.uniform1f(this.uniforms['uOpacity'], material.opacity);

    gl.drawElements(gl.TRIANGLES, this.indexCount, gl.UNSIGNED_SHORT, 0);
  }

  requestAnimationFrame(cb: () => void): number {
    return requestAnimationFrame(cb);
  }

  cancelAnimationFrame(id: number): void {
    cancelAnimationFrame(id);
  }

  clear(color: [number, number, number]): void {
    const gl = this.gl;
    gl.clearColor(color[0], color[1], color[2], 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  }

  resize(width: number, height: number): void {
    const gl = this.gl;
    gl.viewport(0, 0, width, height);
  }

  getContextLost(): boolean {
    return this.contextLost;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);

    const gl = this.gl;
    if (this.vbo) gl.deleteBuffer(this.vbo);
    if (this.nbo) gl.deleteBuffer(this.nbo);
    if (this.ibo) gl.deleteBuffer(this.ibo);
    gl.deleteProgram(this.program);

    const canvas = gl.canvas as HTMLCanvasElement;
    canvas.removeEventListener('webglcontextlost', this.onContextLost);
    canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
  }
}

export { perspective, lookAt, rotateX, rotateY, rotateZ, translate, scale, multiply, identity, normalMat3 };
export type { Mat4, Vec3 };
