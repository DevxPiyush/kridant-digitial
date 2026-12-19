// Two counter-rotating currents vary the radius without random jumps.
// Both renderers start at the original composition at time zero.
function mistOrbit(time){
  const a=time*.34,b=time*.537
  return {
    x:.028*Math.sin(a)+.01*Math.sin(b),
    y:.028*(Math.cos(a)-1)-.01*(Math.cos(b)-1)
  }
}

// The same noise volume travels through every chapter. Scroll controls depth.
function createAtmosphere(host){
  // The mist is one full-screen shader. A single triangle covers the
  // viewport without a scene graph, camera, vertex buffers or library.
  const canvas=document.createElement('canvas')
  const gl=canvas.getContext('webgl2',{alpha:false,depth:false,antialias:false,powerPreference:'low-power'})
  if(!gl)throw Error('WebGL 2 unavailable')
  const program=gl.createProgram()
  function attach(type,source){
    const shader=gl.createShader(type)
    gl.shaderSource(shader,source)
    gl.compileShader(shader)
    gl.attachShader(program,shader)
    gl.deleteShader(shader)
  }
  attach(gl.VERTEX_SHADER,`#version 300 es
    out vec2 uv0;
    void main(){
      uv0=vec2((gl_VertexID<<1)&2, gl_VertexID&2);
      gl_Position=vec4(uv0*2.-1.,0.,1.);
    }`)
  attach(gl.FRAGMENT_SHADER,`#version 300 es
      precision highp float;
      precision highp sampler2D;
      in vec2 uv0;
      out vec4 color;
      uniform float time,phase,aspect,night,wind,front;
      uniform sampler2D field;
      uniform vec2 mouse,lag,orbit;
      uniform float strength;
      float noise(vec2 p){return texture(field,p).r-.5;}
      mat2 rot(float t){float c=cos(t),s=sin(t);return mat2(c,s,-s,c);}
      vec2 warp(vec2 p){return vec2(noise(p),noise(p+vec2(.732,.312)));}
      void main(){
        float t=time*.074;
        vec2 ratio=vec2(clamp(aspect,.75,1.95),1.);
        vec2 v=(uv0-.5)*ratio;
        vec2 p=rot(phase*.89+.1*sin(t))*(v-orbit);
        float depth=phase*.37;
        vec2 drift=vec2(t*.112+depth,-t*.064+depth*.31);
        // Pull the density field in the direction of travel, with a dark
        // eddy just behind the brighter leading edge.
        vec2 flow=warp(v*.94+drift+vec2(.13,t*.08));
        p+=.6*flow*orbit.yx;
        float wisp=0.;
        if(wind>0.){
          // Follow the edge of the text mask, with faster wisps inside
          // the broad current. Wind fades to zero at each reading position.
          vec2 air=vec2(uv0.x-front,uv0.y);
          vec2 eddy=warp(air*vec2(.74,1.16)+flow*.29+vec2(.13*phase,time*.01872));
          float dx=air.x+.13*eddy.y+.054*noise(air*1.8+eddy*.43);
          float stream=exp(-dx*dx*10.);
          p+=wind*stream*vec2(.12*eddy.y,.11*eddy.x-.035);
          wisp=wind*stream*(.5*exp(-abs(dx)*11.)+.28*exp(-abs(dx+.083+.062*eddy.x)*26.)+.14*eddy.y);
        }
        vec2 head=(uv0-mouse)*ratio;
        vec2 tail=(uv0-lag)*ratio;
        vec2 wake=tail+flow*.115;
        float glow=exp(-dot(head+flow*.056,head+flow*.056)*52.);
        float shade=exp(-dot(wake,wake)*25.);
        vec2 curl=vec2(wake.y,-wake.x)*shade;
        p+=strength*(curl*.78+(head-tail)*.4*glow);
        vec2 a=warp(p*.36+drift+vec2(.52,.075));
        vec2 b=warp(p*.53+a*.27-drift*.5);
        vec2 c=warp(p*1.15+b*.22+a*.38+drift*.59);
        vec2 f=p+a*.26+b*.09+c*.026;
        float mist=noise(f*.72+drift)*.1+noise(f*1.9+drift)*.026;
        float ribbon=f.y-.36*sin(2.65*f.x+depth*1.9+.23*sin(t))+.05*cos(t*.52);
        float haze=exp(-abs(ribbon-.17)*2.);
        float fold=exp(-pow(abs(ribbon)*4.8,1.22));
        float density=.065+.46*fold+.33*haze+mist+.21*b.y;
        density+=.27*exp(-3.1*length(p-vec2(.44,.22)));
        density-=.11*smoothstep(.3,1.,length(v));
        float blend=smoothstep(-.59,.54,f.x+.32*sin(depth*3.)+b.x*.22);
        float tint=.5+.5*sin(phase*1.74+.54);
        float light=glow*(.32+.26*flow.y)-.17*shade;
        vec3 col;
        if(night<.5){
          vec3 paper=vec3(.99,.981,.966);
          vec3 sea=mix(vec3(.61,.74,.87),vec3(.54,.803,.793),tint);
          vec3 sky=mix(vec3(.835,.686,.796),vec3(.725,.68,.882),tint);
          vec3 pearl=mix(vec3(.892,.997,.966),vec3(1.,.834,.73),blend);
          col=mix(paper,mix(sea,sky,blend),smoothstep(.055,.72,density));
          col=mix(col,pearl,smoothstep(.66,1.09,density));
          col+=.034*(c.y+b.x)+strength*light*.72;
        }else{
          vec3 ink=vec3(.058,.077,.128);
          vec3 cool=mix(vec3(.201,.31,.41),vec3(.215,.405,.429),tint);
          vec3 warm=mix(vec3(.41,.305,.396),vec3(.443,.349,.492),tint);
          vec3 pearl=mix(vec3(.681,.80,.782),vec3(.942,.765,.696),blend);
          vec3 middle=mix(cool,warm,blend);
          col=mix(ink,middle,smoothstep(.035,.58,density));
          col=mix(col,pearl,smoothstep(.48,1.12,density));
          col+=.036*(c.y+b.x);
          col*=mix(vec3(1.),vec3(.51,.56,.68),night);
          col+=strength*light*mix(vec3(.94,.89,.86),vec3(.66,.84,1.),night);
          col*=.79+.21*smoothstep(.0,.31,1.-abs(uv0.y-.5)*2.);
        }
        vec3 vapor=mix(vec3(.68,.79,.91),vec3(1.,.985,.99),smoothstep(.3,.75,density));
        col=mix(col,mix(vapor,vec3(.585,.726,.822),night),wisp*.64);
        float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
        color=vec4(col+.044*grain,1.);
      }`)
  gl.linkProgram(program)
  // Build the seeded texture while the driver compiles the shaders.
  const size=512,values=new Float32Array(size*size)
  let seed=405
  for(let n=4;n<=256;n*=2){
    const cells=Float32Array.from({length:n*n},()=>((seed=seed*16807%2147483647)/2147483647-.5))
    const noise=(x,y)=>cells[(x%n)+n*(y%n)]
    const ease=t=>t*t*(3-2*t)
    const amp=(4/n)**.79
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const xx=x*n/size,yy=y*n/size,u=Math.floor(xx),v=Math.floor(yy),a=ease(xx-u),b=ease(yy-v)
      values[y*size+x]+=amp*((noise(u,v)*(1-a)+noise(u+1,v)*a)*(1-b)+(noise(u,v+1)*(1-a)+noise(u+1,v+1)*a)*b)
    }
  }
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)){
    const message=gl.getProgramInfoLog(program)
    gl.deleteProgram(program)
    throw Error(message)
  }
  gl.useProgram(program)
  const field=gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D,field)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
  const pixels=Uint8Array.from(values,v=>Math.min(255,Math.max(0,(v+.5)*255)))
  gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,size,size,0,gl.RED,gl.UNSIGNED_BYTE,pixels)
  const uniforms={}
  for(const name of ['aspect','time','orbit','phase','wind','front','night','mouse','lag','strength']){
    uniforms[name]=gl.getUniformLocation(program,name)
  }
  host.append(canvas)
  let width,height,resize=true
  // Avoid layout reads after updating the chapter styles on each frame.
  const observer=new ResizeObserver(()=>resize=true)
  observer.observe(host)
  const draw=(p,time,dark,pointer,wind=0,front=0)=>{
    if(resize){
      resize=false
      width=host.clientWidth;height=host.clientHeight
      const ratio=Math.min(1.65,devicePixelRatio,1660/width)
      canvas.width=Math.floor(width*ratio)
      canvas.height=Math.floor(height*ratio)
      gl.viewport(0,0,canvas.width,canvas.height)
      gl.uniform1f(uniforms.aspect,width/height)
    }
    const orbit=mistOrbit(time)
    gl.uniform1f(uniforms.time,time)
    gl.uniform2f(uniforms.orbit,orbit.x,orbit.y)
    gl.uniform1f(uniforms.phase,p)
    gl.uniform1f(uniforms.wind,wind)
    gl.uniform1f(uniforms.front,front)
    gl.uniform1f(uniforms.night,dark?1:0)
    if(pointer){
      gl.uniform2f(uniforms.mouse,pointer.x/width,1-pointer.y/height)
      gl.uniform2f(uniforms.lag,pointer.lagX/width,1-pointer.lagY/height)
    }
    gl.uniform1f(uniforms.strength,pointer?.power??0)
    gl.drawArrays(gl.TRIANGLES,0,3)
  }
  draw.dispose=()=>{
    observer.disconnect()
    gl.deleteTexture(field)
    gl.deleteProgram(program)
  }
  return draw
}

