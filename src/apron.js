// Pista exterior: cielo procedural del ocaso a la noche, plataforma de hormigón con charcos, sombras solares reales y luces de aeródromo.
import * as THREE from 'three';
import { Soup, tiles, pack, EMIT } from './geo.js';
import { MAT } from './common.js';
import { MASTS, FINISH, airbase, beacons, floodlights } from './base.js';
import { flightline } from './gse.js';
import { Pass, FLOOR_VS, FIRE, PLANAR, CONTACT, floorUniforms } from './pass.js';

/** Acimut del sol poniente: por detrás del ala lejana en las vistas generales, para recortar la silueta. */
const AZ = [-0.35, -0.937];
const SW = 3072,
  SH = 768;
const f3 = v => v.toFixed(3);
/** Rectángulo de suelo que cubre el mapa de luz de la base: centro y semilados. */
const OX = 0,
  OZ = -20,
  LX = 270,
  LZ = 230;
const mix = (a, b, k) => a + (b - a) * k,
  mix3 = (a, b, k) => a.map((v, i) => mix(v, b[i], k)),
  ramp = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };

/** Cielo en función de la hora e (0 = sol a 11°, 1 = noche). Se hornea en una textura con v = √(seno de la elevación). */
const SKY_BAKE = `varying vec2 vUv; uniform float uEv; uniform vec3 uS;
float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 x){ vec2 i=floor(x),f=fract(x); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 x){ float s=0.,a=.5; mat2 R=mat2(.8,.6,-.6,.8); for(int i=0;i<7;i++){ s+=a*vn(x); x=R*x*2.03+7.1; a*=.5; } return s; }
vec3 sky(vec3 d,vec3 S){ float y=max(d.y,0.),mu=clamp(dot(d,S),-1.,1.),mh=dot(normalize(d.xz+1e-5),normalize(S.xz)),w=clamp(.5+.5*mh,0.,1.);
  vec3 zen=vec3(.085,.150,.330),mid=mix(vec3(.300,.300,.420),vec3(.62,.44,.40),w*w),hz=mix(vec3(.430,.345,.400),vec3(1.75,.72,.25),pow(w,5.));
  vec3 a=mix(zen,mid,exp(-y*4.2)); a=mix(a,hz,exp(-y*(9.+5.*(1.-w)))); a+=vec3(1.4,.56,.17)*exp(-(1.-mu)*9.)*.36+vec3(2.0,1.05,.42)*exp(-(1.-mu)*160.);
  vec3 z2=vec3(.0022,.0040,.0105),m2=vec3(.0065,.0105,.0230),h2_=mix(vec3(.020,.024,.040),vec3(.085,.050,.040),pow(w,6.)); vec3 b=mix(z2,m2,exp(-y*3.6)); b=mix(b,h2_,exp(-y*10.));
  return exp(mix(log(a),log(b),uEv)); }
void main(){ float ph=(vUv.x-.5)*6.2831853,y=vUv.y*vUv.y,c=sqrt(max(0.,1.-y*y)); vec3 d=vec3(cos(ph)*c,y,sin(ph)*c),S=normalize(uS); vec3 o=sky(d,S);
  // tres capas: cirros en hebras, altocúmulos en rebaño y bancos de estratocúmulos encendidos desde abajo por el sol rasante
  float mu=clamp(dot(d,S),-1.,1.),w=.5+.5*mu,hz_=smoothstep(.010,.06,y); vec2 p=d.xz/(y+.10); vec3 warm=mix(vec3(.60,.34,.38),vec3(2.3,.84,.32),pow(w,2.2)),shade=mix(vec3(.135,.145,.225),vec3(.36,.215,.24),w),cn=mix(vec3(.0045,.0058,.0105),vec3(.034,.024,.023),exp(-y*9.));
  { vec2 k=mat2(.80,.60,-.60,.80)*p*vec2(.22,1.)*.55; k+=.35*vec2(fb(k*1.3+3.),fb(k*1.1+8.)); float f=fb(k*vec2(1.,3.2)+1.7),m=smoothstep(.42,.70,fb(p*.16+5.)); float ci=smoothstep(.44,.86,f)*m*smoothstep(.05,.22,y); o+=ci*exp(mix(log(mix(vec3(.22,.155,.19),vec3(1.15,.56,.34),w)),log(vec3(.0020,.0024,.0042)),uEv))*.70; }
  { vec2 k=p*1.15+vec2(9.1,2.3); k+=.35*vec2(fb(k*.8),fb(k*.8+6.)); float m=smoothstep(.50,.66,fb(p*.24+vec2(1.3,4.6))); vec2 c=mat2(.8,.6,-.6,.8)*k*vec2(2.1,3.6); float n=fb(c),n2=fb(c+S.xz*.22),D=smoothstep(.44,.66,n+.10*(m-1.))*m*hz_*smoothstep(.04,.14,y); vec3 cl=mix(shade*1.25,warm,clamp((n-n2)*3.4+.55,0.,1.25)); cl=exp(mix(log(cl+1e-4),log(cn*.8),uEv)); o=mix(o,cl,D*.72); }
  { vec2 q=p*.40+vec2(3.7,1.2); q+=.45*vec2(fb(q*.9+4.),fb(q*.9+9.)); float bs=fb(q*vec2(1.,1.7)),dt=fb(q*5.3+2.),n=bs+.20*(dt-.5),n2=fb((q+S.xz*.13)*vec2(1.,1.7))+.20*(fb(q*5.3+2.+S.xz*.5)-.5); float D=smoothstep(.535,.64,n)*hz_*(1.-.35*smoothstep(.45,.95,y)); float th=smoothstep(.56,.80,n),lit=clamp((n-n2)*4.6+.50-.55*th,0.,1.5); vec3 cl=mix(shade,warm,lit); cl+=vec3(1.5,.62,.22)*pow(max(mu,0.),24.)*(1.-th)*1.1; cl=exp(mix(log(cl+1e-4),log(cn),uEv)); o=mix(o,cl,D*.94); }
  gl_FragColor=vec4(o,1.); }`;

