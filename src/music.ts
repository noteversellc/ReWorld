let context:AudioContext
export async function music(on:boolean){
 if(!context){
  const c=context=new AudioContext(),delay=c.createDelay(),echo=c.createGain()
  delay.delayTime.value=.56;echo.gain.value=.29;delay.connect(echo);echo.connect(delay);echo.connect(c.destination)
  const tune=[62,69,76,78,81,78,76,69,59,66,74,78,81,85,81,78,55,62,71,74,78,76,74,71,57,64,69,73,76,74,69,64]
  let n=0,next=c.currentTime+.05
  function schedule(){
   while(next<c.currentTime+1){
    const note=tune[n%32]
    for(const mul of n%8===0?[.5,1,2]:[1,2]){
     const o=c.createOscillator(),g=c.createGain()
     o.frequency.value=440*2**((note-69)/12)*mul
     g.gain.setValueAtTime(0,next);g.gain.linearRampToValueAtTime(mul===2?.011:.046,next+.055)
     g.gain.exponentialRampToValueAtTime(.0001,next+4.8)
     o.connect(g);g.connect(c.destination);g.connect(delay);o.start(next);o.stop(next+5)
    }
    n++;next+=.56
   }
  }
  schedule();setInterval(schedule,300)
 }
 await (on?context.resume():context.suspend())
}
