// Texturas del hangar generadas en la GPU al arrancar: hormigón, chapa grecada y cubierta. No se incrusta ni se descarga ninguna imagen.
import * as THREE from 'three';
import { Pass } from './env.js';

const LIB = `varying vec2 vUv; precision highp int;
 float h(ivec2 p,int s){ uvec3 v=uvec3(uint(p.x),uint(p.y),uint(s))*uvec3(1597334677u,3812015801u,2798796415u); uint n=(v.x^v.y^v.z)*1597334677u; n^=n>>15; n*=2246822519u; n^=n>>13; return float(n)*(1./4294967295.); }
 float vn(vec2 u,int f,int s){ vec2 q=u*float(f); ivec2 i=ivec2(floor(q)); vec2 w=fract(q); w=w*w*(3.-2.*w); ivec2 a=i%f,b=(i+1)%f; return mix(mix(h(a,s),h(ivec2(b.x,a.y),s),w.x),mix(h(ivec2(a.x,b.y),s),h(b,s),w.x),w.y); }
 float fb(vec2 u,int f,int s,int o){ float r=0.,a=.5,t=0.; for(int k=0;k<8;k++){ if(k>=o) break; r+=a*vn(u,f,s+k*7); t+=a; a*=.62; f*=2; } return r/t; }
 float an(vec2 u,ivec2 f,int s){ vec2 q=u*vec2(f); ivec2 i=ivec2(floor(q)); vec2 w=fract(q); w=w*w*(3.-2.*w); ivec2 a=i%f,b=(i+1)%f; return mix(mix(h(a,s),h(ivec2(b.x,a.y),s),w.x),mix(h(ivec2(a.x,b.y),s),h(b,s),w.x),w.y); }\n`;
/** r: tono fino · g: rugosidad (correlada a la inversa) · b: manchas, desgaste y poros */
const FLOOR =
  LIB +
  `void main(){ vec2 u=vUv; float mac=fb(u,3,1,4),mid=fb(u,12,31,5),fin=fb(u,96,61,4),gr=h(ivec2(gl_FragCoord.xy),5);
  float r=.5+(fin-.5)*.70+(mid-.5)*.34+(gr-.5)*.16;
  float zone=smoothstep(.50,.66,mac*.62+mid*.38),spk=smoothstep(.50,.64,fb(u,60,83,4)*.7+gr*.3); float b=.475+(mid-.5)*.42+(fin-.5)*.36+(gr-.5)*.15+zone*spk*.52;
  float pit=smoothstep(.80,.90,vn(u,72,97))*smoothstep(.45,.6,mid); b-=.30*pit; r-=.22*pit;
  float sc=0.; for(int i=0;i<30;i++){ vec2 a=vec2(h(ivec2(i,1),9),h(ivec2(i,2),9)); float t=h(ivec2(i,3),9)*6.2832,l=.03+.13*h(ivec2(i,4),9); vec2 d=vec2(cos(t),sin(t)),p=fract(u-a+.5)-.5; p+=vec2(-d.y,d.x)*.010*sin(dot(p,d)*22.+float(i)); float q=clamp(dot(p,d),-l,l),e=length(p-d*q); sc=max(sc,smoothstep(.0013,.0004,e)*(.35+.65*h(ivec2(i,5),9))*(.4+.6*vn(u,90,int(3)))); }
  r+=.30*sc; gl_FragColor=vec4(clamp(r,0.,1.),clamp(.541-(r-.5)*.225+(gr-.5)*.05+.05*sc,0.,1.),clamp(b,0.,1.),1.); }`;
/** r,g: normal tangente · b: tono */
const sheet = (n, a, b, c, d, amp, scr, cloud) =>
  LIB +
  `void main(){ vec2 u=vUv; float f=fract(u.x*${n}.),w=fwidth(u.x*${n}.)*.75+.004; float up=smoothstep(${a}-w,${a}+w,f)*smoothstep(${b}+w,${b}-w,f),dn=smoothstep(${c}-w,${c}+w,f)*smoothstep(${d}+w,${d}-w,f);
  float o=.5+(an(u,ivec2(${n * 6},3),11)-.5)*.035; float r=o-${amp}*up+${amp}*dn; float fl=(an(u,ivec2(180,5),21)-.5)*.045+(fb(u,48,33,3)-.5)*.06; float b=.5+fl+(an(u,ivec2(26,3),41)-.5)*${cloud}-.055*max(up,dn);
  float id=floor(u.x*${n}.); vec2 s=vec2((f-.78)/${n}.,fract(u.y*2.2+h(ivec2(int(id),3),2)*.010)/2.2-.2); s.y=abs(s.y)<.5?s.y:1.; float e=length(s); ${scr ? 'float cap=smoothstep(.0052,.0040,e); r+=cap*s.x*55.; b=mix(b,.80,cap*.8); b-=.10*smoothstep(.0085,.0052,e)*(1.-cap); b-=.08*smoothstep(.0035,.0,abs(s.x))*smoothstep(-.12,0.,s.y)*step(s.y,0.)*.6;' : ''}
  gl_FragColor=vec4(clamp(r,0.,1.),.5+(fb(u,40,51,3)-.5)*.03,clamp(b,0.,1.),1.); }`;
export function makeTextures(r) {
  const an = Math.min(8, r.capabilities.getMaxAnisotropy()),
    one = (fs, n) => {
      const t = new THREE.WebGLRenderTarget(n, n, {
          depthBuffer: false,
          generateMipmaps: true,
          minFilter: THREE.LinearMipmapLinearFilter,
          wrapS: THREE.RepeatWrapping,
          wrapT: THREE.RepeatWrapping,
          anisotropy: an,
        }),
        p = new Pass(fs);
      p.render(r, t);
      p.m.dispose();
      p.q.geometry.dispose();
      r.setRenderTarget(null);
      return t.texture;
    };
  return {
    floor: one(FLOOR, 1024),
    wall: one(sheet(10, '.37', '.47', '.56', '.68', '.42', true, '.05'), 1024),
    roof: one(sheet(28, '.18', '.38', '.58', '.78', '.29', false, '.11'), 1024),
  };
}
