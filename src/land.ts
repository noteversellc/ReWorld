import * as T from 'three'

export function landscape(scene:T.Scene){
 const sign=document.createElement('canvas');sign.width=1024;sign.height=128
 const ctx=sign.getContext('2d')!
 ctx.font='bold 98px STKaiti, serif';ctx.textAlign='center';ctx.fillStyle='#ffdb89';ctx.fillText('包 玉 刚 图 书 馆',512,99)
 const plaque=new T.Mesh(new T.PlaneGeometry(20,2.5),new T.MeshBasicMaterial({map:new T.CanvasTexture(sign),transparent:true}))
 plaque.rotation.y=Math.PI;plaque.position.set(0,17.83,-98.22);scene.add(plaque)
 for(const [x,y,z,w,h,text] of [
  [1287,2.37,297.925,5.7,1.05,'交 通 大 学'],

 ] as const){
  const c=document.createElement('canvas');c.width=1536;c.height=192
  const pen=c.getContext('2d')!;pen.textAlign='center';pen.font='bold 122px STKaiti,serif'
  pen.fillStyle=x===1287?'#64564b':'#ffdf9a';pen.fillText(text,768,143,1490)
  const sign=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true}))
  sign.position.set(x,y,z);scene.add(sign)
 }
 const letters=document.createElement('canvas')
 letters.width=192;letters.height=1344
 const type=letters.getContext('2d')!
 type.font='bold 156px "Songti SC",serif';type.textAlign='center';type.textBaseline='middle'
 type.fillStyle='#fff9e9';type.shadowColor='#492820';type.shadowBlur=7;type.shadowOffsetX=7;type.shadowOffsetY=7
 Array.from('智能电网中心楼').forEach((ch,i)=>type.fillText(ch,96,96+192*i))
 const title=new T.Mesh(new T.PlaneGeometry(1.47,10.29),new T.MeshBasicMaterial({map:new T.CanvasTexture(letters),transparent:true,toneMapped:false}))
 title.position.set(871.57,15.42,119.15);title.rotation.y=Math.PI/2;scene.add(title)
}
