import { NOISE } from './gl';

/**
 * Ink on paper. The state buffer holds, per cell: water (r), wet pigment (g),
 * dried pigment (a). Lengths in the simulation are scaled by `uK`, so the
 * paper's fibres stay the same size on screen at any resolution.
 */

/** The front the title is written along: a line with a little wobble. */
const WOBBLE = /* glsl */ `
float alongX(vec2 px, float k){ return px.x+(sin(px.y*.21/k)*3.+sin(px.y*.05/k+1.)*5.)*k; }
`;

/** 1 on the title and as far around it as its ink can creep (a blurred copy of it), whatever the resolution. */
const NEAR_TITLE = /* glsl */ `
float nearTitle(){ return smoothstep(.003,.03,textureLod(uSrc,vUv,5.2).r); }
`;

/** The paper's fibres: r = how easily water passes, g = fibre angle, b = height. */
const FIBRES = /* glsl */ `
in vec2 vUv; out vec4 o; uniform vec2 uSim; uniform float uK;
${NOISE}
void main(){
  vec2 p=vUv*uSim/uK;
  float perm=0., h=0., ang=0., wsum=0.;
  for(int layer=0;layer<3;layer++){
    float sc=layer==0?9.:(layer==1?5.:3.2);
    vec2 id=floor(p/sc);
    for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){
      vec2 c=id+vec2(i,j); vec2 r=hash22(c+float(layer)*17.);
      vec2 at=(c+r)*sc;
      float a=mix(hash12(c*1.7+float(layer))*3.14159,.35,.55);
      vec2 d=vec2(cos(a),sin(a));
      vec2 q=p-at; float along=dot(q,d); float across=dot(q,vec2(-d.y,d.x));
      float len=sc*(1.4+hash12(c+3.3)*1.6);
      float f=exp(-across*across*.9)*(1.-smoothstep(len*.3,len,abs(along)));
      perm+=f; h+=f*(.6+.4*hash12(c)); ang+=f*a; wsum+=f;
    }
  }
  perm=clamp(perm,0.,1.6);
  float base=.35+.25*fbm2(p*.05);
  o=vec4(base+perm*.65, wsum>1e-3?ang/wsum:.35, h*.5+.35*fbm2(p*.4), 1.);
}`;

/** One step of soaking: water creeps along the fibres, carries pigment, and dries from the rim. */
const SOAK = /* glsl */ `
in vec2 vUv; out vec4 o;
uniform sampler2D uState; uniform sampler2D uFibre; uniform sampler2D uSrc;
uniform vec2 uSim; uniform float uK; uniform float uFront; uniform float uFrontOn; uniform float uInkRate; uniform float uErase;
uniform vec3 uPen; uniform vec2 uPenPrev; uniform float uPenR;
${WOBBLE}
${NEAR_TITLE}
vec4 S(vec2 at){ return texture(uState, vUv+at/uSim); }
float seg(vec2 px, vec2 a, vec2 b){ vec2 ab=b-a; float t=clamp(dot(px-a,ab)/max(dot(ab,ab),1e-4),0.,1.); return length(px-(a+ab*t)); }
void main(){
  vec4 c=S(vec2(0.)); vec4 fb=texture(uFibre,vUv);
  float W=c.r, I=c.g, D=c.a, dW=0., dI=0.;
  vec2 fd=vec2(cos(fb.g),sin(fb.g));
  for(int k=0;k<8;k++){
    float a=float(k)*.7853982;
    vec2 v=vec2(cos(a),sin(a)); vec2 step8=floor((k%2==1?v*1.4142:v)+.5);
    vec4 n=S(step8); vec4 fn=texture(uFibre,vUv+step8/uSim);
    float aniso=.35+.65*pow(abs(dot(normalize(step8),fd)),2.);
    float perm=min(fb.r,fn.r)*aniso*(k%2==1?.7:1.);
    float q=.03*perm*(n.r-W);
    dW+=q; dI+=q>0.?q*n.g/max(n.r,1e-3):q*I/max(W,1e-3);
  }
  W+=dW; I+=dI;
  // thin water goes first, so pigment is left at the rim
  float before=W; W=max(0.,W-(.004+.02*(1.-smoothstep(0.,.3,W))));
  D+=(before-W)*I*2.;
  vec2 px=vUv*uSim; float x=alongX(px,uK);
  float band=smoothstep(uFront-26.*uK,uFront-4.*uK,x)*(1.-smoothstep(uFront-2.*uK,uFront+2.*uK,x));
  float inject=texture(uSrc,vUv).r*band*uFrontOn*uInkRate;
  W+=inject*.07; I+=inject*.075;
  // the dry title is handed back to the page's own print
  float keep=1.-uErase*nearTitle();
  W*=keep; I*=keep; D*=keep;
  if(uPen.z>.5){ float m=1.-smoothstep(uPenR*.3,uPenR,seg(px,uPenPrev,uPen.xy)); W+=m*.12; I+=m*.12; }
  o=vec4(min(W,1.),I,0.,D);
}`;

