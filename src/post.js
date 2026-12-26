// Postproceso: HDR multimuestreado → acumulación progresiva en reposo → bloom en cadena mip → ACES filmic → sRGB.
import * as THREE from 'three';
import { Pass } from './pass.js';
const RT = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(2, w), Math.max(2, h), { type: THREE.HalfFloatType, depthBuffer: false, ...o });
export class Post {
  constructor(r) {
    this.r = r;
    this.ac = new Pass(
      'varying vec2 vUv; uniform sampler2D t; uniform float a; void main(){ gl_FragColor=vec4(min(texture2D(t,vUv).rgb,vec3(40.)),a); }',
      { t: { value: null }, a: { value: 1 } },
      { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor },
    );
    this.dn = new Pass(
      `varying vec2 vUv; uniform sampler2D t,fl; uniform vec2 px; uniform float k,uL; vec3 s(float x,float y){ vec3 c=texture2D(t,vUv+px*vec2(x,y)).rgb; if(uL>.5) c+=texture2D(fl,vUv+px*vec2(x,y)).rgb; return min(c,vec3(60.)); } float kw(vec3 c){ return 1./(1.+max(c.r,max(c.g,c.b))*k); } void main(){ vec3 a=s(-1.,-1.),b=s(1.,-1.),c=s(-1.,1.),d=s(1.,1.),e=s(0.,0.); vec3 f=s(-2.,-2.),g=s(0.,-2.),h=s(2.,-2.),i=s(-2.,0.),j=s(2.,0.),l=s(-2.,2.),m=s(0.,2.),n=s(2.,2.); vec3 A=(a+b+c+d)*.25,B=(f+g+i+e)*.25,C=(g+h+e+j)*.25,D=(i+e+l+m)*.25,E=(e+j+m+n)*.25; float wa=.5*kw(A),wb=.125*kw(B),wc=.125*kw(C),wd=.125*kw(D),we=.125*kw(E); vec3 o=(A*wa+B*wb+C*wc+D*wd+E*we)/(wa+wb+wc+wd+we); if(k>0.) o*=smoothstep(1.3,4.5,max(o.r,max(o.g,o.b))); gl_FragColor=vec4(o,1.); }`,
      { t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 0 }, fl: { value: null }, uL: { value: 0 } },
    );
    this.up = new Pass(
      `varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float a; void main(){ vec3 o=texture2D(t,vUv).rgb*4.; o+=(texture2D(t,vUv+vec2(px.x,0.)).rgb+texture2D(t,vUv-vec2(px.x,0.)).rgb+texture2D(t,vUv+vec2(0.,px.y)).rgb+texture2D(t,vUv-vec2(0.,px.y)).rgb)*2.; o+=texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+vec2(px.x,-px.y)).rgb+texture2D(t,vUv+vec2(-px.x,px.y)).rgb; gl_FragColor=vec4(o/16.*a,1.); }`,
      { t: { value: null }, px: { value: new THREE.Vector2() }, a: { value: 1 } },
      { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true },
    );
    this.cp = new Pass(
      `varying vec2 vUv; uniform sampler2D t,b,fl; uniform vec2 res; uniform sampler2D uTi; uniform float uFd,uTa; uniform float ex,bl,tm,vig,flash,sat,con,uL,uCs,uTime; uniform vec4 uHz[5]; uniform vec3 uHa[5]; uniform vec4 uGr[9]; uniform vec2 uGa[9];
      float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      float vn(vec2 x){ vec2 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
      vec3 aces(vec3 c){ c*=ex/.6; c=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*c; vec3 a=c*(c+.0245786)-.000090537,d=c*(.983729*c+.4329510)+.238081; c=a/d; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.); }
      vec3 src(vec2 uv){ vec3 c=texture2D(t,uv).rgb; if(uL>1.5) c+=texture2D(fl,uv).rgb; return c; }
      vec3 grade(vec3 c,vec2 q){ vec2 v=q-.5; c*=1.-vig*smoothstep(.15,.95,dot(v,v)*2.2); c+=flash; c=aces(c); c=mix(c,c*c*(3.-2.*c),con); float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,sat); return mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c)); }
      // aire caliente: desplaza la imagen detrás de cada tobera
      vec2 haze(vec2 uv){ vec2 A=vec2(res.x/res.y,1.),P=uv*A,o=vec2(0.); for(int i=0;i<5;i++){ vec3 w=uHa[i]; if(w.z<=0.) continue; vec2 a=uHz[i].xy,e=uHz[i].zw-a; float t=clamp(dot(P-a,e)/max(dot(e,e),1e-6),0.,1.),r=mix(w.x,w.y,t),d=length(P-a-e*t); float k=smoothstep(r*1.5,r*.2,d)*smoothstep(0.,.10,t)*(1.-t*t); if(k<=0.) continue; vec2 q=(P-a)/max(w.x,.01)*3.2-normalize(e+1e-5)*uTime*13.; o+=(vec2(vn(q),vn(q+17.3))+.5*vec2(vn(q*2.3+uTime),vn(q*2.3+41.))-.75)*k*w.z; } return uv+o/A; }
      float sd(vec2 p,vec2 h,float r){ vec2 q=abs(p)-h+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
      void main(){ vec2 uv=vUv; if(uL>.5) uv=haze(uv); vec2 px=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y)*uCs; vec3 o; bool gl=false; float shd=0.;
        for(int i=0;i<9;i++){ float al=uGa[i].y; if(al<=.004) continue; vec4 R=uGr[i]; vec2 p=px-R.xy; if(abs(p.x)>R.z+26.||abs(p.y)>R.w+30.) continue; float r=uGa[i].x,d=sd(p,R.zw,r); if(d>0.){ shd=max(shd,al*.30*exp(-max(0.,sd(p-vec2(0.,5.),R.zw,r))/9.)); if(d>.8) continue; }
          // lente de cristal: el bisel comprime y separa el color de lo que hay detrás; el centro apenas difumina
          vec2 e=vec2(.5,0.); vec2 n=normalize(vec2(sd(p+e.xy,R.zw,r)-sd(p-e.xy,R.zw,r),sd(p+e.yx,R.zw,r)-sd(p-e.yx,R.zw,r))+1e-5); float in_=max(0.,-d),bz=min(20.,min(R.z,R.w)*.80),h=1.-clamp(in_/bz,0.,1.),lens=h*h*h*30.; vec2 s=vec2(1.,-1.)/(res*uCs); vec3 c=vec3(0.); float bw=0.,rad=mix(9.5,1.8,h); vec2 nn=n*s;
          for(int k=0;k<18;k++){ float a=float(k)*2.39996,q=sqrt((float(k)+.5)/18.)*rad; vec2 u=vec2(cos(a),sin(a))*q*s; vec3 z=vec3(src(uv+u-nn*lens*.90).r,src(uv+u-nn*lens).g,src(uv+u-nn*lens*1.10).b); float w=1./(1.+max(z.r,max(z.g,z.b))); c+=z*w; bw+=w; }
          c=grade(c/bw+texture2D(b,uv).rgb*bl,vUv); float lu=dot(c,vec3(.3,.6,.1)); c=mix(vec3(lu),c,1.25); c=mix(c,vec3(.085,.09,.10),.50+.24*smoothstep(.30,.85,lu)); c+=.035;
          float g=dot(n,normalize(vec2(-.55,-.83))); float rim=smoothstep(1.5,.2,abs(in_-.7)); c+=rim*(.10+.62*pow(abs(g),3.)*(g>0.?1.:.62)); c+=pow(h,5.)*(.05+.13*max(g,0.)); c+=.030*smoothstep(R.w,-R.w,p.y);
          float cov=al*smoothstep(.6,-.4,d); vec3 bk=grade(src(uv)+texture2D(b,uv).rgb*bl,vUv)*(1.-shd); o=mix(bk,c,cov); gl=true; break; }
        if(!gl) o=grade(src(uv)+texture2D(b,uv).rgb*bl,vUv)*(1.-shd); { if(uTa>.002){ vec4 k=texture2D(uTi,vUv); o=mix(o*(1.-.42*uTa),k.rgb,k.a*uTa); } o*=1.-uFd; } o+=(h21(gl_FragCoord.xy*.7317+fract(tm)*61.)-.5)*.013; gl_FragColor=vec4(o,1.); }`,
      {
        t: { value: null },
        b: { value: null },
        fl: { value: null },
        uL: { value: 0 },
        uCs: { value: 1 },
        uTime: { value: 0 },
        uHz: { value: Array.from({ length: 5 }, () => new THREE.Vector4()) },
        uHa: { value: Array.from({ length: 5 }, () => new THREE.Vector3()) },
        uGr: { value: Array.from({ length: 9 }, () => new THREE.Vector4()) },
        uGa: { value: Array.from({ length: 9 }, () => new THREE.Vector2()) },
        res: { value: new THREE.Vector2() },
        uTi: { value: null },
        uFd: { value: 0 },
        uTa: { value: 0 },
        ex: { value: 1 },
        bl: { value: 0.5 },
        tm: { value: 0 },
        vig: { value: 0.35 },
        flash: { value: 0 },
        sat: { value: 1.08 },
        con: { value: 0.3 },
      },
    );
    this.dm = new THREE.MeshBasicMaterial({ color: 0, side: THREE.DoubleSide });
  }
  resize(w, h, samples, levels, cw = w, ch = h) {
    this.dispose();
    // la profundidad multimuestreada no se lee después: no se resuelve
    this.main = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples, resolveDepthBuffer: false });
    this.acc = RT(w, h);
    this.mips = [];
    let a = w,
      b = h;
    for (let i = 0; i < levels; i++) {
      a = a >> 1;
      b = b >> 1;
      this.mips.push(RT(a, b));
    }
    this.w = w;
    this.h = h;
    this.cw = cw; // tamaño del lienzo: el revelado siempre se hace a resolución nativa
    this.ch = ch;
    this.fl?.dispose();
    this.fl = null;
    this.fd = false;
  }
  dispose() {
    this.main?.dispose();
    this.acc?.dispose();
    this.mips?.forEach(m => m.dispose());
  }
  /** Capa viva a media resolución: solo los penachos, recortados por la profundidad de la escena quieta. */
  live(scene, cam, layer) {
    const r = this.r;
    if (!this.fl) {
      this.fl = RT(this.w >> 1, this.h >> 1, { depthBuffer: true });
      this.fd = false;
    }
    const ac = r.autoClear,
      c0 = r.getClearColor(new THREE.Color()),
      a0 = r.getClearAlpha(),
      m0 = cam.layers.mask;
    r.autoClear = false;
    r.setClearColor(0, 0);
    r.setRenderTarget(this.fl);
    if (!this.fd) {
      r.clear();
      cam.layers.set(0);
      scene.overrideMaterial = this.dm;
      r.render(scene, cam);
      scene.overrideMaterial = null;
      this.fd = true;
    }
    r.clear(true, false, false);
    cam.layers.set(layer);
    r.render(scene, cam);
    cam.layers.mask = m0;
    r.autoClear = ac;
    r.setClearColor(c0, a0);
    r.setRenderTarget(null);
  }
  /** Cartela: título y subtítulo centrados, a la resolución del lienzo. */
  title(a, b, w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d'),
      s = Math.min(w / 2.1, h);
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const F = '-apple-system, "SF Pro Display", "Helvetica Neue", Inter, Arial, sans-serif';
    g.font = `600 ${s * 0.115}px ${F}`;
    if ('letterSpacing' in g) g.letterSpacing = `${-s * 0.002}px`;
    g.fillText(a, w / 2, h * 0.76);
    g.globalAlpha = 0.78;
    g.font = `500 ${s * 0.034}px ${F}`;
    if ('letterSpacing' in g) g.letterSpacing = `${s * 0.002}px`;
    g.fillText(b, w / 2, h * 0.76 + s * 0.105);
    this.cp.u.uTi.value?.dispose();
    this.cp.u.uTi.value = new THREE.CanvasTexture(c);
  }
  /** Suma el búfer actual a la media de n muestras. Con n = 0 se muestra directamente. */
  accumulate(n) {
    const r = this.r;
    this.src = this.main;
    if (n < 1) return;
    const ac = r.autoClear;
    r.autoClear = false;
    this.ac.u.t.value = this.main.texture;
    this.ac.u.a.value = 1 / n;
    this.ac.render(r, this.acc);
    r.autoClear = ac;
    this.src = this.acc;
  }
  /** Resplandor y revelado final. n = muestras acumuladas. */
  finish(time, n = 0, live = 0) {
    this.n = n;
    this.glow(live);
    this.compose(time, live);
  }
  glow(live) {
    const r = this.r,
      M = this.mips,
      d = this.dn.u,
      u = this.up.u;
    let src = this.src;
    d.fl.value = live > 1 ? this.fl.texture : null;
    M.forEach((m, i) => {
      d.uL.value = live > 1 && !i ? 1 : 0;
      d.t.value = src.texture;
      d.px.value.set(1 / src.width, 1 / src.height);
      d.k.value = i ? 0 : 0.6;
      this.dn.render(r, m);
      src = m;
    });
    const ac = r.autoClear;
    r.autoClear = false;
    for (let i = M.length - 1; i > 0; i--) {
      u.t.value = M[i].texture;
      u.px.value.set(1 / M[i].width, 1 / M[i].height);
      u.a.value = 0.82;
      this.up.render(r, M[i - 1]);
    }
    r.autoClear = ac;
  }
  compose(time, live) {
    const c = this.cp.u;
    c.t.value = this.src.texture;
    c.b.value = this.mips[0].texture;
    c.fl.value = live > 1 ? this.fl.texture : null;
    c.uL.value = live;
    c.uTime.value = time % 300;
    c.res.value.set(this.cw, this.ch);
    c.tm.value = this.n > 1 ? 1 : time % 1000;
    this.cp.render(this.r, null);
  }
}
