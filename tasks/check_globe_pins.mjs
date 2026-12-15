import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage({locale:'zh-CN',viewport:{width:390,height:844}})
 const base='https://reworld.place'
 for(const target of ['/xuedao','/sjtu']){
  await page.goto(base+'/',{waitUntil:'domcontentloaded'})
  const links=page.locator('.earthSpot a')
  await links.first().waitFor()
  await links.last().waitFor()
  assert.equal(await links.count(),2)
  const pins=['/xuedao','/sjtu'].map(path=>page.locator('.earthSpot a[href="'+path+'"]'))
  const [a,b]=await Promise.all(pins.map(p=>p.boundingBox()))
  assert(a.x+a.width<b.x&&a.x>=0&&b.x+b.width<=390)
  await page.screenshot({path:'output/v110/globe.png'})
  await page.locator('.earthSpot a[href="'+target+'"]').click()
  await page.waitForURL(base+target)
  console.log('PASS',target)
 }
}finally{await browser.close()}