/** The sheet as it looks: relief under a low light, ink thin and dense, the wet sheen. */
const SHOW = /* glsl */ `
in vec2 vUv; out vec4 o;
uniform sampler2D uState; uniform sampler2D uFibre; uniform sampler2D uSrc;
uniform vec2 uSim; uniform vec2 uRes; uniform float uPx; uniform float uK; uniform vec3 uLight;
uniform float uPrint; uniform float uSettle; uniform float uFront; uniform float uAhead;
uniform vec3 uPaperL; uniform vec3 uPaperM; uniform vec3 uPaperS;
${NOISE}
${WOBBLE}
${NEAR_TITLE}
void main(){
  vec2 px=vUv*uRes, dp=px/uPx;
  vec4 st=texture(uState,vUv), fb=texture(uFibre,vUv), src=texture(uSrc,vUv);
  vec2 dx=vec2(1./uSim.x,0.), dy=vec2(0.,1./uSim.y);
  float hX=texture(uFibre,vUv+dx).b-texture(uFibre,vUv-dx).b;
  float hY=texture(uFibre,vUv+dy).b-texture(uFibre,vUv-dy).b;
  float wX=texture(uState,vUv+dx).r-texture(uState,vUv-dx).r;
  float wY=texture(uState,vUv+dy).r-texture(uState,vUv-dy).r;
  vec3 n=normalize(vec3(-hX*.17-wX*1.6,-hY*.17-wY*1.6,1.));
  vec3 L=normalize(uLight);
  float diff=.82+.18*dot(n,L)/max(L.z,.3);
  vec3 paper=vUv.x<.45?mix(uPaperL,uPaperM,vUv.x/.45):mix(uPaperM,uPaperS,(vUv.x-.45)/.55);
  paper*=.975+.035*vnoise2(dp*.9)+.012*fb.r;
  float hide=1.-uSettle*nearTitle();
  float gran=1.+.22*(.5-fb.b);
  float a=1.-exp(-(st.g*.85+st.a*.55)*gran*hide*4.6);
  float wet=smoothstep(0.,.3,st.r)*hide;
  vec3 col=paper*diff*(1.-.06*wet);
  vec3 ink=mix(vec3(.045,.045,.09),vec3(.0035,.003,.0035),smoothstep(.15,.85,a));
  col=mix(col,ink*diff,a);
  // the crisp print: the page's own ink, lifted to match how the browser draws text.
  // Ahead of the writing front it is what was printed before the ink arrived.
  float ahead=uAhead*smoothstep(uFront-2.*uK,uFront+2.*uK,alongX(vUv*uSim,uK));
  col=mix(col,pow(vec3(11.,10.,8.)/255.,vec3(2.2)),smoothstep(.1,.75,src.b)*max(uPrint,ahead));
  vec3 H=normalize(L+vec3(0.,0.,1.));
  col+=vec3(.9,.9,1.)*pow(max(dot(n,H),0.),60.)*smoothstep(.02,.25,st.r)*hide*.55;
  o=vec4(pow(col,vec3(1./2.2))+(hash12(px)-.5)/255.,1.);
}`;

/** Carries what is drawn over to a sheet of another size. */
const COPY = /* glsl */ `
in vec2 vUv; out vec4 o; uniform sampler2D uState;
void main(){ o=texture(uState,vUv); }`;

export { COPY, FIBRES, SHOW, SOAK };
