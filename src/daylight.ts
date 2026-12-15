import * as T from 'three'

export const horizon=0xe2e4df
export const lightDirection=new T.Vector3(.69,.68,.39).normalize()

export function skyDome(){
 const material=new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,uniforms:{cover:{value:0},sun:{value:lightDirection}},
  vertexShader:'varying vec3 direction; void main(){direction=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`
   varying vec3 direction;
   uniform vec3 sun;
   uniform float cover;
   float hash(vec2 p){
    vec3 a=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
    a+=dot(a,a.yzx+33.33);
    return fract((a.x+a.y)*a.z);
   }
   float noise(vec2 p){
    vec2 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
   }
   float cloud(vec2 p){
    float f=0.,w=.51;
    for(int i=0;i<6;i++){
     f+=w*noise(p);
     p=mat2(1.74,1.026,-1.026,1.74)*p+3.3;
     w*=.51;
    }
    return f;
   }
   void main(){
    vec3 v=normalize(direction);
    float h=max(v.y,0.),s=max(dot(v,sun),0.);
    vec3 sky=mix(vec3(.79,1.04,1.37),vec3(.056,.214,.505),1.-exp(-4.38*h));
    vec2 p=vec2(v.x*1.95,v.z*2.83)/(h+.054);
    float density=cloud(p+vec2(.52-cover*.45,.33))+.19*cover;
    float shade=smoothstep(.43,.73,density);
    vec3 cloudColor=mix(vec3(1.89,1.87,1.81),vec3(.63,.66,.73),shade);
    float amount=smoothstep(.468,.657,density)*smoothstep(.012,.145,h);
    vec3 c=mix(sky,cloudColor,amount*.84);
    c+=(1.-.96*cover)*vec3(1.,.88,.66)*(.46*pow(s,8.)+.69*pow(s,150.)+9.*pow(s,14800.));
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor.rgb=mix(linearToOutputTexel(vec4(.761,.776,.738,1.)).rgb,gl_FragColor.rgb,smoothstep(0.,.114,h));
   }`
 })
 return new T.Mesh(new T.SphereGeometry(11500,40,22),material)
}
