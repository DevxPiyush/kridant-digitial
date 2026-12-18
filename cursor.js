// Keep the hit point exact. Interpolate only the ring and the smoke behind it.
function setupPointer(reduced) {
  const root=document.documentElement
  const fine=matchMedia('(any-hover: hover) and (any-pointer: fine)')
  const dot=document.createElement('div')
  const ring=document.createElement('div')
  const cloud=document.createElement('div')
  dot.className='pointer-dot'
  ring.className='pointer-ring'
  cloud.className='pointer-cloud'
  for(const el of [dot,ring,cloud]) el.setAttribute('aria-hidden','true')
  document.body.append(cloud,ring,dot)

  const state={x:0,y:0,lagX:0,lagY:0,power:0}
  let ringX=0,ringY=0,speed=0,active=false,frame=0,last=0
  const place=(el,x,y)=>el.style.transform='translate3d('+x+'px,'+y+'px,0)'
  function animate(now){
    const dt=Math.min(64,now-last)
    last=now
    const ease=1-Math.exp(-dt/49),drag=1-Math.exp(-dt/164)
    ringX+=(state.x-ringX)*ease
    ringY+=(state.y-ringY)*ease
    state.lagX+=(state.x-state.lagX)*drag
    state.lagY+=(state.y-state.lagY)*drag
    speed*=Math.exp(-dt/255)
    state.power+=((active ? .44+speed*.56 : 0)-state.power)*ease
    place(ring,ringX,ringY)
    if(root.classList.contains('saved-layers')){
      place(cloud,state.lagX,state.lagY)
      cloud.style.opacity=state.power
    }
    const distance=Math.hypot(state.x-state.lagX,state.y-state.lagY)
    frame=distance>.3||speed>.004||Math.abs(state.power-(active ? .44 : 0))>.003
      ?requestAnimationFrame(animate):0
  }
  function start(){
    if(!frame){
      last=performance.now()
      frame=requestAnimationFrame(animate)
    }
  }
  function reset(){
    active=false
    root.classList.remove('has-pointer')
    ring.classList.remove('pressed','interactive')
    start()
  }
  function move(e){
    if(!fine.matches||reduced.matches||e.pointerType!=='mouse'||root.matches('.reading,.boot')||
       e.target.closest('input,textarea,select,[contenteditable],dialog')){
      if(active)reset()
      return
    }
    if(!active){
      state.lagX=ringX=e.clientX
      state.lagY=ringY=e.clientY
      place(ring,ringX,ringY)
      active=true
      root.classList.add('has-pointer')
    }else{
      const moved=Math.hypot(state.x-e.clientX,state.y-e.clientY)
      speed=Math.min(1,speed+moved/105)
    }
    state.x=e.clientX
    state.y=e.clientY
    place(dot,state.x,state.y)
    ring.classList.toggle('interactive',!!e.target.closest('button:enabled,a,summary'))
    start()
  }
  addEventListener('pointermove',move,{passive:true})
  addEventListener('pointerover',move,{passive:true})
  addEventListener('pointerdown',()=>ring.classList.add('pressed'))
  addEventListener('pointerup',()=>ring.classList.remove('pressed'))
  addEventListener('blur',reset)
  document.documentElement.addEventListener('pointerleave',reset)
  document.addEventListener('visibilitychange',reset)
  fine.addEventListener('change',reset)
  reduced.addEventListener('change',reset)
  return {state,reset}
}
