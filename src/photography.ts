import * as T from 'three'

// Sample opposing depth pairs: flat walls and sloping ground should not self-occlude.
export function photography(renderer:T.WebGLRenderer,scene:T.Scene,camera:T.PerspectiveCamera){
 const size=new T.Vector2()
 const target=new T.WebGLRenderTarget(1,1,{
  type:renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType,
  samples:Math.min(renderer.capabilities.maxSamples,4),
  depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)
 })
 const post=new T.Scene(), ortho=new T.OrthographicCamera(-1,1,1,-1,0,1)
 const uniforms={focus:{value:0},cover:{value:0},unproject:{value:new T.Matrix4()},frame:{value:target.texture},depthMap:{value:target.depthTexture},pixels:{value:size},clip:{value:new T.Vector2()}}
 const pass=new T.ShaderMaterial({
  depthTest:false,depthWrite:false,uniforms,
  vertexShader:'varying vec2 coord;void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`
  uniform sampler2D frame,depthMap;
  uniform vec2 pixels,clip;
  uniform float cover,focus;
  uniform mat4 unproject;
  float cloudNoise(vec2 p){
   vec2 f=fract(p);
   f=f*f*(3.-2.*f);
   vec2 cell=floor(p);
   vec4 seed=dot(cell,vec2(1.,57.))+vec4(0.,1.,57.,58.);
   vec4 n=fract(sin(seed)*43758.5453);
   return mix(mix(n.x,n.y,f.x),mix(n.z,n.w,f.x),f.y);
  }
  varying vec2 coord;
  float depthAt(vec2 p){
   float z=texture2D(depthMap,p).r;
   return clip.x/(1.-z*(1.-clip.x/clip.y));
  }
  float contact(vec2 direction,float z,float span){
   float dz=(z-depthAt(coord+direction))/span;
   return clamp(dz-.11,-.6,.92)*(1.-smoothstep(1.3,6.,abs(dz)));
  }
  void main(){
   float z=depthAt(coord);
   float occlusion=0.;
   float dither=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005838))));
   float a=dither*3.14159;
   vec2 dir=vec2(cos(a),sin(a));
   float radius=clamp(1.19*pixels.y/z,4.,38.);
   for(int i=0;i<10;i++){
    float f=(float(i)+.45)/10.;
    float r=1.45+radius*f*f;
    vec2 d=dir*r/pixels;
    float span=r*z/pixels.y*.86;
    occlusion+=max(0.,contact(d,z,span)+contact(-d,z,span));
    dir=mat2(-.7374,.6755,-.6755,-.7374)*dir;
   }
   vec3 rgb=texture2D(frame,coord).rgb;
   if(focus>0. && z>focus*1.4){
    float blur=clamp((1.-1.4*focus/z)*pixels.y*.0045,0.,5.);
    vec3 sum=rgb;
    float weight=1.;
    for(int i=0;i<13;i++){
     float k=float(i)+.5;
     vec2 sampleUV=coord+vec2(cos(2.4*k),sin(2.4*k))*sqrt(k/13.)*blur/pixels;
     float w=smoothstep(focus,focus*1.5,depthAt(sampleUV));
     sum+=texture2D(frame,sampleUV).rgb*w;
     weight+=w;
    }
    rgb=sum/weight;
   }
   rgb*=1.-min(.45,occlusion*.069)*(1.-smoothstep(135.,360.,z));
   if(cover>0. && z<2500.){
    vec4 world=unproject*vec4(coord*2.-1.,texture2D(depthMap,coord).r*2.-1.,1.);
    vec3 pos=world.xyz/world.w;
    vec2 p=pos.xz-pos.y*vec2(1.015,.574)-vec2(793.,130.);
    p.x+=300.-480.*cover;
    float edge=cloudNoise(p/95.)+.45*cloudNoise(p/42.)+.18*cloudNoise(p/18.);
    float shadow=1.-smoothstep(180.,380.,length(p*vec2(1.,.84))+145.*(edge-.8));
    rgb*=mix(vec3(1.),vec3(.49,.57,.69),shadow*smoothstep(0.,.65,cover));
   }
   float luma=dot(rgb,vec3(.2126,.7152,.0722));
   rgb=mix(vec3(luma),rgb,.81);
   rgb*=vec3(1.018,1.,.984);
   rgb+=vec3(.0042,.0043,.0052);
   gl_FragColor=vec4(rgb,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
   gl_FragColor.rgb=gl_FragColor.rgb*.987+.009+(dither-.5)*.009;
  }`
 })
 post.add(new T.Mesh(new T.PlaneGeometry(2,2),pass))
 return (cover:number,focus=0)=>{
  renderer.getDrawingBufferSize(size)
  target.setSize(size.x,size.y)
  uniforms.clip.value.set(camera.near,camera.far)
  renderer.setRenderTarget(target)
  renderer.render(scene,camera)
  renderer.setRenderTarget(null)
  uniforms.focus.value=focus
  uniforms.cover.value=cover
  uniforms.unproject.value.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse)
  renderer.render(post,ortho)
 }
}
