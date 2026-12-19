const { before, after, test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs/promises");
const { chromium } = require("playwright-core");

const root = path.resolve(__dirname, "..");
const origin = "http://kridant.test";
const pages = ["/index.html", "/page/services.html", "/page/explore.html", "/page/brand-brief.html", "/page/contact.html"];
let browser;

before(async () => {
  browser = await chromium.launch({ channel: "chrome", chromiumSandbox: true });
});
after(async () => browser?.close());

async function visit(t, width, options = {}) {
  const mobile = width < 760;
  const context = await browser.newContext({
    baseURL: origin, viewport: { width, height: mobile ? 812 : 900 },
    hasTouch: mobile, isMobile: mobile, ...options,
  });
  const errors = [];
  t.after(async () => {
    await context.close();
    assert.deepEqual(errors, []);
  });

  // Serve the checkout as a static site. Never let a test send a real enquiry.
  await context.route("**/*", async route => {
    const url = new URL(route.request().url());
    const file = path.resolve(root, "." + decodeURIComponent(url.pathname));
    if (url.origin !== origin || !file.startsWith(root + path.sep)) {
      errors.push("Unexpected request to " + url.href);
      return route.abort();
    }
    await route.fulfill({ path: file }).catch(() => route.fulfill({ status: 404 }));
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on("pageerror", error => errors.push(error.message));
  page.on("response", res => {
    if (res.url().startsWith(origin) && !res.ok()) errors.push(res.status() + " " + res.url());
  });
  return page;
}

test("Every page has working local links, assets and accessible labels in both themes", async t => {
  const page = await visit(t, 1440, { reducedMotion: "reduce" });
  const ids = new Map();
  const links = [];
  for (const file of pages) {
    await page.goto(file);
    await page.waitForSelector("#loader", {state:"detached"});
    await visitChapters(page);
    await page.evaluate(()=>Promise.all([...document.images].map(image=>image.decode())));
    await page.evaluate(() => document.fonts.ready);
    const anchors = await page.locator("[id]").evaluateAll(nodes => nodes.map(el => el.id));
    ids.set(file, new Set(anchors));
    assert.equal(ids.get(file).size, anchors.length, file + " has duplicate IDs");
    assert.equal(await page.locator("main h1").count(), 1);
    assert.equal(await page.locator("#nav-part2 a").count(), 4);
    assert.equal(await page.locator("#loader, .page-transition.is-active").count(), 0);
    assert.ok(await page.evaluate(() => [...document.images].every(img => img.naturalWidth > 0)));
    links.push(...await page.locator("a[href]").evaluateAll(nodes => nodes.map(el => el.href)));
    await page.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
    for (const theme of ["light", "dark"]) {
      await page.emulateMedia({ colorScheme: theme });
      await page.waitForFunction(mode => document.documentElement.dataset.theme === mode, theme);
      const issues = await page.evaluate(async () => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const results = await axe.run(document, {
          runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"] },
        });
        return results.violations.map(v => [v.id, v.nodes.map(n => [n.target, n.failureSummary])]);
      });
      assert.deepEqual(issues, [], file + " " + theme);
    }
    for (const width of [320, 375, 600, 760, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 840 });
      const overflow = await page.evaluate(async () => {
        await new Promise(requestAnimationFrame);
        const targets = "section, h1, h2, h3, a, button, input, textarea, summary, figure, .explore-visual *";
        return [...document.querySelectorAll(targets)].filter(el => {
          const rect = el.getBoundingClientRect();
          return rect.width && (rect.left < -2 || rect.right > innerWidth + 2);
        }).map(el => el.className || el.textContent.trim().slice(0, 32));
      });
      assert.deepEqual(overflow, [], file + " at " + width);
    }
  }
  for (const href of new Set(links)) {
    const url = new URL(href);
    if (url.origin !== origin) continue;
    await fs.access(path.join(root, decodeURIComponent(url.pathname)));
    if (url.hash) assert.ok(ids.get(url.pathname)?.has(url.hash.slice(1)), href);
  }
});

async function stop(page,n) {
  await page.waitForFunction(index => {
    const section = document.querySelector('main [data-stop="' + index + '"]');
    return document.body.dataset.stop === String(index) && section && !section.inert &&
      getComputedStyle(section).opacity === "1";
  },n);
}
async function ready(page) {
  await page.waitForSelector('#loader',{state:'detached'});
  await page.waitForSelector('.art canvas,.art img');
}
async function scrubTo(page,n) {
  await page.locator(".track input").evaluate((slider,value)=>{
    slider.value=value*1000;
    slider.dispatchEvent(new Event("input"));
  },n);
  await stop(page,n);
}
async function visitChapters(page) {
  const entry=Number(await page.locator("body").getAttribute("data-stop"));
  for(const n of [0,1,2,3,4,5,6,entry])await scrubTo(page,n);
}
test("A phone loads only the current chapter, then reuses chapters on a return visit",async t=>{
  const page=await visit(t,390,{reducedMotion:'reduce'});
  const requests=[];
  page.on("request",request=>requests.push(new URL(request.url()).pathname));
  await page.goto(pages[0]);
  await ready(page);
  await stop(page,0);
  const chapters=()=>requests.filter(path=>path.endsWith('.html'));
  assert.deepEqual(chapters(),[pages[0]]);
  assert.equal(requests.filter(path=>path.startsWith('/assets/atmosphere/')).length,1);
  assert.ok(!requests.some(path=>path.startsWith('/page/')||path.includes('shreya-portrait')));
  await page.locator('.begin').click();
  await stop(page,1);
  assert.deepEqual(chapters(),[pages[0]]);
  for(const n of [2,1,2,6])await scrubTo(page,n);
  assert.deepEqual(chapters(),[pages[0],pages[1],pages[4]]);
  assert.equal(requests.filter(path=>path==='/page/contact.js').length,1);
  assert.ok(!requests.includes('/page/brand-brief.js'));
  await page.fill('#name','   ');
  await page.fill('#email','person@example.com');
  await page.fill('#message','Local test');
  await page.locator('.contact-submit').click();
  await page.waitForSelector('#name:invalid');
});
test("A delayed chapter and mist texture do not block the entry page or replace a draft",async t=>{
  const page=await visit(t,1280);
  let release;
  const hold=new Promise(resolve=>{release=resolve});
  const held=new Set();
  const requests=[];
  page.on("request",request=>requests.push(new URL(request.url()).pathname));
  await page.route(/\/(services\.html|mist-edge\.png)$/,async route=>{
    held.add(new URL(route.request().url()).pathname);
    await hold;
    await route.fallback();
  });
  try{
    await page.goto(pages[4],{waitUntil:"domcontentloaded"});
    await page.waitForSelector("#loader");
    await page.waitForSelector("#loader",{state:"detached",timeout:5500});
    assert.ok(await page.evaluate(()=>performance.now()>=1880));
    await stop(page,6);
    assert.deepEqual(requests.filter(path=>path.endsWith('.html')),[pages[4]]);
    assert.ok(held.has("/assets/atmosphere/mist-edge.png"));
    assert.ok(!requests.includes('/page/brand-brief.js'));
    assert.ok(!requests.includes('/assets/shreya-portrait.webp'));
    assert.equal(await page.locator('#service-index').count(),0);
    assert.ok(!requests.includes('/assets/vendor/three.min.js'));
    await page.fill('#name','Early draft');
    await Promise.all([page.waitForRequest("**/page/services.html"),page.locator('#nav-part2 a').first().hover()]);
    assert.equal(await page.locator('#service-index').count(),0);
  }finally{release()}
  await page.waitForSelector('#service-index',{state:'attached'});
  assert.equal(await page.inputValue('#name'),'Early draft');
  assert.equal(await page.locator('#name').evaluate(el=>el===document.activeElement),true);
  await page.locator('#nav-part2 a').first().click();
  await stop(page,2);
  assert.equal(requests.filter(path=>path===pages[1]).length,1);
  assert.equal(await page.locator('main h1').count(),1);
});
for(const width of [1440,375]){
  test("Story, loader, route history and contact at "+width,async t=>{
    const page=await visit(t,width,{colorScheme:"dark"});
    await page.goto(pages[0]);
    await page.waitForSelector('#loader');
    await ready(page);
    await page.locator('.theme-toggle').click();
    await page.waitForSelector('html[data-theme="light"]');
    if(width<760){
      await page.locator('.nav-toggle').click();
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('.nav-toggle').getAttribute('aria-expanded'),'false');
    }
    await page.locator('.begin').click();
    await stop(page,1);
    await page.locator('[aria-label="Previous scene"]').click();
    await stop(page,0);
    for(let i=1;i<=4;i++){
      if(width<760)await page.locator('.nav-toggle').click();
      await page.locator('#nav-part2 a').nth(i-1).click();
      await page.waitForURL(origin+pages[i]);
      await stop(page,[0,2,3,4,6][i]);
      assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
    }
    assert.ok(await page.locator('#brand-contact-form').isVisible());
    await page.goBack();
    await stop(page,4);
    await page.locator('.directory').click();
    await page.locator('.map a').first().click();
    await stop(page,0);
    await page.keyboard.press("End");
    await stop(page,6);
    await page.locator('.brand-lockup').click();
    await stop(page,0);
  });
}
test("Service to process, then to contact, without losing a draft",async t=>{
  const page=await visit(t,1440,{reducedMotion:'reduce'});
  await page.goto(pages[4]);
  await ready(page);
  await page.fill('#name','Local draft');
  await page.locator('#nav-part2 a').first().click();
  await page.locator('#service-index .list a').first().click();
  await page.waitForSelector('#reader #branding');
  await page.locator('#reader .cross').click();
  await page.waitForSelector('#reader #founder-branding');
  await page.locator('#reader .action').click();
  await stop(page,6);
  assert.equal(await page.inputValue('#name'),'Local draft');
});

