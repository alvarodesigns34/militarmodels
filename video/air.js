// Escenario de vuelo para los vídeos: cielo, nubes volumétricas, ciudad nocturna, vapor, estelas y luces. No forma parte de la aplicación.
import * as THREE from 'three';
import { Pass } from '../src/pass.js';
import { LOOK, BOUNDS } from '../src/config.js';

const V3 = (...a) => new THREE.Vector3(...a);

/** Ruido 3D repetible: R = nubes grandes (gradiente + celdas), G = detalle celular. */
function noise3(N = 96) {
  let s = 7;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647,
    out = new Uint8Array(N * N * N * 2),
    worley = c => {
      const P = new Float32Array(c * c * c * 3).map(rnd),
        f = new Float32Array(N * N * N);
      for (let z = 0, i = 0; z < N; z++)
        for (let y = 0; y < N; y++)
          for (let x = 0; x < N; x++, i++) {
            const X = (x / N) * c,
              Y = (y / N) * c,
              Z = (z / N) * c,
              a = X | 0,
              b = Y | 0,
              d = Z | 0;
            let m = 9;
            for (let k = -1; k < 2; k++)
              for (let j = -1; j < 2; j++)
                for (let h = -1; h < 2; h++) {
                  const q = (((d + k + c) % c) * c * c + ((b + j + c) % c) * c + ((a + h + c) % c)) * 3,
                    u = a + h + P[q] - X,
                    v = b + j + P[q + 1] - Y,
                    w = d + k + P[q + 2] - Z,
                    r = u * u + v * v + w * w;
                  if (r < m) m = r;
                }
            f[i] = 1 - Math.min(1, Math.sqrt(m));
          }
      return f;
    },
    value = c => {
      const P = new Float32Array(c * c * c).map(rnd),
        f = new Float32Array(N * N * N),
        e = t => t * t * t * (t * (t * 6 - 15) + 10),
        L = (a, b, t) => a + (b - a) * t,
        g = (x, y, z) => P[(z % c) * c * c + (y % c) * c + (x % c)];
      for (let z = 0, i = 0; z < N; z++)
        for (let y = 0; y < N; y++)
          for (let x = 0; x < N; x++, i++) {
            const X = (x / N) * c,
              Y = (y / N) * c,
              Z = (z / N) * c,
              a = X | 0,
              b = Y | 0,
              d = Z | 0,
              u = e(X - a),
              v = e(Y - b),
              w = e(Z - d);
            f[i] = L(
              L(L(g(a, b, d), g(a + 1, b, d), u), L(g(a, b + 1, d), g(a + 1, b + 1, d), u), v),
              L(L(g(a, b, d + 1), g(a + 1, b, d + 1), u), L(g(a, b + 1, d + 1), g(a + 1, b + 1, d + 1), u), v),
              w,
            );
          }
      return f;
    };
  const v = [4, 8, 16, 32].map(value),
    w = [4, 8, 16, 32].map(worley);
  for (let i = 0; i < N ** 3; i++) {
    const p = v[0][i] * 0.5 + v[1][i] * 0.27 + v[2][i] * 0.15 + v[3][i] * 0.08,
      q = w[0][i] * 0.6 + w[1][i] * 0.28 + w[2][i] * 0.12,
      a = Math.min(1, Math.max(0, (p * 0.55 + q * 0.6 - 0.22) / 0.62)),
      b = w[1][i] * 0.5 + w[2][i] * 0.32 + w[3][i] * 0.18;
    out[i * 2] = a * 255;
    out[i * 2 + 1] = b * 255;
  }
  const t = new THREE.Data3DTexture(out, N, N, N);
  t.format = THREE.RGFormat;
  t.type = THREE.UnsignedByteType;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

const SKY = `uniform vec3 uSD,uSC,uZe,uHo,uHs; uniform float uSun,uStars;
float h3(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 haze(vec3 d){ float m=max(dot(normalize(d.xz+1e-5),normalize(uSD.xz+1e-5)),0.); return mix(uHo,uHs,pow(m,3.)); }
vec3 sky(vec3 d){ float y=max(d.y,0.); vec3 c=mix(uZe,haze(d),exp(-y*5.2)); float mu=max(dot(d,uSD),0.); c+=uSC*(pow(mu,900.)*.9+pow(mu,60.)*.10+pow(mu,9.)*.035)*uSun; return c; }
`;
const CLOUD = `uniform highp sampler3D uN; uniform vec3 uO; uniform vec4 uDk; uniform vec4 uCv; uniform vec3 uAT,uAB; uniform vec4 uBo; uniform vec3 uBc;
// uDk: base, techo, cobertura, densidad · uCv: escalas (tiempo, masa, detalle) y erosión
float dens(vec3 p,bool fine){ float h=(p.y-uDk.x)/(uDk.y-uDk.x); if(h<=0.||h>=1.) return 0.; vec2 w=texture(uN,vec3(p.xz/uCv.x,.37)).rg; float cv=clamp(uDk.z+(w.r-.5)*1.1,0.,1.),top=mix(.30,1.,smoothstep(.25,.85,w.r));
  float pr=smoothstep(0.,.10,h)*(1.-smoothstep(top*.55,top,h)); float b=texture(uN,p/uCv.y).r*pr; float d=clamp((b-(1.-cv))/max(cv,.05),0.,1.); if(d<=0.) return 0.;
  if(fine){ float e=texture(uN,p/uCv.z).g*.62+texture(uN,p/(uCv.z*.27)).g*.38; d=clamp((d-(1.-e)*uCv.w*(1.-d*.6))/(1.-uCv.w*.5),0.,1.); } return d*uDk.w; }
float hg(float c,float g){ float k=1.+g*g-2.*g*c; return (1.-g*g)/(k*sqrt(k)*12.566); }
vec4 march(vec3 ro,vec3 rd,float a,float b,int N,float j){ float t0=a,t1=b;
  if(abs(rd.y)>1e-5){ float u=(uDk.x-ro.y)/rd.y,v=(uDk.y-ro.y)/rd.y; t0=max(t0,min(u,v)); t1=min(t1,max(u,v)); } else if(ro.y<uDk.x||ro.y>uDk.y) return vec4(0.);
  if(t1<=t0) return vec4(0.); float mu=dot(rd,uSD),ph=min(mix(hg(mu,.62),hg(mu,-.18),.42)*7.5+.10,1.5); vec3 C=vec3(0.); float T=1.; t1=min(t1,t0+15000.); float q=pow((t1+170.)/(t0+170.),1./float(N)),t=t0,s0=t0+170.;
  for(int i=0;i<N;i++){ float n=s0*q-170.,dt=n-t,m=t+dt*j; vec3 p=ro+rd*m; float d=dens(p,true); if(d>0.){ float od=0.,st=(uDk.y-uDk.x)*.035; vec3 l=p; for(int k=0;k<5;k++){ l+=uSD*st; od+=dens(l,k<2)*st; st*=1.9; }
      float h=clamp((p.y-uDk.x)/(uDk.y-uDk.x),0.,1.),be=exp(-od)*.78+exp(-od*.22)*.22,pw=1.-.62*exp(-d*dt*1.6-d*30.); vec3 L=uSC*be*ph*pw+mix(uAB,uAT,smoothstep(0.,.75,h))*(.35+.65*h);
      if(uBo.w>0.){ vec3 e=p-uBo.xyz; L+=uBc*uBo.w/(1.+dot(e,e)*uBo.w*0.+dot(e,e)/160000.); }
      float f=1.-exp(-m*uHz*1e-4); L=mix(L,haze(rd),f); float x=exp(-d*dt); C+=T*(1.-x)*L; T*=x; if(T<.012){ T=0.; break; } }
    t=n; s0=n+170.; } return vec4(C,1.-T); }
`;
const CITY = `uniform float uCity,uCh; uniform vec3 uO;
float vn(vec2 x){ vec2 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
vec3 tone(float w){ return w<.55?vec3(1.,.50,.17):w<.86?vec3(1.,.80,.55):w<.97?vec3(.66,.84,1.):vec3(1.,.14,.07); }
vec3 lamp(vec2 x,float c,float r,float px,float p,float seed){ vec2 g=x/c,i=floor(g); float k=h2(i+seed),f=smoothstep(.22,.6,px/c); vec3 m=vec3(1.,.66,.36)*p*3.14*r*r/(c*c); if(k>p) return m*f; vec2 q=(vec2(h2(i+seed+3.1),h2(i+seed+7.7))*.6+.2-fract(g))*c; float R=max(r,px*.62); return mix(tone(h2(i+seed+11.))*exp(-dot(q,q)/(R*R))*(r*r)/(R*R)*(.3+1.7*fract(k*771.)),m,f); }
// hilera de farolas a lo largo de una calle: d = distancia al eje, s = recorrido
float row(float d,float s,float gap,float r,float px){ float R=max(r,px*.62),a=(fract(s/gap)-.5)*gap,f=smoothstep(.22,.6,px/gap); return mix(exp(-(d*d+a*a)/(R*R))*r*r/(R*R),exp(-d*d/(R*R))*1.77*r*r/(R*gap),f); }
vec3 city(vec3 ro,vec3 rd){ if(rd.y>-.004) return vec3(0.); float t=(-uCh-ro.y)/rd.y; vec2 x=ro.xz+rd.xz*t; float px=t*uPx/max(sqrt(-rd.y),.12);
  x+=vec2(vn(x/700.),vn(x/700.+40.))*220.; // calles que se curvan
  vec2 g=x/2100.,ig=floor(g),id=vec2(0.); float a=9.,b=9.; for(int j=-1;j<2;j++) for(int i=-1;i<2;i++){ vec2 c=ig+vec2(i,j),q=c+.15+.7*vec2(h2(c+2.),h2(c+5.))-g; float d=length(q); if(d<a){ b=a; a=d; id=c; } else if(d<b) b=d; }
  float edge=(b-a)*1050.,h=h2(id+9.),an=h*3.14; float den=smoothstep(.34,.86,vn(x/2300.+3.)*.62+h2(id+31.)*.42)*mix(.55,1.,vn(x/420.)); float riv=abs(vn(x/6500.+17.)-.5); den*=smoothstep(.012,.03,riv);
  mat2 R=mat2(cos(an),-sin(an),sin(an),cos(an)); vec2 y=R*x,B=vec2(150.+90.*h2(id+1.),78.+50.*h2(id+4.)),k=y/B,ik=floor(k),e=(abs(fract(k)-.5)-.5)*-B; vec3 c=vec3(0.); vec3 ct=tone(h2(id+77.)*.9);
  float av=step(.80,h2(vec2(ik.x+step(.5,fract(k.x)),id.x+3.))),aw=step(.76,h2(vec2(ik.y+step(.5,fract(k.y)),id.y+8.)));
  c+=ct*(row(e.x,y.y,31.,3.,px)*(1.+av*2.2)+row(e.y,y.x,31.,3.,px)*(1.+aw*2.2))*4.5*den;
  c+=lamp(y,19.,1.5,px,.42*den,1.)*3.2+lamp(y+7.,43.,2.4,px,.5*den,5.)*5.+lamp(y,170.,5.5,px,.36*den,9.)*9.;
  // rondas entre barrios: doble hilera y tráfico
  c+=vec3(1.,.58,.24)*(row(edge-11.,x.x+x.y,34.,4.,px)*7.+exp(-pow((edge-6.)/max(7.,px),2.))*7./max(7.,px)*.28)*smoothstep(.34,.70,vn(x/1500.+60.)+den*.22)*.75;
  float u=floor((x.x-x.y)/22.+uTm*1.4); c+=(h2(vec2(u,3.))>.5?vec3(1.,.10,.04):vec3(1.,.95,.85))*step(.55,h2(vec2(u,8.)))*exp(-pow((edge-4.)/max(2.2,px*.7),2.))*2.2/max(2.2,px*.7)*2.5*smoothstep(30.,8.,px);
  c+=vec3(1.,.50,.20)*(den*den*.030+.0016); return c*uCity*exp(-t/12000.); }
`;

/** Ambientes de vuelo. Las posiciones están en metros respecto a la formación; el avance se logra desplazando el aire. */
export const AIR = {
  ocaso: {
    sd: [-0.82, 0.075, -0.56],
    sc: [9.5, 4.1, 1.55],
    ze: [0.028, 0.062, 0.17],
    ho: [0.2, 0.13, 0.2],
    hs: [1.3, 0.47, 0.15],
    at: [0.13, 0.15, 0.29],
    ab: [0.07, 0.055, 0.1],
    sun: 1,
    hz: 0.75,
    look: { env: 0.9, sun: 6.2, col: [1, 0.55, 0.27], ex: 0.9, bl: 0.24, con: 0.5, vig: 0.34, sat: 1.1, rim: 0.0, soft: 0.012 },
  },
  noche: {
    sd: [0.42, 0.5, -0.76],
    sc: [0.55, 0.7, 1.05],
    ze: [0.0022, 0.004, 0.0105],
    ho: [0.012, 0.0155, 0.026],
    hs: [0.024, 0.026, 0.036],
    at: [0.02, 0.028, 0.05],
    ab: [0.05, 0.027, 0.013],
    sun: 0.3,
    stars: 1,
    hz: 0.7,
    look: { env: 1.5, sun: 1.5, col: [0.62, 0.78, 1], ex: 1.5, bl: 0.3, con: 0.36, vig: 0.42, sat: 1.05, rim: 0.0, soft: 0.02 },
  },
  tormenta: {
    sd: [0.8, 0.34, -0.5],
    sc: [0.36, 0.41, 0.52],
    ze: [0.0016, 0.002, 0.0032],
    ho: [0.0065, 0.0078, 0.0105],
    hs: [0.022, 0.025, 0.032],
    at: [0.0105, 0.0125, 0.0175],
    ab: [0.002, 0.0024, 0.0034],
    sun: 0,
    hz: 1.3,
    look: { env: 1.35, sun: 1.7, col: [0.8, 0.88, 1], ex: 1.35, bl: 0.24, con: 0.42, vig: 0.42, sat: 0.55, rim: 0.0, soft: 0.05 },
  },
};
AIR.mordor = {
  ...AIR.tormenta,
  sd: [0.85, 0.22, 0.2],
  sc: [3.4, 0.34, 0.1],
  ze: [0.006, 0.0012, 0.0015],
  ho: [0.1, 0.012, 0.007],
  hs: [0.75, 0.07, 0.022],
  at: [0.05, 0.007, 0.008],
  ab: [0.14, 0.014, 0.007],
  sun: 1,
  bolt: [1.5, 0.2, 0.08],
  look: { ...AIR.tormenta.look, env: 1.5, sun: 3.6, col: [1, 0.16, 0.06], ex: 1.25, sat: 1.05 },
};
/** Bancos de nubes: [base, techo, cobertura, densidad], escalas y erosión. */
export const DECK = {
  mar: { d: [-620, -90, 0.6, 0.022], c: [9000, 1500, 210, 0.42] },
  torres: { d: [-520, 420, 0.5, 0.02], c: [5200, 1300, 230, 0.5] },
  dentro: { d: [-260, 260, 0.56, 0.02], c: [2600, 520, 95, 0.55] },
  rotas: { d: [-900, -420, 0.36, 0.02], c: [6000, 1200, 230, 0.55] },
  nada: { d: [-9000, -8990, 0, 0], c: [9000, 1500, 210, 0.4] },
};

export function makeAir(h, r) {
  const s = Object.create(h),
    none = () => ({ visible: false }),
    G = (s.group = new THREE.Group()),
    RT = (w, H) => new THREE.WebGLRenderTarget(w, H, { type: THREE.HalfFloatType, depthBuffer: false });
  for (const k of ['box', 'steel', 'lamps', 'dims', 'gse', 'floor']) s[k] = none();
  s.near = null;
  s.on = false;
  s.fu = { uJ: { value: 0 }, uFi: { value: Array.from({ length: 5 }, () => new THREE.Vector4()) }, uOf: { value: new THREE.Vector2() } };
  const u = (s.u = {
    uN: { value: noise3() },
    uO: { value: V3() }, // desplazamiento del aire
    uSD: { value: V3(0, 1, 0) },
    uSC: { value: V3() },
    uZe: { value: V3() },
    uHo: { value: V3() },
    uHs: { value: V3() },
    uAT: { value: V3() },
    uAB: { value: V3() },
    uBo: { value: new THREE.Vector4(0, 0, 0, 0) },
    uBc: { value: V3(0.75, 0.86, 1.2) },
    uDk: { value: new THREE.Vector4() },
    uCv: { value: new THREE.Vector4() },
    uHz: { value: 1 },
    uSun: { value: 1 },
    uStars: { value: 0 },
    uCity: { value: 0 },
    uCh: { value: 1800 },
    uPx: { value: 0.001 },
    uTm: { value: 0 },
    uCam: { value: V3() },
    uInv: { value: new THREE.Matrix4() },
    uA: { value: 0 },
    uB: { value: 22000 },
    uJ: { value: 0 },
    uBg: { value: null },
    uFg: { value: null },
    uSoft: { value: 1.6 },
    uRes: { value: new THREE.Vector2() },
  });
  const cloudPass = steps =>
    new Pass(
      `precision highp sampler3D; varying vec2 vUv; uniform mat4 uInv; uniform vec3 uCam; uniform float uA,uB,uJ,uHz; ${SKY}${CLOUD}
      void main(){ vec4 q=uInv*vec4(vUv*2.-1.,1.,1.); vec3 d=normalize(q.xyz/q.w-uCam); float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uJ); gl_FragColor=march(uCam+uO,d,uA,uB,${steps},j); }`,
      u,
      { glslVersion: null },
    );
  const back = cloudPass(84),
    front = cloudPass(30);
  let bg = RT(4, 4),
    fg = RT(4, 4);
  s.scale = 3;
  s.resize = (w, H) => {
    bg.dispose();
    fg.dispose();
    bg = RT(Math.ceil(w / s.scale), Math.ceil(H / s.scale));
    fg = RT(Math.ceil(w / s.scale), Math.ceil(H / s.scale));
    u.uBg.value = bg.texture;
    u.uFg.value = fg.texture;
    u.uRes.value.set(w, H);
  };
  const domeFS =
    env => `precision highp sampler3D; varying vec3 d; uniform float uPx,uTm,uHz; uniform vec3 uCam; uniform sampler2D uBg; uniform vec2 uRes; uniform float uSoft; ${SKY}${CITY}${env ? CLOUD.replace('uniform vec3 uO;', '') : ''}
    void main(){ vec3 n=normalize(d),c=sky(n); if(uStars>0.&&n.y>0.){ vec3 g=n*260.,i=floor(g); float k=h3(i),m=length(fract(g)-.5-.3*(vec3(h3(i+3.),h3(i+5.),h3(i+9.))-.5)); c+=mix(vec3(1.,.86,.72),vec3(.75,.86,1.),fract(k*313.))*step(.9950,k)*smoothstep(.34,.02,m)*pow(fract(k*7919.),3.)*.9*uStars*smoothstep(.0,.2,n.y); }
      if(uCity>0.) c+=city(uCam+uO,n);
      ${env ? 'vec4 q=march(uCam+uO,n,0.,22000.,40,.5); c=c*(1.-q.a)+q.rgb; c=min(c,vec3(9.));' : 'vec2 z=gl_FragCoord.xy/uRes,o=1.5/uRes*uSoft; vec4 q=(texture2D(uBg,z+o*vec2(1.,.4))+texture2D(uBg,z+o*vec2(-.4,1.))+texture2D(uBg,z+o*vec2(-1.,-.4))+texture2D(uBg,z+o*vec2(.4,-1.)))*.25; c=c*(1.-q.a)+q.rgb;'} gl_FragColor=vec4(c,1.); }`;
  const domeM = env =>
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: u,
      vertexShader:
        'varying vec3 d; void main(){ vec4 w=modelMatrix*vec4(position,1.); d=w.xyz-cameraPosition; gl_Position=(projectionMatrix*viewMatrix*w).xyww; }',
      fragmentShader: domeFS(env),
    });
  const dome = (s.skl = new THREE.Mesh(new THREE.SphereGeometry(400, 48, 32), domeM(false)));
  dome.renderOrder = 9;
  dome.frustumCulled = false;
  G.add(dome);
  const veil = (s.veil = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: u,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: 'uniform sampler2D uFg; uniform vec2 uRes; void main(){ gl_FragColor=texture2D(uFg,gl_FragCoord.xy/uRes); }',
    }),
  ));
  veil.frustumCulled = false;
  veil.renderOrder = 60;
  veil.visible = false;
  G.add(veil);
  s.split = 0; // distancia a la que el velo de nubes pasa por delante de los aviones; 0 = todo detrás
  s.setDims = () => {};
  s.capture = () => {
    const es = new THREE.Scene(),
      m = new THREE.Mesh(dome.geometry, domeM(true)),
      c0 = u.uCam.value.clone();
    u.uCam.value.set(0, 0, 0);
    es.add(m);
    const g = new THREE.PMREMGenerator(r),
      t = g.fromScene(es, 0, 0.1, 900).texture;
    g.dispose();
    m.material.dispose();
    u.uCam.value.copy(c0);
    return t;
  };
  s.envs = {};
  /** Fija ambiente y banco de nubes; el mapa de entorno se calcula una vez por combinación. */
  s.weather = (a, k, over = {}) => {
    const A = AIR[a],
      D = { ...DECK[k], ...over };
    u.uSD.value.set(...(over.sd || A.sd)).normalize();
    u.uSC.value.set(...A.sc);
    u.uZe.value.set(...A.ze);
    u.uHo.value.set(...A.ho);
    u.uHs.value.set(...A.hs);
    u.uAT.value.set(...A.at);
    u.uAB.value.set(...A.ab);
    u.uDk.value.set(...D.d);
    u.uCv.value.set(...D.c);
    u.uHz.value = A.hz;
    u.uSun.value = A.sun;
    u.uStars.value = A.stars || 0;
    u.uCity.value = over.city || 0;
    u.uCh.value = over.ch || 1800;
    u.uBc.value.set(...(A.bolt || [0.75, 0.86, 1.2]));
    u.uBo.value.w = 0;
    s.look = { ...A.look, ...over.look, dir: u.uSD.value.toArray() };
    const key = [a, k, over.key || ''].join();
    s.env = s.envs[key] ||= s.capture();
  };
  s.setNight = () => {
    if (!s.look) s.weather('ocaso', 'mar');
  };
  let n = 0;
  s.prerender = (scene, cam) => {
    cam.updateMatrixWorld();
    u.uCam.value.setFromMatrixPosition(cam.matrixWorld);
    u.uInv.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse);
    u.uPx.value = (2 * Math.tan((cam.fov * Math.PI) / 360)) / u.uRes.value.y;
    u.uJ.value = (++n * 0.618034) % 1;
    u.uA.value = s.split;
    u.uB.value = 22000;
    back.render(r, bg);
    veil.visible = s.split > 0;
    if (s.split > 0) {
      u.uA.value = 0.5;
      u.uB.value = s.split;
      front.render(r, fg);
    }
    r.setRenderTarget(null);
  };
  s.follow = null;
  LOOK.cielo = [0, 1].map(() => ({ ...LOOK.pista[0], tint: { f22: 1, f35: 1, su57: 1 }, gl: 1, rough: 0.05, rimCol: [1, 1, 1], rimDir: [1, 1, 1] }));
  BOUNDS.cielo = { x: 1e6, z: 1e6, y0: -1e6, y1: 1e6, max: 1e6 };
  return s;
}