// Curves are projected in perspective so that the loops turn through one
// another as the camera moves. Leave the centre clear for the original mark.
function createFilaments(canvas){
  const ctx=canvas.getContext('2d')
  let width,height,ratio
  const tau=2*Math.PI
  const {sin,cos}=Math
  // Store the unrotated loops once per shape and viewport orientation.
  const loops=new Map()
  const steps=144
  function geometry(shape,count){
    const key=shape*100+count
    if(loops.has(key))return loops.get(key)
    const curves=Array.from({length:count},(_,i)=>{
      const v=tau*i/count
      const points=new Float64Array((steps+1)*3)
      for(let j=0;j<=steps;j++){
        const u=j/steps*tau
        let X,Y,Z
        if(shape===1){
          const rad=.71+.29*cos(3*u+v)
          X=rad*cos(u)
          Y=rad*sin(u)
          Z=.49*sin(3*u+v)
        }else if(shape===2){
          const wave=1+.105*cos(5*u+3*v)
          X=cos(u)*wave
          Y=sin(u)*wave*cos(v)
          Z=sin(u)*wave*sin(v)
        }else{
          X=(.65+.35*cos(v))*cos(u)
          Y=(.65+.35*cos(v))*sin(u)
          Z=.32*sin(v)
        }
        points[3*j]=X
        points[3*j+1]=Y
        points[3*j+2]=Z
      }
      return {points,v}
    })
    loops.set(key,curves)
    return curves
  }
  const waveDepth=new Float64Array(steps+1)
  return (n,t,dark,weight,p,wind)=>{
    if(width!==innerWidth||height!==innerHeight){
      width=innerWidth;height=innerHeight;ratio=Math.min(devicePixelRatio,1.7)
      canvas.width=width*ratio;canvas.height=height*ratio
      ctx.setTransform(ratio,0,0,ratio,0,0)
    }
    ctx.clearRect(0,0,width,height)
    const portrait=width<height*1.05
    // Leave the reading area clear on short displays.
    if(!weight||n===4||(n&&height<=(width>=height?520:500)))return
    const side=n%2?1:-1
    const x=width*(!n||portrait?.5:.5+side*.239)
    const compact=portrait&&height<700
    const y=height*(n&&portrait?(compact?.17:.205):.49)
    ctx.save()
    ctx.translate(x,y)
    const sway=Math.sign(n-p)*wind
    ctx.translate(width*.12*sway,height*.052*sway)
    ctx.rotate(.48*sway)
    ctx.lineWidth=.76
    ctx.strokeStyle=ctx.fillStyle=dark?'#fffaf2':'#49496c'
    if(!n){
      const radius=Math.min(height*.389,width*.42)
      ctx.globalAlpha=.25*weight
      ctx.beginPath()
      ctx.arc(0,0,radius,0,tau)
      ctx.stroke()
      for(const k of [0,1]){
        const a=t*.061+k*Math.PI-.48
        const cx=cos(a)*radius,cy=sin(a)*radius
        ctx.globalAlpha=.94*weight
        ctx.beginPath()
        ctx.arc(cx,cy,2.25,0,tau)
        ctx.fill()
        ctx.globalAlpha=.38*weight
        ctx.beginPath()
        ctx.arc(cx,cy,7.5,0,tau)
        ctx.stroke()
      }
    }else{
      const radius=portrait?Math.min(height*(compact?.066:.093),width*.274):Math.min(width*.185,height*.323)
      const tilt=.4+n*1.2+.12*sin(t*.15)
      const angle=t*.079+n*2.28
      const count=portrait?30:48
      const shape=n===6?1:n===5?2:n
      const ct=cos(tilt),st=sin(tilt)
      if(shape===3){
        for(let j=0;j<=steps;j++)waveDepth[j]=.26*cos(3*(j/steps*tau)+angle)
      }
      for(const {points,v} of geometry(shape,count)){
        const h=n===1?angle*.31:n===6?(angle+v)*.5:angle
        const ch=cos(h),sh=sin(h)
        ctx.beginPath()
        ctx.globalAlpha=(.17+.3*(.5+.5*cos(2*v+t*.3)))*weight
        for(let j=0;j<=steps;j++){
          const X=points[3*j],Y=points[3*j+1],Z=points[3*j+2]+(shape===3?waveDepth[j]:0)
          const U=X*ch+Z*sh,V=Z*ch-X*sh
          const scale=radius/(1+(Y*st+V*ct)*.23)
          ctx.lineTo(scale*U,scale*(Y*ct-V*st))
        }
        ctx.stroke()
      }
    }
    ctx.restore()
  }
}
