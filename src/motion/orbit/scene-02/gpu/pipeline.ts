// All meshes are immutable. Instance attributes describe a grain or one strand
// segment; the four strip vertices are generated from gl_VertexID.
export function pipeline(gl: WebGL2RenderingContext) {
  const programs: WebGLProgram[] = [];
  const buffers: WebGLBuffer[] = [];
  const arrays: WebGLVertexArrayObject[] = [];
  const textures: WebGLTexture[] = [];

  function shader(type: number, source: string) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, "#version 300 es\nprecision highp float;\n" + source);
    gl.compileShader(shader);
    return shader;
  }

  function program(vertex: string, fragment: string) {
    const handle = gl.createProgram()!;
    programs.push(handle);
    const vs = shader(gl.VERTEX_SHADER, vertex);
    const fs = shader(gl.FRAGMENT_SHADER, fragment);
    gl.attachShader(handle, vs);
    gl.attachShader(handle, fs);
    gl.linkProgram(handle);
    gl.deleteShader(vs);
    gl.deleteShader(fs);

    const uniforms = new Map<string, WebGLUniformLocation | null>();
    function loc(name: string) {
      if (!uniforms.has(name)) uniforms.set(name, gl.getUniformLocation(handle, name));
      return uniforms.get(name)!;
    }
    function mesh(data: Float32Array, stride: number, repeats = 1) {
      const vao = gl.createVertexArray()!;
      arrays.push(vao);
      const buffer = gl.createBuffer()!;
      buffers.push(buffer);
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      for (let i = 0; i < stride; i += 4) {
        gl.enableVertexAttribArray(i / 4);
        gl.vertexAttribPointer(i / 4, Math.min(4, stride - i), gl.FLOAT, false, stride * 4, i * 4);
        gl.vertexAttribDivisor(i / 4, repeats);
      }
      gl.bindVertexArray(null);
      return (count = data.length / stride * repeats) => {
        gl.bindVertexArray(vao);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
      };
    }
    return {
      mesh,
      // Full-screen and planet quads use only gl_VertexID.
      quad() {
        gl.bindVertexArray(null);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      },
      use(matrix: DOMMatrixReadOnly) {
        gl.useProgram(handle);
        gl.uniform4f(loc("basis"), matrix.a, matrix.b, matrix.c, matrix.d);
        gl.uniform4f(loc("viewport"), matrix.e, matrix.f, 2/gl.drawingBufferWidth, -2/gl.drawingBufferHeight);
      },
      one: (name: string, x: number) => gl.uniform1f(loc(name), x),
      slot: (name: string, unit: number) => gl.uniform1i(loc(name), unit),
      two: (name: string, x: number, y: number) => gl.uniform2f(loc(name), x, y),
      three: (name: string, x: number, y: number, z: number) => gl.uniform3f(loc(name), x, y, z),
      four: (name: string, x: number, y: number, z: number, w: number) => gl.uniform4f(loc(name), x, y, z, w),
      color: (name: string, hex: string) => {
        const n = parseInt(hex.slice(1), 16);
        gl.uniform3f(loc(name), (n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
      },
    };
  }
  // The planet's map (unit 0, wraps around the equator) or one row of ring
  // densities by radius (unit 1).
  function texture(source: HTMLImageElement | Uint8Array<ArrayBuffer>, unit = 0) {
    const texture = gl.createTexture()!;
    textures.push(texture);
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    const row = source instanceof Uint8Array;
    if (row) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, source.length / 4, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, source);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, row ? gl.CLAMP_TO_EDGE : gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.activeTexture(gl.TEXTURE0);
  }
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  function ready() {
    if (parallel && programs.some(p => !gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR))) return false;
    for (const p of programs) {
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
        const log = gl.getAttachedShaders(p)?.map(s => gl.getShaderInfoLog(s)).join("\n");
        throw new Error(log || gl.getProgramInfoLog(p) || "WebGL shader linking failed");
      }
    }
    return true;
  }
  function dispose() {
    for (const vao of arrays) gl.deleteVertexArray(vao);
    for (const vbo of buffers) gl.deleteBuffer(vbo);
    for (const texture of textures) gl.deleteTexture(texture);
    for (const program of programs) gl.deleteProgram(program);
  }
  return { program, texture, ready, dispose };
}
export type Pipeline = ReturnType<typeof pipeline>;

// Canvas coordinates, including the camera's translation, rotation and DPR.
// Quads have a half-pixel fringe for antialiasing without a multisample buffer.
export const vertexBase = `
uniform vec4 basis, viewport;
out vec2 local;
flat out vec2 extent;
flat out vec4 tint;
flat out int mode;
vec2 corner() { return vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0; }
vec2 pixel(vec2 p) { return mat2(basis.xy,basis.zw)*p + viewport.xy; }
vec4 clip(vec2 p) { return vec4(p * viewport.zw + vec2(-1.,1.), 0., 1.); }
mat2 rotate2(float a) { float c=cos(a),s=sin(a); return mat2(c,s,-s,c); }
float ease(float a,float b,float x) {
  float t=clamp((x-a)/(b-a),0.,1.);
  return t*t*t*(10.+t*(6.*t-15.));
}
void skipVertex() { gl_Position = vec4(2.,2.,0.,1.); }
void quad(vec2 center,vec2 halfSize,vec2 axis,vec3 rgb,float power,int kind) {
  mode=kind;
  tint=vec4(rgb,clamp(power,0.,1.));
  extent=halfSize;
  local=corner()*(halfSize+vec2(.5));
  gl_Position=clip(center+mat2(axis,vec2(-axis.y,axis.x))*local);
}
void dotAt(vec2 pos,float size,vec3 rgb,float power,bool glow) {
  float scale=length(basis.xy);
  vec2 center=glow?pos:pos+vec2(size*.5);
  quad(pixel(center),vec2(size*.5*scale),basis.xy/scale,rgb,power,glow?1:0);
}
void stroke(vec2 a,vec2 b,float width,vec3 rgb,float power) {
  vec2 delta=pixel(b)-pixel(a);
  float l=length(delta);
  if(l<.0001){skipVertex();return;}
  quad(pixel((a+b)*.5), vec2(l,width*length(basis.xy))*.5,delta/l,rgb,power,0);
}
`;

export const particleFragment = `
in vec2 local;
flat in vec2 extent;
flat in vec4 tint;
flat in int mode;
out vec4 color;
void main(){
  if(mode==1){
    float d=length(local)/extent.x;
    vec3 rgb=mix(vec3(1.),tint.rgb,min(1.,d/.06));
    float a=d<.06?1.:d<.17?mix(1.,.502,(d-.06)/.11):
      d<.44?mix(.502,.133,(d-.17)/.27):.133*max(0.,1.-(d-.44)/.56);
    color=vec4(rgb,1.)*(a*tint.a);
  }else{
    vec2 coverage=clamp(extent-abs(local)+.5,vec2(0.),min(vec2(1.),extent*2.));
    color=vec4(tint.rgb,1.)*(coverage.x*coverage.y*tint.a);
  }
}
`;
