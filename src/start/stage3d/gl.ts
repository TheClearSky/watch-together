/**
 * The little WebGL 2 the start page's first screen needs: a context, programs
 * that compile in the background, textures and half-float targets. Small on
 * purpose: a full 3D library costs a phone more to load than everything else
 * on the page, and these effects are a handful of flat passes.
 */

type Gl = WebGL2RenderingContext;

/**
 * A transparent context, or null where the page should stay as it is: no
 * WebGL 2, or one drawn by the processor (software rendering would take the
 * time the controls need).
 */
function openGl(canvas: HTMLCanvasElement): Gl | null {
  try {
    return canvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'low-power',
      failIfMajorPerformanceCaveat: true,
    });
  } catch {
    return null;
  }
}

/** Gives the context's memory back now, not at the next garbage collection. */
function closeGl(gl: Gl): void {
  gl.getExtension('WEBGL_lose_context')?.loseContext();
}

const HEADER = '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\n';

/** One triangle over the whole target, without buffers. `vUv` is 0..1, bottom-left first. */
const FULL_SCREEN = /* glsl */ `
out vec2 vUv;
void main(){ vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2)); vUv=p; gl_Position=vec4(p*2.-1.,0.,1.); }`;

type Program = {
  use(): void;
  set(name: string, ...values: number[]): void;
  setInt(name: string, value: number): void;
  texture(name: string, unit: number, texture: WebGLTexture): void;
  attribute(name: string): number;
  dispose(): void;
};

/**
 * Compiles and links a program without holding the page: the browser compiles
 * in the background where it can, and the result is only asked for once it is
 * there.
 */
async function program(gl: Gl, vertex: string, fragment: string): Promise<Program> {
  const handle = gl.createProgram();
  const shaders = [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ].map(([type, source]) => {
    const shader = gl.createShader(type as number)!;
    gl.shaderSource(shader, HEADER + source);
    gl.compileShader(shader);
    gl.attachShader(handle, shader);
    return shader;
  });
  gl.linkProgram(handle);
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  if (parallel) {
    while (!gl.isContextLost() && !gl.getProgramParameter(handle, parallel.COMPLETION_STATUS_KHR)) await new Promise((resolve) => setTimeout(resolve, 12));
  }
  if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) {
    const log = shaders.map((shader) => gl.getShaderInfoLog(shader)).join('\n');
    throw new Error(`shader: ${gl.getProgramInfoLog(handle) ?? ''}\n${log}`);
  }
  for (const shader of shaders) gl.deleteShader(shader);

  const places = new Map<string, WebGLUniformLocation | null>();
  const at = (name: string) => {
    let place = places.get(name);
    if (place === undefined) {
      place = gl.getUniformLocation(handle, name);
      places.set(name, place);
    }
    return place;
  };
  return {
    use: () => gl.useProgram(handle),
    set(name, ...v) {
      if (v.length === 1) gl.uniform1f(at(name), v[0]);
      else if (v.length === 2) gl.uniform2f(at(name), v[0], v[1]);
      else if (v.length === 3) gl.uniform3f(at(name), v[0], v[1], v[2]);
      else gl.uniform4f(at(name), v[0], v[1], v[2], v[3]);
    },
    setInt: (name, value) => gl.uniform1i(at(name), value),
    texture(name, unit, texture) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(at(name), unit);
    },
    attribute: (name) => gl.getAttribLocation(handle, name),
    dispose: () => gl.deleteProgram(handle),
  };
}

type Target = { texture: WebGLTexture; width: number; height: number; bind(): void; dispose(): void };

/** An off-screen buffer. Throws where the browser cannot draw into one of this kind. */
function target(gl: Gl, width: number, height: number, kind: { format: number; type: number; filter: number }): Target {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, kind.format, width, height, 0, gl.RGBA, kind.type, null);
  for (const [key, value] of [
    [gl.TEXTURE_MIN_FILTER, kind.filter],
    [gl.TEXTURE_MAG_FILTER, kind.filter],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
  ])
    gl.texParameteri(gl.TEXTURE_2D, key, value);
  const frame = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  const complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  if (!complete) throw new Error('this browser cannot draw into a half-float buffer');
  return {
    texture,
    width,
    height,
    bind() {
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.viewport(0, 0, width, height);
    },
    dispose() {
      gl.deleteFramebuffer(frame);
      gl.deleteTexture(texture);
    },
  };
}

/** A half-float buffer, read with smoothing. */
function halfTarget(gl: Gl, width: number, height: number): Target {
  if (!gl.getExtension('EXT_color_buffer_float')) gl.getExtension('EXT_color_buffer_half_float');
  return target(gl, width, height, { format: gl.RGBA16F, type: gl.HALF_FLOAT, filter: gl.LINEAR });
}

/** A picture as a texture with mipmaps, first row at the top of the picture. */
function pictureTexture(gl: Gl, picture: TexImageSource): WebGLTexture {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
  if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(4, gl.getParameter(sharp.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number));
  return texture;
}

/** The canvas itself, cleared to transparent. */
function bindScreen(gl: Gl): void {
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
}

/** Value noise the effects share: a whole-number scramble, so a phone and a desktop draw the same paper. */
const NOISE = /* glsl */ `
uint scramble(uint h){ h=(h^(h>>15))*2654435761u; h=(h^(h>>13))*2654435761u; return h^(h>>16); }
uint seed2(vec2 p){ uvec2 q=floatBitsToUint(p); return scramble(q.x+scramble(q.y+77u)); }
float unit(uint h){ return float(h>>8)/16777216.; }
float hash12(vec2 p){ return unit(seed2(p)); }
vec2 hash22(vec2 p){ uint h=seed2(p); return vec2(unit(h),unit(scramble(h+1u))); }
float hash13(vec3 p){ return unit(scramble(floatBitsToUint(p.z)+seed2(p.xy))); }
float vnoise2(vec2 x){ vec2 i=floor(x), f=fract(x); vec2 u=f*f*(3.-2.*f);
  return mix(mix(hash12(i),hash12(i+vec2(1,0)),u.x), mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),u.x), u.y); }
float vnoise3(vec3 x){ vec3 i=floor(x), f=fract(x); vec3 u=f*f*(3.-2.*f);
  return mix(mix(mix(hash13(i),hash13(i+vec3(1,0,0)),u.x), mix(hash13(i+vec3(0,1,0)),hash13(i+vec3(1,1,0)),u.x),u.y),
             mix(mix(hash13(i+vec3(0,0,1)),hash13(i+vec3(1,0,1)),u.x), mix(hash13(i+vec3(0,1,1)),hash13(i+vec3(1,1,1)),u.x),u.y), u.z); }
float fbm2(vec2 p){ float a=.5, s=0.; for(int i=0;i<5;i++){ s+=a*vnoise2(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }
`;

export { bindScreen, closeGl, FULL_SCREEN, halfTarget, NOISE, openGl, pictureTexture, program, target };
export type { Gl, Program, Target };
