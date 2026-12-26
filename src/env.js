// Hangar técnico: geometría, luz de área analítica, suelo reflectante e iluminación de entorno propia (PMREM).
import * as THREE from 'three';
import { Soup, rbox, cyl, rod, hose, tiles, pack } from './geo.js';
import { MAT } from './common.js';
import { groundEquipment, startCart, building, chocks, RACK } from './gse.js';
import { detailMaterial, weaponMaterial, weaponGeometry, weaponAO, neutral } from './jet.js';
import { Pass, FLOOR_VS, FIRE, PLANAR, CONTACT, floorUniforms } from './pass.js';

/* ---------------------------------------------------------------- Hangar */
const HW = 42,
  HD = 32,
  HH = 15.5; // semilargo X, semiancho Z, altura
const IRR = `const float PY=13.2; uniform float uLm[24]; float irr(vec3 p,vec3 n){ float s=0.; for(int j=0;j<4;j++) for(int i=0;i<6;i++){ float k=uLm[j*6+i]; if(k<=0.) continue; vec3 L=vec3(float(i)*13.-32.5,PY,float(j)*14.-21.)-p; L.x-=clamp(L.x,-4.4,4.4)*.75; float d2=dot(L,L); vec3 l=L/sqrt(d2); s+=k*max(dot(n,l),0.)*max(l.y,.0)*9.4/(d2+1.5); } return s; }\n`;
const GZ = 21,
  GY0 = 8,
  GY1 = 10; // portones correderos cerrados en ambos testeros: semiancho y franja de ventanales
const f1 = v => v.toFixed(2);
/** Luz de área analítica (integral de contorno de Lambert): ventanales de los dos portones y tres hileras de lucernarios. */
const DOOR = `uniform vec3 uLD,uLS,uLI;
 float eg(vec3 a,vec3 b,vec3 n){ vec3 c=cross(a,b); return acos(clamp(dot(a,b),-.9999,.9999))*dot(c,n)/max(length(c),1e-4); }
 float ff(vec3 p,vec3 n,vec3 a,vec3 b,vec3 c,vec3 d){ a=normalize(a-p); b=normalize(b-p); c=normalize(c-p); d=normalize(d-p); return max(0.,(eg(a,b,n)+eg(b,c,n)+eg(c,d,n)+eg(d,a,n))*.159155); }
 float wn(vec3 p,vec3 n,float X){ float s=sign(X); return ff(p,n,vec3(X,${f1(GY0)},-s*${f1(GZ)}),vec3(X,${f1(GY0)},s*${f1(GZ)}),vec3(X,${f1(GY1)},s*${f1(GZ)}),vec3(X,${f1(GY1)},-s*${f1(GZ)})); }
 float dl(vec3 p,vec3 n){ return (p.x<${f1(HW - 0.1)}?wn(p,n,${f1(HW + 0.05)}):0.)+(p.x>-${f1(HW - 0.1)}?wn(p,n,-${f1(HW + 0.05)}):0.); }
 float sk(vec3 p,vec3 n){ float s=0.; for(int i=-1;i<=1;i++){ float z=float(i)*14.; s+=ff(p,n,vec3(-35.,15.6,z-1.2),vec3(35.,15.6,z-1.2),vec3(35.,15.6,z+1.2),vec3(-35.,15.6,z+1.2)); } return s*.62; }
 vec3 light(vec3 p,vec3 n){ return uLD*dl(p,n)+uLS*sk(p,n)+irr(p,n)*uLI; }
\n`;
// Mapa de luz: suelo (tercio 0), cubierta (tercio 1) y cuatro muros (tercio 2). En el suelo, el alfa guarda aparte la luz de los portones, que entra rasante bajo los aviones.
const LMW = 512,
  LMH = 768;
const BAKE = `varying vec2 vUv; ${IRR}${DOOR}
void main(){ float t=vUv.y*3.; vec2 u=vec2(vUv.x*2.-1.,0.);
  if(t<1.){ vec3 p=vec3(u.x*${f1(HW)},0.,(t*2.-1.)*${f1(HD)}),n=vec3(0.,1.,0.); gl_FragColor=vec4(irr(p,n)*uLI+uLS*sk(p,n),dl(p,n)); return; }
  if(t<2.){ gl_FragColor=vec4(light(vec3(u.x*${f1(HW)},${f1(HH)},((t-1.)*2.-1.)*${f1(HD)}),vec3(0.,-1.,0.)),0.); return; }
  float k=(t-2.)*4.,i=floor(k),y=fract(k)*${f1(HH)},s=mod(i,2.)*2.-1.; gl_FragColor=vec4(i<2.?light(vec3(s*${f1(HW)},y,u.x*${f1(HD)}),vec3(-s,0.,0.)):light(vec3(u.x*${f1(HW)},y,s*${f1(HD)}),vec3(0.,0.,-s)),0.); }`;
const LM = `uniform sampler2D uLM; vec4 lm(vec2 u,float r0,float r1){ float h=(r1-r0)*${f1(LMH)}; return texture2D(uLM,vec2(clamp(u.x,${0.5 / LMW},${1 - 0.5 / LMW}),mix(r0,r1,clamp(u.y,.5/h,1.-.5/h)))); }
 vec4 lmF(vec2 x){ return lm(x/vec2(${f1(2 * HW)},${f1(2 * HD)})+.5,0.,1./3.); }
 vec3 lmW(vec3 p,vec3 n){ if(n.y<-.5) return lm(p.xz/vec2(${f1(2 * HW)},${f1(2 * HD)})+.5,1./3.,2./3.).rgb; bool X=abs(n.x)>.5; float i=X?(n.x>0.?0.:1.):(n.z>0.?2.:3.),r=2./3.+i/12.; return lm(vec2(X?p.z/${f1(2 * HD)}+.5:p.x/${f1(2 * HW)}+.5,p.y/${f1(HH)}),r,r+1./12.).rgb; }\n`;

