import { NOISE } from './gl';

/**
 * A film woven from the thread of two printed rules. Every thread leaves a
 * rule, pours along a swirling stream, lands on its row of the loom and lies
 * down as one short stitch in the film's colour at that spot.
 */

/** Points along one thread's way. */
const POINTS = 24;
/** Threads per column of the texture that holds their ways. */
const COLUMN = 4096;

/** Thread `j`: where it starts, where its stitch lies, when it leaves. */
const THREAD = /* glsl */ `
uniform vec4 uLineA; uniform vec4 uLineB; uniform vec4 uFrame; uniform float uCount; uniform float uRowGap; uniform vec2 uView;
void thread(float j, out vec2 from, out vec2 to, out float delay, out float len, out float row){
  float rows=max(1.,floor(uFrame.w/uRowGap));
  float per=ceil(uCount/rows);
  row=floor(j/per); float col=j-row*per;
  float seg=uFrame.z/per;
  to=vec2(uFrame.x+(col+.25+mod(row,2.)*.25)*seg, uFrame.y+(row+.5)*uRowGap);
  len=seg*.94;
  vec4 line=mod(j,2.)<.5?uLineA:uLineB;
  from=mix(line.xy,line.zw,hash12(vec2(j,3.1)));
  delay=(row/rows)*.34+hash12(vec2(j,7.7))*.16;
}`;

/** Lays out every thread's way once, as shares of the view. */
const WAYS = /* glsl */ `
out vec4 o; uniform float uSwirl;
${NOISE}
${THREAD}
vec2 flow(vec2 p){
  float e=6.; vec3 q=vec3(p/uSwirl,1.7);
  float a=vnoise3(q+vec3(0.,e/uSwirl,0.)), b=vnoise3(q-vec3(0.,e/uSwirl,0.));
  float c=vnoise3(q+vec3(e/uSwirl,0.,0.)), d=vnoise3(q-vec3(e/uSwirl,0.,0.));
  return vec2(a-b,-(c-d))/(2.*e/uSwirl);
}
void main(){
  ivec2 at=ivec2(gl_FragCoord.xy);
  float j=float((at.x/${POINTS})*${COLUMN}+at.y); int i=at.x%${POINTS};
  vec2 from, to; float delay, len, row; thread(j,from,to,delay,len,row);
  float stride=length(to-from)/22.;
  float side=mod(j,2.)<.5?-1.:1.;
  vec2 p=from;
  for(int k=0;k<${POINTS};k++){
    if(k>=i) break;
    float u=float(k)/23.;
    vec2 v=flow(p+vec2(hash12(vec2(j,1.))*900.,0.))*1.1+vec2(side*.5*(1.-u),.15)+normalize(to-p+1e-3)*mix(.3,2.8,u*u);
    p+=normalize(v)*stride*1.08;
  }
  float u=float(i)/23.;
  p=mix(p,mix(from,to,u),smoothstep(.45,1.,u));
  o=vec4(p/uView,0.,1.);
}`;

const THREADS_VERTEX = /* glsl */ `
uniform sampler2D uWays; uniform sampler2D uFilm; uniform vec4 uCrop; uniform float uCloth; uniform float uWidth; uniform float uShuttle;
out vec3 vCol; out float vA; out float vSide;
${NOISE}
${THREAD}
vec2 point(int j, int i){ return texelFetch(uWays,ivec2((j/${COLUMN})*${POINTS}+i,j%${COLUMN}),0).xy*uView; }
vec2 way(int j, float s){ float x=clamp(s,0.,1.)*23.; int i=int(x); return mix(point(j,i),point(j,min(i+1,23)),x-float(i)); }
void main(){
  // a ribbon of ten pieces, as one strip: even vertices on one side, odd on the other
  float k=float(gl_VertexID/2)/10.; float side=float(gl_VertexID%2)*2.-1.;
  float j=float(gl_InstanceID);
  vec2 from, to; float delay, len, row; thread(j,from,to,delay,len,row);
  float h=clamp((uCloth*1.3-delay)/.78,0.,1.); h=h*h*(3.-2.*h);
  float s=h-.1*(1.-k);
  vec2 flying=way(gl_InstanceID,s), onward=way(gl_InstanceID,s+.01);
  vec2 lying=to+vec2((k-.5)*len, sin((to.x+k*len)*.9+row)*.35);
  float settle=smoothstep(.82,1.,h);
  vec2 p=mix(flying,lying,settle);
  vec2 dir=normalize(mix(onward-flying,vec2(1.,0.),settle)+1e-4);
  p+=vec2(-dir.y,dir.x)*side*uWidth*.5*mix(.42,1.,settle);
  vec2 at=vec2((to.x-uFrame.x)/uFrame.z,1.-(to.y-uFrame.y)/uFrame.w);
  vec3 film=pow(textureLod(uFilm,uCrop.xy+at*uCrop.zw,0.).rgb,vec3(2.2));
  // dim warm light reads brown: warm stitches go toward a pale warm white
  float warm=clamp((film.r-film.b)*4.,0.,1.);
  film=mix(film,dot(film,vec3(.2126,.7152,.0722))*vec3(1.04,1.,.92),warm*.35);
  vCol=mix(vec3(.86,.74,.52)*.55,film*1.9+.008,settle);
  vCol*=1.+settle*1.3*exp(-pow((to.x-uShuttle)/60.,2.));
  vA=step(.001,h)*smoothstep(0.,.04,h)*mix((smoothstep(0.,.5,k)*.8+.2)*.42,1.,settle);
  vSide=side;
  gl_Position=vec4(p.x/uView.x*2.-1.,1.-p.y/uView.y*2.,0.,1.);
}`;
const THREADS_FRAGMENT = /* glsl */ `
in vec3 vCol; in float vA; in float vSide; out vec4 o;
void main(){
  float a=(1.-smoothstep(.55,1.,abs(vSide)))*vA;
  vec3 c=1.-exp(-vCol*1.6*(.55+.45*cos(vSide*1.45)));
  o=vec4(pow(c,vec3(1./2.2))*a,a);
}`;

/** The loom: warp threads, and a dark backing that comes down with the cloth. */
const LOOM = /* glsl */ `
in vec2 vUv; out vec4 o; uniform vec4 uFrame; uniform vec2 uView; uniform float uCloth;
void main(){
  vec2 p=vec2(vUv.x,1.-vUv.y)*uView;
  vec2 q=(p-uFrame.xy)/uFrame.zw;
  if(q.x<0.||q.y<0.||q.x>1.||q.y>1.){ o=vec4(0.); return; }
  float warp=1.-smoothstep(.2,.9,abs(fract(p.x/7.)-.5)*7.);
  vec3 c=pow((vec3(.34,.3,.56)*warp*.2+vec3(.01,.01,.03))*smoothstep(.55,1.,uCloth),vec3(1./2.2));
  float down=(.86+q.y*.34)/1.3;
  float back=.9*smoothstep(down-.14,down-.02,uCloth);
  o=vec4(pow(vec3(.002,.003,.018),vec3(1./2.2))*back+c*(1.-back*.5),max(back,max(c.r,max(c.g,c.b))));
}`;

export { COLUMN, LOOM, POINTS, THREADS_FRAGMENT, THREADS_VERTEX, WAYS };