test("Brand brief keeps typed answers when toggling sections and downloads all questions", async t => {
  const page = await visit(t, 1440);
  await page.goto(pages[3] + "#questions");
  await page.waitForSelector("#reader[open] #questions");
  const groups = page.locator(".question-group");
  const fields = page.locator("#questions textarea");
  assert.equal(await groups.count(), 4);
  assert.equal(await fields.count(), 17);
  await page.mouse.move(90, 600);
  await page.mouse.wheel(0, 550);
  await fields.first().click();
  await page.keyboard.type("We make coffee.");
  await page.keyboard.press("End");
  await page.keyboard.type(" Fresh every day.");
  await page.keyboard.press("Tab");
  await page.keyboard.type("Coffee drinkers");
  assert.equal(await page.locator("#answered").textContent(), "2 of 17 answered");

  // Rapidly reverse the accordion, then close it for the download.
  await groups.first().evaluate(el => {
    const summary = el.querySelector("summary");
    summary.click();
    summary.click();
    summary.click();
  });
  await page.waitForSelector(".question-group[open]", { state: "detached" });
  await page.locator(".close").click();
  await page.locator(".chapters .action").click();
  await page.waitForSelector("#reader[open] #questions");
  await page.locator('#questions a[href$="#finish"]').click();
  await page.waitForFunction(() => {
    const button = document.querySelector("#download").getBoundingClientRect();
    return button.top > 130 && button.bottom < innerHeight;
  });
  const [download] = await Promise.all([page.waitForEvent("download"), page.locator("#download").click()]);
  const text = await fs.readFile(await download.path(), "utf8");
  assert.equal(download.suggestedFilename(), "Kridant-brand-brief.txt");
  assert.match(text, /We make coffee\. Fresh every day\./);
  assert.match(text, /Coffee drinkers/);
  assert.equal(text.match(/To discuss/g).length, 15);
});

