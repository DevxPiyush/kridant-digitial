(async function journey(){
  const $=s=>document.querySelector(s)
  const root=document.documentElement
  const loader=$('#loader')
  const start=performance.now()
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const routes=['index','page/services','page/explore','page/brand-brief','page/contact'].map(s=>new URL(s+'.html',document.baseURI))
  const stops=[0,0,1,2,3,3,4]
  const ids=['top','story','service-index','process-index','shreya','brief','contact']
  // Freeze the document base across pushState changes between / and /page/.
  $('base').href=document.baseURI
  const tune=createScore($('.sound'))
  const main=$('main'),reader=$('#reader'),inside=$('#reader .content')
  const art=$('.art'),range=$('.track input'),back=$('.arrows button'),next=$('.arrows button:last-child')
  const menu=$('.nav-toggle'),links=$('#nav-part2')
  const clamp=n=>Math.max(0,Math.min(6,n))
  const wait=ms=>new Promise(r=>setTimeout(r,ms))
  const titles=[]
  const entry=Number(document.body.dataset.page)
  let ready=0
  function progress(n){
    const percent=Math.round(n*100)
    loader.querySelector('b').textContent=String(percent).padStart(2,'0')+'%'
    loader.querySelector('i').style.transform='scaleX('+n+')'
  }
  // The standalone HTML routes are also the source of every section here.
  // Keep a single copy of each form alive as the visitor moves between pages.
  const pages=await Promise.all(routes.map(async (url,i)=>{
    try{
      if(i===entry){titles[i]=document.title;return [...main.children]}
      if(location.protocol==='file:')return []
      const response=await fetch(url,{signal:AbortSignal.timeout(8000)})
      if(!response.ok)throw Error(response.status)
      const doc=new DOMParser().parseFromString(await response.text(),'text/html')
      titles[i]=doc.title
      return [...doc.querySelector('main').children]
    }catch(e){console.warn('Using standalone navigation for '+url.pathname,e);return []}
    finally{progress(++ready*.12)}
  }))
  main.replaceChildren(...pages.flat())
  for(const h of main.querySelectorAll('h1')){
    if(h.closest('.stop').dataset.stop===String(stops.indexOf(entry)))continue
    const secondary=document.createElement('h2')
    secondary.replaceChildren(...h.childNodes)
    h.replaceWith(secondary)
  }
  const scenes=[...main.querySelectorAll('.stop')]
  const first=Number(scenes[0].dataset.stop),end=Number(scenes.at(-1).dataset.stop)
  const details=[...main.querySelectorAll('.detail')]
  const detailStop=new Map()
  let parent
  for(const el of main.children){
    if(el.classList.contains('stop'))parent=Number(el.dataset.stop)
    else detailStop.set(el.id,parent)
  }
  const routeIndex=url=>routes.findIndex(r=>r.pathname===url.pathname)
  const aliases={services:2,toolkit:2,work:3,together:3,about:4,'contact-form':6,'brand-contact-form':6,finish:5}
  function destination(url){
    const name=url.hash.slice(1)
    const article=details.find(el=>el.id===name||(name==='finish'&&el.id==='questions'))
    const id=ids.indexOf(name)
    const index=article?detailStop.get(article.id):
      id>=0?id:aliases[name]??Math.max(0,stops.indexOf(routeIndex(url)))
    return {index,article}
  }
  function href(n){
    const url=new URL(routes[stops[n]])
    if(n===1||n===5)url.hash=ids[n]
    return url
  }
  if($('#questions'))setupBrief()
  setupContact()
  const pointer=setupPointer(reduced)
  const lines=createFilaments($('#filaments'))
  // All three masks are sampled from the same turbulence field. A soft
  // strip in the background marks the gap between the two text masks.
  const edge=document.createElement('div')
  edge.className='mist-edge'
  edge.setAttribute('aria-hidden','true')
  main.append(edge)
  const masks=['left','right','edge'].map(side=>{
    const img=new Image()
    img.src='assets/atmosphere/mist-'+side+'.png'
    return img
  })
  let draw,usingFrames=false
  // The two nearest rendered layers blend if WebGL is unavailable.
  function useFrames(){
    if(usingFrames)return
    draw?.dispose?.()
    usingFrames=true
    root.classList.add("saved-layers")
    const cache=new Map()
    let last='',lastPosition=-1
    draw=(p,time,dark)=>{
      // Keep the saved mist moving even between scroll events. A small
      // overscan keeps the image edges outside the viewport throughout.
      if(!reduced.matches){
        const {x,y}=mistOrbit(time)
        art.style.setProperty('--mist-shift',`translate3d(${x*100}vmin,${-y*100}vmin,0)`)
      }
      const prefix=(dark?'':'light-')+(innerWidth<innerHeight*1.05?'tall':'wide')
      const index=Math.floor(p*2)
      const blend=p*2-index
      function layer(n){
        const key=prefix+Math.min(12,n)
        if(!cache.has(key)){
          const img=new Image()
          img.alt=''
          img.src='assets/atmosphere/'+key+'.webp'
          cache.set(key,img)
        }
        return cache.get(key)
      }
      const id=prefix+index
      if(id!==last){
        // Keep the shared frame mounted at each crossfade boundary.
        const bottom=layer(index)
        const top=index<12?layer(index+1):null
        if(art.firstChild!==bottom)art.prepend(bottom)
        if(top&&art.lastChild!==top)art.append(top)
        for(const img of [...art.children]){
          if(img!==bottom&&img!==top)img.remove()
        }
        bottom.style.opacity=1
        if(index>0)layer(index-1)
        if(index<11)layer(index+2)
        last=id
      }else if(p===lastPosition)return
      lastPosition=p
      if(index<12)art.lastChild.style.opacity=blend
    }
  }
  try{
    if(reduced.matches)useFrames()
    else draw=createAtmosphere(window.THREE,art)
  }catch(error){console.warn('Using rendered gradient layers.',error);useFrames()}
  art.addEventListener('webglcontextlost',()=>{useFrames();dirty=true},true)
  progress(.78)
  root.classList.add('immersive')
  history.scrollRestoration='manual'
  const step=()=>Math.max(innerHeight,720)
  let elapsed=0
  let position=destination(new URL(location.href)).index
  if(!scenes.some(s=>Number(s.dataset.stop)===position))position=stops.indexOf(entry)
  let target=position,current=-1,dirty=true
  // Locomotive transforms its container. Give it a separate scroll track
  // so the fixed artwork, chapter text and dialog stay in viewport coordinates.
  const track=document.createElement('div')
  track.setAttribute('data-scroll-container','')
  track.setAttribute('aria-hidden','true')
  const strip=document.createElement('div')
  track.append(strip)
  main.before(track)
  const fine=matchMedia('(pointer: fine)')
  // One horizontal swipe across three quarters of a phone advances one
  // chapter. Keep the same scale after rotating the device.
  const touchScale=()=>Math.max(1,Math.min(3.25,step()/(innerWidth*.75)))
  const pixels=n=>Math.round((n-first)*step())
  const chapter=distance=>Math.max(first,Math.min(end,first+distance/step()))
  let smooth=null,scale=0,jumping=false,revealTimer

  function interruptJump(){
    clearTimeout(revealTimer)
    if(!jumping)return
    // In v4 stop() disables input but leaves scrollTo's animation running.
    // Cancel that frame before handing the track back to a physical gesture.
    smooth.scroll.stopScrolling()
    smooth.scroll.animatingScroll=false
    jumping=false
    target=position
    smooth.setScroll(pixels(position),0)
  }
  // Finish a partial crossfade on release, leaving the slider free while dragging.
  function finishReveal(direction){
    clearTimeout(revealTimer)
    revealTimer=setTimeout(()=>{
      if(!smooth||jumping||reader.open||Math.abs(target-Math.round(target))<.22)return
      const n=direction>0?Math.ceil(target):direction<0?Math.floor(target):Math.round(target)
      seek(n,false,true)
    },180)
  }
  function seek(n,instant,navigation=false){
    interruptJump()
    target=n
    if(instant)position=n
    if(smooth){
      if(instant)smooth.setScroll(pixels(n),0)
      else if(navigation){
        // Use one easing curve for navigation. Wheel and touch keep their own glide.
        jumping=true
        const distance=Math.abs(position-n)
        smooth.setScroll(pixels(position),0)
        smooth.scrollTo(pixels(n),{
          duration:Math.round(distance<1?290+750*distance:830+210*distance),
          easing:[.33,.16,.42,1],disableLerp:true,
          callback:()=>{jumping=false}
        })
      }
      else smooth.scrollTo(pixels(n),{duration:1})
    }else window.scrollTo(0,pixels(n))
    dirty=true
  }
  function sizeTrack(horizontal){
    // In horizontal mode v4 measures the sum of its children's widths.
    strip.style.width=horizontal ? (innerWidth+pixels(end))+'px' : '100%'
    track.style.height=(horizontal ? innerHeight : innerHeight+pixels(end))+'px'
  }
  function resize(){
    if(smooth&&touchScale()!==scale)return configureScroll()
    const n=target
    sizeTrack(!!smooth)
    smooth?.update()
    seek(n,true)
  }
  function configureScroll(){
    const n=target
    interruptJump()
    smooth?.destroy()
    smooth=null
    root.removeAttribute('data-scroll-direction')
    track.removeAttribute('style')
    if(!reduced.matches&&window.LocomotiveScroll&&end>first){
      sizeTrack(true)
      const horizontal={smooth:true,direction:'horizontal',gestureDirection:'both'}
      // v4 scales non-Windows wheels by 0.4. Normalise Linux wheel steps
      // separately from touch so a finger drag doesn't get scaled twice.
      const multiplier=fine.matches&&navigator.platform.startsWith('Linux') ? 2.25 : 1
      scale=touchScale()
      const instance=new LocomotiveScroll({
        el:track,...horizontal,tablet:{...horizontal},smartphone:{...horizontal},
        scrollFromAnywhere:true,reloadOnContextChange:false,
        lerp:.11,multiplier,touchMultiplier:scale/multiplier
      })
      if(root.classList.contains('has-scroll-smooth')){
        smooth=instance
        smooth.on('scroll',({scroll,delta})=>{
          if(reader.open||smooth!==instance)return
          position=chapter(Math.abs(scroll.x-delta.x)<.5 ? delta.x : scroll.x)
          if(!jumping)target=chapter(delta.x)
          dirty=true
        })
        if(reader.open)smooth.stop()
      }else instance.destroy()
    }
    if(!smooth)sizeTrack(false)
    seek(n,true)
  }
  configureScroll()
  reduced.addEventListener('change',configureScroll)
  fine.addEventListener('change',configureScroll)
  // Keep native editing, zoom and nested scrolling out of the story timeline.
  document.addEventListener('keydown',e=>{
    if(!smooth)return
    if(reader.open||e.target.closest('input,textarea,select,[contenteditable]')||
      (e.code==='Space'&&e.target.closest('button')))e.stopPropagation()
    else if(['Home','End','PageUp','PageDown','ArrowUp','ArrowDown','Space'].includes(e.code)){
      interruptJump()
      finishReveal(0)
    }
  })
  document.body.addEventListener('wheel',e=>{
    if(!smooth)return
    const nested=e.target.closest('textarea,.copy')
    if(e.ctrlKey||reader.open||nested&&nested.scrollHeight>nested.clientHeight&&
      (e.deltaY<0?nested.scrollTop>0:nested.scrollTop+nested.clientHeight<nested.scrollHeight-1))
      e.stopPropagation()
    else{
      interruptJump()
      finishReveal(e.deltaX+e.deltaY)
    }
  },{passive:true})
  function closeMenu(){
    menu.setAttribute('aria-expanded','false')
    links.classList.remove('open')
  }
  menu.onclick=()=>{
    const open=links.classList.toggle('open')
    menu.setAttribute('aria-expanded',open)
  }
  function closeReader(){
    if(!reader.open)return
    reader.close()
    smooth?.start()
    const content=inside.firstElementChild
    content.querySelector('h2').removeAttribute('id')
    if(content.classList.contains('detail'))main.append(content)
    else content.remove()
    root.classList.remove('reading')
    dirty=true
  }
  function openReader(node){
    closeMenu()
    if(reader.open&&inside.firstElementChild===node)return
    closeReader()
    inside.append(node)
    node.querySelector('h2').id='reader-title'
    root.classList.add('reading')
    pointer.reset()
    if(smooth){
      smooth.stop()
      seek(position,true)
    }
    reader.showModal()
    reader.scrollTop=0
    if(location.hash==='#finish')$('#finish').scrollIntoView()
  }
  function dismiss(){
    closeReader()
    if(destination(new URL(location.href)).article)history.replaceState(null,'',href(current))
  }
  $('.close').onclick=dismiss
  reader.oncancel=e=>{e.preventDefault();dismiss()}
  reader.onclick=e=>{if(e.target===reader)dismiss()}
  $('.directory').onclick=()=>openReader($('#map').content.firstElementChild.cloneNode(true))
  function go(index,url=href(index),push=true){
    closeMenu()
    closeReader()
    if(!scenes.some(s=>Number(s.dataset.stop)===index)||location.protocol==='file:'&&stops[index]!==entry){
      location.assign(url)
      return
    }
    const {article}=destination(url)
    if(push&&location.href!==url.href)history.pushState(null,'',url)
    seek(index,article||reduced.matches||!push||url.hash==='#brand-contact-form',true)
    if(article){render(position,elapsed);openReader(article)}
    else if(url.hash==='#brand-contact-form'){render(position,elapsed);$('#name').focus({preventScroll:true})}
  }
  document.addEventListener('click',e=>{
    const a=e.target.closest('a[href]')
    if(!a||a.target||e.defaultPrevented||e.button||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return
    const url=new URL(a.href)
    const i=routeIndex(url)
    if(url.origin!==location.origin||i<0||!pages[i].length)return
    e.preventDefault()
    if(url.hash==='#finish'&&reader.open){$('#finish').scrollIntoView({block:'nearest'});return}
    go(destination(url).index,url)
  })
  addEventListener('popstate',()=>{
    const url=new URL(location.href)
    go(destination(url).index,url,false)
  })
  back.onclick=()=>go(Math.max(0,Math.round(target)-1))
  next.onclick=$('.begin').onclick=()=>go((Math.round(target)+1)%7)
  range.oninput=()=>{
    const n=clamp(range.value/1000)
    if(n<first||n>end)return
    seek(n,true)
  }
  range.onchange=()=>finishReveal(0)
  addEventListener('keydown',e=>{
    if(e.key==='Escape')closeMenu()
    if(reader.open||e.target.closest('input,textarea,button,select')||e.altKey||e.ctrlKey||e.metaKey)return
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
      e.preventDefault()
      ;(e.key==='ArrowRight'?next:back).click()
    }
  })
  addEventListener('wheel',e=>{
    if(smooth||reader.open||e.ctrlKey||Math.abs(e.deltaX)<=Math.abs(e.deltaY))return
    e.preventDefault()
    scrollBy(0,e.deltaX)
  },{passive:false})
  // Keep a swipe on a short text panel in the journey. Taller panels
  // retain native vertical scrolling, as do the dialog and form fields.
  let swipe
  addEventListener('touchstart',e=>{
    interruptJump()
    const nested=e.target.closest('.copy')
    const native=reader.open||e.touches.length!==1||e.target.closest('input,textarea')
    swipe=native?null:{
      start:e.touches[0],last:e.touches[0],origin:target,
      nested:nested&&nested.scrollHeight>nested.clientHeight
    }
  },{passive:true})
  document.body.addEventListener('touchmove',e=>{
    if(!smooth)return
    if(!swipe||e.touches.length!==1||e.touches[0].identifier!==swipe.start.identifier){
      e.stopPropagation()
      return
    }
    const finger=e.touches[0]
    if(swipe.nested){
      const dx=Math.abs(finger.clientX-swipe.start.clientX)
      const dy=Math.abs(finger.clientY-swipe.start.clientY)
      // Lock each gesture to its initial direction, even if the panel
      // reaches its vertical edge while the finger is still down.
      if(dx<=dy){
        swipe=null
        e.stopPropagation()
        return
      }
      swipe.nested=false
    }
    swipe.last=finger
  },{passive:true})
  addEventListener('touchcancel',()=>{
    if(swipe)finishReveal(0)
    swipe=null
  })
  addEventListener('touchend',e=>{
    if(!swipe)return
    const {start,last,origin,nested}=swipe
    swipe=null
    const finger=e.changedTouches[0],dx=finger.clientX-start.clientX,dy=finger.clientY-start.clientY
    if(nested&&Math.abs(dx)<=Math.abs(dy))return
    if(!smooth){
      if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)*1.7)(dx<0?next:back).click()
      return
    }
    // Some browsers report the final displacement only on touchend.
    // Give Locomotive the missing distance, using its "both" axis scale.
    if(finger.identifier===start.identifier&&Math.hypot(dx,dy)>12&&
      (finger.clientX!==last.clientX||finger.clientY!==last.clientY)){
      seek(Math.max(first,Math.min(end,origin-(dx+dy)*scale/step())),false)
    }
    finishReveal(-dx-dy)
  },{passive:true})
  addEventListener('scroll',()=>{
    if(smooth||reader.open)return
    target=chapter(scrollY)
  },{passive:true})
  addEventListener('resize',resize)
  new MutationObserver(()=>{
    // Update both canvases before the theme reveal takes its snapshot.
    render(position,elapsed)
  }).observe(root,{attributes:true,attributeFilter:['data-theme']})
  function show(n){
    current=n
    tune(n)
    document.body.dataset.stop=n
    document.title=titles[stops[n]]||titles[entry]
    if(!reader.open&&n===Math.round(target)&&destination(new URL(location.href)).index!==n)
      history.replaceState(null,'',href(n))
    for(const a of links.children){
      if(routeIndex(new URL(a.href))===stops[n])a.setAttribute('aria-current','page')
      else a.removeAttribute('aria-current')
    }
    $('.track output').textContent='0'+(n+1)+' / 07'
    range.setAttribute('aria-valuetext',ids[n])
    back.disabled=n===0
    next.textContent=n===6?'↺':'→'
  }
  const ease=value=>{
    const u=Math.max(0,Math.min(1,value))
    return u*u*(3-2*u)
  }
  let lastPosition=-1,lastReduced,artWeight=1,wind=0,front=0
  function syncStory(p){
    lastPosition=p
    lastReduced=reduced.matches
    const n=Math.round(p)
    if(n!==current)show(n)
    const from=Math.floor(p)
    const progress=reduced.matches?n-from:Math.max(0,Math.min(1,(p-from-.18)/.64))
    const mix=ease(progress)
    const port=from%2?1-mix:mix
    const sweep=from%2?progress:1-progress
    // The mask is 2.5 viewports wide. Its centre travels from 125% to
    // -25% while a little vertical movement rolls the folds up the text.
    front=1.25-1.5*sweep
    wind=4*mix*(1-mix)
    main.classList.toggle('revealing',wind>0&&masksReady)
    main.style.setProperty('--edge-x',sweep*100+'%')
    main.style.setProperty('--edge-y',50+46*Math.sin(p*1.87)+'%')
    main.style.setProperty('--port',port)
    main.style.setProperty('--starboard',from>0?1-port:0)
    main.style.setProperty('--reading',from>0?1:mix)
    edge.style.opacity=wind
    artWeight=ease((Math.abs(mix-.5)-.18)/.32)
    for(const scene of scenes){
      const index=Number(scene.dataset.stop)
      const amount=index===from?1-mix:index===from+1?mix:0
      const hidden=amount===0
      if(scene.hidden!==hidden)scene.hidden=hidden
      const inert=index!==n
      if(scene.inert!==inert)scene.inert=inert
      if(hidden)continue
      // Keep the visible part of each letter legible while the mist
      // uncovers the rest. Fall back to a dissolve if masks cannot load.
      scene.style.opacity=masksReady?ease(amount*1.72):amount
      const drift=(index%2?-1:1)*(1-amount)
      scene.style.setProperty('--drift',drift*6+'vw')
      scene.style.setProperty('--lift',Math.sin(drift*Math.PI)*1.2+'vh')
      if(index===4)scene.style.setProperty('--portrait',artWeight)
    }
    range.value=Math.round(p*1000)
    range.style.setProperty('--travel',p/6*100+'%')
  }
  function render(p,now){
    if(lastPosition!==p||lastReduced!==reduced.matches)syncStory(p)
    const dark=root.dataset.theme==='dark'
    lines(current,now,dark,artWeight,p,wind)
    draw(p,now,dark,pointer.state,wind,front)
  }
  let masksReady=false
  const prepared=Promise.all(masks.map(img=>img.decode())).then(()=>{
    masksReady=CSS.supports('mask-image','url("mask.png")')
    lastPosition=-1
    dirty=true
  }).catch(()=>{})
  const initial=destination(new URL(location.href))
  render(position,0)
  progress(.93)
  await Promise.race([Promise.all([prepared,document.fonts.ready,...[...document.querySelectorAll('.original,.art img')].map(img=>img.decode().catch(()=>{}))]),wait(2400)])
  progress(1)
  if(!reduced.matches)await wait(Math.max(220,1880-(performance.now()-start)))
  loader.classList.add('lift')
  root.classList.remove('boot')
  if(initial.article)openReader(initial.article)
  setTimeout(()=>loader.remove(),reduced.matches?0:760)
  let last=performance.now()
  let slowFrames=0
  function tick(now){
    requestAnimationFrame(tick)
    if(document.hidden||reader.open)return
    const interval=(now-last)/1000
    if(interval>.134&&!usingFrames){
      if(++slowFrames>=5){useFrames();dirty=true}
    }else slowFrames=0
    const dt=Math.min(.15,interval)
    const moving=Math.abs(position-(reduced.matches?Math.round(target):target))>.0002
    if(!dirty&&!moving&&(reduced.matches||(pointer.state.power<=.5&&dt<.031)))return
    last=now
    if(!reduced.matches)elapsed+=dt
    if(!smooth){
      position=reduced.matches?Math.round(target):moving?position+(target-position)*(1-Math.exp(-dt*10)):target
      if(Math.abs(position-target)<.001)position=target
    }
    render(position,elapsed)
    dirty=false
  }
  requestAnimationFrame(tick)
})().catch(error=>{
  console.error(error)
  document.documentElement.classList.remove('boot','immersive','reading')
  document.querySelectorAll('.stop').forEach(s=>{s.hidden=false;s.inert=false})
})
