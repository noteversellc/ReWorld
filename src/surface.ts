import * as T from 'three'

export function masonry(mat:T.MeshStandardMaterial,kind="facade"){
 mat.customProgramCacheKey=()=>kind
 mat.roughness=.84
 mat.onBeforeCompile=s=>{
  s.vertexShader='varying vec3 local;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlocal=position;')
  const oak=`
    vec2 desk=vec2(mod(local.x+15.,5.)-2.5,mod(local.z+.6,4.)-2.);
    float shade=exp(-dot(desk*vec2(.62,1.47),desk*vec2(.62,1.47)));
    if(local.y<.82)diffuseColor.rgb*=.86-.51*shade;
    if(local.y>1.38&&local.y<1.56){
     float pool=exp(-dot(desk,desk)*1.54);
     totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.69,.37)*pool*.93;
    }
    if(local.y>1.84&&local.y<2.16&&diffuseColor.g>diffuseColor.r*1.6&&diffuseColor.g>diffuseColor.b*1.18){
     totalEmissiveRadiance+=vec3(.01,.112,.047);
    }
    if(diffuseColor.r>1.78*diffuseColor.g && diffuseColor.g>1.42*diffuseColor.b && diffuseColor.r<.69){
     vec2 p=vec2(local.x,local.z+local.y);
     float grain=noise2(p*vec2(.97,23.));
     float rings=sin(156.*p.y+grain*2.+noise2(p*1.45)*6.);
     diffuseColor.rgb*=.69+.24*grain+.095*rings+.119*noise2(p*vec2(3.,112.));
    }
  `
  const timber=`
    vec2 p=vec2(local.x+local.z,local.y);
    float patina=noise2(p*4.)*.28+noise2(p*.76)*.17;
    if(local.y<1.45){
      diffuseColor.rgb*=.61+patina+.23*noise2(p*26.);
      diffuseColor.rgb*=.37+.63*smoothstep(.05,.69,local.y+.15*noise2(p*7.));
    }else if(diffuseColor.b>diffuseColor.r){
      diffuseColor.rgb*=.47+patina+.19*noise2(local.xz*22.);
    }else{
      diffuseColor.rgb*=.62+patina+noise2(p*vec2(45.,2.))*.19;
    }
  `
  s.fragmentShader=`
  varying vec3 local;
  float hash21(vec2 p){
    vec3 a=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
    a+=dot(a,a.yzx+33.33);
    return fract((a.x+a.y)*a.z);
  }
  float noise2(vec2 p){
    vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),mix(hash21(i+vec2(0,1)),hash21(i+1.),f.x),f.y);
  }
  `+s.fragmentShader.replace('#include <color_fragment>',`
  #include <color_fragment>
  ${kind==='oak'?oak:kind==='timber'?timber:`
  vec2 uvw=local.xz;
  vec3 dx=dFdx(local),dy=dFdy(local);
  vec3 normalWS=normalize(cross(dx,dy));
  vec3 eye=normalize(cameraPosition-local);
  float camDist=distance(cameraPosition,local);
  float footprint=max(length(dx),length(dy));
  if(local.y<.5 && (local.x< -310. || local.x>1750. || local.z< -852. || local.z>333.)){
    discard;
  }else if(diffuseColor.b>diffuseColor.r*1.8 && diffuseColor.g>diffuseColor.r*2. && local.y<.67){
    float wave=noise2(uvw*vec2(.5,4.));
    diffuseColor.rgb=mix(vec3(.023,.118,.136),vec3(.15,.32,.34),wave*.7);
  }else if(local.x>1224.&&local.x<1350.&&local.z>270.&&local.z<320.&&local.y>1.1&&diffuseColor.r>.35){
    vec2 plane=abs(normalWS.y)>.56?uvw:vec2(local.x+local.z,local.y);
    vec2 d=abs(fract((plane-vec2(1287.,.96))/vec2(1.29,.702))-.5);
    vec2 g=smoothstep(vec2(.481),vec2(.5),d);
    float mortar=max(g.x,g.y);
    diffuseColor.rgb*=(.82+.14*noise2(plane*.87)+.17*hash21(floor(plane*92.))-.31*mortar);
  }else if(local.y<1.1 && diffuseColor.r>.45 && diffuseColor.g>.36){
    vec2 st=uvw*vec2(.9,1.8);
    st.x+=.5*mod(floor(st.y),2.);
    vec2 edge=abs(fract(st)-.5);
    float grout=smoothstep(.468,.49,max(edge.x,edge.y));
    diffuseColor.rgb*=mix(.88+.14*hash21(floor(st))-.32*grout,1.,smoothstep(22.,86.,camDist));
    diffuseColor.rgb*=.82+.15*noise2(uvw*.56)+.13*noise2(uvw*15.);
  }else if(local.y>1. && abs(normalWS.y)<.45 && diffuseColor.b>diffuseColor.r*1.35 && diffuseColor.r<.105){
    vec2 glass=vec2(local.x+local.z,local.y);
    vec2 cell=glass/vec2(1.52,3.65);
    float variation=hash21(floor(cell));
    vec2 frame=abs(fract(cell)-.5);
    float bead=smoothstep(.452,.48,frame.x)*(1.-smoothstep(70.,130.,camDist));
    vec3 ray=reflect(-eye,normalWS);
    vec2 reflected=local.xz+ray.xz*32.;
    float altitude=local.y+ray.y*32.+variation*.48;
    float crowns=4.+noise2(reflected*.085)*9.+noise2(reflected*.58)*2.3;
    vec3 tint=mix(vec3(.036,.06,.051),vec3(.29,.425,.498),smoothstep(crowns-1.4,crowns+1.,altitude));
    float reflection=.42+.36*pow(1.-abs(dot(eye,normalWS)),2.)+.15*variation;
    float curtain=step(.77,variation)*(.76+.24*sin(glass.x*49.));
    vec3 interior=mix(vec3(.009,.018,.023),vec3(.41,.38,.29),curtain);
    diffuseColor.rgb=mix(interior,tint,reflection);
    diffuseColor.rgb*=.7+.3*smoothstep(0.,.05,min(fract(cell.y),1.-fract(cell.y)));
    diffuseColor.rgb*=1.-.68*bead;
    totalEmissiveRadiance+=tint*.114*(1.-bead);
  }else if(diffuseColor.g>diffuseColor.r*1.09 && local.y<1.){
    float blades=mix(hash21(floor(uvw*22.)),.5,smoothstep(.015,.065,footprint));
    float turf=mix(noise2(uvw*3.),.5,smoothstep(.12,.55,footprint));
    diffuseColor.rgb*=.59+.31*noise2(uvw*.23)+.21*turf+.19*blades;
    vec2 field=vec2(min(abs(local.x+175.5),abs(local.x-291.)),abs(local.z-(local.x<0.?76.5:117.)));
    float bands=cos(local.z*.93)*.058*(1.-smoothstep(1.5,4.,footprint));
    float variety=noise2(uvw*.073)*.29+noise2(uvw*.017)*.27;
    diffuseColor.rgb*=vec3(.62,.78,.72)*(.64+variety);
    if(local.y>.88&&field.x<23.&&field.y<43.)diffuseColor.rgb*=vec3(.87,1.17,.93)*(1.+bands);
  }else if(local.y>12.&&abs(normalWS.y)>.78&&diffuseColor.r>diffuseColor.g*1.33&&diffuseColor.r<.19){
    vec2 tile=uvw*vec2(5.1,3.8);
    vec2 edge=abs(fract(tile)-.5);
    float seam=smoothstep(.4,.49,max(edge.x,edge.y));
    diffuseColor.rgb*=vec3(1.24,1.,.92)*(.76+.29*noise2(uvw*.32)+.26*hash21(floor(tile))-.27*seam);
  }else if(local.y>7.&&normalWS.y>.9&&diffuseColor.r<.28&&abs(diffuseColor.g-diffuseColor.r)<.04){
    vec2 seam=abs(fract(uvw/3.3)-.5);
    float joints=mix(smoothstep(.483,.5,max(seam.x,seam.y)),.034,smoothstep(.03,.18,footprint));
    diffuseColor.rgb*=.73+.24*noise2(uvw*.3)+.13*mix(noise2(uvw*3.2),.5,smoothstep(.1,.55,footprint))-.18*joints;
  }else if(diffuseColor.r>diffuseColor.g*2.4){
    vec2 uv=vec2(local.x+local.z,local.y);
    vec2 st=uv*vec2(4.2,12.8);
    st.x+=mod(floor(st.y),2.)*.5;
    vec2 d=abs(fract(st)-.5);
    float edge=smoothstep(.428,.49,max(d.x,d.y));
    float brick=hash21(floor(st));
    float soil=noise2(uv*vec2(1.2,.24))*.25+noise2(uv*vec2(9.,.48))*.12;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.175,.089,.075),.50);
    diffuseColor.rgb*=.65+soil+noise2(uv*.12)*.22;
    diffuseColor.rgb*=mix(.78+brick*.34+edge*.32,1.,smoothstep(13.,82.,camDist));
    diffuseColor.rgb*=.66+.34*smoothstep(.5,2.3,local.y);
  }else if(local.y<1. && diffuseColor.r<.24){
    vec2 texel=uvw*24.;
    float grit=mix(hash21(floor(texel)),.5,smoothstep(23.,90.,camDist));
    diffuseColor.rgb*=.6+.26*noise2(uvw*.09)+.13*mix(noise2(uvw*.95),.5,smoothstep(.4,1.5,footprint))+.30*grit+.091*mix(noise2(uvw*8.),.5,smoothstep(.04,.2,footprint));
  }else{
    vec2 uv=vec2(local.x+local.y,local.z+local.y);
    diffuseColor.rgb*=.84+.17*noise2(uv*.42)+.12*mix(noise2(uv*4.),.5,smoothstep(.09,.4,footprint));
  }
  `}
  `)
 }
}
