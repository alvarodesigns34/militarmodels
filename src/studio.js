// Plató infinito: ciclorama sin costuras, cajas de luz y suelo satinado. Comparte con el hangar el reflejo planar y la sombra de contacto.
import * as THREE from 'three';
import { FLOOR_VS, FIRE, PLANAR, CONTACT, floorUniforms } from './pass.js';

/** uDk: 0 = plató claro, 1 = plató oscuro con tiras de luz. */
const BG = `uniform float uDk; vec3 bg(vec3 d){ float y=d.y; float side=.86+.14*d.z; vec3 hz=mix(vec3(.215,.223,.236),vec3(.019,.0205,.0245),uDk)*side; vec3 up=mix(vec3(.020,.022,.026),vec3(.0025,.0027,.0032),uDk); y=max(y,0.); return mix(up,hz,exp(-3.4*y*y/(y+.16))); }\n`,
  GLOW = `float glow(vec3 d){ vec3 f=-vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]); return .90+.42*exp(-(1.-dot(normalize(d),f))*42.); }\n`;

/** Panel de luz de bordes suaves para el mapa de entorno. */
const softbox = (es, w, d, x, y, z, k, tint = [1, 1, 1], e = [0.42, 0.46]) => {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.ShaderMaterial({
      side: 2,
      transparent: true,
      depthWrite: false,
      uniforms: { c: { value: new THREE.Vector3(...tint).multiplyScalar(k) }, e: { value: new THREE.Vector2(...e) } },
      vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader:
        'varying vec2 u; uniform vec3 c; uniform vec2 e; void main(){ vec2 a=min(u,1.-u); gl_FragColor=vec4(c,smoothstep(0.,e.x,a.x)*smoothstep(0.,e.y,a.y)); }',
    }),
  );
  m.position.set(x, y, z);
  m.lookAt(0, 0, 0);
  es.add(m);
};