test("Enquiry validation, duplicate prevention, retry and success with a simulated endpoint", async t => {
  const page = await visit(t, 1440);
  const requests = [];
  let finish;
  const response = new Promise(resolve => { finish = resolve; });
  await page.route("https://formspree.io/**", async route => {
    requests.push(route.request().postData());
    if (requests.length === 1) await response;
    await route.fulfill({ status: requests.length === 1 ? 503 : 200, json: {} });
  });
  await page.goto(pages[4] + "#brand-contact-form");
  await ready(page);
  await stop(page,6);
  const form = page.locator("form");
  const submit = page.locator(".contact-submit");
  await page.keyboard.press("End");
  await page.waitForSelector("#name:visible");
  await submit.click();
  await page.waitForSelector("#name:focus");
  assert.ok(await page.evaluate(() =>
    document.querySelector("#name").getBoundingClientRect().top > document.querySelector("#nav").offsetHeight));
  await page.locator("#name").hover();
  assert.equal(await page.locator("html.has-pointer").count(), 0);
  await page.fill("#name", "   ");
  await page.fill("#email", "invalid");
  await page.fill("#message", "A local test");
  await submit.click();
  await page.waitForSelector("#email:invalid");
  await page.fill("#email", "test@example.com");
  await submit.click();
  await page.waitForSelector("#name:invalid");
  assert.equal(requests.length, 0);
  await page.fill("#name", "A visitor");
  await submit.click();
  await page.waitForSelector("form[aria-busy=true] button:disabled");
  await form.evaluate(el => el.requestSubmit());
  finish();
  await page.waitForSelector("form:not([aria-busy]) .contact-submit:enabled");
  assert.equal(requests.length, 1);
  assert.match(requests[0], /test@example.com/);
  assert.equal(await page.inputValue("#message"), "A local test");
  assert.match(await page.locator(".contact-form-status").innerText(), /try again/i);
  await submit.click();
  await page.waitForSelector("form:not([aria-busy]) .contact-submit:enabled");
  assert.equal(requests.length, 2);
  assert.equal(await page.inputValue("#message"), "");
  assert.match(await page.locator(".contact-form-status").innerText(), /sent/i);
});

