import type {Params} from './model';
import {sampleImage,type Raster} from './ditherArt';
const vertex=`#version 300 es
in vec2 position; out vec2 uv; void main(){uv=position*.5+.5;gl_Position=vec4(position,0.,1.);}`;
const fragment=`#version 300 es
precision highp float; in vec2 uv; out vec4 result; uniform sampler2D source; uniform int effect; uniform float amount; uniform float opacity; uniform vec2 resolution;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
void main(){vec4 original=texture(source,uv);vec4 c=original;
 if(effect==1){vec2 d=(1.+amount*5.)/resolution;c=(texture(source,uv)+texture(source,uv+vec2(d.x,0.))+texture(source,uv-vec2(d.x,0.))+texture(source,uv+vec2(0.,d.y))+texture(source,uv-vec2(0.,d.y)))/5.;}
 else if(effect==2){c.rgb+=vec3((hash(floor(uv*resolution))-0.5)*amount*.7);}
 else if(effect==3){float size=1.+floor(amount*15.);vec2 q=(floor(uv*resolution/size)*size+size*.5)/resolution;c=texture(source,q);}
 else if(effect==4){float levels=max(2.,floor(12.-amount*10.));c.rgb=floor(c.rgb*levels+.5)/levels;}
 else if(effect==5){c.rgb=(c.rgb-.5)*(0.3+amount*2.7)+.5;}
 else if(effect==6){float v=smoothstep(.2,.75,length(uv-.5));c.rgb*=1.-v*amount;}
 result=mix(original,clamp(c,0.,1.),opacity);}`;
const ids: Record<string, number> = {blur:1,grain:2,pixelate:3,posterize:4,contrast:5,vignette:6,dispersion:5,halftone:4,dither:4,swirl:1};
function compile(gl:WebGL2RenderingContext,type:number,source:string){const shader=gl.createShader(type);if(!shader)throw Error('Shader allocation failed');gl.shaderSource(shader,source);gl.compileShader(shader);if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){const message=gl.getShaderInfoLog(shader);gl.deleteShader(shader);throw Error(message||'Shader compilation failed')}return shader}
/** Apply separate shader passes to alternating textures, then return a PNG-backed preview. */
export function chromaArtwork(p:Params,input:Raster=sampleImage()){
 try{
  const canvas=document.createElement('canvas');canvas.width=input.width;canvas.height=input.height;const gl=canvas.getContext('webgl2',{preserveDrawingBuffer:true});if(!gl)throw Error('WebGL2 unavailable');
  const vs=compile(gl,gl.VERTEX_SHADER,vertex),fs=compile(gl,gl.FRAGMENT_SHADER,fragment),program=gl.createProgram();if(!program)throw Error('Program allocation failed');gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)||'Shader link failed');gl.useProgram(program);
  const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);const pos=gl.getAttribLocation(program,'position');gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
  const pixels=new Uint8Array(input.width*input.height*4);for(let i=0;i<input.data.length;i++){const row=Math.floor(i/input.width),column=i%input.width;const v=input.data[(input.height-1-row)*input.width+column];pixels[i*4]=v;pixels[i*4+1]=v;pixels[i*4+2]=v;pixels[i*4+3]=255}
  const textures=[gl.createTexture(),gl.createTexture()];const fbs=[gl.createFramebuffer(),gl.createFramebuffer()];for(let i=0;i<2;i++){gl.bindTexture(gl.TEXTURE_2D,textures[i]);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,input.width,input.height,0,gl.RGBA,gl.UNSIGNED_BYTE,i===0?pixels:null);gl.bindFramebuffer(gl.FRAMEBUFFER,fbs[i]);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,textures[i],0);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Framebuffer unavailable')}
  gl.viewport(0,0,input.width,input.height);gl.uniform1i(gl.getUniformLocation(program,'source'),0);gl.uniform2f(gl.getUniformLocation(program,'resolution'),input.width,input.height);let current=0;
  for(const effect of p.effects){if(!effect.enabled)continue;const next=1-current;gl.bindFramebuffer(gl.FRAMEBUFFER,fbs[next]);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,textures[current]);gl.uniform1i(gl.getUniformLocation(program,'effect'),ids[effect.kind]);gl.uniform1f(gl.getUniformLocation(program,'amount'),effect.amount);gl.uniform1f(gl.getUniformLocation(program,'opacity'),effect.opacity);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);current=next}
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindTexture(gl.TEXTURE_2D,textures[current]);gl.uniform1i(gl.getUniformLocation(program,'effect'),0);gl.uniform1f(gl.getUniformLocation(program,'opacity'),1);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);const url=canvas.toDataURL('image/png');for(const t of textures)gl.deleteTexture(t);for(const f of fbs)gl.deleteFramebuffer(f);gl.deleteBuffer(buffer);gl.deleteProgram(program);gl.deleteShader(vs);gl.deleteShader(fs);gl.getExtension('WEBGL_lose_context')?.loseContext();
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="0 0 1000 1000"><rect width="1000" height="1000" fill="#161616"/><image href="${url}" width="1000" height="1000" preserveAspectRatio="xMidYMid meet"/></svg>`;
 }catch(error){const message=error instanceof Error?error.message:'Rendering unavailable';return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="0 0 1000 1000"><rect width="1000" height="1000" fill="#181818"/><text x="500" y="500" text-anchor="middle" fill="white" font-size="25">WebGL2 unavailable: ${message.replace(/[&<>]/g,'')}</text></svg>`}
}