/** Lectura del cielo horneado, con el perfil lejano de lomas bajo el horizonte. */
const SKY = `uniform sampler2D uSky; uniform float uEv;
vec3 skyT(vec3 d){ return textureLod(uSky,vec2(atan(d.z,d.x)*.15915494+.5,sqrt(clamp(d.y,.0004,1.))),0.).rgb; }
vec3 fogC(vec3 d){ vec2 h=normalize(d.xz+1e-4); return skyT(vec3(h.x,.0025,h.y))*mix(vec3(.80,.80,.84),vec3(.9),uEv); }
float hill(vec2 h){ float a=atan(h.y,h.x); return .0105+.0065*sin(a*3.+1.)+.0042*sin(a*7.3+2.)+.0022*sin(a*17.+.6)+.0010*sin(a*41.)+.0007*sin(a*97.); }
vec3 horizon(vec3 d){ vec2 h=normalize(d.xz+1e-4); float y=clamp(d.y/max(length(d.xz),1e-3),-9.,9.),H=hill(h),w=min(fwidth(y),.02)+1e-5; vec3 f=fogC(d),c=skyT(d); c=mix(c,f*vec3(.50,.50,.58),smoothstep(H+w,H-w,y)); c=mix(c,f*vec3(.33,.33,.40),smoothstep(H*.42+w,H*.42-w,y-.0010*sin(h.x*60.))); return y<0.?mix(f*vec3(.33,.33,.40),f,clamp(-y*60.,0.,1.)):c; }
`;

