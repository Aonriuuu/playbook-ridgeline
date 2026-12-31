/* Ridgeline • daily planning. Scores are editable planning conventions, not physiological limits. */
const MuscleMap=(()=>{
const names={chest:'Chest',back:'Back',shoulders:'Shoulders',biceps:'Biceps',triceps:'Triceps',grip:'Forearms',core:'Core',glutes:'Glutes',quads:'Quads',hams:'Hamstrings',calves:'Calves',abductors:'Abductors',adductors:'Adductors'}
const scale=['#ffffff','#55df90','#ffe258','#ff983c','#ff494e','#bd81ff']
const labels=['None','Light','Moderate','Recovery check','High','Very high']
const band=n=>n===0?0:n<3?1:n<5?2:n<7?3:n<9?4:5
const rules=[
 [/hip abduction/,{abductors:1}],
 [/hip adduction/,{adductors:1}],
 [/squat|leg press/,{quads:1,glutes:.5}],
 [/romanian/,{hams:1,glutes:1,grip:.25,back:.25}],
 [/leg curl/,{hams:1}],
 [/hip thrust|bridge/,{glutes:1,hams:.5}],
 [/row|pulldown/,{back:1,biceps:.5,grip:.25,shoulders:.25}],
 [/lateral raise|reverse pec|rear delt/,{shoulders:1}],
 [/shoulder press/,{shoulders:1,triceps:.5}],
 [/chest press|incline|floor press|bench press/,{chest:1,shoulders:.25,triceps:.5}],
 [/pec deck|chest fly/,{chest:1}],
 [/calf/,{calves:1}],
 [/curl/,{biceps:1,grip:.25}],
 [/triceps/,{triceps:1}]
]
function score(plan){
 const groups=Object.fromEntries(Object.keys(names).map(g=>[g,{total:0,parts:[]}]))
 function add(name,n,weights){
  if(!n)return
  for(const [g,w] of Object.entries(weights||{})){
   groups[g].total+=n*w
   groups[g].parts.push([name,n*w])
  }
 }
 for(const [name,n] of plan)add(name,n,rules.find(([r])=>r.test(name.toLowerCase()))?.[1])
 add('Plank',1,{core:1})
 add('Wall sit',1,{quads:1,glutes:.25})
 add('90° chin-up hold',1,{back:.5,biceps:.5,grip:.5})
 return groups
}
function region(n){
 for(const [r,key] of [
 [/pectoral/,'chest'],[/deltoid|infraspinatus|supraspinatus|teres minor|subscapularis/,'shoulders'],
 [/trapezius|latissimus|teres major|rhomboid|spinalis thoracis|multifidus|longissimus|iliocostalis|thoracolumbar/,'back'],
 [/biceps brachii|brachialis|coracobrachialis/,'biceps'],[/triceps brachii|anconeus/,'triceps'],
 [/brachioradialis|carpi|pronator|supinator|palmaris|extensor digitorum$|digitorum superficialis|digitorum profundus/,'grip'],
 [/abdominis|oblique|serratus anterior|quadratus lumborum/,'core'],[/gluteus medius|gluteus minimus|tensor fasciae/,'abductors'],[/adductor (longus|brevis|magnus|minimus)|gracilis|pectineus/,'adductors'],[/gluteus maximus/,'glutes'],
 [/vastus|rectus femoris/,'quads'],[/biceps femoris|semitendinosus|semimembranosus/,'hams'],
 [/gastrocnemius|soleus|plantaris/,'calves']
 ])if(r.test(n.toLowerCase()))return key
 return 'other'
}
function alternative(j,base){
 const options=[[squat,legPress],[supportedRow,pulldown],[hinge,curl],[press,incline],[lateral,rear],[calf,seatedCalf],[biceps,cableCurl],[triceps,overhead],[hipOut,sideOut],[hipIn,sideIn]]
 return options[j].find(l=>l[0]!==base[0])
}
function balance(entry,prefs={}){
 const base=balanced[entry.plan],defaults=doses[entry.dose],notes=[]
 const draft=base.map((l,j)=>[l[0],prefs.sets?.[j]??defaults[j],l[2],l[3]])
 const plan=draft.map(l=>l.slice())
 const initial=score(draft)
 const limit=prefs.recovered?7:5
 // Remove the largest contributor to a red or purple group, then restore any missing target.
 for(const g of Object.keys(names)){
  const load=score(plan)[g]
  if(load.total<7)continue
  const item=load.parts.sort((a,b)=>b[1]-a[1]).find(([name])=>plan.some(l=>l[0]===name))
  if(!item)continue
  const j=plan.findIndex(l=>l[0]===item[0])
  plan[j][1]=0
  notes.push('Removed '+item[0]+' for '+names[g].toLowerCase()+' load.')
 }
 for(let j=0;j<plan.length;j++){
  if(plan[j][1])continue
  // Keep the existing movement slots so logs, pairs and timers retain their meaning.
  const replacement=draft[j][1]?alternative(j,base[j]):base[j]
  plan[j]=[replacement[0],1,replacement[2],replacement[3]]
  notes.push('Added 1 set of '+replacement[0]+' to keep the movement covered.')
 }
 for(let pass=0;pass<80;pass++){
  const groups=score(plan)
  const g=Object.keys(names).find(k=>groups[k].total>=limit)
  if(!g)break
  const part=groups[g].parts.sort((a,b)=>b[1]-a[1]).find(([name])=>plan.some(l=>l[0]===name&&l[1]>1))
  if(!part)break
  plan.find(l=>l[0]===part[0])[1]--
 }
 for(let j=0;j<plan.length;j++)if(plan[j][0]===draft[j][0]&&plan[j][1]<draft[j][1])notes.push(plan[j][0]+' · '+draft[j][1]+' → '+plan[j][1]+' sets.')
 return {draft,initial,plan,notes,groups:score(plan)}
}
function editable(entry){return entry.program==='full3'&&!entry.done&&!entry.mapPlan&&!hasSets(entry)}
function resolve(entry){
 if(entry.mapPlan)return entry.mapPlan
 if(!editable(entry))return null
 const prefs=entry===log?db.mapSettings?.[id]:null
 return balance(entry,prefs?.recovered&&offset!==0?{...prefs,recovered:false}:prefs).plan
}
function freeze(k,v){
 if((k==='done'||(v&&/^e[0-9]+[wrcs]$/.test(k)))&&!log.mapPlan&&editable(log))log.mapPlan=resolve(log)
}
let viewer,panel,chosen='chest',selectedName='',draft,proposed,preview=false,loading
const get=q=>panel.querySelector(q)
const fmt=n=>Number(n.toFixed(2))
function select(g,name=''){
 if(!names[g])return
 chosen=g;selectedName=name;paint()
}
function paint(){
 const groups=preview?proposed.initial:proposed.groups
 const colors={}
 get('.regionList').innerHTML=Object.entries(groups).map(([g,m])=>{
  colors[g]=scale[band(m.total)]
  return '<button data-group="'+g+'" aria-pressed="'+(chosen===g)+'"><i style="background:'+colors[g]+'"></i>'+names[g]+'<b>'+fmt(m.total)+'</b></button>'
 }).join('')
 viewer?.paint(colors,chosen)
 const m=groups[chosen]
 get('.muscleInfo').innerHTML='<b>'+names[chosen]+' · '+labels[band(m.total)]+'</b><small>'+esc(selectedName)+'</small>'+m.parts.map(([l,n])=>'<div>'+esc(l)+' <b>+'+fmt(n)+'</b></div>').join('')+(m.total?'':'No planned work')
}
function recalc(){
 proposed=editable(log)?balance(log,draft):{groups:score(sessionPlan(log)),notes:[],plan:sessionPlan(log)}
 get('.changes').textContent=!editable(log)?'Saved plan · Edits lock once you log a lift.':proposed.notes.join(' ')||'All major groups covered within your settings.'
 get('.total').textContent=(preview?'Requested · ':'Planned · ')+(preview?proposed.draft:proposed.plan).reduce((s,l)=>s+l[1],0)+' lifting sets + 3 holds'
 get('.limit').hidden=offset!==0||!editable(log)||!Object.values(proposed.initial||{}).some(m=>m.total>=5&&m.total<7)
 paint()
}
async function open(){
 if(!panel){
  panel=document.createElement('dialog')
  panel.id='mapDialog'
  document.body.append(panel)
  panel.innerHTML=`<div class="line mapHead"><div><small class="mapDate"></small><h2>Muscle map</h2></div><button data-close>Close ×</button></div>
  <div class="mapBody"><div>
  <div class="modelStage"><div class="mapCanvas">Loading anatomy…</div><div class="camera"><button data-turn="0">Front</button><button data-turn="1.57">Side</button><button data-turn="3.14159">Back</button></div></div>
  <div class="zoom"><button data-zoom="0">Full body</button><button data-zoom="1">Upper</button><button data-zoom="-1">Lower</button></div>
  <small>Drag to rotate · Tap a muscle for its exercises</small>
  <div class="legend"></div><div class="muscleInfo"></div></div>
  <div><b class="total"></b><div class="regionList"></div>
  <div class="limit"><label><input type="checkbox" id="readyMap"> I feel recovered and pain-free in all orange groups today.</label></div>
  <p class="changes"></p><div class="editMap"><div class="mode"><button data-view="adjusted">Adjusted</button><button data-view="draft">Before adjustments</button></div>
  <small>Requested sets · Adjustments are applied automatically. Confirm the final plan above.</small><div class="adjust"></div><button class="primary" data-apply>Apply to this day</button></div>
  <details><summary>How colors work</summary><p>Planning estimate only. A primary set adds 1, an assist adds 0.25 or 0.5. Each hold counts once. PT, warm-ups and stretches stay separate. Gray marks anatomy outside the scored groups.</p><p>White adds coverage. Orange trims sets unless you confirm recovery. Red and purple remove a contributing lift and fill its slot with lighter work. Stop painful moves even if the color is green.</p><small>Écorché by Charleeh, based on BodyParts3D and Z-Anatomy. Grouped and colored under CC BY-SA 4.0. <a href="Anatomy-Credits.md" target="_blank">Credits</a></small></details></div></div>`
  get('.legend').innerHTML=['0','&gt;0–&lt;3','3–&lt;5','5–&lt;7','7–&lt;9','9+'].map((n,j)=>'<span><i style="background:'+scale[j]+'"></i>'+n+'</span>').join('')
  panel.onclick=e=>{
   const b=e.target.closest('button')
   if(!b)return
   const d=b.dataset
   if('close'in d)panel.close()
   if(d.group)select(d.group)
   if(d.turn)viewer?.spin(+d.turn)
   if(d.zoom)viewer?.focus(+d.zoom)
   if(d.view){preview=d.view==='draft';mode();recalc()}
   if(d.delta){
    const j=+d.slot
    draft.sets[j]=Math.max(0,Math.min(9,draft.sets[j]+Number(d.delta)))
    get('#qty'+j).textContent=draft.sets[j]
    draft.recovered=false;get('#readyMap').checked=false;recalc()
   }
   if('apply'in d&&editable(log)){
    db.mapSettings??={};db.mapSettings[id]=draft
    log.stepCount=10+proposed.plan.reduce((t,l)=>t+l[1],0)
    save();panel.close();render()
   }
  }
  get('#readyMap').onchange=e=>{draft.recovered=e.target.checked;recalc()}
 }
 const canEdit=editable(log)
 const prefs=db.mapSettings?.[id]
 draft={sets:(doses[log.dose]||[]).map((n,j)=>prefs?.sets?.[j]??n),recovered:offset===0&&!!prefs?.recovered}
 preview=false;mode()
 get('.mapDate').textContent='Full body '+'ABC'[i]+' · '+id+' · Planned'
 get('.editMap').hidden=!canEdit
 get('#readyMap').checked=draft.recovered
 get('.adjust').innerHTML=canEdit?balanced[i].map(([name],j)=>'<div><span>'+name+'</span><button data-slot="'+j+'" data-delta="-1" aria-label="Remove set of '+name+'">−</button><b id="qty'+j+'">'+draft.sets[j]+'</b><button data-slot="'+j+'" data-delta="1" aria-label="Add set of '+name+'">+</button></div>').join(''):''
 panel.showModal();panel.scrollTop=0;recalc()
 try{
  loading??=new Promise((ok,fail)=>{const s=document.createElement('script');s.src='anatomy-viewer.js';s.onload=ok;s.onerror=fail;document.head.append(s)}).then(()=>window.ridgeViewer(get('.mapCanvas'),region,select))
  viewer=await loading;viewer.spin(0);viewer.focus(0);paint()
 }catch(err){get('.mapCanvas').textContent='3D unavailable. See the muscle list below.';console.error(err)}
}
function mode(){panel.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',(b.dataset.view==='draft')===preview))}
return {open,resolve,freeze,balance,score,band}
})()
