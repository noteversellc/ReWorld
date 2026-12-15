export const labels={
 gate:'思源门',lake:'思源湖',library:'主图书馆',grid:'智能电网大楼',pao:'包玉刚图书馆',
 water:'水域',trees:'树木与绿化',road:'道路与水系',residence:'学生公寓',sport:'运动场',
 vehicle:'车辆',pavilion:'燕云亭',south:'南大门',building:'楼群',site:'校园标记点'
}
export type Kind=keyof typeof labels
export type Spot={kind:Kind,point:[number,number,number]}
export const shortcuts:Partial<Record<Kind,number>>={gate:11,lake:0,library:6,grid:18,pao:14}
export function validSpot(value:Spot){
 return value&&typeof value.kind==='string'&&Object.hasOwn(labels,value.kind)&&
 Array.isArray(value.point)&&value.point.length===3&&value.point.every(n=>Number.isFinite(n)&&Math.abs(n)<10000)
}
export function identify(name:string):Kind{
 if(name.startsWith('SmartGrid'))return 'grid'
 if(name.startsWith('Residences'))return 'residence'
 if(/^(Grandstand|Courts|Track)/.test(name))return 'sport'
 const names:Record<string,Kind>={
  'siyuan.arch':'gate','siyuan.plaque':'gate',MainLibrary:'library',LibraryAtrium:'library',AtriumGlass:'library',
  PaoLibrary:'pao',LibraryPassage:'pao',ReadingRoom:'pao',Pavilion:'pavilion',SouthGate:'south',
  WaterwaysRoads:'road',Engineering:'building',Institutes:'building'
 }
 return Object.hasOwn(names,name)?names[name]:'site'
}