test("Deep links open the right reader and return to the corresponding chapter", async t=>{
  for(const width of [1440,375]){
    const page=await visit(t,width,{reducedMotion:"reduce"});
    for(const [file,hash,n] of [[1,"research-analytics",2],[2,"custom-strategy",3],[3,"questions",5]]){
      await page.goto(pages[file]+"#"+hash);
      await ready(page);
      await page.waitForSelector('#reader[open] #'+hash);
      await page.keyboard.press("Escape");
      await stop(page,n);
      assert.equal(await page.locator('#reader').isVisible(),false);
    }
  }
});
test("Navigation and main content remain available without scripting", async t => {
  const page = await visit(t, 320, { javaScriptEnabled: false });
  for (const file of pages) {
    await page.goto(file);
    assert.equal(await page.locator("#loader:visible").count(), 0);
    assert.equal(await page.locator("#nav-part2 a:visible").count(), 4);
    assert.ok(await page.locator("main h1").isVisible());
  }
});

test("Custom pointer follows a mouse, highlights links and yields to native controls", async t=>{
  const page=await visit(t,1280);
  await page.goto(pages[0]);
  await ready(page);
  await page.mouse.move(318,312);
  await page.waitForSelector("html.has-pointer");
  const dot=page.locator(".pointer-dot");
  assert.deepEqual(await dot.evaluate(el=>{
    const b=el.getBoundingClientRect();
    return [b.x,b.y];
  }),[318,312]);
  await page.locator("#nav-part2 a").first().hover();
  await page.waitForSelector(".pointer-ring.interactive",{state:"attached"});
  await page.locator(".directory").click();
  await page.waitForSelector("#reader[open]");
  assert.equal(await page.locator("html.has-pointer").count(),0);
  await page.keyboard.press("Escape");
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.mouse.move(470,345);
  assert.equal(await page.locator("html.has-pointer").count(),0);
});