export function makeStudio(h, r, T) {
  const s = Object.create(h),
    none = () => ({ visible: false }),
    G = (s.group = new THREE.Group()),
    uDk = { value: 0 };
  s.box = none();
  s.steel = none();
  s.lamps = none();
  s.dims = none();
  s.gse = none();
  s.near = null;
  s.uDk = uDk;
  s.fu = { ...floorUniforms(h), uFl: { value: T.floor }, uDk };
  const dome = (s.skl = new THREE.Mesh(
    new THREE.SphereGeometry(400, 48, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { uDk },
      vertexShader:
        'varying vec3 d; void main(){ vec4 w=modelMatrix*vec4(position,1.); d=w.xyz-cameraPosition; gl_Position=(projectionMatrix*viewMatrix*w).xyww; }',
      fragmentShader: `varying vec3 d; ${BG}${GLOW} void main(){ gl_FragColor=vec4(bg(normalize(d))*glow(d),1.); }`,
    }),
  ));
  dome.renderOrder = 9;
  dome.frustumCulled = false;
  G.add(dome);
  const fm = new THREE.ShaderMaterial({
    uniforms: s.fu,
    vertexShader: FLOOR_VS,
    fragmentShader: `varying vec3 p; varying vec4 q; uniform sampler2D uFl; uniform float uK; ${FIRE}${PLANAR}${CONTACT}${BG}${GLOW}
    void main(){ vec2 x=p.xz; vec3 V=normalize(cameraPosition-p); float R=length(x*vec2(.80,1.)); vec3 t0=texture2D(uFl,x/2.3).rgb,t1=texture2D(uFl,mat2(.8,.6,-.6,.8)*x/7.9+.31).rgb;
      vec2 cs=contact(x); float sh=(1.-.90*smoothstep(.0,.62,cs.x))*(1.-.92*smoothstep(.02,.5,cs.y));
      vec3 hz=bg(vec3(-V.x,0.,-V.z)); float pool=exp(-R*R/520.); vec3 col=vec3(.150,.153,.159)*(.95+.05*t1.b+.03*(t0.b-.5)); vec3 o=col*(mix(.55+1.55*pool,.05+.30*pool,uDk)*(sh*.95+.05)+fire(x));
      float rg=mix(.30,.13,uDk)+.10*(t1.b-.5)+.05*(t0.g-.5); float F=.040+.96*pow(1.-max(V.y,0.),5.)*mix(.62,.80,uDk); vec3 rf=uK>.5?planar(q.xy/q.w,rg,1.2+rg*4.6,.2):hz*.8;
      o=o*(1.-F)+rf*F*mix(1.1,1.5,uDk); o=mix(o,hz*glow(-V),smoothstep(12.,46.,R)); gl_FragColor=vec4(o,1.); }`,
  });
  s.floor = new THREE.Mesh(new THREE.CircleGeometry(120, 72), fm);
  s.floor.rotation.x = -Math.PI / 2;
  s.floor.renderOrder = 8;
  G.add(s.floor);
  s.setDims = jets => {
    let a = 1e9,
      b = -1e9,
      c = 0;
    for (const { ac, root } of jets) {
      a = Math.min(a, root.position.x - ac.cg[0]);
      b = Math.max(b, root.position.x - ac.cg[0] + ac.L);
      c = Math.max(c, Math.abs(root.position.z) + ac.span / 2);
    }
    s.fu.uBx.value.set((a + b) / 2, jets.length > 1 ? 0 : jets[0].root.position.z, Math.max((b - a) / 2, c) + 1.6);
  };
  s.resize = (w, hh, on) => {
    s.on = on;
    s.fu.uK.value = on ? 1 : 0;
  };
  /** Claro: dos tiras cenitales, panel clave, relleno opuesto y contras. Oscuro: tres tiras finas que dibujan aristas. */
  s.capture = dark => {
    const es = new THREE.Scene();
    es.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(90, 32, 24),
        new THREE.ShaderMaterial({
          side: THREE.BackSide,
          uniforms: { uDk: { value: dark ? 1 : 0 } },
          vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
          fragmentShader: `varying vec3 d; ${BG} void main(){ vec3 n=normalize(d); gl_FragColor=vec4(n.y>0.?bg(n)*.62:mix(mix(vec3(.50,.505,.515),vec3(.012,.013,.015),uDk),bg(vec3(n.x,0.,n.z))*.6,exp(n.y*3.)),1.); }`,
        }),
      ),
    );
    if (dark) {
      softbox(es, 58, 3.6, 0, 17, 9, 9.5, [1, 0.985, 0.96], [0.12, 0.4]);
      softbox(es, 58, 2.6, 0, 9, -24, 7.5, [0.86, 0.93, 1], [0.12, 0.4]);
      softbox(es, 3, 20, 30, 9, 3, 6, [0.95, 0.97, 1], [0.4, 0.25]);
      softbox(es, 2.4, 16, -30, 7, -8, 4, [1, 0.97, 0.92], [0.4, 0.25]);
    } else {
      softbox(es, 46, 17, 0, 15, 2, 3.1, [1, 0.985, 0.96]);
      softbox(es, 44, 17, -3, 5.5, 25, 3.1, [1, 0.975, 0.94]);
      softbox(es, 44, 15, 3, 4.5, -26, 2.3, [0.93, 0.965, 1]);
      softbox(es, 16, 14, -31, 6, 5, 1.8);
      softbox(es, 18, 12, 31, 8, -4, 2.2, [0.94, 0.97, 1]);
    }
    const g = new THREE.PMREMGenerator(r),
      t = g.fromScene(es, 0.008, 0.1, 200).texture;
    g.dispose();
    return t;
  };
  s.envs = {};
  s.setNight = n => {
    uDk.value = n ? 1 : 0;
    s.env = s.envs[+n] ||= s.capture(n);
  };
  return s;
}
