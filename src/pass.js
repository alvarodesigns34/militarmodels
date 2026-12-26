// Piezas comunes del trazador: triángulo a pantalla completa, sucesión de Halton y GLSL compartido por los suelos.
import * as THREE from 'three';

const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,1.,1.); }';
let tri = null;
const triangle = () => {
  if (tri) return tri;
  tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  return tri;
};

export class Pass {
  constructor(fs, uniforms = {}, o = {}) {
    this.m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, ...o });
    this.q = new THREE.Mesh(triangle(), this.m);
    this.q.frustumCulled = false;
    this.s = new THREE.Scene();
    this.s.matrixAutoUpdate = false;
    this.s.add(this.q);
    this.c = new THREE.Camera();
    this.u = this.m.uniforms;
  }
  render(r, rt) {
    r.setRenderTarget(rt);
    r.render(this.s, this.c);
  }
}

/** Sucesión de baja discrepancia: término i en base b, en [0, 1). */
export const halton = (i, b) => {
  let f = 1,
    r = 0;
  while (i > 0) {
    f /= b;
    r += f * (i % b);
    i = Math.floor(i / b);
  }
  return r;
};

/** Suelo: posición de mundo y coordenada proyectiva del reflejo planar. */
export const FLOOR_VS =
  'varying vec3 p; varying vec4 q; uniform mat4 uTM; void main(){ p=(modelMatrix*vec4(position,1.)).xyz; q=uTM*vec4(p,1.); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }';

/** Resplandor de los penachos sobre el suelo. */
export const FIRE = `uniform vec4 uFi[5];
vec3 fire(vec2 x){ float s=0.; for(int i=0;i<5;i++){ vec4 f=uFi[i]; if(f.w<=.003) continue; vec3 L=f.xyz-vec3(x.x,0.,x.y); L.x+=clamp(-L.x,.2,4.6); float d2=dot(L,L); s+=f.w*L.y/(d2*sqrt(d2))*exp(-max(0.,x.x-f.x)*.10); } return vec3(1.,.42,.17)*s*5.; }
`;

/** Reflejo planar estirado en la dirección de visión según la rugosidad, con ruido de gradiente entrelazado y límite de luciérnagas. */
export const PLANAR = `uniform sampler2D uR; uniform float uJ;
vec3 planar(vec2 ru,float rg,float lod,float kn){ vec3 rf=vec3(0.); float w=0.,jj=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uJ)-.5; for(int i=-5;i<=5;i++){ float t=(float(i)+jj)*.62,g=exp(-t*t*.22); vec3 s=textureLod(uR,ru+vec2(0.,t*(.0015+.054*rg)),lod).rgb; if(!(s.r+s.g+s.b<1e4)) continue; s*=1./(1.+max(max(s.r,s.g),s.b)*kn); rf+=s*g; w+=g; } return rf/max(w,1e-3); }
`;

/** Sombra de contacto: mapa amplio (penumbra) y mapa de apoyo (neumáticos y calzos), más el mapa fijo del utillaje. */
export const CONTACT = `uniform sampler2D uSh,uTg,uSt; uniform vec3 uBx; uniform vec2 uOf; uniform float uStR;
vec2 contact(vec2 x){ vec2 u=(x-uOf-uBx.xy)/(2.*uBx.z)+.5; float k=step(abs(u.x-.5),.495)*step(abs(u.y-.5),.495); vec2 c=vec2(texture2D(uSh,u).r,texture2D(uTg,u).g)*k; if(uStR>0.){ vec4 s=texture2D(uSt,x/(2.*uStR)+.5); c=max(c,s.rg); } return c; }
`;

/** Uniforms que consumen los tres bloques anteriores. */
export const floorUniforms = h => ({
  uFi: { value: Array.from({ length: 5 }, () => new THREE.Vector4(0, -9, 0, 0)) },
  uR: { value: h.refl.texture },
  uTM: { value: h.tm },
  uK: { value: 1 },
  uJ: { value: 0 },
  uSh: { value: h.wd[1].texture },
  uTg: { value: h.tg[1].texture },
  uSt: { value: null },
  uStR: { value: 0 },
  uBx: { value: new THREE.Vector3(0, 0, 13) },
  uOf: { value: new THREE.Vector2() },
});
