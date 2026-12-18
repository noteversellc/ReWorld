import {useEffect,useRef} from 'react'
import {createRoot} from 'react-dom/client'
import {useCampusTour} from './CampusTour'
import type {init} from './scene'

function App(){
 const api=useRef<Awaited<ReturnType<typeof init>>>()
 const canvas=useRef<HTMLCanvasElement>(null)
 const tour=useCampusTour(api,true)
 useEffect(()=>{void tour.start(canvas.current!).catch(()=>{})},[])
 return <>
  <canvas ref={canvas} onPointerDown={tour.dismiss} aria-label="闵行校区三维场景"/>
  {tour.controls}
 </>
}
const root=document.getElementById('root')!
root.classList.add('campusTour')
createRoot(root).render(<App/>)
