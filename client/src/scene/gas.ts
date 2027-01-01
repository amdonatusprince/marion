import * as THREE from 'three';
import { seeded } from './materials.ts';

/** Cool to hot, like a heat map: a thin trace is yellow-green, the densest gas is red. */
const RAMP = /* glsl */ `
vec3 ramp(float c){
  vec3 a=vec3(.62,.80,.28), b=vec3(.98,.78,.18), d=vec3(.95,.42,.12), e=vec3(.78,.10,.12);
  return c<.33?mix(a,b,c/.33):c<.66?mix(b,d,(c-.33)/.33):mix(d,e,clamp((c-.66)/.34,0.,1.));
}
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*noise(p);p*=2.03;a*=.5;}return v;}`;

/** A gas release: a heat map on the ground and a drifting cloud above it. It is a picture, not a forecast. */
export class Gas {
  group = new THREE.Group();
  private uniforms = { time: { value: 0 }, front: { value: 0 }, reach: { value: 1 }, strength: { value: 0 } };
  private since = -1;

  constructor(source: THREE.Vector3, directionDeg: number, reach: number) {
    const a = THREE.MathUtils.degToRad(directionDeg);
    const dir = new THREE.Vector3(Math.sin(a), 0, -Math.cos(a));
    this.uniforms.reach.value = reach;
    const length = reach * 1.9; const width = reach * 1.5;

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(length, width, 1, 1), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, uniforms: { ...this.uniforms, size: { value: new THREE.Vector2(length, width) } },
      vertexShader: 'varying vec2 p; uniform vec2 size; void main(){p=vec2((uv.x-.1)*size.x,(uv.y-.5)*size.y);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: /* glsl */ `varying vec2 p; uniform float time,front,reach,strength; ${RAMP}
        void main(){
          float s=p.x+6.; float w=5.+max(s,0.)*.30;
          float n=p.y+(fbm(vec2(s*.05-time*.5,p.y*.05))-.5)*w*1.2;
          float c=exp(-n*n/(w*w))*smoothstep(-5.,6.,s)*smoothstep(front+8.,front-10.,s+(fbm(p*.07+time*.2)-.5)*14.);
          c*=mix(1.,.34,clamp(s/(reach*1.35),0.,1.)); c*=.72+.5*fbm(vec2(s*.09-time*1.1,p.y*.11));
          float bands=floor(c*7.)/7.; c=mix(c,bands,.55);
          float alpha=smoothstep(.07,.22,c)*.74*strength;
          if(alpha<.01)discard; gl_FragColor=vec4(ramp(clamp(c*1.15-.06,0.,1.)),alpha);
        }`,
    }));
    ground.rotation.x = -Math.PI / 2;
    const holder = new THREE.Group(); holder.add(ground); ground.position.x = length * 0.4;
    holder.position.set(source.x, 0.07, source.z); holder.rotation.y = Math.atan2(-dir.z, dir.x); holder.renderOrder = 2;

    const n = 1100; const r = seeded(99); const seeds = new Float32Array(n * 4);
    for (let i = 0; i < n * 4; i++) seeds[i] = r();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('seed', new THREE.BufferAttribute(seeds, 4));
    g.boundingSphere = new THREE.Sphere(source.clone(), reach * 2);
    const cloud = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { ...this.uniforms, source: { value: source }, dir: { value: dir }, height: { value: innerHeight * Math.min(devicePixelRatio, 2) } },
      vertexShader: /* glsl */ `attribute vec4 seed; uniform vec3 source,dir; uniform float time,front,reach,height; varying float c,a;
        void main(){
          float f=fract(seed.x+time*.085); float s=f*f*reach*1.15+f*4.; vec3 side=vec3(-dir.z,0.,dir.x);
          float w=.25+s*.19; float ang=seed.y*6.283;
          float fall=source.y*exp(-s*.10)+.8;
          vec3 p=vec3(source.x,0.,source.z)+dir*s+side*cos(ang)*w*sqrt(seed.z)+vec3(0.,fall+abs(sin(ang))*(.3+w*.42)*seed.w,0.);
          p+=side*sin(time*.7+seed.w*9.)*.06*s*.3;
          c=1.-f*.95; a=smoothstep(0.,.03,f)*smoothstep(1.,.5,f)*smoothstep(front+1.,front-9.,s)/(1.+s*.085);
          vec4 v=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; gl_PointSize=(.9+s*.34)*height/max(1.,-v.z);
        }`,
      fragmentShader: /* glsl */ `varying float c,a; uniform float strength; ${RAMP}
        void main(){float d=length(gl_PointCoord-.5)*2.; float q=exp(-d*d*3.2)-.04; if(q<=0.)discard; gl_FragColor=vec4(ramp(c),q*a*.26*strength);}`,
    }));
    cloud.frustumCulled = false; cloud.renderOrder = 3;
    this.group.add(holder, cloud); this.group.visible = false;
  }

  /** `at` is the time in seconds since the gas started, or null when there is none. */
  update(t: number, on: boolean) {
    if (on && this.since < 0) this.since = t;
    if (!on) { this.since = -1; this.group.visible = false; return; }
    const s = t - this.since;
    this.group.visible = true;
    this.uniforms.time.value = t;
    this.uniforms.front.value = 3 + s * 9;
    this.uniforms.strength.value = Math.min(1, s / 0.8);
  }
}
