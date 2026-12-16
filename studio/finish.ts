import * as T from 'three'

export function finish(group:T.Group){
 const seen=new Set<T.MeshStandardMaterial>()
 group.traverse(node=>{
  if(!(node instanceof T.Mesh))return
  for(const material of [node.material].flat()){
   if(!(material instanceof T.MeshStandardMaterial)||material.map||seen.has(material))continue
   seen.add(material)
   material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 surfacePos;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nsurfacePos=(modelMatrix * vec4(position,1.)).xyz;')
    shader.fragmentShader='varying vec3 surfacePos;\n'+shader.fragmentShader.replace('#include <common>',`#include <common>
    float grain(vec2 p){
     vec3 a=fract(p.xyx*vec3(.1031,.103,.0973)); a+=dot(a,a.yzx+33.33);
     return fract((a.x+a.y)*a.z);
    }
    float mottling(vec2 p){
     vec2 t=fract(p);t=t*t*(3.-2.*t);p=floor(p);
     return mix(mix(grain(p),grain(p+vec2(1.,0.)),t.x),mix(grain(p+vec2(0.,1.)),grain(p+1.),t.x),t.y);
    }`).replace('#include <color_fragment>',`#include <color_fragment>
     vec3 p=surfacePos;
     vec3 n=normalize(cross(dFdx(p),dFdy(p)));
     bool level=abs(n.y)>.7;
     vec2 uv=level?p.xz:vec2(p.x+p.z,p.y);
     float noise=mottling(uv*.48)*.4+mottling(uv*3.)*.32+mottling(uv*28.)*.28;
     vec3 tint=diffuseColor.rgb;
     if(tint.g>1.19*tint.r && tint.g>1.34*tint.b){
      diffuseColor.rgb*=.48+.6*noise+.13*mottling(uv*45.)+.08*grain(floor(uv*58.));
     }else if(roughness<.4){
      float mullion=abs(fract(uv.x/1.55)-.5);
      vec3 r=reflect(normalize(p-cameraPosition),n);
      float blinds=smoothstep(.43,.49,abs(fract(uv.y*8.)-.5));
      vec3 sky=mix(vec3(.06,.11,.12),vec3(.54,.72,.84),smoothstep(-.2,.72,r.y+.12*noise));
      diffuseColor.rgb=mix(tint,sky,.32+.19*noise)*(.8+.27*grain(floor(uv/vec2(1.4,3.5))))+.03*blinds;
      if(!level)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.105,.132,.15),smoothstep(.467,.49,mullion));
     }else{
      diffuseColor.rgb*=.77+.35*noise;
      bool brick=tint.r>tint.g*1.8&&!level;
      if(brick||(level&&p.y<.35&&tint.r>.26)){
       vec2 tile=uv/(brick?vec2(.25,.085):vec2(.72,.48));
       tile.x+=.5*mod(floor(tile.y),2.);
       vec2 seam=abs(fract(tile)-.5);
       float edge=smoothstep(.45,.5,max(seam.x,seam.y));
       float fade=1.-smoothstep(.22,1.3,length(fwidth(tile)));
       diffuseColor.rgb*=.93+.12*grain(floor(tile));
       diffuseColor.rgb=mix(diffuseColor.rgb,brick?vec3(.36,.31,.25):tint*.45,edge*fade*.75);
      }
     }
    `)
   }
  }
 })
}