test("All seven stops fit between navigation and controls, including landscape phones",async t=>{
  const page=await visit(t,390,{reducedMotion:'reduce'});
  await page.goto(pages[0]);
  await ready(page);
  await visitChapters(page);
  for(const [width,height] of [[320,568],[390,844],[568,320],[844,390],[768,1024],[1024,600],[1280,720],[1920,1080]]){
    await page.setViewportSize({width,height});
    const problems=await page.evaluate(async()=>{
      const issues=[];
      const slider=document.querySelector('.track input');
      for(let n=0;n<7;n++){
        slider.value=n*1000;
        slider.dispatchEvent(new Event("input"));
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        const chapter=document.querySelector('main [data-stop="'+n+'"]');
        const content=chapter.querySelector(".copy")||chapter.querySelector('h1');
        const rect=content.getBoundingClientRect();
        const header=document.querySelector("#nav").getBoundingClientRect();
        const footer=document.querySelector(".controls").getBoundingClientRect();
        if(chapter.hidden||chapter.inert||rect.top<header.bottom-1||rect.bottom>footer.top+1||
          content.scrollHeight>content.clientHeight+2||document.documentElement.scrollWidth>innerWidth+1){
          issues.push(chapter.id);
        }
      }
      return issues;
    });
    assert.deepEqual(problems,[],width+' × '+height);
  }
});

test("Locomotive eases both wheel axes, pauses for dialogs and respects motion preferences", async t=>{
  const page=await visit(t,1280);
  await page.goto(pages[0]);
  await ready(page);
  await page.waitForSelector('html.has-scroll-smooth');
  await page.evaluate(()=>{
    window.positions=[];
    const slider=document.querySelector('.track input');
    const sample=()=>{
      if(window.positions.at(-1)!==slider.valueAsNumber) window.positions.push(slider.valueAsNumber);
      requestAnimationFrame(sample);
    };
    sample();
  });
  await page.mouse.move(300,420);
  await page.mouse.wheel(0,360);
  await page.waitForFunction(()=>window.positions.length>=5);
  await page.waitForFunction(()=>!document.documentElement.classList.contains('has-scroll-scrolling'));
  const positions=await page.evaluate(()=>window.positions);
  const track=await page.locator('[data-scroll-container]').boundingBox();
  assert.equal(await page.locator("html").getAttribute("data-scroll-direction"),"horizontal");
  assert.ok(track.x<0 && track.y===0,"the track translates only along X");
  assert.equal(positions[0],0);
  assert.ok(positions.at(-1)>100,positions.join(","));
  assert.ok(positions.every((p,i)=>!i||p>=positions[i-1]));
  await page.mouse.wheel(-400,0);
  await page.waitForFunction(()=>window.positions.at(-1)===0);
  await page.locator('.directory').click();
  await page.mouse.wheel(0,700);
  await page.waitForTimeout(250);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  assert.equal(await page.inputValue('.track input'),'0');
  await page.mouse.wheel(420,0);
  await page.waitForFunction(()=>window.positions.at(-1)>90);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForSelector('html.has-scroll-smooth',{state:'detached'});
  await page.keyboard.press('End');
  await stop(page,6);
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.waitForSelector('html.has-scroll-smooth');
  await page.fill('#name','Test name');
  await page.keyboard.press('Home');
  await page.keyboard.type('A ');
  assert.equal(await page.inputValue('#name'),'A Test name');
  await page.waitForTimeout(300);
  await stop(page,6);
});

test("Horizontal touch gestures drive Locomotive on a phone",async t=>{
  const page=await visit(t,390);
  await page.goto(pages[0]);
  await ready(page);
  await page.waitForSelector('html.has-scroll-smooth[data-scroll-direction=horizontal]');
  const session=await page.context().newCDPSession(page);
  async function swipe(from,to){
    for(let i=0;i<=6;i++){
      const x=from+(to-from)*i/6;
      await session.send('Input.dispatchTouchEvent',{
        type:i===0?'touchStart':'touchMove',touchPoints:[{x,y:390}]
      });
    }
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }
  await swipe(342,48);
  await stop(page,1);
  await page.waitForFunction(()=>document.querySelector('.track input').valueAsNumber>985);
  await swipe(48,342);
  await stop(page,0);
  await page.waitForFunction(()=>document.querySelector('.track input').valueAsNumber<15);
});