const N3 = `float h31(vec3 q){ q=fract(q*.1031); q+=dot(q,q.zyx+31.32); return fract((q.x+q.y)*q.z); }
float ns(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }`;
const premul = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

/** Vapor sobre las alas, estelas de punta y luces de un avión. Coordenadas del modelo: x del morro hacia atrás, y desde el suelo, z a babor. */
export class Aero {
  constructor(j) {
    this.j = j;
    const a = j.ac,
      K = { f22: [4.9, 1.75, 13.5], f35: [4.4, 1.5, 11.5], su57: [4.5, 2.2, 14.5] }[j.id],
      sp = a.span / 2,
      x0 = K[0],
      x1 = a.L + 5,
      y0 = { f22: 2.32, f35: 2.3, su57: 2.35 }[j.id],
      y1 = 5.4,
      box = new THREE.BoxGeometry(x1 - x0, y1 - y0, sp * 2 + 0.6);
    box.translate((x0 + x1) / 2, (y0 + y1) / 2, 0);
    this.vm = new THREE.ShaderMaterial({
      ...premul,
      side: THREE.FrontSide,
      uniforms: {
        uV: { value: 0 },
        uT: { value: 0 },
        uC: { value: V3(1, 1, 1) },
        a: { value: V3(x0, y0, -sp - 0.3) },
        b: { value: V3(x1, y1, sp + 0.3) },
        k: { value: V3(...K) },
        uJ: { value: 0 },
      },
      vertexShader:
        'varying vec3 p,c; void main(){ p=position; c=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 p,c; uniform float uV,uT,uJ; uniform vec3 uC,a,b,k; ${N3}
      float den(vec3 q){ float x=(q.x-k.x)/(k.z-k.x),z=abs(q.z); if(x<0.) return 0.;
        float zc=mix(k.y*.75,k.y*1.35,x),yc=2.55+x*.75; vec2 r=vec2(z-zc,q.y-yc)/mix(.16,.95,clamp(x,0.,1.4)); float tb=ns(vec3(q.x*1.5-uT*26.,q.y*2.6,q.z*2.6))*.65+ns(vec3(q.x*4.-uT*60.,q.y*6.,q.z*6.))*.35;
        float vx=exp(-dot(r,r)*1.5)*smoothstep(0.,.10,x)*(1.-smoothstep(1.0,1.45,x));
        float sw=(q.x-k.x-(z-k.y)*.95)/(k.z-k.x); float sh=smoothstep(.10,.28,sw)*(1.-smoothstep(.45,.95,sw))*exp(-max(q.y-2.35,0.)*1.9)*smoothstep(b.z,b.z-1.6,z)*smoothstep(.6,1.6,z);
        return max(vx*1.5*smoothstep(.05,.70,tb+.16),sh*1.25*smoothstep(.12,.80,tb+.12*uV)); }
      void main(){ vec3 d=normalize(p-c),iv=1./d,m=(a-c)*iv,n=(b-c)*iv,lo=min(m,n),hi=max(m,n); float t0=max(max(lo.x,lo.y),max(lo.z,0.)),t1=min(hi.x,min(hi.y,hi.z)); if(t1<=t0||uV<.004) discard; const int N=26; float dt=(t1-t0)/float(N),j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uJ),T=1.; vec3 C=vec3(0.);
        for(int i=0;i<N;i++){ vec3 q=c+d*(t0+(float(i)+j)*dt); float e=den(q)*uV*.85; float x=exp(-e*dt); C+=T*(1.-x)*uC*(.72+.28*clamp((q.y-2.)*.6,0.,1.)); T*=x; if(T<.02) break; } gl_FragColor=vec4(C,1.-T); }`,
    });
    this.vap = new THREE.Mesh(box, this.vm);
    this.vap.renderOrder = 30;
    this.vap.frustumCulled = false;
    j.geo.add(this.vap);
    // estelas: cinta que siempre mira a la cámara
    const n = 80,
      P = [],
      I = [];
    for (let s = 0; s < 2; s++) for (let i = 0; i <= n; i++) for (const q of [-1, 1]) P.push(i / n, q, s ? 1 : -1);
    for (let s = 0; s < 2; s++)
      for (let i = 0; i < n; i++) {
        const o = (s * (n + 1) + i) * 2;
        I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setIndex(I);
    const tip = a.lights[0].p;
    this.tm = new THREE.ShaderMaterial({
      ...premul,
      side: THREE.DoubleSide,
      uniforms: {
        uV: { value: 0 },
        uC: { value: V3(1, 1, 1) },
        uT: { value: 0 },
        uP: { value: V3(tip[0] + 0.5, tip[1], tip[2]) },
        uB: { value: V3() },
        uL: { value: 70 },
      },
      vertexShader: `varying vec2 q; varying float x; uniform vec3 uP,uB; uniform float uL; vec3 at(float t,float s){ float d=t*t*uL; return vec3(uP.x+d,uP.y,uP.z*s)+uB*d*d*.001; }
        void main(){ float t=position.x; vec3 A=(modelMatrix*vec4(at(t,position.z),1.)).xyz,B=(modelMatrix*vec4(at(t+.01,position.z),1.)).xyz; vec3 T=normalize(B-A),S=normalize(cross(T,cameraPosition-A)); x=t*t*uL; float w=.035+.012*x; q=vec2(t,position.y); gl_Position=projectionMatrix*viewMatrix*vec4(A+S*position.y*w,1.); }`,
      fragmentShader: `varying vec2 q; varying float x; uniform float uV,uT; uniform vec3 uC; ${N3} void main(){ float e=exp(-q.y*q.y*3.2)-.04; float k=ns(vec3(x*.9-uT*30.,q.y*1.5,2.))*.6+ns(vec3(x*3.-uT*70.,q.y*3.,7.))*.4; float a=clamp(e*(.35+k)*pow(1.-q.x,1.4)*smoothstep(0.,.02,q.x)*uV,0.,1.); gl_FragColor=vec4(uC*a,a); }`,
    });
    this.tr = new THREE.Mesh(g, this.tm);
    this.tr.frustumCulled = false;
    this.tr.renderOrder = 31;
    j.geo.add(this.tr);
    // luces: rojo a babor, verde a estribor, blanca en cola, anticolisión y faro del tren
    const L = [
        ...a.lights.map(l => [l.p, { r: [1, 0.06, 0.03], g: [0.04, 1, 0.3], w: [1, 0.92, 0.8] }[l.c], 0]),
        [[a.L * 0.52, 3.05, 0], [1, 0.05, 0.03], 1],
        [[a.L * 0.5, 0.85, 0], [1, 0.05, 0.03], 1],
      ],
      nose = { f22: [4.9, 1.0, 0], f35: [3.9, 1.0, 0], su57: [5.2, 1.1, 0] }[j.id];
    L.push([nose, [1, 0.96, 0.88], 2]);
    const lg = new THREE.BufferGeometry();
    lg.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        L.flatMap(l => l[0]),
        3,
      ),
    );
    lg.setAttribute(
      'c',
      new THREE.Float32BufferAttribute(
        L.flatMap(l => l[1]),
        3,
      ),
    );
    lg.setAttribute(
      'k',
      new THREE.Float32BufferAttribute(
        L.map(l => l[2]),
        1,
      ),
    );
    this.lm = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      uniforms: { uK: { value: V3() }, uH: { value: 1920 } },
      vertexShader:
        'attribute vec3 c; attribute float k; varying vec3 q; uniform vec3 uK; uniform float uH; void main(){ vec4 v=modelViewMatrix*vec4(position,1.); v.xyz*=1.-.5/max(-v.z,1.); gl_Position=projectionMatrix*v; float I=k<.5?uK.x:k<1.5?uK.y:uK.z; vec3 ax=normalize((modelViewMatrix*vec4(-1.,0.,0.,0.)).xyz); if(k>1.5) I*=pow(max(dot(ax,normalize(-v.xyz)),0.),24.)*8.; q=c*I; float s=(k>1.5?1.5:.50)*projectionMatrix[1][1]*uH*.5/max(-v.z,.3); gl_PointSize=I>0.?clamp(s*(.6+.4*sqrt(I)),7.,900.):0.; }',
      fragmentShader:
        'varying vec3 q; void main(){ vec2 u=gl_PointCoord*2.-1.; float d=dot(u,u); if(d>1.) discard; float a=exp(-d*130.)*26.+exp(-d*14.)*1.1+.10*pow(1.-d,3.); gl_FragColor=vec4(q*a+min(dot(q,vec3(1.)),4.)*exp(-d*160.)*6.,1.); }',
    });
    this.lp = new THREE.Points(lg, this.lm);
    this.lp.frustumCulled = false;
    this.lp.renderOrder = 40;
    j.geo.add(this.lp);
    this.set({});
  }
  /** v: vapor · tr: estelas · nav, bea, land: intensidades de las luces · col: color de la luz sobre el vapor · bend: curva de la estela */
  set({ v = 0, tr = 0, nav = 0, bea = 0, land = 0, col = [1, 1, 1], bend = [0, 0, 0] }) {
    this.vm.uniforms.uV.value = v;
    this.vap.visible = v > 0.004;
    this.tm.uniforms.uV.value = tr;
    this.tr.visible = tr > 0.004;
    this.lm.uniforms.uK.value.set(nav, bea, land);
    this.lp.visible = nav + bea + land > 0;
    this.vm.uniforms.uC.value.set(...col);
    this.tm.uniforms.uC.value.set(...col);
    this.tm.uniforms.uB.value.set(...bend);
  }
  tick(t, k, h) {
    this.vm.uniforms.uT.value = this.tm.uniforms.uT.value = t % 60;
    this.vm.uniforms.uJ.value = (k * 0.618) % 1;
    this.lm.uniforms.uH.value = h;
  }
}
