import type {Map,ExpressionSpecification} from 'maplibre-gl'

import {locale} from './locale'
export function addLabels(map:Map){
 const preferred=locale==='zh-CN'?['name:zh-Hans','name:zh']:locale==='zh-TW'?['name:zh-Hant','name:zh']:['name:'+locale.slice(0,2)]
 const name:ExpressionSpecification=['coalesce',...[...preferred,'name','name:en'].map(key=>['get',key] as ['get',string]),'']
 function label(layer:string,start:number,size:number,color:string,line=false){
  if(map.getLayer('names-'+layer)){
   map.setLayoutProperty('names-'+layer,'text-field',name)
   return
  }
  map.addLayer({
   id:'names-'+layer,type:'symbol',source:'osm','source-layer':layer,minzoom:start,
   layout:{
    'text-field':name,'text-font':['sans-serif'],'text-size':['interpolate',['linear'],['zoom'],start,size-1,18,size+1],
    'text-max-width':9,'text-padding':line?4:6,'text-keep-upright':true,
    'symbol-placement':line?'line':'point','symbol-spacing':line?260:320,
    'text-max-angle':35,'text-letter-spacing':line?.05:0,
    'symbol-sort-key':['to-number',['get','rank'],100]
   },
   paint:{'text-color':color,'text-halo-color':'rgba(255,255,255,.96)','text-halo-width':1.7,'text-halo-blur':.35}
  })
 }
 label('poi',14,13,'#374f42')
 label('building',15,13,'#5b4b40')
 label('park',13,13,'#347643')
 label('waterway',10,14,'#076491',true)
 label('water_name',5,14,'#076491')
 label('transportation_name',10,13,'#414b53',true)
 label('place',2,15,'#233143')
}
