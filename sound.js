// A quiet, opt-in chord bed. No audio is requested from a third party.
function createScore(button){
  let ctx,master,tones=[],enabled=false
  const notes=[110,164.81,220,277.18,329.63,440]
  const voicings=[[1,1,1,1,1,1],[1,1,1,1.06,1,1.12],[.89,1,.89,1.06,1,1.12],
    [.75,.89,1,.89,1,1.12],[.75,.89,1,1,1,1],[1,.89,1,1,1.12,1],[1,1,1,1,1,1]]
  let cue=0
  function tune(n){
    cue=n
    tones.forEach((o,i)=>o.frequency.setTargetAtTime(notes[i]*voicings[n][i],ctx.currentTime,.32))
  }
  function level(){
    if(ctx)master.gain.setTargetAtTime(enabled&&!document.hidden?.052:0,ctx.currentTime,.23)
  }
  button.onclick=async()=>{
    if(!ctx){
      ctx=new AudioContext()
      master=ctx.createGain()
      master.gain.value=0
      master.connect(ctx.destination)
      tones=notes.map((frequency,i)=>{
        const wave=ctx.createOscillator(),gain=ctx.createGain()
        wave.frequency.value=frequency
        wave.detune.value=i%2?2:-3
        gain.gain.value=.57/(1+i*.27)
        const swell=ctx.createOscillator(),amount=ctx.createGain()
        swell.frequency.value=.065+i*.028
        amount.gain.value=.16
        swell.connect(amount).connect(gain.gain)
        swell.start()
        wave.connect(gain).connect(master)
        wave.start()
        return wave
      })
      tune(cue)
    }
    await ctx.resume()
    enabled=!enabled
    level()
    button.setAttribute('aria-pressed',enabled)
  }
  document.addEventListener('visibilitychange',level)
  return tune
}
