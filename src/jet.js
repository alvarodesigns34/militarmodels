// Ensamblado de cada caza: mallas, materiales PBR, cinemática de superficies, puertas, tren, toberas y cañón.
import * as THREE from 'three';
import { Soup, lerp, clamp, smooth, rbox, cyl, rod, plate, tiles, pack, EMIT } from './geo.js';
import { MAT, rims } from './common.js';
import { WPN, buildWeapon, weaponPaint } from './weapons.js';
import { panelTexture, panelGeometry, bezels } from './cockpit.js';
import { Atlas, PAINT, LHW, decalTexture, screenTexture, hudTexture } from './skin.js';

const V3 = (...a) => new THREE.Vector3(...a);
const matOf = t => MAT[t] || MAT.grey;
const HEAD_V = `varying float vAO; varying vec3 vObj,vNo;\n`;
const HEAD_F = `varying float vAO; varying vec3 vObj,vNo; uniform sampler2D uDet,uPh; vec3 pA=vec3(.5),pB=vec3(.5); vec4 dA=vec4(.5),dB=vec4(.5); float dS=.5; uniform vec4 uBurn[2]; uniform vec3 uBurnCol; uniform vec4 uGun; uniform float uMpt,uAOk,uGunY,uLamp,uNav,uHole,uGunOn; uniform vec4 uBox[8]; float aoT=1.;\n`;

// microdetalle triplanar por eje dominante (dos escalas + escurridos según la corriente), con gradientes explícitos para no romper mips en los cambios de eje
const DETAIL = `{ vec3 an=abs(vNo),gx=dFdx(vObj),gy=dFdy(vObj); vec2 u,a,b; if(an.y>=max(an.x,an.z)){ u=vObj.xz; a=gx.xz; b=gy.xz; } else if(an.z>=an.x){ u=vObj.xy; a=gx.xy; b=gy.xy; } else { u=vObj.zy; a=gx.zy; b=gy.zy; } dA=textureGrad(uDet,u*1.9,a*1.9,b*1.9); dB=textureGrad(uDet,u*.27+.37,a*.27,b*.27); vec2 k=vec2(.045,.95); dS=textureGrad(uDet,u*k+.11,a*k,b*k).a; pA=textureGrad(uPh,u*PK,a*PK,b*PK).rgb; k=vec2(.11,.46)*PF; pB=textureGrad(uPh,u*k+.23,a*k,b*k).rgb; }\n`;

// juntas de panel: de cerca, campo de distancia con signo (borde nítido al píxel y bisel); de lejos, cobertura promediada por mipmaps
const SEAM = `{ vec4 nT=texture2D(normalMap,vNormalMapUv); vec3 mapN=vec3(nT.xy*2.-1.,0.); mapN.z=sqrt(max(.05,1.-dot(mapN.xy,mapN.xy))); mapN.xy*=normalScale;
   float N_=float(textureSize(normalMap,0).x),mpt=uMpt; vec2 fx=dFdx(vNormalMapUv)*N_,fy=dFdy(vNormalMapUv)*N_; float fp=sqrt(max(dot(fx,fx),dot(fy,fy)));
   float sd=(ormT.a*2.-1.)*4.; vec2 gs=vec2(dFdx(sd),dFdy(sd)); float det=fx.x*fy.y-fx.y*fy.x; vec2 gt=abs(det)>1e-9?vec2(gs.x*fy.y-gs.y*fx.y,gs.y*fx.x-gs.x*fy.x)/det:vec2(0.); float sl=length(gt);
   float ok=smoothstep(1.7,1.35,sl)*smoothstep(.35,.6,sl)*step(abs(sd),2.6); float hw=${LHW}/mpt,aa=max(fp,.04)*.75; float cN=ok*nT.b*(smoothstep(hw+aa*.5,hw-aa*.5,abs(sd)))*min(1.,hw/max(aa*.5,1e-3)+.25);
   float far=smoothstep(.7,1.5,fp); float seam=mix(cN,nT.a*1.0,far); float bev=ok*nT.b*(1.-far)*smoothstep(hw*2.6,hw,abs(sd))*(1.-smoothstep(hw,hw*.6,abs(sd))); mapN.xy+=gt/max(sl,.3)*sign(sd)*-bev*.55; diffuseColor.rgb*=1.-min(.88,seam*1.9); roughnessFactor=mix(roughnessFactor,.72,min(1.,seam*1.6)); metalnessFactor*=1.-min(1.,seam*1.6); normal=normalize(tbn*mapN); }`;

