let stopExtractionSync
// Flat records for export, grouped cards for review. Only reviewed inclusions enter the grid.
function standardReview(pack){
 const root=$('#view'), tabs=Object.keys(pack.tables), titles=['Study','QRS','Definition','Pacing','Confounders','Effects','Prediction','Bias','Eligibility']
 const states=['Not started','AI extracted','Checked by me','Query']
 const queue=papers.filter(p=>[pro,comp].includes(mine(p)?.decision)).sort((a,b)=>order(a)-order(b)||a.first_author.localeCompare(b.first_author))
 function order(p){return pack.ids.includes(p.pmid)?pack.ids.indexOf(p.pmid):100}
 const key='picm-standard-v1-'+user.id
 let cache=JSON.parse(localStorage.getItem(key)||'{}'),paper,j=0
 // Old yes/no answers are not equivalent to independent narrative and pooling decisions.
 if(!cache.eligibilityVersion){
  for(const p of queue){
   const k=p.pmid+'-8'
   if(cache[k]){
    cache[k+'-legacy']=cache[k]
    cache[k]={note:cache[k].note,status:1}
   }
  }
  cache.eligibilityVersion=2
 }
 if(cache.eligibilityVersion===2){
  for(const [i,row] of pack.tables[tabs[8]].entries()){
   const flags=cache[row[1]+'-8']
   if(flags?.[i+'-5']?.startsWith('Hold ')){
    flags[i+'-legacy']=flags[i+'-5']
    for(let c=5;c<=10;c++)delete flags[i+'-'+c]
    flags.status=1
   }
  }
  cache.eligibilityVersion=3
 }
 const name=p=>esc(p.first_author)+' '+p.year
 const records=(p,t)=>pack.tables[tabs[t]].map((r,i)=>({r,i})).filter(x=>x.i&&x.r[1]===p.pmid)
 const state=(p,t)=>cache[p.pmid+'-'+t]||{}
 const version=(p,t)=>pack.reviewVersions?.[p.pmid+'-'+t]
 const status=(p,t)=>{
  const saved=state(p,t)
  if(saved.status===2&&version(p,t)&&saved.reviewVersion!==version(p,t))return 1
  return saved.status||(order(p)<100?1:0)
 }
 const missing=(p,t)=>records(p,t).filter(({r,i})=>r.some((field,c)=>field==='Not yet extracted'&&!state(p,t)[i+'-'+c]?.trim())).length
 const count=p=>titles.slice(0,8).filter((_,i)=>status(p,i)===2).length
 const value=(r,i,c,t=j)=>state(paper,t)[i+'-'+c]?.trim()||r[c]
 const dataset='picm-62-bdfcb76', keyRev=key+'-'+dataset
 let message='Checking saved work…', syncState='busy', pending=false, running=false
 let stored=localStorage.getItem(key), meta=JSON.parse(localStorage.getItem(keyRev)||'{}')
 let delay, lastWrite=0, retries=0, checked=false, stopped=false, refresh=false
 const active=()=>!stopped&&user?.id===1
 const notice=()=>local?'':`<div class="autosave" data-state="${syncState}"><span id="saveState" aria-live="polite">${esc(message)}</span>${btn('stdsync','Sync now','light')}</div>`
 function show(kind,text){
  syncState=kind;message=text
  const el=root.querySelector('#saveState')
  if(el){el.textContent=text;el.parentNode.dataset.state=kind}
 }
 function blocked(text){
  clearTimeout(delay)
  show('blocked',text+' Export Excel from the grid before reconciling.')
 }
 function sameBrowserCopy(){
  if(localStorage.getItem(key)===stored)return true
  blocked('Another tab changed this browser’s copy. Automatic saving paused.')
  return false
 }
 function schedule(ms){
  clearTimeout(delay)
  delay=setTimeout(()=>syncReview(),ms)
 }
 function persist(){
  try{
   if(!local&&!sameBrowserCopy())return false
   const next=JSON.stringify(cache)
   localStorage.setItem(key,next);stored=next
   if(!local){
    pending=true
    if(syncState!=='blocked'){
     if(navigator.onLine){show('busy','Saving…');schedule(550)}
     else offline()
    }
   }
   return true
  }catch{
   blocked('Browser storage unavailable.')
   toast('Browser storage unavailable. Export before leaving.')
   return false
  }
 }
 function offline(){
  if(syncState!=='blocked')show('offline','Offline · edits stay on this device. Will retry.')
 }
 async function request(extra={}){
  const response=await fetch(api,{method:'POST',headers:{Authorization:'Bearer '+code,'Content-Type':'application/json'},
   body:JSON.stringify({action:'extractionState',dataset,...extra}),signal:AbortSignal.timeout(12000)})
  if(!response.ok){
   const err=new Error(await response.json().catch(()=>'Unable to sync.'))
   err.status=response.status;throw err
  }
  return response.json()
 }
 function remember(rev,snapshot){
  meta={rev,snapshot}
  localStorage.setItem(keyRev,JSON.stringify(meta))
 }
 async function syncReview(read=false){
  if(!active())return
  clearTimeout(delay)
  if(read)refresh=true
  if(running)return
  if(!navigator.onLine)return offline()
  running=true
  try{
   if(!sameBrowserCopy())return
   if(!checked||refresh){
    refresh=false
    show('busy',pending?'Saving…':'Checking saved work…')
    const remote=await request()
    if(!active()||!sameBrowserCopy())return
    const current=JSON.stringify(cache),saved=JSON.stringify(remote.payload)
    const empty=!Object.keys(cache).some(k=>/^\d+-\d$/.test(k))
    if(remote.revision<(meta.rev||0))return blocked('The server returned an older copy.')
    if(saved===current||(!remote.payload&&empty)){
     remember(remote.revision,current)
    }else if(remote.payload&&(empty||current===meta.snapshot)){
     localStorage.setItem(key,saved);stored=saved
     cache=remote.payload
     remember(remote.revision,saved)
     if(root.isConnected){
      if(paper)detail()
      else if(root.querySelector('#stdsearch'))grid()
     }
    }else if(remote.revision!==(meta.rev||0)){
     if(saved===meta.sent)remember(remote.revision,saved)
     else return blocked('Conflict · both copies have changes. Neither was replaced.')
    }
    checked=true
   }
   const snapshot=JSON.stringify(cache)
   if(snapshot!==meta.snapshot){
    pending=true
    show('busy','Saving…')
    // Leave capacity for PDFs and other requests under the shared API limit.
    const wait=lastWrite+1500-Date.now()
    if(wait>0&&!document.hidden){schedule(wait);return}
    lastWrite=Date.now()
    // Remember the exact request so a lost acknowledgement can be reconciled.
    meta.sent=snapshot
    localStorage.setItem(keyRev,JSON.stringify(meta))
    const result=await request({base:meta.rev||0,payload:JSON.parse(snapshot)})
    if(!active()||!sameBrowserCopy())return
    remember(result.revision,snapshot)
   }
   retries=0
   pending=JSON.stringify(cache)!==meta.snapshot
   if(pending||refresh)schedule(100)
   else show('ok',meta.rev?'Saved ✓ · revision '+meta.rev:'Ready · autosave on')
  }catch(err){
   if(!active())return
   checked=false
   if(err.status===409){
    if(retries++===0){schedule(150);return}
    return blocked('Conflict · another device saved first.')
   }
   if(err.name==='QuotaExceededError')return blocked('Browser storage full.')
   if(err.status>=400&&err.status<500&&err.status!==429)return blocked(err.message)
   show('offline',navigator.onLine?'Sync delayed · edits kept here. Retrying…':'Offline · edits stay on this device. Will retry.')
   schedule(Math.min(60000,2000*2**Math.min(5,retries++)))
  }finally{running=false}
 }
 function start(){
  if(local)return grid()
  stopExtractionSync?.()
  const events=new AbortController(), opts={signal:events.signal}
  stopExtractionSync=()=>{stopped=true;events.abort();clearTimeout(delay)}
  const resume=()=>{if(syncState!=='blocked'&&(pending||root.isConnected))syncReview(true)}
  const flush=()=>{if(pending&&syncState!=='blocked')syncReview()}
  window.addEventListener('online',resume,opts)
  window.addEventListener('offline',offline,opts)
  window.addEventListener('pagehide',flush,opts)
  document.addEventListener('visibilitychange',()=>document.hidden?flush():resume(),opts)
  window.addEventListener('storage',e=>{
   if(e.key===key||e.key===null)sameBrowserCopy()
  },opts)
  root.textContent='Checking saved extractions…'
  syncReview(true).finally(()=>{if(active()&&root.isConnected)grid()})
 }
 function grid(){
  paper=null
  const n=queue.filter(p=>count(p)===8).length
  root.innerHTML=`<div class="row"><h2>${n} of ${queue.length} checked</h2>${btn('stdexport','Excel ↓','black')}</div>
  <progress value="${n}" max="${queue.length}"></progress>
  <p class="muted">${queue.filter(p=>order(p)<100).length} AI drafts · 8 sections per paper · Eligibility separate<br>A dot after AI marks unextracted fields.<br>Drafts may have gaps. Check the PDF before accepting a value.<br>${local?'Changes stay in this browser. Export to keep a copy.':'Edits save automatically. Excel includes local changes.'}</p>
  ${notice()}
  <div class="xlegend">${states.map((x,k)=>`<span class="xs${k}">${x}</span>`).join('')}</div>
  <label><input type="checkbox" id="gaps" style="width:auto"> Only papers with unextracted fields</label>
  <details><summary>Review analysis eligibility</summary><div class="fastanalysis">${queue.map((p,k)=>order(p)<100?`<button data-k="${k}" data-t="8">${name(p)}</button>`:'').join('')}</div>
  </details><input id="stdsearch" type="search" placeholder="Search author, title or PMID" aria-label="Search papers">
  <div class="xgrid"><table><thead><tr><th>Paper</th>${titles.map(x=>'<th>'+x+'</th>').join('')}</tr></thead><tbody></tbody></table></div>`
  const list=()=>root.querySelector('tbody').innerHTML=queue.map((p,k)=>{
   if(![p.first_author,p.title,p.year,p.pmid].join(' ').toLowerCase().includes($('#stdsearch').value.trim().toLowerCase()))return ''
   const gaps=titles.map((_,t)=>missing(p,t))
   if($('#gaps').checked&&!gaps.some(Boolean))return ''
   return `<tr><th><button data-k="${k}" data-t="${order(p)<100?5:0}">${name(p)}</button><div class="muted">${count(p)}/8 checked</div></th>${titles.map((x,t)=>`<td><button data-k="${k}" data-t="${t}" aria-label="${name(p)} ${x}" class="xs${status(p,t)}">${['—','AI','✓','?'][status(p,t)]}${gaps[t]?' ·':''}</button></td>`).join('')}</tr>`
  }).join('')
  $('#stdsearch').oninput=list;$('#gaps').onchange=list;list()
 }
 const headings=[['Sample','RV n','Events','Outcome'],['Group','n','Value','Spread type','Spread'],['Outcome','Fall','Final LVEF'],['Group','Burden %','Follow-up'],['Group','Value','Unit'],['Measure','Adjustment','Estimate','95% CI','P'],['Cut-off','Metric','Value','95% CI'],['Domain','Judgement'],['Comparison','AI recommendation','Decision']]
 const decisions=['Include','Sensitivity analysis only','Exclude']
 function assessment({r,i}){
  const response=value(r,i,10),decision=value(r,i,5),narrative=r[2]==='Narrative synthesis'
  const pages=[...new Set(Array.from(r.at(-4).matchAll(/p\. (\d+)/g),m=>m[1]))]
  const options=narrative?decisions.filter(d=>d!==decisions[1]):decisions
  const dropdown=(c,label,choices)=>`<label>${esc(label)}<select data-edit="${i}-${c}" data-ids="${i}">${choices.map(o=>`<option ${o===value(r,i,c)?'selected':''}>${esc(o)}</option>`).join('')}</select></label>`
  const checks=['Second person verified the numbers','Cohort overlap checked','Units verified','Outcome verified']
  return `<article class="xcard assess" data-analysis="${i}">
   <b>${esc(r[2])}</b>
   <div><span class="rec rec${decisions.indexOf(r[3])}">AI · ${esc(r[3])}</span></div>
   <p>${esc(r[4])}</p>
   <details><summary>Evidence</summary><blockquote style="white-space:pre-line">${esc(r.at(-4))}</blockquote><div class="xlegend">${pages.map(n=>btn('stdpdf'+n,'PDF p. '+n,'light')).join('')}</div></details>
   <div class="answerpair" role="group" aria-label="${esc(r[2])}">${['Agree','Disagree'].map(a=>`<button data-response="${a}" data-row="${i}" aria-pressed="${response===a}">${a}</button>`).join('')}</div>
   ${response==='Disagree'?dropdown(5,'My decision',['Pending',...options.filter(o=>o!==r[3])]):''}
   ${!narrative&&decisions.slice(0,2).includes(decision)?`<details><summary>Before pooling · ${checks.filter((_,c)=>value(r,i,c+6)==='Yes').length}/4 verified</summary>${checks.map((label,c)=>dropdown(c+6,label,['Pending','Yes','No','Query'])).join('')}</details>`:''}
  </article>`
 }
 function detail(){
  const entries=records(paper,j),head=pack.tables[tabs[j]][0],v=state(paper,j)
  const by={},models={}
  const get=(x,k)=>value(x.r,x.i,head.indexOf(k))
  for(const x of entries){
   const g=[paper.title,get(x,'Predictor')+' / '+get(x,'Timing'),'Study endpoint','Exposure and follow-up',get(x,'Characteristic'),get(x,'Predictor')+' / '+get(x,'Timing')+(get(x,'Unit')==='NA'?'':' / '+get(x,'Unit')),get(x,'Predictor')+' / '+get(x,'Timing'),get(x,'Tool'),'Analysis decisions'][j]
   ;(by[g]??=[]).push(x)
   if(j===5&&get(x,'Adjustment')==='Adjusted')(models[get(x,'Model')]??=[]).push(x)
  }
  function input(x,c,shared=false){
   const k=head[c],id=x.i+'-'+c,opts=j===8?['Pending','Yes','No','Query']:shared&&k!=='Other covariates'?['Yes','No','unclear','NR','NA']:null
   const attr=`data-edit="${id}" data-ids="${shared?models[get(x,'Model')].filter(y=>y.r[c]!=='NA').map(y=>y.i).join(','):x.i}" aria-label="${esc(k)}"`
   return `<div class="xpair"><div><small>${esc(k)}</small><br>${esc(x.r[c])}</div>${opts?`<select ${attr}><option value="">Unchanged</option>${opts.map(o=>`<option ${v[id]===o?'selected':''}>${o}</option>`).join('')}</select>`:`<textarea rows="1" placeholder="Unchanged" ${attr}>${esc(v[id])}</textarea>`}</div>`
  }
  function edit(x){
   const r=x.r,q=r.at(-4),pages=[...new Set(Array.from(q.matchAll(/p\. (\d+)/g),m=>m[1]))]
   const loc=r.at(-5)
   const label=[r[9],r[3],r[2],r[2],r[3],r[4]+(r[14]?.startsWith('Logistic')||r[14]==='Univariable'?'':' / '+r[14]),r[2],r[3],r[2]][j]
   return `<details><summary>${esc(label)}${r.some((v,c)=>v==='Not yet extracted'&&value(r,x.i,c)==='Not yet extracted')?' · Missing fields':''} · ${j===8?'Decision':'Source & corrections'}${Object.keys(v).some(k=>k.startsWith(x.i+'-')&&v[k])?' ✓':''}</summary>
    ${j===8?'<p>'+esc(r[4])+'</p>':`<b>${esc(loc)}</b><blockquote style="white-space:pre-line">${esc(q)}</blockquote><div class="xlegend">${pages.map(n=>btn('stdpdf'+n,'PDF p. '+n,'light')).join('')}${loc.startsWith('PMC')?'<a target="_blank" rel="noopener" href="https://pmc.ncbi.nlm.nih.gov/articles/PMC11140723/#T'+(loc.endsWith('2')?'2':'3')+'">PMC table ↗</a>':''}</div>`}
    <div class="xpair"><small>AI draft</small><small>My correction</small></div>
    ${head.map((k,c)=>c>=(j===8?5:2)&&c<head.length-5&&!(j===5&&c>=21&&c<=29&&get(x,'Adjustment')==='Adjusted')?input(x,c):'').join('')}</details>`
  }
  function card([label,items]){
   const cells=x=>headings[j].map(k=>{
    let a=get(x,k)
    if(k==='95% CI')a=[get(x,'Lower CI'),get(x,'Upper CI')].join('–').replace('NR–NR','NR').replace('NA–NA','NA')
    if(k==='Adjustment')a=({Unadjusted:'Unadj.',Adjusted:'Adj.'})[a]||a
    if(k==='P'&&get(x,'P sign')==='<')a='<'+a
    if(k==='95% CI'&&typeof get(x,'Lower CI')==='number')a=[get(x,'Lower CI'),get(x,'Upper CI')].map(v=>Number.isFinite(+v)?(+v).toFixed(Math.max(2,String(v).split('.')[1]?.length||0)):v).join('–')
    if(k==='Value'&&get(x,'Operator')==='<')a='<'+a
    if(k==='Spread'&&['IQR','Range'].includes(get(x,'Spread type')))a=get(x,'Low')+'–'+get(x,'High')
    return '<td>'+esc(a)+'</td>'
   }).join('')
   return `<article class="xcard"><b>${esc(label)}</b><table class="std ${j===5?'fx':''}"><thead><tr>${headings[j].map(k=>'<th>'+esc(k==='Adjustment'?'Model':k==='AI recommendation'?'AI':k)+'</th>').join('')}</tr></thead><tbody>${items.map(x=>`<tr data-line="${x.i}">${cells(x)}</tr>`).join('')}</tbody></table>${items.map(edit).join('')}</article>`
  }
  const all=Object.entries(by),main=all.filter(([,xs])=>j!==5||xs.some(x=>['Paced QRS','Native QRS','Scar score'].includes(x.r[2])&&x.r[13]==='All'&&x.r[14]!=='Threshold'||x.r[14]==='Correlation'||x.r[14]?.startsWith('Post Cox')))
  if(!main.length&&all.length)main.push(all[0])
  const extra=all.filter(g=>!main.includes(g))
  const gaps=missing(paper,j)
  const warnings=(pack.warnings[paper.pmid]||'').split(' · ')[0]+(gaps?' · '+gaps+' rows with missing fields here.':'')
  root.innerHTML=`<div class="row">${btn('stdgrid','‹ Grid','light')}<b>${name(paper)}</b><span class="xs${status(paper,j)}">${states[status(paper,j)]}</span></div>
   ${notice()}
   <select id="stdtab" aria-label="Section">${tabs.map((n,t)=>`<option value="${t}" ${j===t?'selected':''}>${n} · ${states[status(paper,t)]}</option>`).join('')}</select>
   ${!entries.length?'<article>Not yet extracted.</article>':`
   <p class="xwarn">${esc(warnings)}</p>
   <div class="row">${btn('stdpdf1','Open PDF','light')}${local?'<a href="https://realikechukwu.github.io/picm-screening/" target="_blank" rel="noopener">Ask ChatGPT in app ↗</a>':btn('stdask','Ask ChatGPT','black')}</div>
   <details><summary>Paper and codes</summary>${esc(paper.title)}<p>NR = not reported, NA = not applicable, unclear = ambiguous. Empty corrections keep the AI value. Not yet extracted means this field still needs a source check. Evidence is matched to the row and can be incomplete.</p></details>
   ${j===8?`<p class="muted">Mean difference compares average QRS duration in milliseconds between patients with and without the outcome. First paced is after implantation. Native is before implantation.</p>
   <p class="muted">Agree adopts the AI recommendation. Narrative synthesis can accompany pooling. Marking this section checked does not clear a result for pooling.</p>
   ${entries.map(assessment).join('')}`:main.map(card).join('')}
   ${extra.length?`<details><summary>Additional results (${extra.reduce((a,b)=>a+b[1].length,0)})</summary>${extra.map(card).join('')}</details>`:''}
   ${Object.entries(models).map(([model,xs])=>`<details><summary>Adjustment · ${esc(model)}</summary><p>Shared across this model. NA excludes the predictor itself.</p>${head.map((k,c)=>{const x=xs.find(y=>y.r[c]!=='NA');return c>=21&&c<=29&&x?input(x,c,true):''}).join('')}</details>`).join('')}
   <label>Reviewer note<textarea id="stdnote">${esc(v.note??entries[0]?.r.at(-2))}</textarea></label>
   <div class="decisions">${btn('stdquery','Query','light')}${btn('stdcheck',j===8?'Checked':'Checked & next','black')}</div>`}`
  $('#stdtab').onchange=e=>{j=+e.target.value;detail()}
  root.oninput=e=>{
   const el=e.target
   if(!paper||!el.matches('[data-edit],#stdnote'))return
   const r=cache[paper.pmid+'-'+j]??={}
   if(el.id==='stdnote')r.note=el.value
   else for(const id of el.dataset.ids.split(',')){
    const c=el.dataset.edit.split('-')[1]
    r[id+'-'+c]=el.value
   }
   if(j===8&&el.dataset.edit?.endsWith('-5')){
    const row=el.dataset.ids
    for(const c of [6,7,8,9])delete r[row+'-'+c]
   }
   if(j<8&&el.dataset.edit){
    const flags=cache[paper.pmid+'-8']
    if(flags){
     for(const {i} of records(paper,8))for(const c of [5,6,7,8,9,10])delete flags[i+'-'+c]
     flags.status=1
    }
   }
   if(r.status===2){r.status=1;root.querySelector('.row span').textContent=states[1];root.querySelector('.row span').className='xs1';$('#stdtab').selectedOptions[0].textContent=tabs[j]+' · '+states[1]}
   persist()
   if(el.dataset.edit){
    const id=+el.dataset.edit.split('-')[0]
    const item=entries.find(x=>x.i===id)
    const line=root.querySelector('[data-line="'+id+'"]')
    if(line&&item){
     const tmp=document.createElement('div');tmp.innerHTML=card(['',[item]])
     line.innerHTML=tmp.querySelector('tbody tr').innerHTML
    }
   }
  }
  root.onchange=e=>{
   if(!e.target.dataset.edit||e.target.tagName==='TEXTAREA')return
   const y=window.scrollY,open=[...root.querySelectorAll('details')].map(d=>d.open)
   detail();root.querySelectorAll('details').forEach((d,i)=>d.open=!!open[i]);window.scrollTo(0,y)
  }
  window.scrollTo(0,0)
 }
 root.onclick=async e=>{
  const b=e.target.closest('button');if(!b)return
  const a=b.dataset.act||''
  if(b.dataset.k){paper=queue[+b.dataset.k];j=+b.dataset.t;return detail()}
  if(b.dataset.response){
   const i=Number(b.dataset.row), r=cache[paper.pmid+'-8']??={}
   const card=b.closest('article'),top=card.getBoundingClientRect().top
   const vote=r[i+'-10']===b.dataset.response?'Pending':b.dataset.response
   r[i+'-10']=vote
   r[i+'-5']=vote==='Agree'?pack.tables[tabs[8]][i][3]:'Pending'
   for(const c of [6,7,8,9])delete r[i+'-'+c]
   if(r.status===2)r.status=1
   persist();detail()
   window.scrollBy(0,root.querySelector('[data-analysis="'+i+'"]').getBoundingClientRect().top-top)
   return
  }
  if(a==='stdgrid')return grid()
  if(a==='stdask')return ask(paper,tabs[j])
  if(a.startsWith('stdpdf'))return pdf(paper,+a.slice(6))
  if(a==='stdcheck'&&missing(paper,j)){
   toast('Complete missing fields first. Use NR, NA or unclear where appropriate, or mark Query.')
   return
  }
  if(a==='stdcheck'||a==='stdquery'){
   const r=cache[paper.pmid+'-'+j]??={}
   if(j===8&&a==='stdcheck'){
    const pending=records(paper,j).find(({r,i})=>!decisions.includes(value(r,i,5))||value(r,i,10)==='Pending')
    if(pending){
     root.querySelector('[data-analysis="'+pending.i+'"]').scrollIntoView({block:'center'})
     return toast('Agree or choose an alternative for each analysis.')
    }
   }
   r.status=a==='stdquery'?3:2
   if(version(paper,j))r.reviewVersion=version(paper,j)
   if(!persist())return
   if(j===8)return grid()
   j++;return detail()
  }
  if(a==='stdsync'&&!local)return syncReview(true)
  if(a==='stdexport'){
   b.disabled=true
   try{await exportReview(pack,queue,cache,status)}catch(err){toast(err.message)}finally{b.disabled=false}
  }
 }
 start()
}
async function exportReview(pack,queue,cache,status){
 if(queue.length!==pack.ids.length||queue.some(p=>!pack.ids.includes(p.pmid)))throw Error('Included reports have changed. Refresh the extraction dataset before exporting.')
 const zip=await ZipLib.loadAsync(pack.template,{base64:true})
 const letters=n=>n>26?letters(Math.floor((n-1)/26))+letters((n-1)%26+1):String.fromCharCode(64+n)
 for(const [t,table] of Object.values(pack.tables).entries()){
  const file='xl/worksheets/sheet'+(t+1)+'.xml'
  const doc=new DOMParser().parseFromString(await zip.file(file).async('string'),'application/xml')
  const ns=doc.documentElement.namespaceURI
  const cells=new Map([...doc.getElementsByTagNameNS(ns,'c')].map(c=>[c.getAttribute('r'),c]))
  table.slice(1).forEach((r,k)=>{
   const p=queue.find(x=>x.pmid===r[1])
   if(!p)throw Error('Inclusion list changed. Refresh the extraction pack before exporting.')
   const v=cache[p.pmid+'-'+t]||{},changes=[]
   function update(i,x){
    const c=cells.get(letters(i+2)+(k+6))
    if(!c)throw Error('Missing export cell '+i)
    const numeric=typeof r[i]==='number'&&/^-?\d+(\.\d+)?$/.test(x)
    c.setAttribute('t',numeric?'n':'inlineStr')
    const a=doc.createElementNS(ns,numeric?'x:v':'x:is')
    if(numeric)a.textContent=x
    else{const b=doc.createElementNS(ns,'x:t');b.textContent=x;a.append(b)}
    c.replaceChildren(a)
   }
   r.forEach((x,c)=>{
    const y=v[(k+1)+'-'+c]?.trim()
    if(y){changes.push(table[0][c]+' ['+x+'] → '+y);update(c,y)}
   })
   if(v.status)update(r.length-3,['Not started','AI extracted','Checked by me','Query'][status(p,t)])
   if(v.note!==undefined)update(r.length-2,v.note)
   if(changes.length)update(r.length-1,changes.join('\n'))
   if(changes.length||v.note){
    const row=cells.get('B'+(k+6)).parentNode
    row.setAttribute('customHeight','1')
    row.setAttribute('ht',Math.min(405,Math.max(+row.getAttribute('ht'),24*(changes.length+Math.ceil((v.note||'').length/14)+1))))
   }
  })
  zip.file(file,new XMLSerializer().serializeToString(doc))
 }
 const a=document.createElement('a');a.download='PICM-review.xlsx'
 a.href=URL.createObjectURL(await zip.generateAsync({type:'blob',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}))
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