test("A short touch screen supports both reading a long list and swiping across it",async t=>{
  const page=await visit(t,375,{viewport:{width:375,height:375}});
  await page.goto(pages[1]);
  await ready(page);
  await stop(page,2);
  const panel=page.locator('#service-index .copy');
  assert.ok(await panel.evaluate(el=>el.scrollHeight>el.clientHeight));
  const session=await page.context().newCDPSession(page);
  const swipe=async (x,y,dx,dy)=>{
    for(let i=0;i<=8;i++){
      await session.send('Input.dispatchTouchEvent',{
        type:i?'touchMove':'touchStart',touchPoints:[{x:x+dx*i/8,y:y+dy*i/8}]
      });
    }
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  };
  await swipe(190,243,0,-120);
  await page.waitForFunction(()=>document.querySelector('#service-index .copy').scrollTop>0);
  assert.equal(await page.inputValue('.track input'),'2000');
  await swipe(325,185,-281,0);
  await stop(page,3);
  await page.waitForFunction(()=>Math.abs(document.querySelector('.track input').valueAsNumber-3000)<15);
});

test("Mist reveals complementary parts of adjacent chapters and reverses with the scroll",async t=>{
  const page=await visit(t,1100);
  await page.goto(pages[1]);
  await ready(page);
  await visitChapters(page);
  assert.equal(await page.locator('.chapter-smoke').count(),0);
  const scrub=async value=>page.evaluate(async value=>{
    const range=document.querySelector('.track input');
    range.value=value;
    range.dispatchEvent(new Event('input'));
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    return [...document.querySelectorAll('.stop:not([hidden])')].map(e=>({
      stop:Number(e.dataset.stop),opacity:Number(getComputedStyle(e).opacity),inert:e.inert
    }));
  },value);
  const reveal=()=>page.evaluate(()=>{
    const edge=document.querySelector('.mist-edge');
    const style=getComputedStyle(edge);
    const panels=[...document.querySelectorAll('.stop:not([hidden])')];
    return {
      active:style.display!=='none',
      x:style.getPropertyValue('--edge-x'),
      halves:panels.map(el=>getComputedStyle(el).maskImage.match(/mist-(left|right)/)?.[1]),
      moving:panels.some(el=>getComputedStyle(el).transform!=='none')
    };
  });
  for(const [width,height] of [[1100,844],[390,844],[844,390]]){
    await page.setViewportSize({width,height});
    for(let n=0;n<6;n++){
      const midpoint=await scrub(n*1000+500);
      assert.deepEqual(midpoint.map(el=>el.stop),[n,n+1]);
      assert.deepEqual(midpoint.map(el=>el.inert),[true,false]);
      assert.ok(midpoint.every(el=>el.opacity>.8));
      const mask=await reveal();
      assert.ok(mask.active&&mask.moving);
      assert.ok(Math.abs(parseFloat(mask.x)-50)<.001);
      assert.deepEqual(mask.halves,n%2?['left','right']:['right','left']);
    }
    await scrub(4000);
    assert.equal((await reveal()).active,false);
    assert.equal((await reveal()).moving,false);
  }
  const early=await scrub(2360);
  assert.ok(early[0].opacity>early[1].opacity&&early[1].opacity>0);
  const startMask=await reveal();
  assert.equal((await scrub(2640))[1].opacity,early[0].opacity);
  assert.ok(parseFloat((await reveal()).x)<parseFloat(startMask.x));
  assert.deepEqual(await scrub(2360),early);
  assert.deepEqual(await reveal(),startMask);
  await scrub(2500);
  await page.locator('.track input').dispatchEvent('change');
  await page.waitForFunction(()=>document.querySelector('.track input').valueAsNumber===3000);
  assert.deepEqual(await scrub(2000),[{stop:2,opacity:1,inert:false}]);
  await page.locator('.arrows button:last-child').click();
  await page.waitForFunction(()=>document.querySelectorAll('.stop:not([hidden])').length===2);
  await page.mouse.wheel(-800,0);
  await page.waitForFunction(()=>!document.documentElement.classList.contains("has-scroll-scrolling"));
  assert.ok(Number(await page.inputValue('.track input'))<2700);
  await page.emulateMedia({reducedMotion:"reduce"});
  assert.deepEqual(await scrub(2500),[{stop:3,opacity:1,inert:false}]);
  assert.equal((await reveal()).active,false);
  assert.equal((await reveal()).moving,false);
});
