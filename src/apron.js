// Pista exterior: cielo procedural del ocaso a la noche, plataforma de hormigón con charcos, sombras solares reales y luces de aeródromo.
import * as THREE from 'three';
import { Soup, rbox, cyl, rod } from './geo.js';
import { MAT } from './common.js';
import { Pass, FLOOR_VS, FIRE, PLANAR, CONTACT, floorUniforms } from './pass.js';

/** Acimut del sol poniente: por detrás del ala lejana en las vistas generales, para recortar la silueta. */
const AZ = [-0.35, -0.937];
const SW = 2048,
  SH = 512;
const f3 = v => v.toFixed(3);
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
  // dos capas de nubes: estratocúmulos bajos encendidos desde abajo y cirros altos en hebras
  float mu=clamp(dot(d,S),-1.,1.),w=.5+.5*mu; vec2 p=d.xz/(y+.075); vec2 q=p*.42+vec2(3.7,1.2); q+=.55*vec2(fb(q*.9+4.),fb(q*.9+9.));
  float D=fb(q),D2=fb(q+S.xz*.10); float cov=smoothstep(.53,.74,D)*smoothstep(.012,.075,y)*(1.-.25*smoothstep(.5,1.,y));
  float lit=clamp((D-D2)*5.+.55,0.,1.5); vec3 warm=mix(vec3(.62,.36,.40),vec3(2.2,.82,.33),pow(w,2.2)),shade=mix(vec3(.170,.170,.250),vec3(.42,.25,.27),w); vec3 cl=mix(shade,warm,lit*(.55+.45*(1.-smoothstep(.35,.95,D)))); cl+=vec3(1.1,.5,.18)*pow(max(mu,0.),30.)*(1.-cov);
  vec3 cn=mix(vec3(.0045,.0058,.0105),vec3(.034,.024,.023),exp(-y*9.)); cl=exp(mix(log(cl+1e-4),log(cn),uEv)); o=mix(o,cl,cov*.90);
  vec2 k=vec2(p.x*.80+p.y*.6,-p.x*.6+p.y*.80)*vec2(.16,.95); float ci=smoothstep(.47,.80,fb(k*1.5+vec2(.9*fb(k*.8),0.)))*smoothstep(.05,.30,y); o+=ci*exp(mix(log(mix(vec3(.24,.16,.19),vec3(1.25,.60,.36),w)),log(vec3(.0020,.0024,.0042)),uEv))*.75;
  gl_FragColor=vec4(o,1.); }`;

/** Lectura del cielo horneado, con el perfil lejano de lomas bajo el horizonte. */
const SKY = `uniform sampler2D uSky; uniform float uEv;
vec3 skyT(vec3 d){ return textureLod(uSky,vec2(atan(d.z,d.x)*.15915494+.5,sqrt(clamp(d.y,.0004,1.))),0.).rgb; }
vec3 fogC(vec3 d){ vec2 h=normalize(d.xz+1e-4); return skyT(vec3(h.x,.0025,h.y))*mix(vec3(.80,.80,.84),vec3(.9),uEv); }
float hill(vec2 h){ float a=atan(h.y,h.x); return .0105+.0065*sin(a*3.+1.)+.0042*sin(a*7.3+2.)+.0022*sin(a*17.+.6)+.0010*sin(a*41.)+.0007*sin(a*97.); }
vec3 horizon(vec3 d){ vec2 h=normalize(d.xz+1e-4); float y=clamp(d.y/max(length(d.xz),1e-3),-9.,9.),H=hill(h),w=min(fwidth(y),.02)+1e-5; vec3 f=fogC(d),c=skyT(d); c=mix(c,f*vec3(.50,.50,.58),smoothstep(H+w,H-w,y)); c=mix(c,f*vec3(.33,.33,.40),smoothstep(H*.42+w,H*.42-w,y-.0010*sin(h.x*60.))); return y<0.?mix(f*vec3(.33,.33,.40),f,clamp(-y*60.,0.,1.)):c; }
`;

/** Torres de iluminación de la plataforma: [x, z]. */
export const MASTS = [
  [-52, -40],
  [-17, -44],
  [20, -44],
  [56, -40],
  [-36, 47],
  [24, 49],
];

function scenery() {
  const S = new Soup();
  // hangares de cubierta curva, torre de control y edificios bajos al otro lado de la calle de rodaje
  const arch = (x, z, w, h, d, tint) => {
    const n = 14,
      R = [];
    for (let i = 0; i <= n; i++) {
      const t = Math.PI * (i / n);
      R.push([x - (Math.cos(t) * w) / 2, h * 0.62 + Math.sin(t) * h * 0.38]);
    }
    const rows = [z + d / 2, z - d / 2].map(q => [[x - w / 2, 0, q], ...R.map(([a, b]) => [a, b, q]), [x + w / 2, 0, q]]);
    S.grid(rows, { center: [x, h * 0.4, z], tag: 'mgrey', tint });
    S.fan(rows[0], 'mgrey', [0, 0, 1]);
    for (let k = 0; k < 6; k++)
      S.geom(rbox(w / 6.6 - 0.4, h * 0.56, 0.3, 0.05), 'mwhite', {
        pos: [x + (k - 2.5) * (w / 6.6), h * 0.29, z + d / 2 + 0.15],
        tint: tint * (k % 2 ? 0.66 : 0.6),
      });
  };
  [-150, -92, -34, 26, 88].forEach((x, i) => arch(x, -165 - (i % 2) * 6, 48, 17, 46, 0.66 + 0.05 * (i % 3)));
  S.geom(cyl(3.0, 3.8, 30, 20), 'mwhite', { pos: [146, 15, -178], tint: 0.62 });
  S.geom(cyl(6.6, 4.6, 3.4, 20), 'mwhite', { pos: [146, 31.6, -178], tint: 0.55 });
  S.geom(cyl(7.2, 6.4, 3.6, 20), 'black', { pos: [146, 35.1, -178] });
  S.geom(cyl(7.6, 7.6, 0.7, 20), 'mwhite', { pos: [146, 37.2, -178], tint: 0.6 });
  rod(S, [146, 37, -178], [146, 47, -178], 0.16, 'steel', 6);
  for (const [x, z, w, h, d] of [
    [170, -170, 30, 8, 18],
    [205, -160, 26, 6, 16],
    [-205, -165, 44, 9, 20],
    [120, -182, 24, 7, 12],
    [-250, -120, 30, 7, 20],
    [255, -110, 36, 8, 22],
    [-160, 190, 60, 11, 26],
    [60, 215, 80, 9, 26],
    [180, 190, 44, 14, 30],
  ])
    S.geom(rbox(w, h, d, 0.1), 'mgrey', { pos: [x, h / 2, z], tint: 0.55 });
  // línea de árboles muy lejana: solo rompe el horizonte
  for (let i = 0; i < 150; i++) {
    const a = i * 2.39996,
      z = Math.cos(a) * 12 + (i % 2 ? 250 : -235),
      x = -330 + i * 4.4;
    S.geom(new THREE.SphereGeometry(3.2 + 2.4 * Math.abs(Math.sin(i * 7.7)), 7, 5), 'green', { pos: [x, 2.4, z], tint: 0.35 });
  }
  for (const [x, z] of MASTS) {
    S.geom(cyl(0.16, 0.42, 26, 12), 'mgrey', { pos: [x, 13, z], tint: 0.6 });
    S.geom(cyl(0.9, 1.0, 0.7, 16), 'mgrey', { pos: [x, 0.35, z], tint: 0.9 });
    S.geom(rbox(5.2, 0.16, 1.5, 0.03), 'mgrey', { pos: [x, 26, z], tint: 0.5 });
    for (let i = 0; i < 5; i++)
      S.geom(rbox(0.86, 0.6, 0.3, 0.04), 'dark', { pos: [x - 2.05 + i * 1.02, 26.55, z - Math.sign(z) * 0.62], rot: [-Math.sign(z) * 0.62, 0, 0] });
  }
  return S;
}
const lamps = () => {
  const S = new Soup();
  for (const [x, z] of MASTS)
    for (let i = 0; i < 5; i++)
      S.geom(new THREE.PlaneGeometry(0.76, 0.5), 'x', { pos: [x - 2.05 + i * 1.02, 26.46, z - Math.sign(z) * 0.79], rot: [-Math.sign(z) * 0.62, 0, 0] });
  return S;
};

/** Balizas: borde azul de rodaje, eje verde, umbral y luces lejanas de la base. [x, y, z, r, g, b, tamaño] */
function beacons() {
  const L = [],
    add = (x, y, z, c, s) => L.push([x, y, z, ...c, s]);
  const blue = [0.1, 0.28, 2.6],
    green = [0.12, 1.7, 0.5],
    warm = [2.4, 1.45, 0.6],
    red = [2.6, 0.12, 0.06];
  for (let x = -250; x <= 250; x += 15) {
    add(x, 0.35, -62, blue, 0.16);
    add(x, 0.35, -88, blue, 0.16);
    add(x, 0.35, 58, blue, 0.16);
    if (Math.abs(x) % 30 === 10) add(x, 0.05, -75, green, 0.1);
  }
  [-150, -92, -34, 26, 88].forEach(x => {
    for (const q of [-14, 14]) add(x + q, 11.4, -139, warm, 0.5);
  });
  for (let i = 0; i < 60; i++) {
    const a = (i * 0.61803) % 1,
      s = i % 2 ? 1 : -1;
    add(-320 + 640 * a, 2 + 5 * ((i * 0.4142) % 1), s * (205 + 50 * ((i * 0.7321) % 1)), i % 7 ? warm : [2, 2.1, 2.3], 0.34);
  }
  add(146, 47, -178, red, 0.5);
  for (const [x, z] of MASTS) add(x, 27.2, z, red, 0.22);
  const g = new THREE.BufferGeometry();
  g.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      L.flatMap(v => v.slice(0, 3)),
      3,
    ),
  );
  g.setAttribute(
    'c',
    new THREE.Float32BufferAttribute(
      L.flatMap(v => v.slice(3, 6)),
      3,
    ),
  );
  g.setAttribute(
    's',
    new THREE.Float32BufferAttribute(
      L.map(v => v[6]),
      1,
    ),
  );
  return g;
}

export function makeApron(h, r, T) {
  const s = Object.create(h),
    none = () => ({ visible: false }),
    G = (s.group = new THREE.Group());
  s.box = none();
  s.steel = none();
  s.lamps = none();
  s.gse = none();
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
    uNi = { value: 0 }; // encendido de las luces de la base
  s.uNi = uNi;
  const bake = new Pass(SKY_BAKE, { uEv, uS });
  const dome = (s.skl = new THREE.Mesh(
    new THREE.SphereGeometry(400, 48, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { uSky, uEv, uS, uDisc },
      vertexShader: 'varying vec3 d; void main(){ vec4 w=modelMatrix*vec4(position,1.); d=w.xyz-cameraPosition; gl_Position=(projectionMatrix*viewMatrix*w).xyww; }',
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

  // edificios y torres: Lambert con la luz principal, cielo y bruma hacia el horizonte
  const far = new THREE.Mesh(
    scenery().build({ mat: t => MAT[t] || MAT.steel }),
    new THREE.ShaderMaterial({
      vertexColors: true,
      uniforms: { uSky, uEv, uSc, uL, uAm, uNi },
      vertexShader:
        'varying vec3 p,n,c; void main(){ vec4 w=modelMatrix*vec4(position,1.); p=w.xyz; n=normal; c=color; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `varying vec3 p,n,c; uniform vec3 uSc,uL,uAm; uniform float uNi; ${SKY}
      void main(){ vec3 N=normalize(n),d=p-cameraPosition; float D=length(d); vec3 E=uSc*max(dot(N,uL),0.)*(1.-.85*uNi)+uAm*(.42+.40*N.y+.18*abs(N.z)); float face=step(.9,N.z)*step(-150.,p.z)*step(p.z,-130.); E+=uNi*vec3(1.5,1.05,.62)*face*exp(-max(0.,12.-p.y)*.13)*.8; vec3 o=c*E;
        if(p.z<-150.&&N.z>.5&&p.x>104.&&p.y<30.){ vec2 q=fract(vec2(p.x*.42,p.y*.36)); float l=step(.2,q.x)*step(q.x,.8)*step(.35,q.y)*step(q.y,.75)*step(.45,fract(sin(dot(floor(vec2(p.x*.42,p.y*.36)),vec2(12.9,78.2)))*437.5)); o+=uNi*l*vec3(1.1,.78,.42); }
        if(p.y>33.4&&p.y<36.8&&p.z<-160.) o+=uNi*vec3(.10,.22,.26);
        o=mix(o,fogC(d),1.-exp(-D*.0021)); gl_FragColor=vec4(o,1.); }`,
    }),
  );
  G.add(far);
  const lit = new THREE.Mesh(
    lamps().build({}),
    new THREE.ShaderMaterial({
      side: 2,
      uniforms: { uNi },
      vertexShader: 'void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform float uNi; void main(){ gl_FragColor=vec4(mix(vec3(.10,.11,.12),vec3(30.,29.,26.)*(cameraPosition.y<0.?.1:1.),uNi),1.); }',
    }),
  );
  G.add(lit);
  const pts = new THREE.Points(
    beacons(),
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
  G.add(pts);
  s.pts = pts;

  // plataforma
  s.st = h.st;
  s.stat = true;
  s.fu = {
    ...floorUniforms(h),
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
  const fm = new THREE.ShaderMaterial({
    uniforms: s.fu,
    vertexShader: FLOOR_VS,
    fragmentShader: `varying vec3 p; varying vec4 q; uniform highp sampler2DShadow uSm; uniform mat4 uSmM; uniform sampler2D uFl; uniform vec3 uSc,uL,uAm; uniform float uK,uWet,uNi,uSr; ${FIRE}${PLANAR}${CONTACT}${SKY}
    float ln(float c,float s,float w){ float f=c/s,a=fwidth(f); float d=abs(fract(f-.5)-.5); return 1.-smoothstep(w/s*.5,w/s*.5+a*1.2,d); }
    float shadow(vec3 P){ if(uSr<=0.) return 1.; vec4 c=uSmM*vec4(P,1.); vec3 u=c.xyz/c.w; if(abs(u.x-.5)>.497||abs(u.y-.5)>.497||u.z<0.) return 1.; u.z=min(u.z-.0006,.9999); float s=0.,a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.283; for(int i=0;i<5;i++){ float t=a+float(i)*2.39996,k=sqrt((float(i)+.5)/5.)*uSr; s+=texture(uSm,vec3(u.xy+vec2(cos(t),sin(t))*k,u.z)); } return s*.2; }
    void main(){ vec3 dv=p-cameraPosition; float dist=length(dv); vec2 x=p.xz; vec3 V=-dv/dist; vec3 fg=fogC(dv); float fk=max(1.-exp(-dist*.0021),smoothstep(230.,385.,dist)); if(fk>.996){ gl_FragColor=vec4(fg,1.); return; }
      vec3 t0=texture2D(uFl,x/3.1).rgb,t1=texture2D(uFl,mat2(.8,.6,-.6,.8)*x/9.7+.31).rgb,t2=texture2D(uFl,mat2(.6,-.8,.8,.6)*x/27.+.7).rgb; float lf=texture2D(uFl,x/41.+.13,5.5).b;
      // losas de 5 m con sellado de juntas, reparaciones y rodadas
      vec3 col=vec3(.275,.268,.252)*(.30+.36*t0.r+.34*t1.r+.22*t2.r+.62*lf); vec2 sl=floor((x+2.5)/5.); float hs=fract(sin(dot(sl,vec2(12.99,78.23)))*43758.55); col*=.88+.22*hs; col*=mix(vec3(1.03,1.,.96),vec3(.97,1.,1.03),fract(hs*7.3));
      float jt=max(ln(x.x+2.5,5.,.022),ln(x.y+2.5,5.,.022)); col*=1.-.72*jt; float tr=texture2D(uFl,vec2(x.x*.011+x.y*.002,x.y*.23)).b; float tk=smoothstep(.50,.80,tr)*smoothstep(34.,10.,abs(x.y)); col*=1.-.30*tk; float oil=smoothstep(.60,.72,texture2D(uFl,x/13.+.17,5.).b); col*=1.-.22*oil;
      float grass=smoothstep(-93.,-94.5,x.y+t2.r*2.)*smoothstep(-134.,-132.,x.y)+smoothstep(63.,64.5,x.y-t2.r*2.); col=mix(col,vec3(.060,.075,.026)*(.5+t0.r+.5*t1.b),grass);
      { float aw=fwidth(x.y)+.004,wr=.55+.45*smoothstep(.25,.6,t0.r*.5+t1.b*.5); float tl=min(min(abs(x.y),abs(x.y-13.)),abs(x.y+15.)); float a=(1.-smoothstep(.075,.075+aw,tl))*step(-34.,x.x)*(1.-smoothstep(70.,90.,abs(x.x))); a=max(a,1.-smoothstep(.09,.09+aw,min(abs(x.y+75.),min(abs(x.y+60.5),abs(x.y+61.2)))));  a=max(a,1.-smoothstep(.09,.09+aw,min(abs(x.y-56.),abs(x.y-56.7)))); col=mix(col,vec3(.66,.42,.035),a*wr*(1.-.4*tk)); }
      // charcos: ocupan los rebajes de baja frecuencia y se retiran de las juntas altas
      float lo=texture2D(uFl,x/61.+vec2(.31,.12),5.).b*.55+texture2D(uFl,x/23.+vec2(.07,.52),5.).b*.45+(t1.r-.5)*.05-jt*.03; float wet=(1.-grass)*smoothstep(.560-uWet,.590-uWet,lo),damp=(1.-grass)*smoothstep(.43-uWet,.585-uWet,lo); col*=mix(1.,.66,damp);
      float rg=mix(.40+.24*t0.g+.10*t1.r,.26,damp); rg=mix(rg,.018,wet)+grass*.4; float f0=mix(.030,.021,wet);
      vec2 cs=contact(x); float sh=(1.-.86*smoothstep(.02,.55,cs.x))*(1.-.92*smoothstep(.02,.45,cs.y)); float s=shadow(p),R2=dot(x,x); vec3 Ls=uSc*s*mix(1.,exp(-R2/5200.)+.05,uNi);
      vec3 o=col*(Ls*max(uL.y,0.)+uAm*(sh*.95+.05)+fire(x));
      // brillo directo de la luz principal (GGX) y reflejo del entorno
      { vec3 H=normalize(V+uL); float a=max(rg*rg,.004),a2=a*a,nh=max(H.y,0.),D=a2/(3.14159*pow(nh*nh*(a2-1.)+1.,2.)),nv=max(V.y,.02),nl=max(uL.y,.02); float k=(rg+1.)*(rg+1.)/8.,Gs=1./((nl*(1.-k)+k)*(nv*(1.-k)+k)); float Fs=f0+(1.-f0)*pow(1.-max(dot(V,H),0.),5.); o+=min(Ls*3.14159*D*Gs*Fs*.25*nl,vec3(9.))*(1.-wet); }
      float F=f0+(1.-f0)*pow(1.-max(V.y,0.),5.)*mix(.62*(1.-rg*.9),1.,wet); vec2 ru=q.xy/q.w+(vec2(t0.b,t1.r)-.5)*mix(.004,.0006,wet)*vec2(1.,2.); vec3 rf=uK>.5?planar(ru,rg+.10*wet*uNi,wet>.5?2.4*uNi:1.+rg*4.4,mix(.20,.035,wet)):skyT(reflect(-V,vec3(0.,1.,0.)));
      o=o*(1.-F)+rf*F*(.45+.55*sh); o=mix(o,fg,fk); gl_FragColor=vec4(o,1.); }`,
  });
  s.floor = new THREE.Mesh(new THREE.CircleGeometry(390, 96), fm);
  s.floor.rotation.x = -Math.PI / 2;
  s.floor.renderOrder = 8;
  G.add(s.floor);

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
    return n > 0 && set <= 0.001
      ? { dir: [-0.5, 0.62, 0.6], col: [1, 0.955, 0.88], sun: 1.55 * n, soft: 0.045, rim: 0.9 * n, rimDir: [14, 24, -40] }
      : { dir: [AZ[0], Math.max(0.03, uS.value.y), AZ[1]], col: mix3([1, 0.66, 0.4], [1, 0.34, 0.14], ramp(0, 0.4, e)), sun: 5.2 * set, soft: 0.012 };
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
    es.add(dome, gp, lit, far);
    const g = new THREE.PMREMGenerator(r),
      t = g.fromScene(es, 0, 0.1, 900, { position: new THREE.Vector3(0, 2.4, 0) }).texture;
    g.dispose();
    gp.geometry.dispose();
    gp.material.dispose();
    uDisc.value = 1;
    G.add(dome, far, lit);
    return t;
  };
  s.envs = {};
  s.setNight = n => {
    s.look = s.hour(n ? 1 : 0);
    s.env = s.envs[+n] ||= s.capture();
  };
  return s;
}