/** Encendido por luminaria (6 a lo largo × 4 a lo ancho). De noche solo trabajan las hileras centrales. */
export const LAMPS = {
  day: Array(24).fill(1),
  night: Array.from({ length: 24 }, (_, k) => {
    const i = k % 6,
      j = (k / 6) | 0;
    return (j === 1 || j === 2) && i > 0 && i < 5 ? 1 : 0;
  }),
};
const MODES = {
  day: { ld: [3.3, 3.7, 4.2], ls: [3.2, 3.7, 4.2], li: [2.05, 1.96, 1.82], amb: [0.36, 0.362, 0.36], win: 1 },
  night: { ld: [0.05, 0.075, 0.14], ls: [0.02, 0.03, 0.06], li: [2.0, 1.8, 1.52], amb: [0.014, 0.017, 0.026], win: 0.035 },
};

const _q = new THREE.Quaternion(),
  _t = new THREE.Vector3(),
  _col = new THREE.Color();

export class Hangar {
  constructor(r, T) {
    this.r = r;
    const G = (this.group = new THREE.Group());
    const V = () => ({ value: new THREE.Vector3() });
    this.lu = { uLM: { value: null }, uLm: { value: LAMPS.day.slice() }, uLD: V(), uLS: V(), uLI: V(), uAmb: V(), uWin: { value: 1 } };
    const lu = this.lu;
    this.lmT = new THREE.WebGLRenderTarget(LMW, LMH, { type: THREE.HalfFloatType, depthBuffer: false });
    lu.uLM.value = this.lmT.texture;
    this.bake = new Pass(BAKE, { uLm: lu.uLm, uLD: lu.uLD, uLS: lu.uLS, uLI: lu.uLI });
    // muros con chapa grecada, zócalo y portón
    const wm = (this.wall = new THREE.ShaderMaterial({
      side: 2,
      uniforms: { uFl: { value: T.floor }, uW: { value: T.wall }, uRf: { value: T.roof }, uLM: lu.uLM, uAmb: lu.uAmb, uWin: lu.uWin },
      vertexShader:
        'varying vec3 p,n; void main(){ p=(modelMatrix*vec4(position,1.)).xyz; n=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }',
      fragmentShader: `varying vec3 p,n; uniform sampler2D uW,uRf,uFl; uniform vec3 uAmb; uniform float uWin; ${LM}
      void main(){ vec3 N=normalize(n); if(dot(N,cameraPosition-p)<0.) N=-N; bool X=abs(N.x)>.5,roof=N.y<-.5; float u=X?p.z:p.x; vec3 a,M=N; vec2 q; vec3 T=X?vec3(0,0,1):vec3(1,0,0),B=vec3(0,1,0); vec4 t,g;
        if(roof){ q=p.zx/3.2; t=texture2D(uRf,q); g=texture2D(uRf,p.zx*.043+.2); T=vec3(0,0,1); B=vec3(1,0,0); a=vec3(.56,.56,.55)*(.35+1.3*t.b)*(.75+.5*g.b); }
        else { q=vec2(u,p.y)/2.6; t=texture2D(uW,q); float gr=texture2D(uFl,vec2(u*.09,p.y*.012),2.).b,g2=texture2D(uFl,vec2(u*.31,p.y*.021)+.3,2.).b; a=X?vec3(.62,.635,.645):vec3(.72,.715,.70); a*=.62+.76*t.b; a*=1.-.09*smoothstep(.42,.78,gr*.6+g2*.4)*(.45+.55*smoothstep(12.,2.6,p.y)); a*=mix(vec3(1.),vec3(.86,.81,.73),.35*smoothstep(4.6,2.6,p.y+gr*2.2));
          vec3 da=vec3(.13,.185,.24)*(.6+.8*t.b)*(1.-.3*smoothstep(.4,.8,g2)); da=mix(da,vec3(.17,.16,.145),.6*smoothstep(1.0,.05,p.y+gr*.6)); a=mix(a,da,smoothstep(2.62,2.58,p.y)); a=mix(a,vec3(.55,.30,.045)*(.7+.5*gr),smoothstep(.055,.045,abs(p.y-2.66))*.9);
          bool leaf=X&&abs(p.z)<21.&&p.y<11.5; if(leaf){ float gg=p.z/6.+.5,fw=fwidth(gg); float hl=fract(sin(floor(gg)*17.3+step(0.,p.x)*5.1)*437.58),hm=fract(hl*13.7); a*=.86+.26*hl; a=mix(a,a*vec3(1.05,1.,.92),hm); { float py=fract((p.y-2.7)/1.2)-.5; a*=1.-.10*smoothstep(.46,.49,abs(py)); vec2 rs=vec2(fract(gg)*6.,p.y); float ru2=texture2D(uFl,vec2(rs.x*.22+hl,rs.y*.02)).b; a=mix(a,vec3(.26,.16,.09)*(.6+.8*t.b),.34*smoothstep(.60,.82,ru2)*smoothstep(4.2,.6,p.y)); if(hl>.62&&abs(rs.x-3.+hm)<.55&&abs(p.y-4.1-hm)<.42) a*=1.16; } a*=1.-.75*(1.-smoothstep(.006,.006+fw,.5-abs(fract(gg)-.5))); if(p.y<.9) a=mix(vec3(.025),vec3(.60,.39,.03),step(.5,fract((p.z+p.y)*.8)))*(.6+.6*t.b);
            if(p.y>8.&&p.y<10.&&abs(fract(gg)-.5)<.38){ float mu=max(smoothstep(.445,.455,abs(fract(p.z)-.5)),smoothstep(.95,.96,abs(p.y-9.))); gl_FragColor=vec4(mix(mix(vec3(.62,.68,.70),vec3(1.02,1.30,1.66),smoothstep(8.05,9.5,p.y+.25*(gr-.5)))*(.80+.30*g2)*(.94+.06*step(.5,fract(p.z*4.))),vec3(.05,.053,.056),mu)*uWin,1.); return; } } }
        float dist=length(cameraPosition-p),fd=smoothstep(60.,14.,dist); vec2 nn=t.rg*2.-1.; M=normalize(N+(T*nn.x+B*nn.y)*1.1);
        vec3 E=lmW(p,N)+uAmb*(roof?1.15:.85); vec3 L=normalize(vec3(.55*sign(42.-p.x),roof?-.6:.75,-p.z*.02)); E*=mix(1.,clamp(1.+(dot(M,L)-dot(N,L))*1.25,.25,2.1),mix(.45,1.,fd));
        float c=min(min(p.y,${f1(HH)}-p.y),X?${f1(HD)}-abs(p.z):${f1(HW)}-abs(p.x)); E*=.5+.5*smoothstep(-.2,2.6,c); if(roof) E*=.72;
        vec3 v=normalize(cameraPosition-p); float fr=.02+.30*pow(1.-max(dot(M,v),0.),5.); gl_FragColor=vec4(a*E+E*fr*.6,1.); }`,
    }));
    const box = (this.box = new THREE.Mesh(new THREE.BoxGeometry(HW * 2, HH, HD * 2), wm));
    box.position.y = HH / 2;
    const ia = box.geometry;
    ia.clearGroups();
    {
      const ix = Array.from(ia.index.array);
      ix.splice(18, 6);
      ia.setIndex(ix);
    }
    box.renderOrder = 7;
    G.add(box);
    // cerchas, luminarias, utillaje
    const S = new Soup(),
      P = new Soup();
    for (let i = 0; i < 7; i++) {
      const x = i * 13 - 39;
      for (const y of [12.0, 14.4]) for (const o of [-0.35, 0.35]) S.geom(rbox(0.14, 0.14, HD * 2, 0.02), 'mgrey', { pos: [x + o, y, 0], tint: 0.92 });
      for (let k = -HD; k < HD; k += 4) {
        rod(S, [x - 0.35, 12, k], [x - 0.35, 14.4, k + 2], 0.055, 'mgrey', 6, 0.92);
        rod(S, [x + 0.35, 14.4, k + 2], [x + 0.35, 12, k + 4], 0.055, 'mgrey', 6, 0.92);
        rod(S, [x - 0.35, 14.4, k + 2], [x + 0.35, 14.4, k + 2], 0.04, 'mgrey', 5, 0.92);
        rod(S, [x - 0.35, 12, k], [x + 0.35, 12, k], 0.04, 'mgrey', 5, 0.92);
      }
      for (const s of [-1, 1]) {
        S.geom(rbox(0.46, HH, 0.1, 0.02), 'mgrey', { pos: [x, HH / 2, s * (HD - 0.12)], tint: 0.82 });
        S.geom(rbox(0.46, HH, 0.1, 0.02), 'mgrey', { pos: [x, HH / 2, s * (HD - 0.52)], tint: 0.82 });
        S.geom(rbox(0.08, HH, 0.4, 0.02), 'mgrey', { pos: [x, HH / 2, s * (HD - 0.32)], tint: 0.92 });
      }
    }
    for (const z of [-28, -14, 0, 14, 28]) S.geom(rbox(HW * 2, 0.16, 0.1, 0.02), 'mgrey', { pos: [0, 14.5, z], tint: 0.9 });
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 6; i++) {
        const c = [i * 13 - 32.5, 13.2, j * 14 - 21];
        P.grid(
          [
            [
              [c[0] - 4.4, 13.12, c[2] - 0.5],
              [c[0] - 4.4, 13.12, c[2] + 0.5],
            ],
            [
              [c[0] + 4.4, 13.12, c[2] - 0.5],
              [c[0] + 4.4, 13.12, c[2] + 0.5],
            ],
          ],
          { center: [c[0], 20, c[2]], tag: 'x' },
        );
        S.geom(rbox(8.95, 0.12, 1.12, 0.03), 'dark', { pos: [c[0], 13.2, c[2]] });
        for (const q of [-3.4, 3.4]) rod(S, [c[0] + q, 13.25, c[2]], [c[0] + q, 14.5, c[2]], 0.012, 'steel', 5);
      }
    this.S0 = S;
    // carros de herramientas, extintores, miras métricas de 2 m
    const cart = (x, z, t, S = this.S0) => {
      const c = 'red';
      S.geom(rbox(1.1, 0.82, 0.55, 0.03, 2), t, { pos: [x, 0.62, z] });
      S.geom(rbox(1.14, 0.03, 0.58, 0.01), 'dark', { pos: [x, 1.045, z] });
      for (let k = 0; k < 5; k++)
        for (const s of [1, -1]) {
          S.geom(rbox(1.0, 0.13, 0.02, 0.008), t, { pos: [x, 0.29 + k * 0.155, z + s * 0.278], tint: 1.15 });
          S.geom(rbox(0.7, 0.015, 0.025, 0.005), 'alu', { pos: [x, 0.33 + k * 0.155, z + s * 0.295] });
        }
      for (const a of [-0.45, 0.45])
        for (const b of [-0.2, 0.2]) {
          S.geom(cyl(0.075, 0.075, 0.05, 16), 'rubber', { pos: [x + a, 0.08, z + b], rot: [Math.PI / 2, 0, 0] });
        }
      rod(S, [x + 0.58, 0.95, z - 0.22], [x + 0.58, 0.95, z + 0.22], 0.014, 'alu', 8);
    };
    for (const s of [-1, 1]) {
      // portones correderos cerrados: bastidor de cada hoja, travesaños, mainel de ventanales, carril, topes y puerta peatonal
      const X = s * (HW - 0.1),
        g = (sx, sy, sz, y, z, t, k, o = 0) => S.geom(rbox(sx, sy, sz, 0.012), t, { pos: [X - s * o, y, z], tint: k });
      for (let k = 0; k <= 7; k++) {
        const z = -GZ + k * 6;
        for (const o of k === 0 || k === 7 ? [0] : [-0.16, 0.16]) g(0.2, 11.3, 0.14, 5.72, z + o, 'mgrey', 0.5);
      }
      for (let k = 0; k < 7; k++) {
        const z = -GZ + 3 + k * 6;
        for (const y of [1.02, 2.9, 5.35, 7.75, 10.25, 11.3]) g(0.14, 0.13, 5.5, y, z, 'mgrey', 0.46);
        for (const m of [-1.5, 0, 1.5]) {
          g(0.1, 2.4, 0.09, 4.12, z + m, 'mgrey', 0.42);
          g(0.1, 2.3, 0.09, 6.55, z + m, 'mgrey', 0.42);
        }
        for (let m = -2; m <= 2; m++) g(0.07, 2.3, 0.05, 9.0, z + m * 1.0 + (m > 0 ? 0.0 : 0), 'dark', 1.2);
        g(0.05, 0.3, 0.16, 1.55, z + 2.45, 'yellow', 0.8, 0.1);
        for (const q of [-2.2, 2.2]) S.geom(cyl(0.13, 0.13, 0.07, 24), 'steel', { pos: [X - s * 0.02, 0.15, z + q], rot: [Math.PI / 2, 0, 0], tint: 0.5 });
      }
      S.geom(rbox(0.5, 0.5, GZ * 2 + 1.6, 0.03), 'steel', { pos: [s * (HW - 0.22), 11.75, 0], tint: 0.42 });
      for (const o of [0.1, 0.26]) S.geom(rbox(0.05, 0.05, GZ * 2 + 1, 0.01), 'steel', { pos: [s * (HW - o - 0.04), 0.022, 0], tint: 0.55 });
      {
        const z = s * 9.1;
        g(0.06, 2.2, 1.06, 1.12, z, 'mgrey', 0.34, 0.09);
        g(0.05, 2.06, 0.92, 1.08, z, 'blue2', 1.1, 0.12);
        g(0.012, 0.46, 0.3, 1.62, z, 'black', 1, 0.152);
        rod(S, [X - s * 0.19, 1.0, z + 0.34], [X - s * 0.19, 1.18, z + 0.34], 0.012, 'alu', 8);
        g(0.05, 0.22, 0.6, 2.52, z, 'green', 1, 0.12);
        g(0.012, 0.05, 0.34, 2.52, z, 'mwhite', 1, 0.15);
      }
    }
    S.add(building());
    cart(-10, 26.5, 'red');
    cart(9, 27.2, 'cyanc');
    cart(11.2, 27.2, 'red');
    cart(-6, -27, 'yellow');
    cart(16, -27, 'cyanc');
    cart(3.4, -9.6, 'cyanc');
    cart(8.6, -8.7, 'cyanc');
    for (const [x, z] of [
      [-12, 29.8],
      [15, 29.8],
      [-14, -29.8],
      [20, -29.8],
    ]) {
      S.geom(cyl(0.13, 0.13, 0.85, 18), 'red', { pos: [x, 0.55, z] });
      S.geom(cyl(0.03, 0.08, 0.12, 12), 'black', { pos: [x, 1.03, z] });
    }
    this.dm = detailMaterial(neutral());
    const near = startCart();
    cart(-1.6, 10.6, 'red', near);
    this.S0 = null;
    const gear = s => {
      const ge = s.build({ mat: t => MAT[t] || MAT.steel, crease: 35 });
      const p = ge.attributes.position,
        n = ge.attributes.normal,
        a = ge.attributes.aAO;
      for (let i = 0; i < a.count; i++) a.array[i] = (0.42 + 0.58 * (n.getY(i) * 0.5 + 0.5)) * (0.45 + 0.55 * Math.min(1, p.getY(i) / 0.55));
      return this.blocks(ge);
    };
    this.gse = new THREE.Group();
    this.near = gear(near); // junto a los aviones: solo en la comparativa, para no tapar la vista de perfil
    this.gse.add(gear(groundEquipment()), this.near);
    G.add(this.gse);
    {
      const c = Math.cos(RACK.a),
        q = Math.sin(RACK.a);
      this.rack = RACK.cradles.map(([z, y]) => {
        const m = new THREE.Mesh(weaponGeometry('AIM120D'), weaponMaterial());
        m.position.set(RACK.x + z * q, y, RACK.z + z * c);
        m.rotation.y = RACK.a;
        m.rotation.order = 'YXZ';
        m.rotation.x = z * 3;
        m.onBeforeRender = (_, a, b2, c2, mt) => {
          if (mt === m.material) weaponAO(mt, 0.95);
        };
        this.gse.add(m);
        return m;
      });
    }
    this.meter = true; // miras y cotas pintadas
    this.poles = new THREE.Group();
    G.add(this.poles);
    const sm = (this.steel = this.blocks(S.build({ mat: t => MAT[t] || MAT.steel })));
    G.add(sm);
    const pm = (this.lamps = new THREE.Mesh(
      P.build({}),
      new THREE.ShaderMaterial({
        side: 2,
        uniforms: { uLm: lu.uLm },
        vertexShader:
          'varying float k; uniform float uLm[24]; void main(){ k=uLm[int(floor((position.z+28.)/14.))*6+int(floor((position.x+39.)/13.))]; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: 'varying float k; void main(){ gl_FragColor=vec4(vec3(.035,.034,.032)+vec3(9.6,9.2,8.5)*k,1.); }',
      }),
    ));
    G.add(pm);
    {
      // lucernarios de policarbonato entre cerchas
      const P = [];
      for (let i = 0; i < 6; i++)
        for (const z of [-14, 0, 14]) {
          const x = i * 13 - 32.5,
            y = HH - 0.05;
          P.push(x - 2.6, y, z - 1.2, x + 2.6, y, z - 1.2, x + 2.6, y, z + 1.2, x - 2.6, y, z - 1.2, x + 2.6, y, z + 1.2, x - 2.6, y, z + 1.2);
        }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      this.skl = new THREE.Mesh(
        g,
        new THREE.ShaderMaterial({
          side: 2,
          uniforms: { uWin: lu.uWin },
          vertexShader: 'varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
          fragmentShader:
            'varying vec3 p; uniform float uWin; void main(){ float r=abs(fract(p.x/.65)-.5)*2.,w=fwidth(p.x)*2.; float k=mix(.72,1.,smoothstep(.06,.06+w,1.-r)); float b=smoothstep(.0,.05,min(1.2-abs(mod(p.z+7.,14.)-7.),2.6-abs(mod(p.x+39.,13.)-6.5))); gl_FragColor=vec4(vec3(3.2,3.7,4.2)*k*mix(.15,1.,b)*uWin,1.); }',
        }),
      );
      G.add(this.skl);
    }
    // suelo: hormigón pulido con juntas, retícula métrica, reflexión planar y sombra de contacto
    this.refl = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.tm = new THREE.Matrix4();
    this.vc = new THREE.PerspectiveCamera();
    const RT = (n, d) => new THREE.WebGLRenderTarget(n, n, { depthBuffer: d });
    this.raw = RT(1024, true);
    this.tg = [RT(1024, false), RT(1024, false)];
    this.wd = [RT(384, false), RT(384, false)];
    this.cc = new THREE.OrthographicCamera(-32, 32, 32, -32, 0.0, 4.2);
    this.cc.up.set(0, 0, 1);
    this.cm = new THREE.ShaderMaterial({
      side: 2,
      vertexShader:
        'varying float h; void main(){ vec4 p=vec4(position,1.);\n#ifdef USE_INSTANCING\n p=instanceMatrix*p;\n#endif\n p=modelMatrix*p; h=p.y; gl_Position=projectionMatrix*viewMatrix*p; }',
      fragmentShader: 'varying float h; void main(){ h; gl_FragColor=vec4(exp(-max(h,0.)*.62),exp(-max(h-.01,0.)*11.),0.,1.); }',
    });
    this.bl = new Pass(
      'varying vec2 vUv; uniform sampler2D t; uniform vec2 d; void main(){ vec4 s=vec4(0.); float w=0.; for(int i=-7;i<=7;i++){ float g=exp(-float(i*i)/18.); s+=texture2D(t,vUv+d*float(i))*g; w+=g; } gl_FragColor=s/w; }',
      { t: { value: null }, d: { value: new THREE.Vector2() } },
    );
    this.st = [RT(1024, false), RT(1024, false)]; // contacto del utillaje fijo de toda la nave
    this.fu = { ...floorUniforms(this), uFl: { value: T.floor }, uGrid: { value: 1 }, uLM: lu.uLM, uLD: lu.uLD, uAmb: lu.uAmb };
    this.fu.uSt.value = this.st[1].texture;
    this.fu.uStR.value = HW;
    const fm = new THREE.ShaderMaterial({
      uniforms: this.fu,
      vertexShader: FLOOR_VS,
      fragmentShader: `varying vec3 p; varying vec4 q; uniform sampler2D uFl; uniform float uK,uGrid; uniform vec3 uLD,uAmb; ${LM}${FIRE}${PLANAR}${CONTACT}
      float ln(float c,float s,float w){ float f=c/s,a=fwidth(f); float d=abs(fract(f-.5)-.5); return 1.-smoothstep(w/s*.5,w/s*.5+a*1.2,d); }
      void main(){ float dist=length(cameraPosition-p); vec2 x=p.xz; vec3 V=normalize(cameraPosition-p); vec3 t0=texture2D(uFl,x/3.1).rgb,t1=texture2D(uFl,mat2(.8,.6,-.6,.8)*x/9.7+.31).rgb,t2=texture2D(uFl,mat2(.6,-.8,.8,.6)*x/27.+.7).rgb,t3=texture2D(uFl,x*.0123+.13).rgb;
        // epoxi gris claro: tono casi uniforme por paños, con uso leve
        vec3 col=vec3(.50,.505,.50)*(.70+.12*t0.r+.14*t1.r+.14*t2.b+.18*t3.b); { vec2 sl=floor(x/5.); float hs=fract(sin(dot(sl,vec2(12.99,78.23)))*43758.55); col*=.96+.08*hs; }
        float rg=.10+.12*t0.g*t1.g+.12*smoothstep(.35,.75,t2.b*.5+t3.b*.5)+.05*(t1.b-.5);
        // rodadas de caucho y manchas de fluido
        float tr=texture2D(uFl,vec2(x.x*.011+x.y*.002,x.y*.23)).b,tw=texture2D(uFl,vec2(x.x*.035,x.y*1.1)+.2).b; float tk=smoothstep(.52,.80,tr)*smoothstep(.25,.7,tw)*smoothstep(30.,14.,abs(x.x)); col*=1.-.16*tk; rg+=.10*tk; float st=smoothstep(.62,.80,t1.b*.55+t2.b*.45); col*=1.-.14*st; rg-=.04*st;
        float jt=max(ln(x.x,5.,.014),ln(x.y,5.,.014))*(.55+.45*t1.r); col*=1.-.50*jt; rg+=jt*.5;
        float wr=smoothstep(.25,.60,t0.r*.5+t1.b*.5); float g1=max(ln(x.x,1.,.010),ln(x.y,1.,.010)),g5=max(ln(x.x,5.,.030),ln(x.y,5.,.030)); vec3 gc=vec3(.16,.30,.36); col=mix(col,gc,uGrid*(g1*.16*smoothstep(70.,18.,dist)*wr+g5*.34*(.45+.55*wr)*smoothstep(110.,30.,dist))*(1.-.6*tk));
        float ye=max(1.-smoothstep(.07,.09,abs(abs(x.y)-26.)),0.)*step(abs(x.x),38.); col=mix(col,vec3(.72,.47,.05),ye*(.60+.40*wr));
        { float tl=1e3; for(int i=0;i<3;i++){ float zc=i==0?0.:(i==1?13.:-15.); tl=min(tl,abs(x.y-zc)); } float aw=fwidth(x.y)+.004; float tw2=(1.-smoothstep(.055,.055+aw,tl))*step(-30.,x.x); float ed2=(smoothstep(.055,.055+aw,tl)-smoothstep(.085,.085+aw,tl))*step(-30.,x.x); col=mix(col,vec3(.72,.47,.045),tw2*(.65+.35*wr)*(1.-.4*tk)); col=mix(col,vec3(.03),ed2*.6); }
        vec2 cs=contact(x); float sh=(1.-.80*smoothstep(.02,.52,cs.x))*(1.-.92*smoothstep(.02,.45,cs.y));
        float ed=min(${HW}.-abs(x.x),${HD}.-abs(x.y)); vec4 L=lmF(x); vec3 E=(L.rgb+uAmb*.62)*(.55+.45*smoothstep(-.3,3.,ed))*(sh*.97+.03)+uLD*L.a*(.14+.86*sh); vec3 o=col*(E+fire(x));
        // capa epoxi: Fresnel dieléctrico y reflejo planar
        rg=clamp(rg,.07,.8); float F=.045+.955*pow(1.-max(V.y,0.),5.)*(.80-.55*rg); vec2 ru=q.xy/q.w+(vec2(t0.b,t1.r)-.5)*.0016*vec2(1.,2.); vec3 rf=uK>.5?planar(ru,rg,.4+rg*5.4,.22):E*.35;
        o=o*(1.-F)+rf*F*1.2*(1.-jt*.7)*(.55+.45*sh); gl_FragColor=vec4(o,1.); }`,
    });
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(HW * 2, HD * 2), fm);
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.renderOrder = 8; // los sombreadores caros, después de lo que los tapa
    G.add(this.floor);
    this.dims = new THREE.Group();
    G.add(this.dims);
    // suelo sencillo para el mapa de entorno: devuelve al vientre la luz horneada, sin el reflejo planar
    this.proxy = new THREE.Mesh(
      new THREE.PlaneGeometry(HW * 2, HD * 2),
      new THREE.ShaderMaterial({
        uniforms: { uLM: lu.uLM, uLD: lu.uLD, uAmb: lu.uAmb },
        vertexShader: 'varying vec3 p; void main(){ p=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }',
        fragmentShader: `varying vec3 p; uniform vec3 uLD,uAmb; ${LM} void main(){ vec4 L=lmF(p.xz); gl_FragColor=vec4((L.rgb+uLD*L.a+uAmb*.62)*.36,1.); }`,
      }),
    );
    this.proxy.rotation.x = -Math.PI / 2;
    this.envs = {};
    this.setNight(false);
  }
  /** Utillaje estático troceado en bloques: solo se dibujan los que están en cuadro. */
  blocks(g) {
    const G = new THREE.Group();
    for (const t of tiles(g, 22000)) {
      const m = new THREE.Mesh(pack(t, { rm: true }), this.dm);
      m.renderOrder = 6; // detrás de los aviones en casi todas las vistas
      G.add(m);
    }
    return G;
  }
  /** Reparte la luz entre el mapa horneado, luminarias y ventanales. m: día/noche; lamps: 24 niveles opcionales. */
  relight(m, lamps = LAMPS[m]) {
    const u = this.lu,
      M = MODES[m];
    u.uLD.value.set(...M.ld);
    u.uLS.value.set(...M.ls);
    u.uLI.value.set(...M.li);
    u.uWin.value = M.win;
    const k = lamps.reduce((a, b) => a + b, 0) / 24;
    u.uAmb.value.set(...M.amb).multiplyScalar(m === 'day' ? 0.35 + 0.65 * k : 1 + 5 * k);
    lamps.forEach((v, i) => {
      u.uLm.value[i] = v;
    });
    this.bake.render(this.r, this.lmT);
    this.r.setRenderTarget(null);
  }
  /** Entorno PMREM con la luz actual, visto desde la altura de los aviones. */
  capture() {
    const es = new THREE.Scene(),
      G = this.group,
      P = G.parent,
      v = G.visible,
      hide = [this.floor, this.dims, this.poles];
    G.visible = true;
    const was = hide.map(o => o.visible);
    hide.forEach(o => (o.visible = false));
    es.add(G, this.proxy, new THREE.AmbientLight(0xffffff, this.lu.uWin.value > 0.5 ? 1.1 : 0.35));
    const g = new THREE.PMREMGenerator(this.r),
      t = g.fromScene(es, 0.012, 0.1, 200, { position: new THREE.Vector3(0, 2.4, 0) });
    g.dispose();
    es.remove(G, this.proxy);
    hide.forEach((o, i) => (o.visible = was[i]));
    G.visible = v;
    if (P) P.add(G);
    return t.texture;
  }
  setNight(n) {
    const m = n ? 'night' : 'day';
    this.relight(m);
    this.env = this.envs[m] ||= this.capture();
  }
  /** Muestra u oculta miras, cotas y rótulos del suelo. */
  setMeter(v) {
    this.dims.visible = this.meter = v;
    this.fu.uGrid.value = v ? 1 : 0;
    for (const o of this.poles.children) if (o.userData.meter) o.visible = v;
  }
  /** Cotas reales pintadas en el suelo para cada avión visible. */
  setDims(jets) {
    {
      let a = 1e9,
        b = -1e9,
        c = 1e9,
        d = -1e9;
      for (const j of jets) {
        const p = j.root.position,
          q = j.ac;
        a = Math.min(a, p.x - q.cg[0]);
        b = Math.max(b, p.x - q.cg[0] + q.L);
        c = Math.min(c, p.z - q.span / 2);
        d = Math.max(d, p.z + q.span / 2);
      }
      if (jets.length === 1) {
        a = Math.min(a, -18);
        c = Math.min(c, -10);
        d = Math.max(d, 11);
      }
      this.fu.uBx.value.set((a + b) / 2, (c + d) / 2, Math.max(b - a, d - c) / 2 + 1.2);
    }
    if (this.near && this.near.visible !== jets.length > 1) {
      this.near.visible = jets.length > 1;
      this.stat = false;
    }
    for (const o of [...this.dims.children]) {
      this.dims.remove(o);
      o.geometry.dispose();
      if (o.material.map) o.material.map.dispose();
      o.material.dispose();
    }
    for (const o of [...this.poles.children]) {
      this.poles.remove(o);
      o.geometry.dispose();
    }
    const v = [],
      bar = (x0, z0, x1, z1, w) => {
        const l = Math.hypot(x1 - x0, z1 - z0),
          nx = ((-(z1 - z0) / l) * w) / 2,
          nz = (((x1 - x0) / l) * w) / 2;
        const a = [x0 + nx, 0.012, z0 + nz],
          b = [x1 + nx, 0.012, z1 + nz],
          c = [x1 - nx, 0.012, z1 - nz],
          d = [x0 - nx, 0.012, z0 - nz];
        v.push(...a, ...b, ...c, ...a, ...c, ...d);
      };
    const label = (t, x, z, w, rot) => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 128;
      const g = c.getContext('2d');
      g.fillStyle = '#eaf6f8';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      let f = 84;
      do {
        g.font = `600 ${f}px "Helvetica Neue", Arial, sans-serif`;
        f -= 4;
      } while (g.measureText(t).width > 490);
      g.fillText(t, 256, 66);
      const tx = new THREE.CanvasTexture(c);
      tx.colorSpace = THREE.SRGBColorSpace;
      tx.anisotropy = 8;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false, opacity: 0.9 }));
      m.rotation.set(-Math.PI / 2, 0, rot);
      m.position.set(x, 0.016, z);
      m.renderOrder = 2;
      this.dims.add(m);
    };
    for (const j of jets) {
      const a = j.ac,
        ox = j.root.position.x,
        oz = j.root.position.z,
        x0 = ox - a.cg[0],
        x1 = x0 + a.L,
        zs = oz + a.span / 2 + 0.75;
      bar(x0, zs, x1, zs, 0.05);
      for (const x of [x0, x1]) bar(x, zs - 0.4, x, zs + 0.4, 0.05);
      label(`${a.L.toFixed(2).replace('.', ',')} m`, ox - 6.6, zs - 0.52, 2.6, 0);
      const xb = x1 + 0.9;
      bar(xb, oz - a.span / 2, xb, oz + a.span / 2, 0.05);
      for (const s of [-1, 1]) bar(xb - 0.4, oz + (s * a.span) / 2, xb + 0.4, oz + (s * a.span) / 2, 0.05);
      label(`${a.span.toFixed(2).replace('.', ',')} m`, xb + 0.55, oz, 2.6, -Math.PI / 2);
      if (jets.length > 1) label(a.name.toUpperCase(), x0 - 1.3, oz + (a.id === 'su57' ? 2.6 : a.id === 'f35' ? -1.2 : 0), 5.2, -Math.PI / 2);
      const S = new Soup();
      for (let k = 0; k < 8; k++) S.geom(cyl(0.022, 0.022, 0.25, 12), k % 2 ? 'white' : 'red', { pos: [0, 0.125 + k * 0.25, 0] });
      S.geom(cyl(0.16, 0.19, 0.03, 24), 'dark', { pos: [0, 0.015, 0] });
      const m = new THREE.Mesh(pack(S.build({ mat: t => MAT[t] || MAT.steel }), { rm: true }), this.dm);
      m.visible = this.meter;
      m.userData.meter = true;
      m.position.set(x0 - 0.3, 0, oz + 1.5);
      this.poles.add(m);
      const W = { f22: [11.67, 1.62, 0.485, 0.34], f35: [10.05, 1.96, 0.45, 0.3], su57: [12.63, 2.63, 0.5, 0.33] }[j.id],
        K = new Soup();
      for (const s of [-1, 1]) chocks(K, x0 + W[0], oz + s * W[1], W[2], W[3]);
      if (this.near && jets.length > 1 && j.id === 'f35') {
        const px = 1.4 + 0.72 * Math.cos(0.1) - 3.05 * Math.sin(0.1),
          pz = 9.4 + 0.72 * Math.sin(0.1) + 3.05 * Math.cos(0.1),
          bx = x0 + 6.0;
        hose(
          K,
          [
            [px - 0.1, 0.032, pz - 0.05],
            [px + 0.3, 0.035, pz + 0.35],
            [bx + 0.5, 0.05, oz - 0.35],
            [bx + 0.12, 0.35, oz - 0.12],
            [bx, 0.8, oz],
            [bx, 0.99, oz],
          ],
          0.034,
          'black',
          60,
          12,
        );
        K.geom(rbox(0.2, 0.13, 0.13, 0.025), 'dark', { pos: [bx, 0.95, oz] });
        K.geom(rbox(0.05, 0.1, 0.15, 0.012), 'yellow', { pos: [bx - 0.11, 0.93, oz], tint: 0.8 });
      }
      /* energía exterior conectada al vientre */ this.poles.add(new THREE.Mesh(pack(K.build({ mat: t => MAT[t] || MAT.steel }), { rm: true }), this.dm));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    this.dims.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xdff3f6, side: 2, forceSinglePass: true, transparent: true, opacity: 0.85 })));
  }
  resize(w, h, on) {
    this.on = on;
    this.refl.setSize(on ? Math.max(64, w >> 1) : 4, on ? Math.max(64, h >> 1) : 4);
    this.fu.uK.value = on ? 1 : 0;
  }
  blur(src, dst, d, n) {
    const u = this.bl.u;
    let t = src;
    for (let k = 0; k < n; k++) {
      u.t.value = t.texture;
      u.d.value.set(d, 0);
      this.bl.render(this.r, dst[0]);
      u.t.value = dst[0].texture;
      u.d.value.set(0, d);
      this.bl.render(this.r, dst[1]);
      t = dst[1];
    }
  }
  /** Alturas vistas desde debajo del suelo en un cuadrado de semilado R, sin los objetos de `hide`. */
  under(scene, x, z, R, hide) {
    const r = this.r,
      cc = this.cc,
      vis = hide.map(o => o.visible),
      c0 = r.getClearColor(_col),
      ca = r.getClearAlpha();
    cc.left = cc.bottom = -R;
    cc.right = cc.top = R;
    cc.updateProjectionMatrix();
    cc.position.set(x, -0.02, z);
    cc.lookAt(x, 5, z);
    cc.updateMatrixWorld();
    hide.forEach(o => (o.visible = false));
    scene.overrideMaterial = this.cm;
    r.setClearColor(0, 1);
    r.setRenderTarget(this.raw);
    r.clear();
    r.render(scene, cc);
    scene.overrideMaterial = null;
    hide.forEach((o, i) => (o.visible = vis[i]));
    r.setClearColor(c0, ca);
  }
  /** Contacto del utillaje: solo cambia al entrar o salir equipos. */
  still(scene) {
    this.stat = true;
    this.under(scene, 0, 0, this.fu.uStR.value, [
      this.box,
      this.lamps,
      this.skl,
      this.dims,
      this.poles,
      ...scene.children.filter(o => o !== this.group && o.isGroup),
    ]);
    this.blur(this.raw, this.st, 0.07 / this.fu.uStR.value, 1);
  }
  /** Limita el reflejo a las filas que el suelo llega a consultar: por debajo del horizonte más el alcance del desenfoque y de los mipmaps. */
  clip(V) {
    const e = V.matrixWorld.elements,
      p = V.projectionMatrixInverse.elements,
      h = this.refl.height,
      f = (x, y) => e[1] * (p[0] * x + p[12]) + e[5] * (p[5] * y + p[13]) - e[9]; // altura del rayo que pasa por (x, y)
    let lo = 1,
      hi = -1;
    for (const x of [-1, 1]) {
      const a = f(x, -1),
        b = f(x, 1),
        c = a === b ? 0 : (-2 * a) / (b - a) - 1;
      if (a > 0 || b > 0) {
        lo = Math.min(lo, a > 0 ? -1 : c);
        hi = Math.max(hi, b > 0 ? 1 : c);
      }
    }
    const m = 0.21 + 96 / h,
      y0 = Math.floor(Math.max(0, lo * 0.5 + 0.5 - m) * h),
      y1 = Math.ceil(Math.min(1, hi * 0.5 + 0.5 + m) * h);
    this.refl.scissorTest = true;
    this.refl.scissor.set(0, y0, this.refl.width, Math.max(1, y1 - y0));
  }
  prerender(scene, cam, dirty = true) {
    const r = this.r,
      F = this.floor;
    F.visible = false;
    if (dirty) {
      if (this.still && this.fu.uStR.value && !this.stat) this.still(scene);
      const B = this.fu.uBx.value,
        m = 0.5 / B.z;
      this.under(scene, B.x, B.y, B.z, [this.box, this.steel, this.lamps, this.skl, this.dims, this.gse].filter(Boolean));
      this.blur(this.raw, this.tg, 0.012 * m, 1);
      this.blur(this.tg[1], this.wd, 0.11 * m, 2);
    }
    if (this.on) {
      const V = this.vc;
      cam.getWorldQuaternion(_q);
      V.position.setFromMatrixPosition(cam.matrixWorld);
      _t.set(0, 0, -1).applyQuaternion(_q).add(V.position);
      V.up.set(0, 1, 0).applyQuaternion(_q);
      V.position.y *= -1;
      _t.y *= -1;
      V.up.y *= -1;
      V.lookAt(_t);
      V.projectionMatrix.copy(cam.projectionMatrix);
      V.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
      V.near = cam.near;
      V.far = cam.far;
      V.updateMatrixWorld();
      this.tm.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(V.projectionMatrix).multiply(V.matrixWorldInverse);
      const dv = this.dims.visible;
      this.dims.visible = false;
      this.clip(V);
      r.setRenderTarget(this.refl);
      r.clear();
      r.render(scene, V);
      this.dims.visible = dv;
    }
    F.visible = true;
    r.setRenderTarget(null);
  }
}
