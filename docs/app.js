const $=s=>document.querySelector(s), main=$('main'), modal=$('dialog')
const api='https://picm-screening-v2.ikechukwu-chukwudi.workers.dev'
const local=!!$('#pack')
let papers=local?JSON.parse($('#pack').textContent):[], user=local?{name:'Preview',id:0,votes:JSON.parse(localStorage.picmPreview||'[]')}:null
let code='',i=0,tab='Screen',filter='All',search='',busy=false,serial=0
const reasons=['design ineligible','population ineligible','no eligible ECG predictor','no ECG-outcome analysis','outcome ineligible','CSP/CRT response only']
const [pro,comp,ex,maybe]=['Include prognosis','Include companion','Exclude','Awaiting clarification']
const paths={user:'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M4 21a8 7 0 0 1 16 0',back:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',close:'M6 6l12 12M6 18L18 6',yes:'M4 12l5 5L20 6',up:'M12 16V2M6 8l6-6 6 6M4 14v7h16v-7',right:'M3 12h17m-7-7 7 7-7 7',lock:'M5 10h14v11H5ZM8 10V7a4 4 0 0 1 8 0v3',maybe:'M8 8a4 4 0 1 1 6 3.5Q12 13 12 15M12 19v.5'}
const icon=k=>`<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const btn=(a,t,c='')=>`<button type="button" class="${c}" data-act="${a}">${t}</button>`
const current=()=>papers[i], votes=p=>user.votes.filter(v=>v.pmid===p.pmid), mine=p=>votes(p).find(v=>v.reviewer===user.id)
const match=(p,v)=>p.decision===v.decision&&(v.decision!==ex||p.primary_exclusion_reason===v.reason)
const conflict=p=>new Set(votes(p).map(v=>v.decision+v.reason)).size>1
const label=v=>v.decision===maybe?'Maybe':v.decision
let timer
function toast(s){clearTimeout(timer);const el=$('[role=status]');(modal.open?modal:document.body).append(el);el.textContent=s;timer=setTimeout(()=>el.textContent='',4200)}
function sheet(title,body){
 document.body.append($('[role=status]'))
 modal.innerHTML=`<div class="row top"><h2>${title}</h2>${btn('close',icon('close'),'circle')}</div>${body}`
 modal.querySelector('button').ariaLabel='Close'
 if(!modal.open)modal.showModal()
 modal.scrollTop=0
}
modal.onclose=()=>{
 document.body.append($('[role=status]'))
 if(mediaUrl){URL.revokeObjectURL(mediaUrl);mediaUrl=''}
}
async function sync(data={},key=code){
 const id=++serial
 const r=await fetch(api,{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(15000)})
 const value=await r.json()
 if(!r.ok)throw Error(value)
 if(id===serial)user=value
}
let step=0,mediaUrl=''
const proposed=`<h2>ECG predictors of pacing-induced cardiomyopathy after right ventricular pacing</h2>
 <p><b>Background.</b> Can the surface ECG help identify which patients will develop PICM after permanent RV pacing?</p>
 <p><b>Objective.</b> Identify predictive ECG features, how well they distinguish outcomes and how reliable the evidence is.</p>
 <p><b>Methods.</b> Rapid review of PubMed through 25 November 2026 plus citation searches. Group studies by ECG timing and assess study bias and model validation.</p>
 <p><b>Results to report.</b> Summarise study and patient counts, PICM definitions, associations and discrimination for native, first paced and later ECGs. Report concurrent findings separately.</p>
 <p><b>Conclusion to address.</b> Which features have evidence for prediction in independent patients? Where is validation still needed?</p>`
const includeRules=`<h3>Include when all five apply</h3>
 <p><b>Population.</b> Adults ≥18 with permanent conventional RV pacing, including leadless. Mixed cohorts require extractable adult RV results. Any baseline LVEF.</p>
 <p><b>Predictor.</b> Native or paced surface ECG features, including QRS duration, axis, morphology, area, serial change, or a model with an ECG input. Intracardiac signals alone do not qualify.</p>
 <p><b>Analysis.</b> Relate each patient’s ECG to their LV outcome within the RV group. Even a single ECG comparison by outcome group counts. Arm averages and baseline descriptions alone are insufficient.</p>
 <p><b>Outcome.</b> Incident PICM by study definition or new LV systolic dysfunction or LVEF decline after pacing. HF admission or CRT upgrade alone is insufficient.</p>
 <p><b>Design.</b> Cohort, nested case-control, case-cohort, case-control per reader instructions, or trial secondary analysis. Exclude case reports, reviews, opinion, nonhuman studies, simulation and transient pacing.</p>
 <h3>Classify by timing</h3><p><b>Prognosis</b> requires ECG before the outcome. Use <b>companion</b> for concurrent, later or uncertain timing. Use <b>Maybe</b> only if eligibility cannot be settled from the report.</p>
 `
const excludeRules=`<h3>Exclude by the first applicable reason</h3><ol>${reasons.map(r=>'<li>'+r+'</li>').join('')}</ol><p>CRT or CSP comparisons need an eligible ECG analysis within the RV-paced group.</p>`
function reminders(){
 return '<div class="reminders">'+[['Inclusion criteria',includeRules],['Exclusion criteria',excludeRules],['Proposed abstract',proposed]].map(([title,text])=>
   `<details><summary>${title}<span></span></summary><div class="inside">${text}</div></details>`).join('')+'</div>'
}
function brief(p){
 if(!p.abstract)return '<p class="muted">No abstract available.</p>'
 if(!p.brief)return btn('abstract',esc(p.abstract),'snippet')
 return '<div class="brief">'+p.brief.map((line,n)=>line?
 `<button type="button" data-act="expand" aria-expanded="false"><b>${['Intro','Methods','Findings'][n]}</b><span>${esc(line)}</span></button>`:'').join('')+'</div>'
}
function guide(){
 const first=step===1
 main.innerHTML=`<section class="guide"><small>REVIEWER GUIDE · ${step} / 2</small>
 <h1>${first?'Which papers count?':'The planned abstract'}</h1>
 ${first?`<article><h2>Include</h2><p>Look for adults with permanent RV pacing, including leadless devices. Mixed groups need separate adult RV results.</p>
 <p>Does a surface ECG feature, alone or in a model, relate to <b>that patient’s</b> new PICM, LV systolic dysfunction or LVEF decline? A single table comparing QRS in patients with and without PICM counts.</p>
 <p><b>Prognosis</b> means the ECG came first. Choose <b>companion</b> for concurrent, later or uncertain ECG timing.</p></article>
 <article><h2>Exclude</h2><p>Choose the first applicable reason in this order.</p><ol>${reasons.map(r=>'<li>'+r+'</li>').join('')}</ol>
 <p>Group averages across pacing arms, an intracardiac signal alone or heart failure admission alone do not qualify.</p></article>
 <p><b>Maybe</b> means the report can’t settle eligibility. Note what’s missing. Use Criteria for the full rules.</p>`:
 `<article>${proposed}</article>
 <article><h2>As you screen</h2><p>Find when the ECG was recorded and where it was tested against the LV outcome. Look for QRS duration and area, but retain other eligible ECG features and null findings.</p></article>`}
 <div class="row">${first?'':btn('guide',icon('back')+'Back','light')}${btn(first?'outline':'begin',first?'Planned abstract '+icon('right'):papers.length?'Return to screening':'Start screening','black wide')}</div><div id="fallback"></div></section>`
}
async function resource(action,extra={}){
 const response=await fetch(api,{method:'POST',headers:{Authorization:'Bearer '+code,'Content-Type':'application/json'},body:JSON.stringify({action,...extra}),signal:AbortSignal.timeout(75000)})
 if(!response.ok)throw Error(await response.json().catch(()=>'Unable to open this resource.'))
 return action==='pdf'?response.blob():response.json()
}
async function begin(){
 if(papers.length){step=0;render();return}
 const button=$('[data-act=begin]'),key=code
 button.disabled=true;button.textContent='Opening library…'
 try{
 const data=await resource('library')
 if(code!==key||step!==2)return
 if(!Array.isArray(data)||data.length!==114)throw Error('Incomplete review file.')
 papers=data;step=0;start();window.scrollTo(0,0)
 }catch(err){
 if(!button.isConnected)return
 button.disabled=false;button.textContent='Retry library'
 $('#fallback').innerHTML=`<p>${esc(err.message)}</p>${btn('load','Use private JSON file','light wide')}`
 }
}
async function pdf(p,page=1){
 sheet('Full text',`<p>${esc(p.title)}</p><div id="pdf">Opening private PDF…</div>`)
 const box=$('#pdf')
 try{
 const blob=p.pilotPdf && local ? new Blob([Uint8Array.from(atob(p.pilotPdf),c=>c.charCodeAt(0))],{type:'application/pdf'}) : await resource('pdf',{pmid:p.pmid})
 if(!box.isConnected||!modal.open)return
 mediaUrl=URL.createObjectURL(blob)
 box.innerHTML=`<a class="pdfLink" href="${mediaUrl}#page=${page}" target="_blank" rel="noopener">Open full screen ↗</a><iframe title="Original PDF" src="${mediaUrl}#page=${page}"></iframe>`
 }catch(err){box.textContent=err.message}
}
function ask(p,section=''){
 const prompts=section?['Check '+section+' against the original. Which values and units are printed? Quote the table or methods.','What are the group sizes, means, spread type and ECG timing for PICM versus no PICM?','Which adjusted and unadjusted QRS estimates are reported? Include scale, CI and model covariates.']:['When was the ECG measured relative to PICM?','Is there a patient-level ECG–outcome analysis within the RV group?','How was new LV dysfunction defined?']
 sheet('Ask ChatGPT',`<small>${esc(p.first_author)} · ${p.year}</small>
 <p>${esc(p.title)}</p><form id="ask"><textarea aria-label="Question" required maxlength="600" rows="3" placeholder="What evidence links paced QRS to later LVEF decline?"></textarea>
 ${prompts.map(q=>btn('suggest',q,'suggest')).join('')}
 <p class="muted">Asking sends this paper’s extracted text and your question to OpenAI. Leave out private details. Check figures in the PDF.</p>
 <button class="black wide">Find evidence</button></form><div id="answer"></div>`)
 modal.dataset.askPmid=p.pmid
 const form=$('#ask'),input=form.querySelector('textarea'),box=$('#answer'),b=form.querySelector('.black')
 form.onsubmit=async e=>{
 e.preventDefault();if(!input.value.trim())return
 b.disabled=true;input.readOnly=true;box.textContent='Searching the paper…'
 try{
 const data=await resource('ask',{pmid:p.pmid,question:input.value.trim(),...(section?{section}:{})})
 if(!form.isConnected)return
 box.innerHTML=`<h3>AI answer</h3><p>${esc(data.answer)}</p>${data.quotes.length?'<small>VERIFIED TEXT · TAP TO LOCATE</small>':'<p>No exact passage verified. Check the original.</p>'}${data.quotes.map(q=>btn('locate',esc(q),'quote')).join('')}`
 box.scrollIntoView({block:'nearest'})
 }catch(err){box.textContent=err.message}
 finally{b.disabled=false;input.readOnly=false}
 }
}

function start(){
 papers.sort((a,b)=>(a.priority??3)-(b.priority??3))
 i=papers.findIndex(p=>!mine(p))
 if(i<0)i=0
 render()
}
function render(){
 $('#avatar').innerHTML=user?esc(user.name.slice(0,2).toUpperCase()):icon('user')
 if(user&&step)return guide()
 if(!user||!papers.length){
 main.innerHTML=`<section class="intro"><small>RAPID SYSTEMATIC REVIEW</small><h1>Full-text screening</h1><p>Which surface ECG features predict pacing-induced cardiomyopathy after right ventricular pacing?</p>
 <article>${user?`<h2>Welcome, ${esc(user.name)}</h2><p>Open the private review file on this device to see the 114 papers and AI verdicts.</p>${btn('load','Open review file '+icon('right'),'black wide')}<p class="muted">The file stays in this tab. Reopen it after a refresh.</p>`:
 `<h2>Reviewer sign-in</h2><form id="login"><label>Reviewer code<input required type="password" id="code" autocomplete="current-password" placeholder="Enter your private code"></label><label>Your name <span>· First sign-in only</span><input id="name" autocomplete="username" maxlength="40" placeholder="Name shown to co-authors"></label><button class="black wide">Continue ${icon('right')}</button></form><p class="muted">Enter your personal code to open the reviewer guide and private library.</p>`}</article></section>`
 if($('#login'))$('#login').onsubmit=async e=>{
 e.preventDefault();const key=$('#code').value.trim().toLowerCase().replace(/\s+/g,'-'),b=$('#login button');b.disabled=true
 try{await sync({name:$('#name').value.trim()},key);code=key;step=1;render();window.scrollTo(0,0)}catch(err){toast(err.message);b.disabled=false}
 }
 return
 }
 const done=papers.filter(mine).length
 main.innerHTML=`<div class="row heading"><h1>Screening</h1><span><b>${done}</b> / ${papers.length} reviewed</span></div><progress value="${done}" max="${papers.length}"></progress>
 <nav>${['Screen','Papers','Compare',...(user.id===1?['PICM Extraction']:[])].map(t=>btn(t,t,t===tab?'selected':'')).join('')}</nav><div id="view"></div>`
 if(tab==='PICM Extraction') extraction();else if(tab==='Screen')card();else library()
}
function ai(p,open=false){
 return `<details ${open?'open':''}><summary>AI verdict on paper<span></span></summary><div class="inside"><b>${esc(p.decision)}${p.decision===ex?' · '+esc(p.primary_exclusion_reason):''}</b><p>${esc(p.reviewer_note)}</p>${p.supporting_quote?`<blockquote>“${esc(p.supporting_quote)}”</blockquote>`:''}<small>Claude · 9 Dec 2026 · Verify against the paper</small></div></details>`
}
function card(){
 const p=current(),v=mine(p)
 $('#view').innerHTML=`<article id="paper">
 <div class="row"><small>${p.priority<3?'CHECK FIRST':'REPORT'} · ${String(i+1).padStart(3,'0')} / ${papers.length}</small><div class="row"><button data-act="back" aria-label="Previous report">${icon('back')}</button><button data-act="next" aria-label="Next report">${icon('next')}</button></div></div>
 <h2>${esc(p.title)}</h2>${brief(p)}<p class="citation"><b>${esc(p.first_author)} et al.</b> · ${esc(p.year)}<br>${esc(p.journal)}</p>
 <div class="row links">${btn(local?'read':'pdf','Full text','black')}${local?'':btn('ask','Ask ChatGPT','light')}</div>
 ${v?`<p class="saved">You · ${esc(label(v))} · ${match(p,v)?'Agrees with AI':'Differs from AI'}</p>`:''}
 ${ai(p,!!v)}
 <textarea id="draft" rows="2" maxlength="3000" placeholder="Add a note or reason…" aria-label="Reviewer note">${esc(sessionStorage[draftKey()]??v?.note)}</textarea></article>
 <div class="decisions">${btn('exclude',icon('close')+'Exclude')}${btn('maybe',icon('maybe')+'Maybe')}${btn('include',icon('yes')+'Include','black')}</div>
 <center>${v?'Choose a decision to edit your review':'Swipe left to exclude · Swipe right to include'}</center>${reminders()}`
 $('#draft').oninput=e=>sessionStorage[draftKey()]=e.target.value
 let origin
 const el=$('#paper')
 el.ontouchstart=e=>{origin=e.touches.length===1&&!e.target.closest('button,a,textarea,summary,.inside')?e.touches[0]:null}
 el.ontouchmove=e=>{if(!origin)return;let t=e.touches[0],x=t.clientX-origin.clientX
 if(Math.abs(t.clientY-origin.clientY)>40||e.touches.length>1){origin=null;el.style.transform='';return}
 el.style.transform='translateX('+Math.max(-36,Math.min(36,x*.3))+'px)'}
 el.ontouchend=e=>{el.style.transform='';if(!origin)return;const x=e.changedTouches[0].clientX-origin.clientX;origin=null;if(Math.abs(x)>75)decide(x>0?'include':'exclude')}
 el.ontouchcancel=()=>{origin=null;el.style.transform=''}
}
function draftKey(){return 'picm-draft-'+user.id+'-'+current().pmid}
function decide(a){
 const p=current(),v=mine(p),inclusion=a==='include',exclude=a==='exclude'
 sheet(inclusion?'Include report':exclude?'Exclude report':'Awaiting clarification',`
 ${reminders()}<form id="vote">
 ${inclusion?[pro,comp].map(d=>`<label class="option"><input type="radio" name="decision" required value="${d}" ${v?.decision===d?'checked':''}><div>${d}<p>${d===pro?'ECG measured before the outcome.':'ECG concurrent, later or timing unclear.'}</p></div></label>`).join(''):
 exclude?`<label>First applicable exclusion reason<select required id="reason"><option value="">Choose a reason</option>${reasons.map((r,n)=>`<option value="${r}" ${v?.reason===r?'selected':''}>${n+1}. ${r}</option>`).join('')}</select></label>`:'<p>Use only when the full text cannot settle eligibility.</p>'}
 ${ai(p,true)}
 <label id="why"></label><textarea id="note" maxlength="3000" rows="3" aria-labelledby="why">${esc($('#draft').value)}</textarea>
 <button class="wide black">Save & continue ${icon('right')}</button></form>`)
 const form=$('#vote'),note=$('#note')
 function choice(){return inclusion?form.elements.decision.value:exclude?ex:maybe}
 function update(){
 const d=choice(),diff=d&&(d!==p.decision||exclude&&$('#reason').value&&$('#reason').value!==p.primary_exclusion_reason)
 note.required=!!diff||d===maybe
 $('#why').textContent=d===maybe?'What needs clarification?':diff?'Why do you disagree with the AI?':!d?'Reviewer note':'Reviewer note · Optional'
 }
 update();form.onchange=update
 note.oninput=()=>{note.setCustomValidity('');$('#draft').value=note.value;sessionStorage[draftKey()]=note.value}
 form.onsubmit=async e=>{
 e.preventDefault()
 if(note.required&&!note.value.trim()){note.setCustomValidity('Please give a reason.');note.reportValidity();return}
 const vote={pmid:p.pmid,decision:choice(),reason:$('#reason')?.value||'',note:note.value.trim(),previous:v?.updated}
 busy=true;const b=$('#vote button');b.disabled=true;b.textContent='Saving…'
 try{
 if(local){user.votes=user.votes.filter(x=>x.pmid!==p.pmid).concat({...vote,reviewer:0,name:'Preview',updated:new Date().toISOString()});localStorage.picmPreview=JSON.stringify(user.votes)}
 else await sync({vote})
 sessionStorage.removeItem(draftKey());modal.close()
 i=papers.findIndex(x=>!mine(x))
 if(i<0){i=0;tab='Compare';filter='All';search=''}
 render();window.scrollTo(0,0);toast((local?'Saved locally':'Synced')+' · '+(match(p,vote)?'Agrees with AI':'Differs from AI'))
 }catch(err){toast('Save failed. '+err.message);b.disabled=false;b.textContent='Retry save'}
 finally{busy=false}
 }
}
function library(){
 const compare=tab==='Compare',done=papers.filter(mine)
 const options=compare?['All','AI differences','Team differences','Team reviewed']:['All','Unreviewed',pro,comp,ex,maybe]
 $('#view').innerHTML=`${compare?`<article class="stats"><div class="row"><div><b>${done.filter(p=>match(p,mine(p))).length}/${done.length}</b>AI matches</div><div><b>${done.filter(conflict).length}</b>Team conflicts</div>${btn('export',icon('up')+'CSV','light')}</div><p class="muted" id="sync">${local?'Local preview only':'Team votes appear after yours. Refreshes every 15 seconds.'}</p></article>`:''}
 <div class="row filters"><input type="search" id="search" placeholder="Title, author, PMID" value="${esc(search)}"><select id="filter" aria-label="Filter">${options.map(o=>`<option ${filter===o?'selected':''}>${o}</option>`).join('')}</select></div><div id="list"></div>`
 $('#search').oninput=e=>{search=e.target.value;list()};$('#filter').onchange=e=>{filter=e.target.value;list()};list()
}
function list(){
 const compare=tab==='Compare'
 const results=papers.map((p,n)=>{
 const v=mine(p)
 if(compare&&!v||![p.title,p.first_author,p.pmid,p.year].join(' ').toLowerCase().includes(search.trim().toLowerCase()))return ''
 if(filter!=='All'&&!({'Unreviewed':!v,'AI differences':v&&!match(p,v),'Team differences':conflict(p),'Team reviewed':votes(p).length>1}[filter]||v?.decision===filter))return ''
 return `<article class="item"><button data-act="go-${n}"><small>${esc(p.first_author)} · ${esc(p.year)} · ${v?esc(label(v)):'Unreviewed'}</small><br>${esc(p.title)}</button>
 ${compare?`<p><b>${match(p,v)?'AI match':'AI difference'}</b> · ${conflict(p)?'Team conflict':votes(p).length>1?'Team agrees':'No other votes'}</p>
 ${votes(p).map(x=>`<p><b>${esc(x.name)} (#${x.reviewer})</b> · ${esc(x.decision)} ${esc(x.reason)}<br>${esc(x.note)}</p>`).join('')}${ai(p)}`:''}</article>`
 }).join('')
 $('#list').innerHTML=results||'<center>No matching reviews yet.</center>'
}
function exportCSV(){
 const rows=[['PMID','Title','Reviewer ID','Reviewer','Decision','Exclusion reason','Note','AI decision','AI reason','AI match','Updated UTC']]
 for(const p of papers)for(const v of votes(p))rows.push([p.pmid,p.title,v.reviewer,v.name,v.decision,v.reason,v.note,p.decision,p.primary_exclusion_reason,match(p,v),v.updated])
 const csv=rows.map(row=>row.map(x=>'"'+String(x).replace(/^(?=\s*[=+@-])/,"'").replaceAll('"','""')+'"').join(',')).join('\r\n')
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv'}));a.download='PICM-screening.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
function criteria(){
 sheet('Eligibility criteria',`<small>PROTOCOL V2 · 25 NOV 2026</small>
 ${includeRules}${excludeRules}`)
}
function reader(p,abstract,locate=false){
 sheet(abstract?'Abstract':'Full text',`<b>${esc(p.first_author)} · ${esc(p.year)}</b> · <a target="_blank" rel="noreferrer" href="${p.doi?'https://doi.org/'+encodeURI(p.doi):'https://pubmed.ncbi.nlm.nih.gov/'+p.pmid+'/'}">Original article ↗</a>
 ${abstract?'':`<p class="muted">Extracted text may omit figures or scramble tables. Verify in the original PDF.</p><div class="row tools"><input id="find" type="search" placeholder="Find in paper"><span id="hits"></span>${btn('hit','Next','light')}</div>`}
 <div id="body"></div>`)
 const source=locate?p.body.replace(/\s+/g,' '):abstract?p.abstract:p.body.replace(/-\n\s*(?=[a-z])/g,'').replace(/\s*\n\s*\n\s*/g,'\n\n').replace(/([^\n])\n([^\n])/g,'$1 $2')
 $('#body').textContent=source
 if(abstract)return
 let j=0
 $('#find').oninput=e=>{
 const term=e.target.value.trim().toLowerCase(),text=source.toLowerCase()
 let pos=0,k,html='',count=0
 while(term&&(k=text.indexOf(term,pos))!==-1&&count<2000){
 html+=esc(source.slice(pos,k))+'<mark>'+esc(source.slice(k,k+term.length))+'</mark>';pos=k+term.length;count++
 }
 $('#body').innerHTML=html+esc(source.slice(pos));$('#hits').textContent=term?count:'';j=0
 }
 $('#find').onkeydown=e=>{if(e.key==='Enter')$('#hitBtn').click()}
 const hit=$('[data-act=hit]');hit.id='hitBtn';hit.onclick=()=>{
 const marks=modal.querySelectorAll('mark');if(!marks.length)return
 $('mark.active')?.classList.remove('active');const m=marks[j++%marks.length];m.classList.add('active');m.scrollIntoView({block:'center'})
 }
}
$('#file').onchange=async e=>{
 try{
 const data=JSON.parse(await e.target.files[0].text())
 if(!Array.isArray(data)||data.length!==114||new Set(data.map(p=>p.pmid)).size!==114||!data.every(p=>/^\d+$/.test(p.pmid)&&typeof p.body==='string'&&p.title&&[pro,comp,ex,maybe].includes(p.decision)))throw Error()
 papers=data;step=0;start()
 }catch{toast('Select the PICM-private.json file.')}finally{e.target.value=''}
}
modal.oncancel=e=>{if(busy)e.preventDefault()}
document.onclick=e=>{
 const a=e.target.closest('[data-act]')?.dataset.act
 if(!a||busy)return
 if(a==='expand'){
 const button=e.target.closest('button')
 button.setAttribute('aria-expanded',button.getAttribute('aria-expanded')!=='true')
 return
 }
 if(a==='close')return modal.close()
 if(a==='criteria')return criteria()
 if(a==='guide'||a==='outline'){modal.close();step=a==='guide'?1:2;render();window.scrollTo(0,0);return}
 if(a==='begin')return begin()
 if(a==='pdf')return pdf(current())
 if(a==='ask')return ask(current())
 if(a==='suggest'){const input=$('#ask textarea');if(!input.readOnly)input.value=e.target.textContent;return}
 if(a==='locate'){
 const quote=e.target.textContent
 reader(papers.find(p=>p.pmid===modal.dataset.askPmid)||current(),false,true)
 $('#find').value=quote;$('#find').dispatchEvent(new Event('input'));$('#hitBtn').click();return
 }
 if(a==='profile')return sheet('Reviewer',user?`<b>${esc(user.name)} · #${user.id}</b><p>${local?'Offline preview. Decisions stay in this browser.':'Decisions and saved notes sync with the team. Unsubmitted drafts stay in this tab.'}</p>${btn('guide','Reviewer guide','light wide')}${papers.length?btn('export','Export visible reviews · CSV','light wide'):''}${local?'':btn('logout','Sign out','black wide')}`:'Sign in with your own reviewer code.')
 if(a==='logout'){if(typeof stopExtractionSync==='function')stopExtractionSync();if(typeof extractionPack!=='undefined')extractionPack=null;step=0;serial++;code='';user=null;papers=[];tab='Screen';search='';filter='All';Object.keys(sessionStorage).filter(k=>k.startsWith('picm-draft-')).forEach(k=>sessionStorage.removeItem(k));document.body.append($('[role=status]'));modal.close();modal.innerHTML='';return render()}
 if(a==='load')return $('#file').click()
 if(a==='export')return exportCSV()
 if(['include','exclude','maybe'].includes(a))return decide(a)
 if(['read','abstract'].includes(a))return reader(current(),a==='abstract')
 if(['Screen','Compare','Papers','PICM Extraction'].includes(a)){tab=a;search='';filter='All'}
 else if(a.startsWith('go-')){i=Number(a.slice(3));tab='Screen'}
 else if(a==='next'||a==='back')i=(i+(a==='next'?1:-1)+papers.length)%papers.length
 else return
 render();window.scrollTo(0,0)
}
setInterval(async()=>{
 if(local||!code||tab!=='Compare'||busy||modal.open||document.hidden)return
 try{await sync();if(tab==='Compare'&&$('#sync')&&user&&!['search','filter'].includes(document.activeElement.id))library()}
 catch{if($('#sync'))$('#sync').textContent='Sync unavailable. Retrying…'}
},15000)
if(local)start();else render()
