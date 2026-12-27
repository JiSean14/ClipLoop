// node use.js <folder for pictures> <address> step step ...     First: build.sh, then serve.js
// Steps: a label or words to tap ("label>2" is the third), "wait:3" seconds, "skip:300" jumps 300 s ahead, "left", "right" or
// "up" for how the phone is held, "type:words", "tap:x,y", "drag:x,y,dx,dy", "back", "shot:name".
// The address can ask for trouble: /?empty no clips, ?full no space, ?low battery, ?ask or ?refuse the camera, ?camfail.
// VP=360x640 sets the size of the screen. The default is the user's Honor X9d.
const {chromium}=require('playwright'),fs=require('fs');
const M=__dirname+'/../../../../mobile/node_modules/@expo-google-fonts/dm-sans/';
const css=[['Regular','400Regular'],['Medium','500Medium'],['SemiBold','600SemiBold']].map(([n,f])=>`@font-face{font-family:DMSans-${n};src:url(data:font/ttf;base64,${fs.readFileSync(M+f+'/DMSans_'+f+'.ttf').toString('base64')})}`).join('');
const [dir,url,...steps]=process.argv.slice(2);fs.mkdirSync(dir,{recursive:true});
(async()=>{const b=await chromium.launch();const p=await(await b.newContext({deviceScaleFactor:+(process.env.DSF||1),viewport:{width:+(process.env.VP||"369x728").split("x")[0],height:+(process.env.VP||"369x728").split("x")[1]}})).newPage();
p.on('dialog',d=>{console.log('QUESTION ON SCREEN:',d.message());d.accept()});p.on('pageerror',e=>console.log('page error',e.message.slice(0,120)));
const skips=steps.some(s=>s.startsWith('skip:'));if(skips)await p.clock.install();
await p.exposeFunction('openPage',async()=>null);
await p.goto('http://localhost:8099'+url);await p.addStyleTag({content:css});await p.waitForTimeout(1500);if(skips)await p.clock.runFor(1500);
let n=0;for(const s of steps){try{const [k,v]=s.split(/:(.*)/);
if(k==='wait')await p.waitForTimeout(v*1000);else if(k==='skip'){for(let i=0;i<+v;i+=5)await p.clock.runFor(5000)}else if(['left','right','up'].includes(s))await p.evaluate(h=>window.hold(h),s);
else if(k==='type')await p.keyboard.type(v);else if(k==='drag'){const[x,y,dx,dy,hold]=v.split(',');await p.mouse.move(+x,+y);await p.mouse.down();for(let i=1;i<=10;i++){await p.mouse.move(+x+dx*i/10,+y+dy*i/10);await p.waitForTimeout(16)}if(hold){await p.waitForTimeout(200);await p.screenshot({path:`${dir}/${hold}.png`})}await p.evaluate(()=>{const no=e=>{e.stopPropagation();e.preventDefault()};addEventListener('click',no,true);setTimeout(()=>removeEventListener('click',no,true),200)});await p.mouse.up();await p.waitForTimeout(900)}else if(k==='tap'){const[x,y]=v.split(',');await p.mouse.click(+x,+y);await p.waitForTimeout(800)}else if(s==='back')await p.goBack();else if(k==='shot'){await p.waitForTimeout(400);await p.screenshot({path:`${dir}/${v}.png`});console.log('saved',v)}
else{const[t,i]=s.split('>');const l=p.getByLabel(t,{exact:true});const e=(await l.count())?l.nth(+(i??0)):p.getByText(t,{exact:true}).last();await e.click({timeout:3000})}
await p.waitForTimeout(400);if(skips)await p.clock.runFor(500)}catch(e){console.log('COULD NOT:',s,'-',e.message.split('\n')[0].slice(0,100))}}
console.log('WORDS ON SCREEN:',(await p.locator('body').innerText()).replace(/\s*\n\s*/g,' | ').slice(0,900));await b.close()})()