/** Láminas de detalle del pavimento: fisuras, argollas de amarre, registros, manchas, parches y rótulos. Las de losa las reparte el sombreador del suelo; los rótulos, marks(). */
function sheet(an) {
  const c = document.createElement('canvas');
  c.width = c.height = 2048;
  const g = c.getContext('2d');
  let a = 7;
  const q = () => (a = (a * 16807) % 2147483647) / 2147483647;
  const cell = (x, y, w, h, col, f) => {
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    g.globalAlpha = 0.012;
    g.fillStyle = col; // color de borde para que los mipmaps no oscurezcan
    g.fillRect(x, y, w, h);
    g.globalAlpha = 1;
    g.translate(x, y);
    f(w, h);
    g.restore();
  };
  // fisuras: recorridos quebrados que se ramifican, con eflorescencia clara alrededor
  for (let k = 0; k < 4; k++)
    cell(k * 512, 0, 512, 512, '#6f675a', (w, h) => {
      const P = [];
      const walk = (x, y, d, n, r) => {
        const L = [[x, y]];
        for (let i = 0; i < n; i++) {
          d += (q() - 0.5) * 1.1;
          x += Math.cos(d) * 9;
          y += Math.sin(d) * 9;
          if (x < 6 || y < 6 || x > w - 6 || y > h - 6) break;
          L.push([x, y]);
          if (r > 0.5 && q() < 0.12) walk(x, y, d + (q() > 0.5 ? 1.1 : -1.1), n * 0.5, r * 0.62);
        }
        P.push([L, r]);
      };
      for (let i = 0; i < 2 + k; i++) walk(q() * w, q() < 0.5 ? 8 : q() * h, q() * 6.28, 46, 1.25);
      for (const [wd, col, al] of [
        [7, '#a89d88', 0.16],
        [1.5, '#1d1a16', 0.8],
      ])
        for (const [L, r] of P) {
          g.globalAlpha = al * Math.min(1, r);
          g.strokeStyle = col;
          g.lineWidth = Math.max(0.7, wd * r);
          g.lineJoin = 'round';
          g.beginPath();
          L.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
          g.stroke();
        }
    });
  const blob = (w, h, col, n, al, s = 0.3) => {
    for (let i = 0; i < n; i++) {
      const r = w * (0.04 + s * q() * q()),
        x = w / 2 + (q() - 0.5) * (w - 2.4 * r) * 0.8,
        y = h / 2 + (q() - 0.5) * (h - 2.4 * r) * 0.8,
        G = g.createRadialGradient(x, y, 0, x, y, r);
      G.addColorStop(0, col + al);
      G.addColorStop(0.35, col + al);
      G.addColorStop(1, col + '00');
      g.fillStyle = G;
      g.fillRect(0, 0, w, h);
    }
  };
  // argolla de amarre empotrada
  cell(0, 512, 256, 256, '#3a352d', () => {
    const R = (r, f) => {
      g.beginPath();
      g.arc(128, 128, r, 0, 7);
      g.fillStyle = f;
      g.fill();
    };
    blob(256, 256, '#2c261d', 3, '40', 0.4);
    R(66, '#8d8474');
    R(58, '#15130f');
    const G = g.createLinearGradient(0, 70, 0, 190);
    G.addColorStop(0, '#0a0908');
    G.addColorStop(1, '#4c463b');
    R(54, G);
    g.strokeStyle = '#7a5f45';
    g.lineWidth = 15;
    g.beginPath();
    g.moveTo(76, 128);
    g.lineTo(180, 128);
    g.stroke();
    g.strokeStyle = '#b9a88e';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(78, 123);
    g.lineTo(178, 123);
    g.stroke();
  });
  // registro de combustible y servicios
  cell(256, 512, 256, 256, '#3a352d', () => {
    g.fillStyle = '#15130f';
    g.fillRect(24, 24, 208, 208);
    g.fillStyle = '#6a6458';
    g.fillRect(31, 31, 194, 194);
    g.fillStyle = '#2b2823';
    for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) g.fillRect(38 + i * 15.5 + (j % 2) * 5, 40 + j * 15.5, 8, 3.4);
    g.fillStyle = '#8a1a10';
    g.fillRect(31, 121, 194, 13);
  });
  for (let k = 0; k < 2; k++) cell(512 + k * 256, 512, 256, 256, '#1c1a17', (w, h) => blob(w, h, '#14120f', 60, '0b', 0.42));
  // parches de reparación: hormigón nuevo con corte de sierra
  for (let k = 0; k < 2; k++)
    cell(1024 + k * 256, 512, 256, 256, k ? '#4a463f' : '#a39b89', (w, h) => {
      const m = 14,
        i = k ? 40 : 14;
      g.globalAlpha = 0.6;
      g.fillStyle = k ? '#3b3833' : '#a79f8e';
      g.fillRect(m, i, w - 2 * m, h - 2 * i);
      g.globalAlpha = 0.9;
      g.strokeStyle = '#17140f';
      g.lineWidth = 3;
      g.strokeRect(m, i, w - 2 * m, h - 2 * i);
    });
  // frenadas
  cell(1536, 512, 512, 256, '#0f0e0d', (w, h) => {
    for (const y of [70, 73, 78, 176, 181, 190]) {
      const G = g.createLinearGradient(0, 0, w, 0);
      G.addColorStop(0, '#0f0e0d00');
      G.addColorStop(0.3, '#0f0e0d2c');
      G.addColorStop(0.7, '#0f0e0d18');
      G.addColorStop(1, '#0f0e0d00');
      g.fillStyle = G;
      g.fillRect(0, y, w, 13);
    }
  });
  const text = (x, y, w, h, t, col, px) =>
    cell(x, y, w, h, col, () => {
      g.fillStyle = col;
      g.font = `bold ${px}px "Arial Narrow",Arial,sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(t, w / 2, h / 2 + px * 0.05, w - 16);
      // desgaste
      g.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < w * 0.9; i++) {
        g.globalAlpha = 0.25 + 0.5 * q();
        g.fillRect(q() * w, q() * h, 1 + q() * 5, 1 + q() * 2.4);
      }
    });
  ['1', '2', '3', 'A', '09', '27'].forEach((t, i) => text(i * 256, 768, 256, 256, t, i < 4 ? '#d69a10' : '#d8d6cf', i < 4 ? 230 : 200));
  text(0, 1024, 1024, 128, 'RESTRICTED AREA', '#a11a12', 104);
  text(1024, 1024, 1024, 128, 'NO SMOKING WITHIN 50 FT', '#d8d6cf', 84);
  text(0, 1152, 1024, 128, 'AGE PARKING ONLY', '#d69a10', 96);
  text(1024, 1152, 1024, 128, 'FOD CHECK AHEAD', '#d8d6cf', 96);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = an;
  t.onUpdate = () => {
    c.width = c.height = 1; // ya está en la GPU: se suelta el lienzo de 16 MB
    t.onUpdate = null;
  };
  return t;
}
/** Piezas de suelo que llevan una lámina: rectángulos a cota cero con su recorte de textura. */
function marks() {
  const P = [],
    U = [];
  const add = (x, z, w, h, [u, v, uw, vh], r = 0) => {
    const c = Math.cos(r),
      s = Math.sin(r),
      K = [
        [-0.5, -0.5],
        [-0.5, 0.5],
        [0.5, 0.5],
        [-0.5, -0.5],
        [0.5, 0.5],
        [0.5, -0.5],
      ];
    for (const [i, j] of K) {
      const X = i * w,
        Z = j * h;
      P.push(x + X * c + Z * s, 0, z - X * s + Z * c);
      U.push((u + (i + 0.5) * uw) / 2048, 1 - (v + (j + 0.5) * vh) / 2048);
    }
  };
  for (const [x, z] of [
    [16.6, -23.4],
    [36.6, 6.6],
    [36.6, -8.4],
    [-23.4, 21.6],
  ])
    add(x, z, 1, 1, [256, 512, 256, 256]);
  add(-22, 3.2, 2.2, 2.2, [256, 768, 256, 256], -Math.PI / 2);
  add(-22, 16.2, 2.2, 2.2, [512, 768, 256, 256], -Math.PI / 2);
  add(-22, -11.8, 2.2, 2.2, [0, 768, 256, 256], -Math.PI / 2);
  for (const x of [-18, 24]) add(x, 29.2, 7.2, 0.9, [0, 1024, 1024, 128]);
  add(4, -28.6, 7.2, 0.9, [0, 1024, 1024, 128], Math.PI);
  add(24, -35.6, 7.2, 0.9, [0, 1152, 1024, 128]);
  add(-62, -20, 7.2, 0.9, [1024, 1152, 1024, 128], -Math.PI / 2);
  add(60, 33, 7.2, 0.9, [1024, 1024, 1024, 128]);
  add(-222, 130, 9, 18, [1024, 768, 256, 256], -Math.PI / 2);
  add(-66, -70, 5, 5, [768, 768, 256, 256]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  return g;
}

/** Zonas techadas: [x, z, semiancho, semifondo, luz de cielo que queda dentro]. */
const ROOFS = [
  ...[-46, -23, 0, 23, 46, -112].map(z => [122, z, 11.5, 9.7, 0.34]),
  [44, -160, 31, 22, 0.16],
  [-98, -162, 23, 20, 0.12],
  [-136, -4, 11.5, 48, 0.36],
];
/** Luz de la base sobre el plano del suelo: rgb = suma de luminarias, a = porción de cielo visible. */
const POOL = (n, m) => `varying vec2 vUv; uniform vec4 uP[${n}]; uniform vec3 uC[${n}]; uniform vec4 uB[${m}]; uniform float uO[${m}];
void main(){ vec2 x=(vUv-.5)*vec2(${f3(LX * 2)},${f3(LZ * 2)})+vec2(${f3(OX)},${f3(OZ)}); vec3 e=vec3(0.); for(int i=0;i<${n};i++){ vec4 l=uP[i]; vec2 d=x-l.xz; float r=dot(d,d)+l.y*l.y; e+=uC[i]*l.w*l.y/(r*sqrt(r)); }
  float a=1.; for(int i=0;i<${m};i++){ vec2 k=abs(x-uB[i].xy)-uB[i].zw; float s=length(max(k,0.))+min(max(k.x,k.y),0.); a*=mix(1.,uO[i],smoothstep(2.5,-4.,s)); } gl_FragColor=vec4(e,a); }`;
/** Lectura de esa luz y sombra fija de edificios y material sobre cualquier punto. */
const SITE = `uniform sampler2D uPl; uniform highp sampler2DShadow uSs; uniform mat4 uSsM; uniform vec3 uSsR;
vec4 pool(vec2 x){ return texture2D(uPl,(x-vec2(${f3(OX)},${f3(OZ)}))/vec2(${f3(LX * 2)},${f3(LZ * 2)})+.5); }
float occl(vec3 P,float an){ if(uSsR.z<=0.) return 1.; vec3 u=(uSsM*vec4(P,1.)).xyz; if(min(u.x,u.y)<.002||max(u.x,u.y)>.998||u.z<0.||u.z>1.) return 1.; u.z-=uSsR.z; float s=0.; for(int i=0;i<6;i++){ if(i==3&&(s<=0.||s>=3.)) return s/3.; float t=an+float(i)*2.0944+(i>2?1.05:0.),k=i<3?1.:.55; s+=texture(uSs,vec3(u.xy+vec2(cos(t),sin(t))*k*uSsR.xy,u.z)); } return s/6.; } // tres muestras en el borde del disco; las interiores, solo en la penumbra
`;

export function makeApron(h, r, T) {
  const s = Object.create(h),
    none = () => ({ visible: false }),
    G = (s.group = new THREE.Group());
  s.box = none();
  const world = (s.steel = new THREE.Group()); // base aérea: se dibuja en la imagen y en el reflejo, no en la sombra de contacto de los aviones
  G.add(world);
  s.lamps = none();
  s.gse = new THREE.Group();
  G.add(s.gse);
  s.near = null;
  s.meter = false;
  s.dims = new THREE.Group();
  s.poles = new THREE.Group();
  s.dims.visible = false;
  G.add(s.poles);
  const skyT = new THREE.WebGLRenderTarget(SW, SH, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping }),
    uS = { value: new THREE.Vector3() },
    uEv = { value: 0 },
    uSky = { value: skyT.texture },
    uSc = { value: new THREE.Vector3() }, // irradiancia de la luz principal
    uL = { value: new THREE.Vector3(0, 1, 0) }, // hacia la luz principal
    uAm = { value: new THREE.Vector3() }, // irradiancia del cielo
    uDisc = { value: 1 },
    uNi = { value: 0 }, // encendido de las luces de la base
    site = { uPl: { value: null }, uSs: { value: null }, uSsM: { value: new THREE.Matrix4() }, uSsR: { value: new THREE.Vector3() } };
  s.uNi = uNi;
  const base = airbase();
  {
    const rt = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType, depthBuffer: false }),
      L = base.lamps,
      p = new Pass(POOL(L.length, ROOFS.length), {
        uP: { value: L.map(l => new THREE.Vector4(l[0], l[1], l[2], l[6])) },
        uC: { value: L.map(l => new THREE.Vector3(l[3], l[4], l[5])) },
        uB: { value: ROOFS.map(b => new THREE.Vector4(b[0], b[1], b[2], b[3])) },
        uO: { value: ROOFS.map(b => b[4]) },
      });
    p.render(r, rt);
    r.setRenderTarget(null);
    p.m.dispose();
    site.uPl.value = rt.texture;
  }
  const bake = new Pass(SKY_BAKE, { uEv, uS });
  const dome = (s.skl = new THREE.Mesh(
    new THREE.SphereGeometry(400, 48, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { uSky, uEv, uS, uDisc },
      vertexShader:
        'varying vec3 d; void main(){ vec4 w=modelMatrix*vec4(position,1.); d=w.xyz-cameraPosition; gl_Position=(projectionMatrix*viewMatrix*w).xyww; }',
      fragmentShader: `varying vec3 d; uniform vec3 uS; uniform float uDisc; ${SKY}
      float h3(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
      void main(){ vec3 n=normalize(d),c=horizon(n); float y=min(n.y/max(length(n.xz),1e-3),9.),H=hill(normalize(n.xz+1e-4)),up=smoothstep(H-.0004,H+.0012,y); float mu=dot(n,normalize(uS)); vec3 sc=mix(vec3(24.,8.2,2.2),vec3(34.,17.,6.5),smoothstep(-.02,.16,n.y)); c+=sc*uDisc*up*(smoothstep(.99994,.99998,mu)+.05*exp(-(1.-mu)*3000.))*(1.-smoothstep(.45,.75,uEv));
        if(uEv>.35&&n.y>0.){ vec3 g=n*210.,i=floor(g); float k=h3(i),m=length(fract(g)-.5-.3*(vec3(h3(i+3.),h3(i+5.),h3(i+9.))-.5)); float st=step(.9962,k)*smoothstep(.30,.02,m)*pow(fract(k*7919.),3.); c+=mix(vec3(1.,.86,.72),vec3(.75,.86,1.),fract(k*313.))*st*.85*smoothstep(.35,1.,uEv)*smoothstep(.03,.30,n.y)*(1.-smoothstep(.006,.016,c.b)); }
        gl_FragColor=vec4(c,1.); }`,
    }),
  ));
  dome.renderOrder = 9; // en el plano lejano y al final: solo se calcula donde no hay nada delante
  dome.frustumCulled = false;
  G.add(dome);

  // edificios, vehículos y arbolado: luz principal con sombra, cielo, luminarias de la base y bruma hacia el horizonte
  const wo = {
      vertexColors: true,
      side: 2,
      uniforms: { uSky, uEv, uSc, uL, uAm, uNi, uFl: { value: T.floor }, ...site },
      vertexShader:
        'attribute vec4 aRM; varying vec3 p,n,c,k; void main(){ vec4 w=modelMatrix*vec4(position,1.); p=w.xyz; n=normal; c=color; k=aRM.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `varying vec3 p,n,c,k; uniform sampler2D uFl; uniform vec3 uSc,uL,uAm; uniform float uNi; ${SKY}${SITE}
    void main(){ vec3 N=normalize(n),d=p-cameraPosition; float D=length(d);
#ifdef LEAF
      if(p.y>.4&&texture2D(uFl,(p.xy+p.z*vec2(.31,.17))/3.1).r*.6+texture2D(uFl,(p.zy+p.x*vec2(.23,.41))/1.3).b*.4<.40-.05*min(D/300.,1.)) discard; // claros entre las copas
#endif
      vec3 V=-d/D; int K=int(k.y*10.+.5); if((K==5||K==2)&&!gl_FrontFacing) N=-N;
      float u=abs(N.x)>abs(N.z)?p.z:p.x,v=p.y,fw=fwidth(u)+1e-4; vec3 al=c; vec3 t1=vec3(.5); float dirt=.5; vec2 u1=vec2(u,v)/7.3,u2=vec2(u*.31,v*.035); vec4 g1=vec4(dFdx(u1),dFdy(u1)),g2=vec4(dFdx(u2),dFdy(u2)); if(K==1||K==3||K==6){ t1=textureGrad(uFl,u1,g1.xy,g1.zw).rgb; dirt=textureGrad(uFl,u2,g2.xy,g2.zw).b; }
      if(K==1){ float s=sin(u*20.94),q=smoothstep(.16,.05,fw); N=normalize(N+(abs(N.x)>abs(N.z)?vec3(0.,0.,1.):vec3(1.,0.,0.))*cos(u*20.94)*.45*q); al*=1.-.14*q*(1.-s)*.5; al*=mix(.80,1.05,smoothstep(.30,.62,dirt)); al*=1.-.30*(1.-smoothstep(.03,.03+fwidth(v),abs(fract(v/3.05)-.5)*0.+abs(mod(v+1.5,3.05)-1.5))); al*=mix(.72,1.,smoothstep(0.,1.6,v+t1.r-.5)); }
      else if(K==4){ float r=abs(N.x)>.0?p.z:p.x,w2=fwidth(r)+1e-4; float e=1.-smoothstep(.02,.02+w2*1.5,abs(fract(r/.61)-.5)*.61); al*=1.-.35*e*smoothstep(.5,.1,w2); al*=mix(.78,1.08,texture2D(uFl,p.xz/vec2(9.,31.)).b*1.4-.2); }
      else if(K==3){ al*=.72+.40*t1.r+.16*smoothstep(.3,.7,dirt); al*=mix(.78,1.,smoothstep(0.,1.,v)); }
      else if(K==2){ float r=p.x,w2=fwidth(r)+1e-4; al*=1.-.18*(1.-smoothstep(.02,.02+w2*1.5,abs(fract(r/2.9)-.5)*2.9)); al*=.86+.26*texture2D(uFl,vec2(p.x*.09,(p.y+p.z)*.05)).b; }
      else if(K==5){ vec3 a=texture2D(uFl,p.xy/3.7+p.z*.13).rgb,b=texture2D(uFl,p.zy/1.9+p.x*.21).rgb; al*=.42+.75*a.r+.55*b.b*b.r; al*=mix(.55,1.1,clamp(p.y/9.,0.,1.)*.7+.3); N=normalize(N+(vec3(a.r,b.r,a.b)-.5)*1.1); }
      float an=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.283,R2=dot(p.xz,p.xz),nl=dot(N,uL),sh=1.; if((nl>0.||K==5)&&(uNi<1.||R2<16000.)) sh=occl(p+n*.30+uL*.25,an); vec4 pl=pool(p.xz+n.xz*1.6); float in_=N.y<.35||p.y<3.?pl.a:1.;
      vec3 Ls=uSc*mix(1.,exp(-R2/5200.)*.8+.03,uNi); vec3 E=Ls*max(K==5?nl*.7+.3:nl,0.)*sh+uAm*(.50+.34*N.y+.10*abs(N.z))*in_;
      if(K==2) E+=Ls*vec3(1.,.80,.58)*max(-nl,0.)*.30; if(K==5) E+=Ls*vec3(.9,1.,.35)*pow(max(dot(-V,uL),0.),3.)*.8*sh;
      E+=uNi*pl.rgb*(.62-.28*N.y)*exp(-max(0.,p.y-7.)*.10);
      vec3 o=al*E; if(K==6){ float F=.05+.95*pow(1.-max(dot(N,V),0.),5.); o+=skyT(reflect(-V,N))*F*mix(.6,1.,F)*in_; o+=k.z*float(${EMIT})*uNi*vec3(1.,.74,.44)*(c.r/.03)*(.55+.6*t1.r); }
      else if(K==7) o+=c*k.z*float(${EMIT})*uNi;
      o=mix(o,fogC(d),1.-exp(-D*.0010)); gl_FragColor=vec4(o,1.); }`,
    },
    wm = new THREE.ShaderMaterial(wo),
    wl = new THREE.ShaderMaterial({ ...wo, defines: { LEAF: 1 } }),
    trees = new Soup();
  {
    // el follaje, con descarte por píxel, va aparte: el resto conserva el rechazo temprano por profundidad
    const S = base.soup,
      K = new Soup();
    S.t.forEach((t, i) => {
      const o = t === 'leaf' || t === 'pine' ? trees : K;
      for (let k = 0; k < 9; k++) o.p.push(S.p[i * 9 + k]);
      o.t.push(t);
      o.c.push(S.c[i]);
    });
    base.soup = K;
  }
  const LAMPV = floodlights().build({});
  for (const [S, m, c] of [
    [base.soup, wm, 34],
    [trees, wl, 180],
  ])
    for (const t of tiles(S.build({ mat: t => FINISH[t], crease: c }), 7000)) {
      const o = new THREE.Mesh(pack(t, { rm: true }), m);
      o.renderOrder = m === wl ? 7 : 6.5;
      world.add(o);
    }
  {
    // material de línea de vuelo: las mismas piezas del hangar, con luz de exterior
    const ge = flightline().build({ mat: t => MAT[t] || MAT.steel, crease: 35 }),
      p = ge.attributes.position,
      n = ge.attributes.normal,
      a = ge.attributes.aAO;
    for (let i = 0; i < a.count; i++) a.array[i] = (0.42 + 0.58 * (n.getY(i) * 0.5 + 0.5)) * (0.45 + 0.55 * Math.min(1, p.getY(i) / 0.55));
    s.gse.add(...h.blocks(ge).children);
  }
  const lit = new THREE.Mesh(
    LAMPV,
    new THREE.ShaderMaterial({
      side: 2,
      uniforms: { uNi },
      vertexShader: 'void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform float uNi; void main(){ gl_FragColor=vec4(mix(vec3(.10,.11,.12),vec3(30.,29.,26.)*(cameraPosition.y<0.?.1:1.),uNi),1.); }',
    }),
  );
  world.add(lit);
  const pts = new THREE.Points(
    beacons(base.dots),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      uniforms: { uNi, uH: { value: 800 } },
      vertexShader:
        'attribute vec3 c; attribute float s; varying vec3 k; uniform float uNi,uH; void main(){ vec4 v=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*v; float z=s*projectionMatrix[1][1]*uH/max(-v.z,.1),q=max(z*3.2,2.2); gl_PointSize=min(q,64.); k=c*uNi*7.*min(1.,(z*z*10.+.35)/(q*q)*3.); }',
      fragmentShader:
        'varying vec3 k; void main(){ vec2 u=gl_PointCoord*2.-1.; float d=dot(u,u); if(d>1.) discard; gl_FragColor=vec4(k*(exp(-d*7.)*1.6+.10*(1.-d)),1.); }',
    }),
  );
  pts.renderOrder = 3;
  world.add(pts);
  s.pts = pts;

  // plataforma
  s.st = [h.st[0], h.st[1].clone()]; // el primero es solo intermedio del desenfoque
  s.stat = false;
  s.fu = {
    ...floorUniforms(h),
    ...site,
    uSt: { value: s.st[1].texture },
    uStR: { value: 64 },
    uMk: { value: sheet(T.floor.anisotropy) },
    uFl: { value: T.floor },
    uSky,
    uEv,
    uSc,
    uL,
    uAm,
    uNi,
    uWet: { value: 0 },
    uSm: { value: null },
    uSmM: { value: new THREE.Matrix4() },
    uSr: { value: 0 },
  };
  const fo = {
    uniforms: s.fu,
    vertexShader: '#ifdef MARK\n varying vec2 vU;\n#endif\n' + FLOOR_VS.replace('void main(){', 'void main(){\n#ifdef MARK\n vU=uv;\n#endif\n'),
    fragmentShader: `varying vec3 p; varying vec4 q; uniform highp sampler2DShadow uSm; uniform mat4 uSmM; uniform sampler2D uFl; uniform vec3 uSc,uL,uAm; uniform float uK,uWet,uNi,uSr; ${FIRE}${PLANAR}${CONTACT}${SKY}${SITE}
#ifdef MARK
 varying vec2 vU;
#endif
    uniform sampler2D uMk;
    float bx(vec2 x,vec2 c,vec2 h){ vec2 q=abs(x-c)-h; return length(max(q,0.))+min(max(q.x,q.y),0.); } float sm(float a,float b){ float h=max(9.-abs(a-b),0.)/9.; return min(a,b)-h*h*2.25; }
    float ln(float c,float s,float w){ float f=c/s,a=fwidth(f); float d=abs(fract(f-.5)-.5); return 1.-smoothstep(w/s*.5,w/s*.5+a*1.2,d); }
    float shadow(vec3 P){ if(uSr<=0.) return 1.; vec4 c=uSmM*vec4(P,1.); vec3 u=c.xyz/c.w; if(abs(u.x-.5)>.497||abs(u.y-.5)>.497||u.z<0.) return 1.; u.z=min(u.z-.0006,.9999); float s=0.,a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.283; for(int i=0;i<5;i++){ float t=a+float(i)*2.39996,k=sqrt((float(i)+.5)/5.)*uSr; s+=texture(uSm,vec3(u.xy+vec2(cos(t),sin(t))*k,u.z)); } return s*.2; }
    void main(){ vec3 dv=p-cameraPosition; float dist=length(dv); vec2 x=p.xz; vec3 V=-dv/dist; vec3 fg=fogC(dv); float fk=max(1.-exp(-dist*.0012),smoothstep(230.,385.,dist)); if(fk>.996){ gl_FragColor=vec4(fg,1.); return; }
      vec3 t0=texture2D(uFl,x/3.1).rgb,t1=texture2D(uFl,mat2(.8,.6,-.6,.8)*x/9.7+.31).rgb,t2=texture2D(uFl,mat2(.6,-.8,.8,.6)*x/27.+.7).rgb; float lf=texture2D(uFl,x/41.+.13,5.5).b;
      // zonas: asfalto de rodaje y de la pista de vuelo, hormigón de las plataformas, hierba en el resto
      float A=9.,C=-9.; if(x.y<-48.||x.y>52.||abs(x.x)>140.){ A=min(bx(x,vec2(0.,-75.),vec2(420.,16.)),bx(x,vec2(0.,130.),vec2(300.,23.))); A=sm(A,bx(x,vec2(-97.,85.),vec2(13.,24.))); A=sm(A,bx(x,vec2(103.,85.),vec2(13.,24.))); A=min(A,bx(x,vec2(196.,-131.),vec2(24.,12.)));
      C=min(bx(x,vec2(0.,2.2),vec2(152.,61.2)),bx(x,vec2(10.,-167.),vec2(236.,49.))); C=min(C,bx(x,vec2(122.,-106.),vec2(16.,20.))); float N_=sm(bx(x,vec2(0.,-75.),vec2(420.,16.)),bx(x,vec2(-57.,-106.),vec2(14.,18.))); N_=sm(N_,bx(x,vec2(63.,-106.),vec2(14.,18.))); C=min(C,max(N_,-A)); }
      float edge=(t2.r-.5)*.9+(t0.r-.5)*.35,grass=smoothstep(-.12,.12,min(A,C)+edge*.5),asp=smoothstep(.03,-.03,A)*step(0.,C)*(1.-grass);
      // losas de 5 m con juntas selladas, árido visto de cerca y rodadas
      vec3 col=vec3(.262,.247,.222)*(.60+.22*t0.r+.20*t1.r+.14*t2.r+.34*lf); vec2 sl=floor((x+2.5)/5.); float hs=fract(sin(dot(sl,vec2(12.99,78.23)))*43758.55); col*=.90+.17*hs; col*=mix(vec3(1.035,1.,.95),vec3(.975,1.,1.03),fract(hs*7.3));
      float nr=smoothstep(26.,5.,dist); if(nr>0.){ vec3 g0=texture2D(uFl,x*2.3).rgb; col*=1.+nr*(.34*(g0.r-.5)+.22*(g0.b-.5)); }
      float jt=max(ln(x.x+2.5,5.,.024),ln(x.y+2.5,5.,.024)),js=max(ln(x.x+2.5,5.,.16),ln(x.y+2.5,5.,.16)); jt*=1.-asp; col*=(1.-(.42+.34*fract(hs*3.7)*t2.r*2.)*jt)*(1.-.16*js*smoothstep(.35,.6,t1.b)); float tr=texture2D(uFl,vec2(x.x*.011+x.y*.002,x.y*.23)).b; float tk=smoothstep(.50,.80,tr)*smoothstep(34.,10.,abs(x.y)); col*=1.-.09*tk; float oil=smoothstep(.60,.72,texture2D(uFl,x/13.+.17,5.).b); col*=1.-.16*oil;
      if(asp>0.){ float bnd=texture2D(uFl,vec2(x.x*.004,x.y*.11)).b,wp=exp(-pow((abs(x.y+75.)-2.4)*.8,2.))+.7*exp(-pow((abs(x.y-130.)-4.)*.22,2.)); vec3 as_=vec3(.074,.073,.072)*(.62+.42*t0.g+.30*t1.r+.40*bnd); as_*=1.-.32*wp*smoothstep(.2,.6,tr+.2); as_=mix(as_,vec3(.030),.75*ln(x.y+75.,8.,.05)*step(-93.,x.y)*step(x.y,-57.)); col=mix(col,as_,asp); }
      if(grass>0.){ vec3 g0=texture2D(uFl,x*.9).rgb; float dry=smoothstep(.36,.62,lf*.6+t2.b*.4); vec3 gc=mix(vec3(.058,.074,.024),vec3(.150,.122,.052),dry*.65)*(.45+.65*t0.r+.55*g0.r*smoothstep(90.,20.,dist)+.25*t1.b); float mw=step(.5,fract(x.y/7.)); gc*=.93+.14*mw; col=mix(col,gc,grass); }
      { float aw=fwidth(x.y)+.004,ax=fwidth(x.x)+.004,wr=.55+.45*smoothstep(.25,.6,t0.r*.5+t1.b*.5),a=0.;
        if(x.y>-58.&&x.y<54.){ for(int i=0;i<3;i++){ float z0=i==0?0.:i==1?13.:-15.; vec2 e=x-vec2(-56.,z0-14.); float dl=e.x>0.?abs(x.y-z0):e.y>0.?abs(length(e)-14.):9.,w1=fwidth(dl); a=max(a,(1.-smoothstep(.075,.075+max(aw,min(w1,.4)),dl))*(1.-smoothstep(70.,90.,x.x))); } a=max(a,(1.-smoothstep(.075,.075+ax,abs(x.x+70.)))); }
        a=max(a,1.-smoothstep(.09,.09+aw,min(abs(x.y+75.),min(min(abs(x.y+60.5),abs(x.y+61.2)),min(abs(x.y+88.8),abs(x.y+89.5)))))); a=max(a,1.-smoothstep(.09,.09+aw,min(abs(x.y-56.),abs(x.y-56.7)))); a*=1.-grass; col=mix(col,vec3(.66,.42,.035),a*wr*(1.-.4*tk));
        float rb=abs(bx(x,vec2(11.,1.),vec2(47.,29.5))); col=mix(col,vec3(.40,.026,.018),(1.-smoothstep(.055,.055+max(aw,ax)*.7,rb))*wr*.9);
        if(x.y>105.){ float w=0.,zc=abs(x.y-130.); w=max(w,(1.-smoothstep(.45,.45+aw,zc))*step(.4,fract(x.x/50.))); w=max(w,1.-smoothstep(.45,.45+aw,abs(zc-21.3))); w=max(w,step(-275.,x.x)*step(x.x,-240.)*step(1.8,zc)*step(zc,19.8)*step(.5,fract(zc/3.6))); w=max(w,step(-140.,x.x)*step(x.x,-95.)*step(5.,zc)*step(zc,11.)); col=mix(col,vec3(.60,.59,.55),w*wr*asp); } }
      // detalle de losa: una lámina como mucho por paño y argollas de amarre cada 10 m
      if(abs(x.x)<107.&&abs(x.y)<57.){ vec2 gx=dFdx(x),gy=dFdy(x),u=fract((x+2.5)/5.); float h1=fract(hs*91.7),h2=fract(hs*47.3); vec2 e=abs(mod(x-vec2(7.5,2.5),10.)-5.); vec4 mk=vec4(0.);
        if(min(e.x,e.y)>4.69){ vec2 c=(mod(x-vec2(2.5,-2.5),10.)-5.)/.62+.5; mk=textureGrad(uMk,vec2(c.x*.125,.75-c.y*.125),gx*vec2(.2016,-.2016),gy*vec2(.2016,-.2016)); }
        else if(h1<.55){ float r=floor(h2*4.); vec2 c=u-.5,rx=gx/5.,ry=gy/5.; if(r==1.||r==3.){ c=c.yx*vec2(1.,-1.); rx=rx.yx*vec2(1.,-1.); ry=ry.yx*vec2(1.,-1.); } if(r>1.){ c=-c; rx=-rx; ry=-ry; }
          vec4 t=h1<.30?vec4(floor(h1*13.32)*.25,1.,.25,.25):h1<.42?vec4(.25+.125*step(.36,h1),.75,.125,.125):h1<.46?vec4(.5+.125*step(.44,h1),.75,.125,.125):vec4(.75,.75,.25,.125); float k=h1<.30?1.:h1<.42?1.5+h2:h1<.46?2.2:1.; if(h1>=.46){ c=u-.5; c.y*=2.; rx=gx/vec2(5.,2.5); ry=gy/vec2(5.,2.5); } c=c*k+.5; if(min(c.x,c.y)>.01&&max(c.x,c.y)<.99) mk=textureGrad(uMk,vec2(t.x+c.x*t.z,t.y-c.y*t.w),rx*k*vec2(t.z,-t.w),ry*k*vec2(t.z,-t.w)); }
        col=mix(col,mk.rgb,mk.a*(1.-asp)); }
#ifdef MARK
      { vec4 mk=texture2D(uMk,vU); col=mix(col,mk.rgb,mk.a*(.78+.22*t0.r)); }
#endif
      // charcos: ocupan los rebajes de baja frecuencia y se retiran de las juntas altas
      float lo=texture2D(uFl,x/61.+vec2(.31,.12),5.).b*.55+texture2D(uFl,x/23.+vec2(.07,.52),5.).b*.45+(t1.r-.5)*.05-jt*.03; float wet=(1.-grass)*smoothstep(.560-uWet,.590-uWet,lo),damp=(1.-grass)*smoothstep(.43-uWet,.585-uWet,lo); col*=mix(1.,.66,damp);
      float rg=mix(.40+.24*t0.g+.10*t1.r,.26,damp); rg=mix(rg,.018,wet)+grass*.5+asp*(1.-wet)*.10; float f0=mix(.030,.021,wet);
      vec2 cs=contact(x); float sh=(1.-.86*smoothstep(.02,.55,cs.x))*(1.-.92*smoothstep(.02,.45,cs.y)); float R2=dot(x,x),s=shadow(p); if(s>0.&&(uNi<1.||R2<16000.)) s*=occl(p,fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.283); vec4 pl=pool(x); vec3 Ls=uSc*s*mix(1.,exp(-R2/5200.)+.05,uNi);
      vec3 o=col*(Ls*max(uL.y,0.)+(uAm*pl.a+uNi*pl.rgb)*(sh*.95+.05)+fire(x));
      // brillo directo de la luz principal (GGX) y reflejo del entorno
      { vec3 H=normalize(V+uL); float a=max(rg*rg,.004),a2=a*a,nh=max(H.y,0.),D=a2/(3.14159*pow(nh*nh*(a2-1.)+1.,2.)),nv=max(V.y,.02),nl=max(uL.y,.02); float k=(rg+1.)*(rg+1.)/8.,Gs=1./((nl*(1.-k)+k)*(nv*(1.-k)+k)); float Fs=f0+(1.-f0)*pow(1.-max(dot(V,H),0.),5.); o+=min(Ls*3.14159*D*Gs*Fs*.25*nl,vec3(9.))*(1.-wet); }
      float F=f0+(1.-f0)*pow(1.-max(V.y,0.),5.)*mix(.62*(1.-rg*.9),1.,wet); vec2 ru=q.xy/q.w+(vec2(t0.b,t1.r)-.5)*mix(.004,.0006,wet)*vec2(1.,2.); vec3 rf=uK>.5?planar(ru,rg+.10*wet*uNi,wet>.5?2.4*uNi:1.+rg*4.4,mix(.20,.035,wet)):skyT(reflect(-V,vec3(0.,1.,0.)));
      o=o*(1.-F)+rf*F*(.45+.55*sh); o=mix(o,fg,fk); gl_FragColor=vec4(o,1.); }`,
  };
  s.floor = new THREE.Mesh(new THREE.CircleGeometry(390, 96), new THREE.ShaderMaterial(fo));
  s.floor.rotation.x = -Math.PI / 2;
  s.floor.renderOrder = 8;
  G.add(s.floor);
  // las láminas son trozos opacos del mismo suelo: se dibujan antes y tapan al general, sin mezclar ni sombrear dos veces
  const mk = new THREE.Mesh(
    marks(),
    new THREE.ShaderMaterial({ ...fo, defines: { MARK: 1 }, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }),
  );
  mk.rotation.x = Math.PI / 2;
  mk.renderOrder = 7.9;
  s.floor.add(mk);
  // sombra fija de edificios y material: mapa de profundidad desde la luz principal, rehecho solo cuando cambia la hora
  const sd = new THREE.DepthTexture(4096, 2048, THREE.UnsignedShortType),
    sr = new THREE.WebGLRenderTarget(4096, 2048, { format: THREE.RedFormat, depthTexture: sd }),
    sc = new THREE.OrthographicCamera(),
    sm = new THREE.ShaderMaterial({
      side: 2,
      vertexShader: 'void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'void main(){ gl_FragColor=vec4(0.); }',
    });
  sd.compareFunction = THREE.LessEqualCompare;
  sd.minFilter = sd.magFilter = THREE.LinearFilter;
  site.uSs.value = sd;
  s.shade = dir => {
    const L = new THREE.Vector3(...dir).normalize(),
      v = new THREE.Vector3(),
      lo = new THREE.Vector3(1e9, 1e9, 1e9),
      hi = new THREE.Vector3(-1e9, -1e9, -1e9);
    sc.position.copy(L);
    sc.lookAt(0, 0, 0);
    sc.position.set(0, 0, 0);
    sc.updateMatrixWorld();
    for (const x of [-195, 185])
      for (const y of [0, 24])
        for (const z of [-205, 62]) {
          v.set(x, y, z).applyMatrix4(sc.matrixWorldInverse);
          lo.min(v);
          hi.max(v);
        }
    [sc.left, sc.right, sc.bottom, sc.top, sc.near, sc.far] = [lo.x, hi.x, lo.y, hi.y, -hi.z - 60, -lo.z + 60];
    sc.updateProjectionMatrix();
    const es = new THREE.Scene(),
      ps = pts.visible;
    es.overrideMaterial = sm;
    pts.visible = false;
    lit.visible = false;
    es.add(world, s.gse);
    r.setRenderTarget(sr);
    r.clear();
    r.render(es, sc);
    r.setRenderTarget(null);
    G.add(world, s.gse);
    pts.visible = ps;
    lit.visible = true;
    site.uSsM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(sc.projectionMatrix).multiply(sc.matrixWorldInverse);
    site.uSsR.value.set(0.42 / (hi.x - lo.x), 0.42 / (hi.y - lo.y), 0.35 / (sc.far - sc.near));
  };
  s.still = scene => {
    pts.visible = false;
    h.still.call(s, scene);
    pts.visible = true;
  };

  s.resize = (w, hh, on) => {
    s.on = on;
    s.fu.uK.value = on ? 1 : 0;
    pts.material.uniforms.uH.value = hh / 2;
  };
  /** Conecta el mapa de sombras de la luz principal con el suelo. */
  s.follow = sun => {
    const m = sun.shadow.map;
    s.fu.uSm.value = m?.depthTexture || null;
    s.fu.uSmM.value.copy(sun.shadow.matrix);
    s.fu.uSr.value = m ? 1.6 / sun.shadow.mapSize.x : 0;
    uL.value.copy(sun.position).sub(sun.target.position).normalize();
    uSc.value.set(sun.color.r, sun.color.g, sun.color.b).multiplyScalar(sun.intensity);
  };
  /** Hora e: 0 = ocaso, 1 = noche. Devuelve la luz principal: dirección, color e intensidad. */
  s.hour = e => {
    uEv.value = e;
    uS.value.set(AZ[0], mix(0.2, -0.16, e), AZ[1]).normalize();
    uNi.value = ramp(0.35, 0.8, e);
    uAm.value.set(...mix3([0.92, 0.8, 0.86], [0.035, 0.042, 0.062], Math.pow(e, 0.6)));
    bake.render(r, skyT);
    r.setRenderTarget(null);
    const n = uNi.value,
      set = 1 - ramp(0.1, 0.5, e); // el sol se apaga al ponerse; los proyectores entran después
    const look =
      n > 0 && set <= 0.001
        ? { dir: [-0.5, 0.62, 0.6], col: [1, 0.955, 0.88], sun: 1.55 * n, soft: 0.045, rim: 0.9 * n, rimDir: [14, 24, -40] }
        : { dir: [AZ[0], Math.max(0.03, uS.value.y), AZ[1]], col: mix3([1, 0.66, 0.4], [1, 0.34, 0.14], ramp(0, 0.4, e)), sun: 5.2 * set, soft: 0.012 };
    s.shade(look.dir);
    return look;
  };
  s.capture = () => {
    const es = new THREE.Scene(),
      A = uAm.value,
      e = uEv.value,
      n = uNi.value,
      c = new THREE.Vector3(1, 0.62, 0.36).multiplyScalar(0.95 * (1 - ramp(0.1, 0.5, e))).add(new THREE.Vector3(1.3, 1.25, 1.16).multiplyScalar(n)),
      gp = new THREE.Mesh(
        new THREE.CircleGeometry(300, 48),
        new THREE.MeshBasicMaterial({ color: new THREE.Color((c.x + A.x) * 0.22, (c.y + A.y) * 0.215, (c.z + A.z) * 0.2) }),
      );
    gp.rotation.x = -Math.PI / 2;
    dome.position.set(0, 0, 0);
    uDisc.value = 0;
    pts.visible = false;
    es.add(dome, gp, world);
    const g = new THREE.PMREMGenerator(r),
      t = g.fromScene(es, 0, 0.1, 900, { position: new THREE.Vector3(0, 2.4, 0) }).texture;
    g.dispose();
    gp.geometry.dispose();
    gp.material.dispose();
    uDisc.value = 1;
    pts.visible = true;
    G.add(dome, world);
    return t;
  };
  s.envs = {};
  s.setNight = n => {
    s.look = s.hour(n ? 1 : 0);
    s.env = s.envs[+n] ||= s.capture();
  };
  return s;
}