/** Inyecta AO por vértice, luz de poscombustión analítica, hueco de cañón y canales de detalle. */
export function patch(m, U, o = {}) {
  m.userData.rm = !!o.rm;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\n' + HEAD_V + (o.rm ? 'attribute vec4 aRM; varying vec3 vRM;' : 'attribute float aAO;') + (o.wpn ? 'varying vec2 vWu;' : ''),
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\n vAO=${o.rm ? 'aRM.w' : o.orm ? 'max(aAO,.26)' : 'aAO'}; vObj=position; vNo=normal; ${o.rm ? `vRM=aRM.xyz*vec3(1.,1.,${EMIT}.);` : ''}${o.wpn ? 'vWu=uv;' : ''}`,
      );
    let f = s.fragmentShader.replace(
      '#include <common>',
      '#include <common>\n' + HEAD_F + (o.rm ? 'varying vec3 vRM;' : '') + (o.wpn ? 'varying vec2 vWu; uniform sampler2D uWpn;' : '') + (o.head || ''),
    );
    if (o.gun)
      f = f.replace(
        '#include <map_fragment>',
        `if(vObj.x>uGun.x&&vObj.x<uGun.y&&vObj.z>uGun.z&&vObj.z<uGun.w&&vObj.y>uGunY&&uGunOn>.5) discard;\n#include <map_fragment>\n if(vNo.y>.35){} else if(uHole<.5) diffuseColor.a=1.; else for(int i=0;i<8;i++){ vec4 b=uBox[i]; if(vObj.x>b.x&&vObj.x<b.y&&abs(vObj.z)>b.z&&abs(vObj.z)<b.w) diffuseColor.a=1.; }`,
      );
    if (o.orm)
      f = f
        .replace(
          '#include <roughnessmap_fragment>',
          `vec4 ormT=texture2D(roughnessMap,vRoughnessMapUv); float roughnessFactor=clamp(roughness*ormT.g*(1.+(dA.b-.5)*.075+(dB.b-.5)*.05+(dS-.5)*.04+(pA.r-.5)*.10+(pB.b-.47)*.14),.04,1.); aoT=ormT.r;`,
        )
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metalness*ormT.b;');
    if (o.rm)
      f = f
        .replace(
          '#include <roughnessmap_fragment>',
          'float roughnessFactor=clamp(vRM.x*(1.+((dA.b-.5)*.24+(dB.b-.5)*.10+(pA.r-.5)*.5+(pB.b-.47)*.35)*smoothstep(.05,.2,vRM.x)),.04,1.);',
        )
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vRM.y;')
        .replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\n totalEmissiveRadiance+=vColor.rgb*(vRM.z>2.?uNav*vRM.z:vRM.z*uLamp*vAO*vAO);',
        );
    if (o.orm)
      f = f.replace(
        '#include <normal_fragment_maps>',
        SEAM +
          '\n if(vNormalMapUv.y>.985){ normal=nonPerturbedNormal; vec3 tT=normalize(cross(normal,abs(normal.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.))); tbn=mat3(tT,cross(normal,tT),normal); }',
      ); // muestras planas: sin tangente fiable
    if (o.orm || o.rm)
      f = f.replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>\n { vec3 q=normalize(cross(normal,vec3(.31,.93,.17))),r=cross(normal,q); normal=normalize(normal+(q*(dA.x-.5)+r*(dA.y-.5))*${o.orm ? '.010' : '.07*smoothstep(.10,.34,vRM.x)'}); }`,
      );
    const col =
      o.orm || o.rm
        ? (o.orm ? '#define PK .62\n#define PF 1.\n' : '#define PK 1.15\n#define PF 3.\n') +
          DETAIL +
          (o.wpn ? 'vec4 wp=texture2D(uWpn,vWu); diffuseColor.rgb=diffuseColor.rgb*(1.-wp.a)+wp.rgb;\n' : '') +
          (o.color || '') +
          (o.orm
            ? 'diffuseColor.rgb*=(1.+(dB.a-.5)*.022+(dA.a-.5)*.014+(pB.b-.47)*.08+(pA.b-.47)*.03+(pA.r-.5)*.035)*mix(1.,.965,smoothstep(.56,.78,dS));'
            : 'float dn_=step(.004,abs(vRM.x-.601))*mix(.22,.72,smoothstep(.02,.22,dot(diffuseColor.rgb,vec3(.333)))); /* el plástico negro no lleva la mancha del metal */ diffuseColor.rgb*=1.+dn_*((dB.a-.5)*.16+(dA.a-.5)*.06+((pA.r-.5)*.24+(pB.b-.47)*.34+(pA.b-.47)*.12)*step(vRM.z,.5)); { float gq=dn_*smoothstep(.10,.30,max(diffuseColor.r,diffuseColor.g))*(1.-vRM.y)*step(vRM.z,.5); diffuseColor.rgb*=mix(vec3(1.),mix(vec3(.58,.56,.53),vec3(1.),smoothstep(.10,.80,vAO+(dB.a-.5)*.38+(dA.b-.5)*.18)),gq*.8); }')
        : o.color;
    if (col) f = f.replace('#include <color_fragment>', '#include <color_fragment>\n' + col);
    f = f.replace('#include <dithering_fragment>', 'gl_FragColor=clamp(gl_FragColor,0.,60.);\n#include <dithering_fragment>');
    f = f.replace(
      '#include <aomap_fragment>',
      `#include <aomap_fragment>
      { float ao_=vAO*aoT; float nv=saturate(dot(normal,normalize(vViewPosition))); ao_*=uAOk; reflectedLight.indirectDiffuse*=ao_; reflectedLight.indirectSpecular*=saturate(pow(nv+ao_,exp2(-10.*material.roughness-1.))-1.+ao_); reflectedLight.directSpecular*=smoothstep(0.,.5,ao_); { float ds=max(max(reflectedLight.directSpecular.r,reflectedLight.directSpecular.g),reflectedLight.directSpecular.b); reflectedLight.directSpecular*=1./(1.+ds*.22); }
        for(int i=0;i<2;i++){ if(uBurn[i].w<.002) continue; vec3 L=uBurn[i].xyz+vViewPosition; float d2=dot(L,L); float nl=max(0.,dot(normal,L/sqrt(d2))*.75+.25); reflectedLight.directDiffuse+=(diffuseColor.rgb+.02)*uBurnCol*uBurn[i].w*nl/(d2+1.8); } }`,
    );
    if (o.end) f = f.replace('#include <opaque_fragment>', o.end + '\n#include <opaque_fragment>');
    if (o.out) f = f.replace('#include <premultiplied_alpha_fragment>', o.out);
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => o.key;
  return m;
}

let detailShared = null,
  wpnU = null;
const wpnGeo = {};
export const weaponGeometry = t => (wpnGeo[t] ||= pack(buildWeapon(t, matOf), { rm: true }));
const DET = { value: null },
  PH = { value: null };
export const setDetail = (t, p) => {
  DET.value = t;
  PH.value = p;
};
export const neutral = () => ({
  uDet: DET,
  uPh: PH,
  uAOk: { value: 1 },
  uMpt: { value: 0.01 },
  uBurn: { value: [new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0)] },
  uBurnCol: { value: V3(1, 0.5, 0.22) },
  uGun: { value: new THREE.Vector4(1e3, -1e3, 0, 0) },
  uGunY: { value: 1e3 },
  uLamp: { value: 0 },
  uNav: { value: 1 },
  uGl: { value: 1 },
  uHole: { value: 0 },
  uGunOn: { value: 0 },
  uBox: { value: Array.from({ length: 8 }, () => new THREE.Vector4(9e3, 9e3, 0, 0)) },
});
wpnU = neutral();
export const weaponAO = (mt, v) => {
  wpnU.uAOk.value = v;
  mt.uniformsNeedUpdate = true;
};
export const detailMaterial = U => patch(new THREE.MeshStandardMaterial({ vertexColors: true }), U, { rm: true, key: 'det' });
export const weaponMaterial = () =>
  (detailShared ||=
    ((wpnU.uWpn = { value: weaponPaint() }), patch(new THREE.MeshStandardMaterial({ vertexColors: true }), wpnU, { rm: true, wpn: true, key: 'wpn' })));

/** Contorno del combinador: esquinas superiores redondeadas (EE. UU.) o achaflanadas (Rusia). */
const hudOutline = h => {
  const a = h.w / 2,
    b = h.h / 2,
    us = h.kind === 'us',
    r = us ? 0.07 : 0.026,
    O = [[-a, -b]];
  const n = us ? 10 : 1;
  for (let i = 0; i <= n; i++) {
    const t = Math.PI - ((i / n) * Math.PI) / 2;
    O.push([-a + r + Math.cos(t) * r, b - r + Math.sin(t) * r]);
  }
  for (let i = 0; i <= n; i++) {
    const t = Math.PI / 2 - ((i / n) * Math.PI) / 2;
    O.push([a - r + Math.cos(t) * r, b - r + Math.sin(t) * r]);
  }
  O.push([a, -b]);
  return O;
};
const hudGlass = h => new THREE.ShapeGeometry(new THREE.Shape(hudOutline(h).map(p => new THREE.Vector2(...p))));

export class Jet {
  constructor(ac, { quality, shared }) {
    this.ac = ac;
    this.id = ac.id;
    this.U = neutral();
    this.root = new THREE.Group();
    this.att = new THREE.Group();
    this.geo = new THREE.Group();
    this.root.add(this.att);
    this.att.add(this.geo);
    this.geo.position.set(-ac.cg[0], -ac.cg[1], 0);
    this.parts = {};
    this.aoList = [];
    const N = quality.tex,
      at = (this.atlas = new Atlas(ac, N));
    this.U.uMpt.value = (ac.L + 0.3) / N;
    rims(ac);
    at.begin(shared);
    const style = PAINT[ac.id](at),
      tx = (this.tex = at.finish(style)),
      rus = ac.id === 'su57';
    const base = {
      map: tx.map,
      normalMap: tx.normalMap,
      roughnessMap: tx.orm,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 1,
      metalness: 1,
      envMapIntensity: 1,
    };
    const mk = (extra, o) =>
      patch(
        quality.aniso && !rus
          ? new THREE.MeshPhysicalMaterial({ ...base, anisotropy: 0.45, anisotropyRotation: 0, ...extra })
          : new THREE.MeshStandardMaterial({ ...base, ...extra }),
        this.U,
        o,
      );
    this.skin = mk({ alphaTest: 0.5 }, { orm: true, gun: true, key: 'skinA' });
    this.skin2 = mk({}, { orm: true, key: 'skinB' });
    this.det = detailMaterial(this.U);
    const gd = ac.gunDoor;
    this.U.uGun.value.set(gd.x0, gd.x1, gd.z0, gd.z1);
    this.U.uGunY.value = 2.15;
    // --- piel y detalle estáticos
    this.mesh(ac.skin.build({ uvf: at.uv, crease: 32, soft: ac.id === 'f35' ? [2.4, 46] : null }), this.skin, this.geo, true);
    this.gun(gd);
    for (const g of tiles(ac.detail.build({ mat: matOf, crease: 40 }), 24000)) this.mesh(g, this.det, this.geo);
    // interior de las bodegas: con las compuertas cerradas no se ve desde ningún sitio y no se dibuja
    this.wells = Object.entries(ac.wells).map(([k, s]) => {
      s.vtint = ac.detail.vtint;
      return [k, tiles(s.build({ mat: matOf, crease: 40 }), 24000).map(g => this.mesh(g, this.det, this.geo))];
    });
    // --- partes móviles
    for (const p of ac.parts) {
      const g = p.kind === 'detail' ? p.soup.build({ mat: matOf, crease: 40 }) : p.soup.build({ uvf: at.uv, crease: p.kind === 'skinDoor' ? 13 : 32 });
      const parent = p.parent ? this.parts[p.parent] : null;
      const G = new THREE.Group(),
        pv = V3(...p.pivot);
      g.translate(-pv.x, -pv.y, -pv.z);
      G.position.copy(parent ? pv.clone().sub(parent.pv) : pv);
      (parent ? parent.G : this.geo).add(G);
      const m = this.mesh(g, p.kind === 'detail' ? this.det : this.skin2, G, p.kind !== 'detail' || !!p.gear);
      this.parts[p.name] = { ...p, G, m, pv, ax: V3(...p.axis), rest: G.position.clone(), t: 0 };
    }
    this.actuators(ac);
    this.boxes = [];
    for (const p of ac.parts)
      if (p.kind === 'skinDoor' && p.side > 0 && this.boxes.length < 8) {
        const g = this.parts[p.name],
          b = new THREE.Box3().setFromBufferAttribute(g.m.geometry.attributes.position);
        this.boxes.push({
          group: p.group,
          box: new THREE.Vector4(b.min.x + g.pv.x - 0.05, b.max.x + g.pv.x + 0.05, b.min.z + g.pv.z - 0.035, b.max.z + g.pv.z + 0.035),
        });
      }
    this.pilot = this.mesh(ac.pilot.build({ mat: matOf, crease: 50 }), this.det, this.geo);
    this.head = this.mesh(ac.pilotHead.build({ mat: matOf, crease: 50 }), this.det, this.geo);
    this.nozzles(ac);
    this.canopy(ac);
    this.decals(ac, shared);
    this.weapons = [];
    for (const b of ac.bays) {
      const m = new THREE.Mesh(weaponGeometry(b.type), weaponMaterial());
      m.position.set(...b.pos);
      m.rotation.x = b.roll ?? 0;
      m.castShadow = false;
      m.receiveShadow = true;
      const holder = b.rail ? this.parts[b.rail].G : this.geo;
      if (b.rail) m.position.sub(this.parts[b.rail].pv);
      holder.add(m);
      this.weapons.push({ ...b, m, holder, home: m.position.clone(), state: 'ready', spec: WPN[b.type] });
      const w = this.weapons[this.weapons.length - 1];
      m.onBeforeRender = (r, sc, c, g, mt) => {
        if (mt === detailShared) {
          wpnU.uAOk.value = w.state === 'ready' ? 0.85 : 1;
          mt.uniformsNeedUpdate = true;
        }
      };
    } // en bodega: sombra propia y cielo parcialmente tapado
    this.ctl = { roll: 0, pitch: 0, yaw: 0, thr: 0.6 };
    this.cur = { roll: 0, pitch: 0, yaw: 0, thr: 0.6, ab: 0 };
    this.doorT = { main: 0, main2: 0, side: 0, gear: 0 };
    this.doorTo = { main: 0, main2: 0, side: 0, gear: 0 };
    this.doorV = { main: 0, main2: 0, side: 0, gear: 0 };
    this.gearT = 0;
    this.gearTo = 0;
    this.canT = 0;
    this.canTo = 0;
    this.gunT = 0;
    this.gunTo = 0;
    this.spin = 0;
    this.railT = 0;
    this.railTo = 0;
    this.ammo = ac.gun.ammo;
    ac.wells = ac.skin = ac.detail = ac.hot = ac.pilot = ac.pilotHead = null;
    for (const p of ac.parts) p.soup = null;
  }
  mesh(g, m, parent, cast = false) {
    const o = new THREE.Mesh(g, m);
    o.castShadow = cast;
    o.receiveShadow = true;
    if (m === this.skin) o.renderOrder = -1; // primero la piel: tapa casi todo el interior y evita sombrearlo
    parent.add(o);
    this.aoList.push(o);
    return o;
  }
  /** Cilindros hidráulicos de compuerta: cuerpo anclado a la bodega, vástago articulado en la puerta. */
  actuators(ac) {
    this.act = [];
    for (const p of ac.parts)
      if (p.kind === 'skinDoor' && !p.parent && !/^mgo?[LR]?$/.test(p.name)) {
        // las del tren principal van unidas a la pata, no a un cilindro
        const q = this.parts[p.name],
          a = q.m.geometry.attributes.position,
          ax = q.ax.clone().normalize(),
          v = V3();
        let l0 = 1e9,
          l1 = -1e9;
        const far = V3();
        let fd = 0;
        for (let i = 0; i < a.count; i++) {
          v.fromBufferAttribute(a, i);
          const t = v.dot(ax);
          l0 = Math.min(l0, t);
          l1 = Math.max(l1, t);
          v.addScaledVector(ax, -t);
          if (v.length() > fd) {
            fd = v.length();
            far.copy(v);
          }
        }
        const wd = far.clone().normalize(),
          up = V3().crossVectors(ax, wd).normalize(),
          into = up.dot(V3(...p.inn));
        if (Math.abs(into) < 0.6) continue;
        up.multiplyScalar(Math.sign(into));
        const L = l1 - l0,
          n = L > 2.4 ? 3 : 2,
          hh = Math.min(0.24, fd * 0.7);
        for (let i = 0; i < n; i++) {
          const t = l0 + L * (n === 3 ? [0.09, 0.5, 0.91][i] : [0.14, 0.86][i]);
          this.act.push({
            ax: ax.clone(),
            up: up.clone(),
            q,
            g: p.group,
            B: ax
              .clone()
              .multiplyScalar(t)
              .addScaledVector(wd, fd * 0.52)
              .addScaledVector(up, 0.064),
            A: q.pv.clone().addScaledVector(ax, t).addScaledVector(up, hh).addScaledVector(wd, 0.05),
          });
        }
      }
    const bar = new Soup(),
      rd = new Soup();
    rod(bar, [0, 0, 0], [0.62, 0, 0], 0.021, 'alu', 14, 0.8);
    rod(bar, [0.6, 0, 0], [0.64, 0, 0], 0.026, 'dark', 14);
    rod(bar, [0.0, 0, 0], [0.05, 0, 0], 0.027, 'steel', 14);
    rod(bar, [0.12, 0.021, 0], [0.12, 0.042, 0], 0.007, 'copper', 8);
    rod(bar, [0.5, 0.021, 0], [0.5, 0.042, 0], 0.007, 'copper', 8);
    rod(rd, [0, 0, 0], [1, 0, 0], 0.0115, 'chrome', 12);
    const n = this.act.length;
    const cl = new Soup();
    cl.geom(rbox(0.085, 0.012, 0.06, 0.003), 'alu', { pos: [0, -0.044, 0], tint: 0.6 });
    for (const s of [-1, 1])
      cl.geom(
        plate(
          [
            [-0.03, -0.044],
            [0.03, -0.044],
            [0.017, 0.016],
            [-0.017, 0.016],
          ],
          0.009,
          0.002,
        ),
        'alu',
        { pos: [0, 0, s * 0.02], tint: 0.7 },
      );
    rod(cl, [0, 0, -0.03], [0, 0, 0.03], 0.008, 'steel', 10);
    for (const a of [-1, 1]) for (const s of [-1, 1]) cl.geom(cyl(0.006, 0.006, 0.005, 6), 'steel', { pos: [a * 0.034, -0.036, s * 0.022], tint: 0.7 });
    {
      const m = (this.actC = new THREE.InstancedMesh(cl.build({ mat: matOf, crease: 40 }), this.det, n));
      m.frustumCulled = false;
      m.receiveShadow = true;
      this.geo.add(m);
    }
    [this.actB, this.actR] = [bar, rd].map(s => {
      const m = new THREE.InstancedMesh(s.build({ mat: matOf, crease: 40 }), this.det, n);
      m.frustumCulled = false;
      m.receiveShadow = true;
      this.geo.add(m);
      return m;
    });
  }
  driveActuators() {
    const key = Object.values(this.doorT)
      .map(v => v.toFixed(4))
      .join();
    const on = Math.max(...Object.values(this.doorT)) > 0.02;
    this.actB.visible = this.actR.visible = this.actC.visible = on;
    if (!on || key === this.actK) return;
    this.actK = key;
    const m = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      b = V3(),
      d = V3(),
      X = V3(1, 0, 0),
      s = V3();
    this.act.forEach((a, i) => {
      const z = this.doorT[a.g] > 0.02 ? 1 : 0;
      b.copy(a.B).applyQuaternion(a.q.G.quaternion).add(a.q.G.position);
      d.subVectors(b, a.A);
      const l = d.length(),
        l0 = (a.l0 ||= V3().copy(a.B).add(a.q.pv).sub(a.A).length());
      q.setFromUnitVectors(X, d.normalize());
      m.compose(a.A, q, s.set(l0 * 1.35 * z, z, z));
      this.actB.setMatrixAt(i, m);
      m.compose(a.A, q, s.set(l * z, z, z));
      this.actR.setMatrixAt(i, m);
      a.cq ||= new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(a.ax, a.up, V3().crossVectors(a.ax, a.up)));
      m.compose(b, q.copy(a.q.G.quaternion).multiply(a.cq), s.set(z, z, z));
      this.actC.setMatrixAt(i, m);
    });
    this.actC.instanceMatrix.needsUpdate = this.actB.instanceMatrix.needsUpdate = this.actR.instanceMatrix.needsUpdate = true;
  }
  gun(gd) {
    const ac = this.ac,
      S = new Soup(),
      D = new Soup(),
      nx = 14,
      nz = 6,
      y = (x, z) => (ac.sy(x, z, 1) ?? 2.5) + 0.003,
      zc = (gd.z0 + gd.z1) / 2;
    const O = Array.from({ length: nz + 1 }, (_, j) =>
        Array.from({ length: nx + 1 }, (_, i) => {
          const x = lerp(gd.x0 + 0.006, gd.x1 - 0.006, i / nx),
            z = lerp(gd.z0 + 0.005, gd.z1 - 0.005, j / nz);
          return [x, y(x, z), z];
        }),
      ),
      I = O.map(r => r.map(p => [p[0], p[1] - 0.018, p[2]]));
    S.grid(O, { center: [gd.x0, 0, zc], tag: 'top' });
    S.grid(I, { center: [gd.x0, 9, zc], tag: 'white' });
    const per = [
      ...O[0],
      ...O.slice(1).map(r => r[nx]),
      ...O[nz].slice(0, nx).reverse(),
      ...O.slice(1, -1)
        .reverse()
        .map(r => r[0]),
    ];
    S.grid([per, per.map(p => [p[0], p[1] - 0.018, p[2]])], { center: [(gd.x0 + gd.x1) / 2, O[3][7][1], zc], tag: 'white', closed: true });
    // pozo del cañón, conducto y haz de tubos
    const c = [(gd.x0 + gd.x1) / 2, 2.1, zc],
      ed = (a, b, n) => Array.from({ length: n }, (_, i) => [lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n)]),
      c4 = [
        [gd.x0, gd.z0],
        [gd.x1, gd.z0],
        [gd.x1, gd.z1],
        [gd.x0, gd.z1],
      ],
      q = [...ed(c4[0], c4[1], 14), ...ed(c4[1], c4[2], 6), ...ed(c4[2], c4[3], 14), ...ed(c4[3], c4[0], 6)],
      T = q.map(([x, z]) => [x, y(x, z) + 0.001, z]),
      F = q.map(([x, z]) => [x, y((gd.x0 + gd.x1) / 2, zc) - 0.24, z]);
    D.grid([T, F], { center: [c[0], T[0][1] - 0.1, zc], tag: 'dark', inv: true, closed: true });
    D.fan(F, 'dark', [0, 1, 0]);
    {
      const L0 = q.map(([x, z]) => [
        x + Math.sign(x - c[0]) * 0.01,
        y(x + Math.sign(x - c[0]) * 0.01, z + Math.sign(z - zc) * 0.01) + 0.0015,
        z + Math.sign(z - zc) * 0.01,
      ]);
      D.grid([L0, T], { center: [c[0], T[0][1] - 5, zc], tag: 'grey', closed: true, tint: 0.55 });
    }
    for (let i = 1; i < 5; i++)
      D.geom(rbox(0.02, 0.1, (gd.z1 - gd.z0) * 0.98, 0.004), 'grey', { pos: [lerp(gd.x0, gd.x1, i / 5), F[0][1] + 0.03, zc], tint: 0.5 });
    this.well = this.mesh(D.build({ mat: matOf }), this.det, this.geo);
    const outer = Math.abs(gd.z0) < Math.abs(gd.z1) ? gd.z0 : gd.z1,
      /* bisagra en el canto interior */ pv = V3(gd.x0, y(gd.x0, outer), outer);
    const pe = V3(gd.x1, y(gd.x1, outer), outer);
    const g = S.build({ uvf: this.atlas.uv, crease: 40 });
    g.translate(-pv.x, -pv.y, -pv.z);
    const G = new THREE.Group();
    G.position.copy(pv);
    this.geo.add(G);
    this.mesh(g, this.skin2, G);
    this.gunDoor = { G, ax: pe.sub(pv).normalize(), ang: ((gd.open * Math.PI) / 180) * (outer < 0 ? 1 : -1) };
    const B = new Soup(),
      a = ac.gun,
      R = a.barrels > 1 ? 0.055 : 0,
      L = Math.min(1.5, gd.x1 - gd.x0 + 0.5);
    for (let i = 0; i < a.barrels; i++) {
      const t = (i / a.barrels) * 6.2832;
      rod(B, [0, Math.sin(t) * R, Math.cos(t) * R], [L, Math.sin(t) * R, Math.cos(t) * R], a.cal * 0.95, 'burnt', 10, 1.3);
      rod(B, [-0.015, Math.sin(t) * R, Math.cos(t) * R], [0.0, Math.sin(t) * R, Math.cos(t) * R], a.cal * 0.5, 'black', 10);
    }
    if (R) for (const x of [0.03, 0.4]) B.geom(cyl(R + 0.035, R + 0.035, 0.03, 20), 'steel', { pos: [x, 0, 0], rot: [0, 0, Math.PI / 2], tint: 0.6 });
    else {
      B.geom(cyl(0.045, 0.04, 0.16, 14), 'steel', { pos: [0.07, 0, 0], rot: [0, 0, Math.PI / 2], tint: 0.5 });
    }
    this.barrels = new THREE.Group();
    this.barrels.position.set(gd.x0 + 0.06, F[0][1] + 0.1, zc);
    this.mesh(B.build({ mat: matOf }), this.det, this.barrels);
    this.geo.add(this.barrels);
    this.muzzle = new THREE.Object3D();
    this.muzzle.position.set(gd.x0 - 0.02, y(gd.x0, zc) + 0.02, zc);
    this.geo.add(this.muzzle);
  }
  nozzles(ac) {
    this.hotMat = new THREE.ShaderMaterial({
      uniforms: {
        uT: { value: 0.5 },
        uAB: { value: 0 },
        uTime: { value: 0 },
        uHC: { value: new THREE.Vector3(...{ su57: [2.12, 1.38, 0.52], f35: [1.875, 0, 0.55], f22: [2.03, 0.64, 0.5] }[ac.id]) },
      },
      vertexShader:
        'varying vec3 p; varying float core; attribute vec3 color; void main(){ p=position; core=color.r; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader:
        'varying vec3 p; varying float core; uniform float uT,uAB,uTime; uniform vec3 uHC; void main(){ float f=.85+.15*sin(p.y*41.+uTime*37.)*sin(p.z*37.-uTime*43.); vec3 dry=vec3(.085,.078,.070)*(.55+.45*core)*(.8+.2*sin(p.y*61.)*sin(p.z*53.))+vec3(.9,.16,.03)*uT*uT*smoothstep(.2,.6,uT)*.6; vec2 hq=vec2(p.y-uHC.x,abs(p.z)-uHC.y); if(uHC.y<.01) hq.y=p.z; float hr=length(hq)/uHC.z, ha=atan(hq.x,hq.y); float st=.82+.18*sin(ha*24.+sin(hr*9.-uTime*21.)*.8); vec3 ab=mix(vec3(2.3,.72,.18),mix(vec3(2.3,1.55,1.35),vec3(.95,.20,.035),smoothstep(.12,.92,hr))*st,core)*f; gl_FragColor=vec4(mix(dry*(core>.5?.6:1.),ab,uAB),1.); }',
    });
    if (ac.hot.t.length) this.mesh(ac.hot.build({ mat: t => (t === 'hotcore' ? [1, 1, 1, 1, 0] : [0, 0, 0, 1, 0]) }), this.hotMat, this.geo);
    this.noz = [];
    this.tiMat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, envMapIntensity: 1.15 }), this.U, {
      rm: true,
      key: 'ti',
      head: 'vec3 heat(float t){ return t<.35?mix(vec3(1.),vec3(1.12,.92,.62),t/.35):t<.6?mix(vec3(1.12,.92,.62),vec3(.78,.5,.55),(t-.35)/.25):t<.82?mix(vec3(.78,.5,.55),vec3(.42,.5,.85),(t-.6)/.22):mix(vec3(.42,.5,.85),vec3(.5,.52,.55),(t-.82)/.18); }',
      color: `{ float hx=clamp(vObj.x/${(ac.nozzles[0].petals?.L || 1).toFixed(2)},0.,1.); float w=sin(vObj.z*70.)*.03+sin(vObj.x*90.+vObj.z*31.)*.02; diffuseColor.rgb*=mix(vec3(1.),heat(clamp(hx+w,0.,1.)),${ac.id === 'f35' ? '.22' : '.45'})*${ac.id === 'f35' ? '.62' : '1.'}*(1.-.25*smoothstep(.75,1.,hx)); }`,
    });
    for (const n of ac.nozzles) {
      const E = { n, exit: new THREE.Object3D(), open: 0.3 };
      if (n.petals) {
        const G = new THREE.Group();
        G.position.set(...n.base);
        G.rotation.set(0, n.toe ? -n.toe[1] : 0, n.toe ? n.toe[0] : -0.02);
        this.geo.add(G);
        E.V = new THREE.Group();
        G.add(E.V);
        E.sets = [];
        for (const k of ['outer', 'inner']) {
          const I = new THREE.InstancedMesh(n.petals[k].build({ mat: matOf, crease: 40 }), k === 'outer' ? this.tiMat : this.det, n.petals.n);
          I.frustumCulled = false;
          I.receiveShadow = true;
          I.castShadow = false;
          E.V.add(I);
          E.sets.push([I, k === 'outer' ? n.petals.r0 : n.petals.rin0, k === 'inner' ? 0.5 : 0]);
        }
        {
          const q = n.petals,
            D = new Soup(),
            r = (a, b, x) => lerp(a, b, x / q.L),
            pr = [-0.3, 0, 0.3, 0.6, q.L * 0.86, q.L * 0.975].map(x => [x, lerp(r(q.r0, q.r1, Math.max(0, x)), r(q.rin0, q.rin1, Math.max(0, x)), 0.45)]);
          for (const inv of [false, true])
            D.grid(
              pr.map(([x, R]) => Array.from({ length: 49 }, (_, i) => [x, R * Math.sin((i / 24) * Math.PI), R * Math.cos((i / 24) * Math.PI)])),
              { center: [0.1, 0, 0], tag: 'burnt', tint: 0.6, inv },
            );
          E.sl = this.mesh(D.build({ mat: matOf }), this.det, E.V);
          E.slP = E.sl.geometry.attributes.position.array.slice();
          E.sl.geometry.userData.live = true;
        } // manguito entre coronas: nada de luz por las rendijas
        E.exit.position.set(n.petals.L, 0, 0);
        E.V.add(E.exit);
      } else {
        E.exit.position.set(...n.pos);
        this.geo.add(E.exit);
      }
      this.noz.push(E);
    }
  }
  canopy(ac) {
    const c = ac.canopy,
      gold = c.tint === 'gold';
    this.glass = new THREE.MeshPhysicalMaterial({
      color: gold ? 0x3a2408 : 0x17130d,
      metalness: 0,
      roughness: 0.035,
      transparent: true,
      premultipliedAlpha: true,
      side: THREE.FrontSide,
      envMapIntensity: 1.25,
      specularIntensity: 1,
      specularColor: gold ? new THREE.Color(1, 0.85, 0.6) : new THREE.Color(0.95, 0.88, 0.72),
      ior: gold ? 1.85 : 1.7,
      iridescence: gold ? 0.14 : 0.08,
      iridescenceIOR: 1.8,
      iridescenceThicknessRange: [240, 240],
      depthWrite: false,
    });
    patch(this.glass, this.U, {
      key: 'glass' + (gold ? 1 : 0),
      head: 'uniform float uGl;',
      end: `float fr=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.); float al=mix(${gold ? '.40' : '.46'},.86,fr); if(!gl_FrontFacing) al*=.38;`,
      out: `vec3 sG=totalSpecular; sG=mix(sG/(1.+max(sG.r,max(sG.g,sG.b))*4.2)*.62,sG,uGl); gl_FragColor.rgb=sG+(totalDiffuse+(irradiance+iblIrradiance)*${gold ? 'vec3(.078,.045,.0095)' : 'vec3(.030,.023,.013)'})*al; gl_FragColor.a=al;`,
    });
    const G = (this.can = new THREE.Group()),
      pv = V3(...c.pivot);
    G.position.copy(pv);
    this.geo.add(G);
    this.canD = { rest: pv, ax: V3(...c.axis), ang: (c.open * Math.PI) / 180, slide: c.slide ? V3(...c.slide) : null };
    const add = (s, m, P, off) => {
      const g = s.build({ mat: matOf, crease: 60 });
      if (off) g.translate(-pv.x, -pv.y, -pv.z);
      const o = new THREE.Mesh(g, m);
      P.add(o);
      if (m === this.glass) {
        o.renderOrder = 5;
      } else {
        this.aoList.push(o);
        o.castShadow = true;
      }
      return o;
    };
    const inner = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uSun: { value: V3(0, 1, 0) }, uD: this.U.uDet, uF: { value: 1 } },
      vertexShader:
        'varying vec3 w,n,o; void main(){ vec4 q=modelMatrix*vec4(position,1.); w=q.xyz; o=position; n=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*q; }',
      fragmentShader: `varying vec3 w,n,o; uniform vec3 uSun; uniform float uF; uniform sampler2D uD; void main(){ vec3 v=normalize(w-cameraPosition),N=normalize(n); if(dot(N,v)<0.) N=-N; float c=dot(N,v),fr=pow(1.-c,4.); vec3 r=reflect(v,N); float s=max(dot(v,uSun),0.);
      // microarañazos circulares alrededor del sol, neblina de Mie en el acrílico y reflejo del interior y del cielo
      vec2 u=vec2(o.x*7.+o.y*3.,o.z*11.-o.y*5.); vec4 a=texture2D(uD,u),b=texture2D(uD,u.yx*vec2(.8,2.3)+.4); float ln=smoothstep(.62,.80,b.a)*.6+smoothstep(.66,.86,a.g)*.4; vec3 S=vec3(1.7,1.15,.72); vec3 col=S*(pow(s,22.)*(.05+.13*ln)+pow(s,5.)*.012*ln)*uF; col+=mix(vec3(.05,.055,.075),vec3(.75,.62,.60),smoothstep(-.1,.5,r.y))*(.020+.62*fr); { vec3 up=vec3(0.,1.,0.); float gz=abs(o.z); col+=vec3(.10,.094,.085)*pow(max(dot(r,normalize(vec3(-.80,-.60,0.))),0.),10.); /* visera reflejada */ col+=S*(pow(max(dot(r,uSun),0.),420.)*1.6+pow(max(dot(r,uSun),0.),24.)*.045)*uF; float st=smoothstep(.55,.95,texture2D(uD,vec2(o.x*.9+gz*.6,gz*2.1)).a); col+=vec3(.10,.088,.080)*st*(.25+.75*pow(s,2.))*.34; } float A=.06+.50*fr; col+=${gold ? 'vec3(.030,.017,.003)' : 'vec3(.018,.014,.008)'}; gl_FragColor=vec4(col,A); }`,
    });
    this.inner = [];
    const add0 = add;
    for (const [g, P, off] of [[c.glass, G, true], c.fixedGlass ? [c.fixedGlass, this.geo] : null].filter(Boolean)) {
      const o = add0(g, inner, P, off);
      this.aoList.pop();
      o.castShadow = false;
      o.renderOrder = 6;
      o.visible = false;
      this.inner.push(o);
    }
    this.innerMat = inner;
    add(c.frame, this.det, G, true);
    // cara interior aparte (solo con la cúpula abierta): una malla a doble cara obligaría a recompilar en cada fotograma
    this.glassB = this.glass.clone();
    this.glassB.side = THREE.BackSide;
    this.glassB.onBeforeCompile = this.glass.onBeforeCompile;
    this.glassB.customProgramCacheKey = this.glass.customProgramCacheKey;
    add(c.glass, this.glass, G, true);
    {
      const m = G.children[G.children.length - 1];
      this.backGlass = new THREE.Mesh(m.geometry, this.glassB);
      this.backGlass.renderOrder = 4;
      this.backGlass.visible = false;
      G.add(this.backGlass);
    }
    if (c.fixedGlass) {
      add(c.fixedFrame, this.det, this.geo);
      add(c.fixedGlass, this.glass, this.geo);
    }
    if (ac.eots) {
      this.eotsM = patch(
        new THREE.MeshPhysicalMaterial({
          color: 0x05060d,
          metalness: 0,
          roughness: 0.06,
          ior: 1.77,
          iridescence: 0.22,
          iridescenceIOR: 1.5,
          iridescenceThicknessRange: [260, 260],
          envMapIntensity: 1.1,
          specularColor: new THREE.Color(0.86, 0.84, 1),
          flatShading: true,
        }),
        this.U,
        { key: 'eots' },
      );
      const o = new THREE.Mesh(ac.eots.build({ mat: matOf, crease: 5 }), this.eotsM);
      this.geo.add(o);
    }
  }
  decals(ac, shared) {
    const t = decalTexture(ac.id),
      M = (this.decM = new THREE.MeshStandardMaterial({
        map: t,
        transparent: true,
        roughness: 0.55,
        metalness: 0.15,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
        depthWrite: false,
      }));
    const P = [],
      U = [],
      I = [];
    const add = (cell, axis, cx, cv, w, h, sgn, { rot = 0, wc = 1, lim, src } = {}) => {
      // celda [col,fila], centro (x, v), tamaño en m
      const q = src || (axis === 'y' ? ac.sy : ac.sz),
        nu = 10,
        nv = 5,
        b = P.length / 3;
      let last = null;
      const s = Math.sin(rot),
        c = Math.cos(rot),
        dirU = axis === 'z' ? sgn : 1;
      for (let j = 0; j <= nv; j++)
        for (let i = 0; i <= nu; i++) {
          const u = i / nu - 0.5,
            v = j / nv - 0.5,
            a = u * w * dirU,
            e = v * h * (axis === 'y' && sgn > 0 ? -1 : 1),
            x = cx + a * c - e * s * dirU,
            y = cv + a * s * dirU + e * c;
          let r = q(x, y, sgn, lim);
          if (r === null) r = last ?? 0;
          last = r;
          r += 0.004 * sgn;
          P.push(...(axis === 'y' ? [x, r, y] : [x, y, r]));
          U.push((cell[0] + (u + 0.5) * wc) / 4, 1 - (cell[1] + (0.5 - v)) / 2);
        }
      for (let j = 0; j < nv; j++)
        for (let i = 0; i < nu; i++) {
          const a = b + j * (nu + 1) + i,
            d = a + nu + 1,
            _ = I.push(a, a + 1, d + 1, a, d + 1, d);
        }
    };
    const flush = (parent, pv) => {
      if (!P.length) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
      g.setIndex(I.slice());
      g.computeVertexNormals();
      if (pv) g.translate(-pv.x, -pv.y, -pv.z);
      const m = new THREE.Mesh(g, M);
      m.receiveShadow = true;
      m.renderOrder = 1;
      parent.add(m);
      P.length = U.length = I.length = 0;
    };
    if (ac.id === 'f22') {
      add([0, 0], 'y', 12.1, 4.9, 1.15, 1.15, 1);
      add([0, 0], 'y', 12.1, -4.9, 1.15, 1.15, -1);
      for (const s of [1, -1]) {
        add([0, 0], 'z', 3.55, 1.86, 0.62, 0.62, s);
        add([1, 0], 'z', 14.9, 3.55, 0.95, 0.95, s);
        add([2, 0], 'z', 14.9, 2.92, 0.62, 0.62, s);
        add([2, 1], 'z', 4.0, 2.42, 0.4, 0.4, s);
      }
      for (const s of [1, -1]) add([1, 1], 'z', 4.5, 1.72, 0.4, 0.4, s);
      for (const s of [1, -1]) add([0, 1], 'y', 11.2, 2.75 * s, 0.5, 0.5, 1);
    } else if (ac.id === 'f35') {
      add([0, 0], 'y', 10.3, 4.0, 1.0, 1.0, 1);
      add([0, 0], 'y', 10.3, -4.0, 1.0, 1.0, -1);
      for (const s of [1, -1]) {
        add([0, 0], 'z', 6.6, 1.5, 0.52, 0.52, s);
        add([1, 0], 'z', 13.22, 3.42, 0.62, 0.62, s);
        add([2, 0], 'z', 12.92, 2.86, 0.44, 0.44, s);
        add([2, 1], 'z', 2.6, 2.1, 0.32, 0.32, s);
        add([3, 1], 'z', 2.95, 2.08, 0.22, 0.22, s);
        add([1, 1], 'z', 4.15, 1.62, 0.4, 0.4, s);
        add([0, 1], 'y', 9.9, 2.6 * s, 0.42, 0.42, 1);
      }
    } else {
      for (const s of [1, -1]) {
        add([0, 0], 'y', 14.55, 5.75 * s, 0.85, 0.85, 1, { rot: (Math.PI / 2) * -1 });
        add([0, 0], 'y', 14.35, 5.6 * s, 0.95, 0.95, -1, { rot: Math.PI / 2 });
        add([1, 0], 'z', 5.75, 2.36, 0.62, 0.62, s);
        add([2, 0], 'z', 6.7, 1.76, 0.62, 0.62, s);
        add([3, 0], 'z', 6.7, 1.6, 0.5, 0.5, s);
        add([1, 1], 'z', 7.45, 1.72, 0.32, 0.32, s);
        add([0, 1], 'y', 11.0, 2.7 * s, 0.46, 0.46, 1);
        add([2, 1], 'z', 3.4, 1.84, 0.3, 0.3, s);
      }
    }
    flush(this.geo);
    const fp = this.parts.finL;
    if (fp)
      for (const s of [1, -1]) {
        const p = this.parts[s > 0 ? 'finL' : 'finR'],
          smp = p.soup.sampler(2);
        for (const side of [1, -1]) {
          add([0, 0], 'z', 16.2, 3.55, 0.62, 0.62, side, { src: smp });
          add([1, 0], 'z', 16.25, 3.02, 0.42, 0.42, side, { src: smp });
        }
        flush(p.G, p.pv);
      }
    // --- pantallas y HUD
    const sm = (shared.screens ||= new THREE.MeshBasicMaterial({ map: screenTexture(), toneMapped: true }));
    sm.color.setScalar(1.5);
    for (const s of ac.screens) {
      const g = new THREE.PlaneGeometry(s.w, s.h),
        u = g.attributes.uv;
      for (let i = 0; i < 4; i++)
        s.k === 4
          ? u.setXY(i, u.getX(i), 1 - (1024 + 656 * (1 - u.getY(i))) / 2192)
          : s.k === 7
            ? u.setXY(i, u.getX(i) / 3, 1 - (1680 + 512 * (1 - u.getY(i))) / 2192)
            : u.setXY(i, (((s.k === 6 ? 4 : s.k) % 3) + u.getX(i)) / 3, 1 - (((((s.k === 6 ? 4 : s.k) / 3) | 0) + 1 - u.getY(i)) * 512) / 2192);
      const m = new THREE.Mesh(g, sm);
      m.position.set(...s.pos);
      m.rotation.set(0, Math.PI / 2, 0);
      m.rotateX(-0.16);
      m.translateZ(0.0098);
      this.geo.add(m);
    }
    {
      const m = new THREE.Mesh(
        panelGeometry(ac.panels),
        (shared['panel' + ac.id] ||= new THREE.MeshStandardMaterial({
          map: panelTexture(ac.id),
          color: { f22: 0xc6c9cc, f35: 0xa6a9ad, su57: 0xa9bfcc }[ac.id],
          roughness: 0.62,
          metalness: 0.1,
        })),
      );
      m.receiveShadow = true;
      this.geo.add(m);
      this.geo.add(new THREE.Mesh(bezels(ac.screens).build({ mat: matOf }), this.det));
    }
    if (ac.id === 'f35') {
      // sin HUD: la simbología va en la visera del casco (solo desde el puesto del piloto)
      const m = (this.hmd = new THREE.Mesh(
        new THREE.PlaneGeometry(0.36, 0.36),
        new THREE.MeshBasicMaterial({
          map: hudTexture('us'),
          transparent: true,
          depthTest: false,
          depthWrite: false,
          opacity: 0.72,
          color: new THREE.Color(0.16, 1.0, 0.36),
        }),
      ));
      m.position.set(ac.eye[0] - 1.1, ac.eye[1] + 0.012, 0);
      m.rotation.y = Math.PI / 2;
      m.renderOrder = 30;
      m.visible = false;
      this.geo.add(m);
    }
    if (ac.hud) {
      const h = ac.hud,
        G = new THREE.Group();
      G.position.set(...h.pos);
      G.rotation.order = 'YXZ';
      G.rotation.set(-h.tilt, Math.PI / 2, 0);
      const gl = new THREE.Mesh(
        hudGlass(h),
        new THREE.MeshPhysicalMaterial({
          color: 0x1c3a30,
          transparent: true,
          opacity: 0.09,
          roughness: 0.05,
          metalness: 0.2,
          side: 2,
          depthWrite: false,
          envMapIntensity: 1.2,
          forceSinglePass: true,
        }),
      );
      const sy = new THREE.Mesh(
        new THREE.PlaneGeometry(h.w * 0.92, h.h * (h.kind === 'ru' ? 0.78 : 0.92)),
        new THREE.ShaderMaterial({
          uniforms: { t: { value: hudTexture(h.kind) }, c: { value: V3() } },
          transparent: true,
          depthWrite: false,
          side: 2,
          forceSinglePass: true,
          blending: THREE.CustomBlending,
          blendSrc: THREE.OneFactor,
          blendDst: THREE.OneMinusSrcAlphaFactor,
          vertexShader:
            'varying vec3 p; uniform mat4 g; void main(){ p=(g*vec4(position,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
          fragmentShader:
            'varying vec3 p; uniform vec3 c; uniform sampler2D t; void main(){ vec3 d=normalize(p-c); if(d.x>-.5) discard; vec2 u=vec2(-d.z,d.y+.010)/.285+.5; if(u.x<0.||u.y<0.||u.x>1.||u.y>1.) discard; vec4 q=texture2D(t,u); float k=smoothstep(.1,.75,q.a); gl_FragColor=vec4(vec3(.03,1.05,.20)*k,k*.94); }',
        }),
      );
      sy.position.z = 0.002;
      {
        const inv = new THREE.Matrix4();
        sy.material.uniforms.g = { value: new THREE.Matrix4() };
        sy.onBeforeRender = (r, sc, cam, g, mt) => {
          if (mt !== sy.material) return;
          inv.copy(this.geo.matrixWorld).invert();
          mt.uniforms.c.value.setFromMatrixPosition(cam.matrixWorld).applyMatrix4(inv);
          mt.uniforms.g.value.multiplyMatrices(inv, sy.matrixWorld);
          mt.uniformsNeedUpdate = true;
        };
      }
      /* simbología colimada: solo se lee desde el puesto del piloto */ gl.renderOrder = 2;
      sy.renderOrder = 3;
      G.add(gl, sy);
      const fr = new Soup();
      {
        const O = hudOutline(h),
          us = h.kind === 'us';
        for (let i = 0; i < O.length - 1; i++)
          rod(fr, [O[i][0], O[i][1], 0], [O[i + 1][0], O[i + 1][1], 0], us ? 0.0016 : 0.0034, us ? 'glassk' : 'dark', 6, us ? 6 : 1.2);
        for (const s of [-1, 1]) {
          const y0 = -h.h * 0.72,
            y1 = h.h * (us ? 0.02 : 0.16);
          fr.geom(
            plate(
              [
                [s * h.w * 0.505 - 0.01, y0],
                [s * h.w * 0.505 + 0.01, y0],
                [s * h.w * 0.505 + 0.0035, y1],
                [s * h.w * 0.505 - 0.0035, y1],
              ],
              0.03,
              0.003,
            ),
            'dark',
            { pos: [0, 0, 0.004], tint: 1.6 },
          );
        }
      }
      fr.geom(rbox(h.w * 0.92, 0.05, 0.2, 0.012, 3), 'dark', { pos: [0, -h.h * 0.5 - 0.034, 0.02], tint: 1.5 });
      fr.geom(rbox(h.w * 0.7, 0.004, 0.12, 0.001), 'black', { pos: [0, -h.h * 0.5 - 0.008, 0.02] });
      for (const q of [-1, 1]) {
        fr.geom(rbox(0.012, 0.05, 0.22, 0.004), 'grey', { pos: [q * h.w * 0.47, -h.h * 0.5 - 0.03, 0.02], tint: 0.5 });
        for (const z of [-0.05, 0.02, 0.09])
          fr.geom(cyl(0.005, 0.005, 0.004, 8), 'steel', { pos: [q * (h.w * 0.47 + 0.007), -h.h * 0.5 - 0.03, z], rot: [0, 0, Math.PI / 2], tint: 0.8 });
      }
      {
        const y = -h.h * 0.5 - 0.034,
          zf = 0.121;
        for (let i = 0; i < 5; i++) {
          fr.geom(rbox(0.02, 0.015, 0.005, 0.002, 2), 'dark', { pos: [(i - 2) * 0.027, y + 0.004, zf], tint: 2.6 });
          fr.geom(rbox(0.012, 0.0018, 0.001, 0.0003), 'mwhite', { pos: [(i - 2) * 0.027, y + 0.004, zf + 0.0031], tint: 0.8 });
          fr.geom(rbox(0.01, 0.0014, 0.001, 0.0003), 'mwhite', { pos: [(i - 2) * 0.027, y - 0.011, zf], tint: 0.6 });
        }
        for (const q of [-1, 1]) {
          const X = q * h.w * 0.345;
          fr.geom(cyl(0.0095, 0.0105, 0.003, 24), 'steel', { pos: [X, y, zf], rot: [Math.PI / 2, 0, 0], tint: 0.4 });
          fr.geom(cyl(0.007, 0.0078, 0.012, 22), 'dark', { pos: [X, y, zf + 0.007], rot: [Math.PI / 2, 0, 0], tint: 1.8 });
          for (let i = 0; i < 14; i++) {
            const t = (i / 14) * 6.283;
            fr.geom(rbox(0.0012, 0.0012, 0.011, 0.0003), 'black', { pos: [X + Math.cos(t) * 0.0076, y + Math.sin(t) * 0.0076, zf + 0.007] });
          }
          fr.geom(rbox(0.0012, 0.006, 0.001, 0.0003), 'mwhite', { pos: [X, y + 0.003, zf + 0.0136] });
          for (const e of [-1, 1])
            fr.geom(cyl(0.0022, 0.0022, 0.002, 8), 'steel', { pos: [q * h.w * 0.43, y + e * 0.016, zf], rot: [Math.PI / 2, 0, 0], tint: 0.8 });
        }
      }
      const fm = new THREE.Mesh(fr.build({ mat: matOf }), this.det);
      G.add(fm);
      this.geo.add(G);
    }
  }
  /** Oclusión por vértice de todas las mallas, seguida. */
  getAO() {
    const L = this.aoList.map(o => o.geometry.attributes.aAO).filter(Boolean),
      A = new Float32Array(L.reduce((s, a) => s + a.count, 0));
    let k = 0;
    for (const a of L) {
      A.set(a.array, k);
      k += a.count;
    }
    return A;
  }
  /** Aplica una oclusión guardada; false si no corresponde a estas mallas. */
  setAO(A) {
    const L = this.aoList.map(o => o.geometry.attributes.aAO).filter(Boolean);
    if (!(A instanceof Float32Array) || A.length !== L.reduce((s, a) => s + a.count, 0)) return false;
    let k = 0;
    for (const a of L) {
      a.array.set(A.subarray(k, k + a.count));
      k += a.count;
    }
    return true;
  }
  /** Con la oclusión ya calculada, compacta todas las geometrías y libera su copia en memoria de JavaScript. */
  seal() {
    this.root.traverse(o => {
      if (!o.geometry || o.geometry.userData.packed) return;
      o.geometry.dispose(); // la versión subida para calcular la oclusión
      pack(o.geometry, { rm: !!o.material.userData.rm, live: !!o.geometry.userData.live });
    });
  }
  /** Cinemática por fotograma. env: {flight, dt} */
  update(dt, env) {
    const c = this.cur,
      k = 1 - Math.exp(-dt * 5),
      P = this.parts,
      id = this.id,
      D = Math.PI / 180;
    for (const a of ['roll', 'pitch', 'yaw']) c[a] += (this.ctl[a] - c[a]) * k;
    c.thr += (this.ctl.thr - c.thr) * (1 - Math.exp(-dt * 2.2));
    c.ab = smooth(0.66, 1, c.thr);
    const { roll: r, pitch: p, yaw: y } = c;
    // convención: alabeo + = a estribor, cabeceo + = morro arriba. Eje de superficie hacia fuera; ángulo + = borde de salida arriba en babor.
    // ángulos con signo físico: e>0 = borde de salida hacia arriba
    const te = (n, e, s) => {
      const q = P[n + (s > 0 ? 'L' : 'R')];
      if (q) q.G.quaternion.setFromAxisAngle(q.ax, e * D * (q.ax.z > 0 ? 1 : -1));
    };
    const S = { f22: [16, 22, 18, 10], f35: [18, 0, 20, 8], su57: [14, 20, 20, 10] }[id];
    for (const s of [1, -1]) {
      // babor (+): alabeo a estribor => baja borde de salida
      te('flap', -r * s * S[0] + p * 9, s);
      te('ail', -r * s * S[1], s);
      te('stab', -r * s * S[3] * 0.8 + p * S[2], s);
      const sl = P['slat' + (s > 0 ? 'L' : 'R')];
      if (sl) sl.G.quaternion.setFromAxisAngle(sl.ax, (Math.max(0, p) * 14 + Math.abs(r) * 4) * D * (sl.ax.z > 0 ? 1 : -1) * 1);
      const q = P['rudder' + (s > 0 ? 'L' : 'R')];
      if (q) q.G.quaternion.setFromAxisAngle(q.ax, (y * 24 - r * 7 + s * p * 5) * D * (s > 0 ? 1 : -1));
      const f = P['fin' + (s > 0 ? 'L' : 'R')];
      if (f) f.G.quaternion.setFromAxisAngle(f.ax, (y * 16 - r * 5) * D * (s > 0 ? 1 : -1));
      const lv = P['lev' + (s > 0 ? 'L' : 'R')];
      if (lv) lv.G.quaternion.setFromAxisAngle(lv.ax, (p * 24 + r * s * 6 * -1) * D * (lv.ax.z > 0 ? 1 : -1));
    }
    // puertas: resorte amortiguado crítico con ligero rebote hidráulico
    for (const g in this.doorT) {
      const w = g === 'gear' ? 5 : 9,
        z = 0.82;
      const a = w * w * (this.doorTo[g] - this.doorT[g]) - 2 * z * w * this.doorV[g];
      this.doorV[g] += a * dt;
      this.doorT[g] += this.doorV[g] * dt;
      if (Math.abs(this.doorT[g] - this.doorTo[g]) < 5e-4 && Math.abs(this.doorV[g]) < 1e-3) {
        this.doorT[g] = this.doorTo[g];
        this.doorV[g] = 0;
      }
    }
    for (const n in P) {
      const q = P[n];
      if (q.kind === 'skinDoor') {
        const t = Math.max(0, this.doorT[q.group] ?? 0);
        q.m.visible = t > 0.003;
        q.G.quaternion.setFromAxisAngle(q.ax, q.sign * t * q.open * D * (q.side < 0 ? 1 : 1));
      }
      if (q.slide) {
        q.m.visible = this.doorT.side > 0;
        q.G.position.set(q.rest.x + q.slide[0] * this.railT, q.rest.y + q.slide[1] * this.railT, q.rest.z + q.slide[2] * this.railT);
      }
    }
    for (const [k, l] of this.wells) for (const m of l) m.visible = this.doorT[k] > 0;
    this.railT += clamp(this.railTo - this.railT, -dt * 2.4, dt * 2.4);
    this.driveActuators();
    this.doorTo.gear = this.gearTo > 0 || this.gearT > 0.02 ? 1 : 0;
    const canMove = this.doorT.gear > 0.75;
    this.gearT += clamp((canMove ? this.gearTo : this.gearT) - this.gearT, -dt * 0.75, dt * 0.75);
    for (const n of ['gearN', 'gearL', 'gearR']) {
      const q = P[n],
        t = 1 - this.gearT,
        e = t * t * (3 - 2 * t);
      q.G.visible = this.gearT > 0.03;
      q.G.quaternion.setFromAxisAngle(q.ax, q.gear * e * D);
      q.G.scale.setScalar(1 - 0.12 * e);
      q.G.position.y = q.rest.y + 0.06 * e;
    }
    this.canT += clamp(this.canTo - this.canT, -dt * 0.5, dt * 0.5);
    {
      const e = this.canT * this.canT * (3 - 2 * this.canT),
        d = this.canD;
      this.can.quaternion.setFromAxisAngle(d.ax, -d.ang * e);
      this.can.position.copy(d.rest);
      this.backGlass.visible = this.canT > 0.01;
      /* abierta se ve también la cara interior */ if (d.slide) this.can.position.addScaledVector(d.slide, e);
    }
    this.gunT += clamp(this.gunTo - this.gunT, -dt * 7, dt * 7);
    this.gunDoor.G.visible = this.well.visible = this.barrels.visible = this.gunT > 0.008;
    this.gunDoor.G.quaternion.setFromAxisAngle(this.gunDoor.ax, this.gunDoor.ang * this.gunT);
    if (this.ac.gun.barrels > 1) this.barrels.rotation.x += this.spin * dt;
    this.spin *= Math.exp(-dt * 2.2);
    this.barrels.position.x = this.ac.gunDoor.x0 + 0.06 + (this.recoil || 0);
    this.recoil = (this.recoil || 0) * Math.exp(-dt * 40);
    // toberas: área variable (abierta en ralentí y poscombustión, cerrada en militar) y vectorización
    const op = c.ab > 0 ? lerp(0.12, 1, c.ab) : lerp(0.55, 0.0, smooth(0, 0.6, c.thr));
    this.noz.forEach((E, i) => {
      E.open = op;
      const s = E.n.side;
      if (E.n.type === '2d') {
        const v = (p * 20 - r * s * 14) * D,
          a = (op - 0.35) * 7 * D,
          sf = s > 0 ? 'L' : 'R';
        const U = P['nzU' + sf],
          L = P['nzD' + sf];
        U.G.quaternion.setFromAxisAngle(U.ax, v + a);
        L.G.quaternion.setFromAxisAngle(L.ax, v - a);
        E.exit.rotation.set(0, 0, v);
        const lx = 1.13;
        E.exit.position.set(E.n.pivot[0] + Math.cos(v) * lx, E.n.pos[1] + Math.sin(v) * lx, E.n.pos[2]);
      } else {
        if (E.n.vec) E.V.rotation.set(0, y * 14 * D, (p * 15 - r * s * 13) * D);
        if (E.lo !== op) {
          E.lo = op;
          const m = new THREE.Matrix4(),
            b = new THREE.Matrix4();
          for (const [I, R, o] of E.sets) {
            for (let j = 0; j < I.count; j++) {
              m.makeRotationX(((j + o) / I.count) * Math.PI * 2);
              b.makeTranslation(0, R, 0);
              m.multiply(b);
              b.makeRotationZ((op - 0.35) * 9 * D);
              m.multiply(b);
              I.setMatrixAt(j, m);
            }
            I.instanceMatrix.needsUpdate = true;
          }
          const p = E.sl.geometry.attributes.position,
            B = E.slP,
            tg = Math.tan((op - 0.35) * 9 * D);
          for (let i = 0; i < p.count; i++) {
            const x = Math.max(0, B[i * 3]),
              y = B[i * 3 + 1],
              z = B[i * 3 + 2],
              f = 1 + (x * tg) / Math.hypot(y, z);
            p.array[i * 3 + 1] = y * f;
            p.array[i * 3 + 2] = z * f;
          }
          p.needsUpdate = true;
        }
      }
    });
    this.hotMat.uniforms.uT.value = c.thr;
    this.hotMat.uniforms.uAB.value = c.ab;
    this.hotMat.uniforms.uTime.value = env.t;
    const any = Math.max(this.doorT.main, this.doorT.main2, this.doorT.side);
    this.U.uLamp.value = 2.4 * clamp(any * 1.5);
    this.U.uNav.value = 1.2;
    this.U.uHole.value = Math.max(any, this.doorT.gear) > 0.004 ? 1 : 0;
    this.U.uGunOn.value = this.gunT > 0.008 ? 1 : 0;
    this.boxes.forEach((b, i) => {
      const u = this.U.uBox.value[i];
      if (this.doorT[b.group] > 0.004) u.x = 9e3;
      else u.copy(b.box);
    });
    for (const w of this.weapons) if (w.state === 'ready') w.m.visible = (this.doorT[w.bay] || 0) > 0.02;
    this.pilot.visible = !!env.flight;
    this.head.visible = this.pilot.visible && !this.pov;
    if (this.hmd) this.hmd.visible = false;
    /* la simbología vive en la visera: con el caza aparcado no hay casco puesto */ for (const o of this.inner) o.visible = !!this.pov;
    // actitud demostrativa
    const f = env.flight ? 1 : 0;
    this.fl = lerp(this.fl ?? f, f, k);
    this.att.rotation.set(-r * 0.62 * this.fl * -1, -y * 0.1 * this.fl, -(p * 0.2 + 0.03) * this.fl);
    this.att.position.y = env.flight ? Math.sin(env.t * 0.7 + this.root.position.z) * 0.07 : 0;
  }
  burnUniforms(cam, t) {
    // posición de la llama en espacio de vista
    const a = this.cur.ab,
      v = V3();
    this.U.uBurn.value.forEach((u, i) => {
      const E = this.noz[i];
      if (!E) {
        u.w = 0;
        return;
      }
      v.set(1.0, 0, 0);
      E.exit.localToWorld(v).applyMatrix4(cam.matrixWorldInverse);
      const f = 0.9 + 0.1 * Math.sin(t * 53 + i * 2) * Math.sin(t * 31);
      u.set(v.x, v.y, v.z, a * 5 * f);
    });
  }
  controlsRest() {
    this.ctl.roll = this.ctl.pitch = this.ctl.yaw = 0;
  }
  resetWeapons() {
    for (const w of this.weapons) {
      w.holder.add(w.m);
      w.m.position.copy(w.home);
      w.m.rotation.set(0, 0, 0);
      w.state = 'ready';
    }
    this.ammo = this.ac.gun.ammo;
  }
}

/** Oclusión ambiental por vértice horneada en GPU: mapas de profundidad ortográficos en N direcciones, acumulación RGBA8. */
export function bakeAO(renderer, jet, dirs = 56, size = 1024) {
  const sc = new THREE.Scene(),
    old = jet.root.parent,
    pos = jet.root.position.clone();
  jet.root.position.set(0, 0, 0);
  sc.add(jet.root);
  jet.root.updateMatrixWorld(true);
  const hid = [];
  for (const n in jet.parts)
    if (jet.parts[n].kind === 'skinDoor') {
      jet.parts[n].G.visible = false;
      hid.push(jet.parts[n].G);
    }
  hid.push(jet.gunDoor.G);
  jet.gunDoor.G.visible = false;
  const wv = jet.weapons.map(w => w.m.visible);
  jet.weapons.forEach(w => {
    w.m.visible = false;
  });
  jet.root.traverse(o => {
    if (o.isMesh && (o.material === jet.glass || o.material.transparent) && o.visible) {
      o.visible = false;
      hid.push(o);
    }
  });
  const R = jet.ac.L * 0.62,
    cam = new THREE.OrthographicCamera(-R, R, R, -R, 1, R * 4),
    rt = new THREE.WebGLRenderTarget(size, size, { depthTexture: new THREE.DepthTexture(size, size, THREE.UnsignedIntType), minFilter: 1003, magFilter: 1003 });
  const list = jet.aoList,
    tot = list.reduce((s, o) => s + o.geometry.attributes.position.count, 0),
    W = 1024,
    H = Math.ceil(tot / W),
    P = new Float32Array(tot * 3),
    N = new Float32Array(tot * 3),
    Id = new Float32Array(tot);
  const v = V3(),
    nm = new THREE.Matrix3();
  let k = 0;
  for (const o of list) {
    const p = o.geometry.attributes.position,
      n = o.geometry.attributes.normal;
    nm.getNormalMatrix(o.matrixWorld);
    const mw = o.matrixWorld;
    for (let i = 0; i < p.count; i++, k++) {
      v.fromBufferAttribute(p, i).applyMatrix4(mw);
      P[k * 3] = v.x;
      P[k * 3 + 1] = v.y;
      P[k * 3 + 2] = v.z;
      v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize();
      N[k * 3] = v.x;
      N[k * 3 + 1] = v.y;
      N[k * 3 + 2] = v.z;
      Id[k] = k;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setAttribute('id', new THREE.BufferAttribute(Id, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: {
      D: { value: rt.depthTexture },
      M: { value: new THREE.Matrix4() },
      L: { value: V3() },
      S: { value: new THREE.Vector2(W, H) },
      K: { value: 3.2 / dirs },
    },
    vertexShader: `uniform highp sampler2D D; uniform mat4 M; uniform vec3 L; uniform vec2 S; attribute float id; varying vec2 c; uniform float K; void main(){ float w=dot(normal,L); vec4 q=M*vec4(position+normal*.035+L*.03,1.); vec3 u=q.xyz*.5+.5; float d=texture2D(D,u.xy).r; float vis=u.z<=d+.0006?1.:0.; w=max(w,0.); c=vec2(vis*w,w)*K; gl_Position=vec4((mod(id,S.x)+.5)/S.x*2.-1.,(floor(id/S.x)+.5)/S.y*2.-1.,0.,1.); gl_PointSize=1.; }`,
    fragmentShader: 'varying vec2 c; void main(){ gl_FragColor=vec4(c,0.,1.); }',
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    depthTest: false,
    depthWrite: false,
  });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  const s2 = new THREE.Scene();
  s2.add(pts);
  const acc = new THREE.WebGLRenderTarget(W, H, { minFilter: 1003, magFilter: 1003, depthBuffer: false });
  const ov = new THREE.MeshBasicMaterial({ side: 2 }),
    ac0 = renderer.autoClear,
    tm = renderer.toneMapping;
  renderer.toneMapping = 0;
  const cc = new THREE.Color();
  renderer.getClearColor(cc);
  const ca = renderer.getClearAlpha();
  renderer.setClearColor(0, 0);
  const sm = new THREE.MeshBasicMaterial({ side: 2, map: jet.tex.map, alphaTest: 0.5 }),
    orig = [];
  sc.traverse(o => {
    if (o.isMesh) {
      orig.push([o, o.material]);
      o.material = o.material === jet.skin ? sm : ov;
    }
  });
  renderer.setRenderTarget(acc);
  renderer.clear();
  const sh = renderer.shadowMap.enabled;
  renderer.shadowMap.enabled = false;
  for (let i = 0; i < dirs; i++) {
    const y = 1 - ((i + 0.5) / dirs) * 2,
      r = Math.sqrt(1 - y * y),
      a = i * 2.39996;
    const L = V3(Math.cos(a) * r, y, Math.sin(a) * r);
    cam.position.copy(L).multiplyScalar(R * 2);
    cam.up.set(Math.abs(y) > 0.95 ? 1 : 0, Math.abs(y) > 0.95 ? 0 : 1, 0);
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld();
    renderer.autoClear = true;
    renderer.setRenderTarget(rt);
    renderer.render(sc, cam);
    m.uniforms.M.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    m.uniforms.L.value.copy(L);
    renderer.autoClear = false;
    renderer.setRenderTarget(acc);
    renderer.render(s2, cam);
  }
  const px = new Uint8Array(W * H * 4);
  renderer.readRenderTargetPixels(acc, 0, 0, W, H, px);
  renderer.setRenderTarget(null);
  renderer.autoClear = ac0;
  renderer.toneMapping = tm;
  renderer.setClearColor(cc, ca);
  renderer.shadowMap.enabled = sh;
  k = 0;
  for (const o of list) {
    const a = o.geometry.attributes.aAO;
    if (!a) {
      k += o.geometry.attributes.position.count;
      continue;
    }
    for (let i = 0; i < a.count; i++, k++) a.array[i] = px[k * 4 + 1] > 8 ? clamp(Math.pow(px[k * 4] / px[k * 4 + 1], 0.9) * 1.06 + 0.02) : 1;
    if ([...Object.values(jet.parts)].some(p => p.kind === 'skinDoor' && p.m === o) || o.parent === jet.gunDoor.G)
      for (let i = 0; i < a.count; i++) a.array[i] = Math.max(a.array[i], 0.8);
    a.needsUpdate = true;
  }
  // conductos: su gradiente de profundidad ya es analítico; piel: filtro laplaciano para quitar vértices aislados
  for (const o of list) {
    const a = o.geometry.attributes.aAO,
      rm = o.geometry.attributes.aRM,
      ix = o.geometry.index;
    if (!a) continue;
    if (rm) for (let i = 0; i < a.count; i++) if (Math.abs(rm.array[i * 3] - 0.46) < 1e-4 && Math.abs(rm.array[i * 3 + 1] - 0.1) < 1e-4) a.array[i] = 0.75;
    if (orig.find(q => q[0] === o)?.[1] === jet.skin && ix) {
      const A = a.array,
        I = ix.array,
        S = new Float32Array(a.count),
        C = new Float32Array(a.count);
      for (let it = 0; it < 3; it++) {
        S.fill(0);
        C.fill(0);
        for (let i = 0; i < I.length; i += 3)
          for (let e = 0; e < 3; e++) {
            const p = I[i + e],
              q = I[i + ((e + 1) % 3)];
            S[p] += A[q];
            C[p]++;
            S[q] += A[p];
            C[q]++;
          }
        for (let i = 0; i < a.count; i++) if (C[i]) A[i] = A[i] * 0.45 + (S[i] / C[i]) * 0.55;
      }
    }
    a.needsUpdate = true;
  }
  orig.forEach(([o, m]) => {
    o.material = m;
  });
  sm.dispose();
  rt.depthTexture.dispose();
  rt.dispose();
  acc.dispose();
  g.dispose();
  m.dispose();
  ov.dispose();
  hid.forEach(o => {
    o.visible = true;
  });
  jet.weapons.forEach((w, i) => {
    w.m.visible = wv[i];
  });
  sc.remove(jet.root);
  jet.root.position.copy(pos);
  old?.add(jet.root);
}
