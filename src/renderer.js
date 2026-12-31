
'use strict';
const $=(s,r)=>(r||document).querySelector(s);
const $$=(s,r)=>Array.from((r||document).querySelectorAll(s));
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
let toastTimer=null;
function toast(msg){let t=$('#toast');if(!t){t=document.createElement('div');t.id='toast';t.className='toast';t.setAttribute('role','status');document.body.appendChild(t);}t.textContent=msg;t.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{t.hidden=true;},3800);}
function confirmDialog(title,message,label){return new Promise(resolve=>{const back=document.createElement('div');back.className='modal-back';back.innerHTML='<div class="modal" role="dialog" aria-modal="true"><h3></h3><p></p><div class="row"><button class="btn btn-ghost" data-a="cancel">Cancel</button><button class="btn" data-a="ok"></button></div></div>';back.querySelector('h3').textContent=title;back.querySelector('p').textContent=message;back.querySelector('[data-a="ok"]').textContent=label||'Confirm';const done=v=>{back.remove();document.removeEventListener('keydown',onKey);resolve(v);};const onKey=e=>{if(e.key==='Escape')done(false);};document.addEventListener('keydown',onKey);back.addEventListener('click',e=>{if(e.target===back)done(false);const a=e.target.getAttribute&&e.target.getAttribute('data-a');if(a==='ok')done(true);if(a==='cancel')done(false);});document.body.appendChild(back);back.querySelector('[data-a="cancel"]').focus();});}
function promptDialog(title,label,initial,validate){return new Promise(resolve=>{const back=document.createElement('div');back.className='modal-back';back.innerHTML='<div class="modal" role="dialog" aria-modal="true"><h3></h3><label><span></span><input></label><p class="muted" data-err role="alert" hidden></p><div class="row"><button class="btn btn-ghost" data-a="cancel">Cancel</button><button class="btn" data-a="ok">OK</button></div></div>';back.querySelector('h3').textContent=title;back.querySelector('label span').textContent=label;const input=back.querySelector('input');input.value=initial||'';const err=back.querySelector('[data-err]');const done=v=>{back.remove();document.removeEventListener('keydown',onKey);resolve(v);};const submit=()=>{const problem=validate?validate(input.value):null;if(problem){err.textContent=problem+' Your text is still here; shorten it or Cancel.';err.hidden=false;input.focus();return;}done(input.value);};const onKey=e=>{if(e.key==='Escape')done(null);if(e.key==='Enter')submit();};document.addEventListener('keydown',onKey);back.addEventListener('click',e=>{if(e.target===back)done(null);const a=e.target.getAttribute&&e.target.getAttribute('data-a');if(a==='ok')submit();if(a==='cancel')done(null);});document.body.appendChild(back);input.focus();input.select();});}
function showView(name){$$('.view').forEach(v=>v.classList.toggle('is-active',v.id==='view-'+name));$$('.nav-item').forEach(n=>n.classList.toggle('is-active',n.dataset.view===name));closeDrawer();}
function openDrawer(){$('#drawer').classList.add('is-open');$('#backdrop').hidden=false;$('#menuBtn').setAttribute('aria-expanded','true');}
function closeDrawer(){$('#drawer').classList.remove('is-open');$('#backdrop').hidden=true;$('#menuBtn').setAttribute('aria-expanded','false');}
document.addEventListener('DOMContentLoaded',()=>{
 $('#menuBtn').addEventListener('click',openDrawer);
 $('#drawerClose').addEventListener('click',closeDrawer);
 $('#backdrop').addEventListener('click',closeDrawer);
 $$('.nav-item').forEach(n=>n.addEventListener('click',()=>showView(n.dataset.view)));
 $$('.arj-links a').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();if(window.appApi)window.appApi.openExternal(a.href);}));
 document.addEventListener('keydown',e=>{if(e.key==='Escape')closeDrawer();});
 if(typeof initApp==='function')initApp();
});
async function saveText(name,text){const r=await window.appApi.saveText({name,text});if(r&&r.ok)toast('Saved to '+r.path);else if(r&&!r.canceled)toast(r.error||'Save failed.');return r;}
async function copyText(text,label){const r=await window.appApi.copy(text);toast(r&&r.ok?(label||'Copied.'):((r&&r.error)||'Copy failed.'));}


const C=window.DiagramCore;const KEY='arjo-diagram-v1';
let diagram,history=[],autosaveOk=true,loadFailed=false;
function save(){try{localStorage.setItem(KEY,JSON.stringify(diagram));autosaveOk=true;}
 catch(_){if(autosaveOk)toast('Could not autosave (storage full?). Export JSON to keep this diagram.');autosaveOk=false;}
 return autosaveOk;}
function load(){let raw=null;try{raw=localStorage.getItem(KEY);}catch(_){loadFailed=true;}
 if(raw){try{diagram=C.sanitize(JSON.parse(raw));return;}catch(_){loadFailed=true;}}
 diagram=C.sampleDiagram();}
function pushHistory(){history.push(JSON.stringify(diagram));if(history.length>60)history.shift();}
function mutate(fn){pushHistory();const r=fn();save();render();return r;}
function labelOf(id){const n=diagram.nodes.find(x=>x.id===id);return n?n.label:'?';}
let zoom=null; // null = fit whole diagram; number = explicit zoom factor
function applyView(){
 const wrap=$('#chartWrap'),svg=wrap.querySelector('svg');if(!svg)return;
 const L=C.layout(diagram);
 const fit=C.fitScale(L,Math.max(50,wrap.clientWidth-22),Math.max(50,wrap.clientHeight-22));
 const z=zoom===null?Math.min(1,fit):C.clampZoom(zoom);
 svg.setAttribute('width',Math.max(1,Math.round(L.width*z)));
 svg.setAttribute('height',Math.max(1,Math.round(L.height*z)));
 const zl=$('#zoomLevel');if(zl)zl.textContent=(z*100<1?(z*100).toFixed(2):Math.round(z*100))+'%'+(zoom===null?' (fit)':'');
}
function render(){
 const wrap=$('#chartWrap');const keepL=wrap.scrollLeft,keepT=wrap.scrollTop;
 wrap.innerHTML=diagram.nodes.length?C.toSvg(diagram,false):'<p class="muted">Add a Start step to begin.</p>';
 applyView();wrap.scrollLeft=keepL;wrap.scrollTop=keepT;
 const v=C.validate(diagram);
 const banner=$('#validBanner');
 if(v.ok){banner.className='banner ok';banner.textContent='Diagram looks complete.'+(v.cycle?' It contains a loop, which is fine for retry paths.':'');}
 else{banner.className='banner warn';banner.textContent='Check: '+v.problems.join(' ')+(v.cycle?' Contains a loop.':'');}
 const q=$('#search').value.trim().toLowerCase();
 $('#nodeList').innerHTML=diagram.nodes.length?diagram.nodes.map(n=>'<div class="card"><div class="row">'
  +'<span class="badge">'+esc(n.shape)+'</span><span class="grow">'+esc(n.label)+(q&&n.label.toLowerCase().includes(q)?' \u2605':'')+'</span>'
  +'<button class="btn btn-ghost mini" data-rename="'+esc(n.id)+'">Rename</button>'
  +'<button class="btn btn-danger mini" data-delnode="'+esc(n.id)+'">Delete</button></div></div>').join('')
  :'<p class="muted">No steps yet.</p>';
 const opts=diagram.nodes.map(n=>'<option value="'+esc(n.id)+'">'+esc(n.label)+' ('+esc(n.shape)+')</option>').join('');
 const from=$('#fromSel').value,to=$('#toSel').value;
 $('#fromSel').innerHTML=opts;$('#toSel').innerHTML=opts;
 if(diagram.nodes.some(n=>n.id===from))$('#fromSel').value=from;
 if(diagram.nodes.some(n=>n.id===to))$('#toSel').value=to;
 $('#edgeList').innerHTML=diagram.edges.length?'<ul class="plain-list">'+diagram.edges.map(e=>'<li>'+esc(labelOf(e.from))
  +' \u2192 '+esc(labelOf(e.to))+(e.label?' ('+esc(e.label)+')':'')
  +' <button class="btn btn-ghost mini" data-deledge="'+esc(e.id)+'">Remove</button></li>').join('')+'</ul>'
  :'<p class="muted">No connections yet.</p>';
 $('#stats').textContent=diagram.nodes.length+' step(s) \u00b7 '+diagram.edges.length+' connection(s) \u00b7 '+(autosaveOk?'autosaved locally':'AUTOSAVE FAILED \u2014 export JSON to keep this diagram');
 $('#undoBtn').disabled=!history.length;
}
function initApp(){load();render();
 if(loadFailed)toast('Your saved diagram could not be read, so a sample is shown. The unreadable saved copy is untouched until you make a change.');
 $('#fitBtn').addEventListener('click',()=>{zoom=null;applyView();const w=$('#chartWrap');w.scrollLeft=0;w.scrollTop=0;});
 $('#zoomInBtn').addEventListener('click',()=>{const L=C.layout(diagram);const cur=zoom===null?Math.min(1,C.fitScale(L,$('#chartWrap').clientWidth-22,$('#chartWrap').clientHeight-22)):zoom;zoom=C.clampZoom(cur*1.4);applyView();});
 $('#zoomOutBtn').addEventListener('click',()=>{const L=C.layout(diagram);const cur=zoom===null?Math.min(1,C.fitScale(L,$('#chartWrap').clientWidth-22,$('#chartWrap').clientHeight-22)):zoom;zoom=C.clampZoom(cur/1.4);applyView();});
 $('#zoom100Btn').addEventListener('click',()=>{zoom=1;applyView();});
 // Drag to pan (scrollbars and wheel also pan; every node is reachable).
 const wrap=$('#chartWrap');let drag=null;
 wrap.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY,l:wrap.scrollLeft,t:wrap.scrollTop};wrap.setPointerCapture(e.pointerId);});
 wrap.addEventListener('pointermove',e=>{if(!drag)return;wrap.scrollLeft=drag.l-(e.clientX-drag.x);wrap.scrollTop=drag.t-(e.clientY-drag.y);});
 wrap.addEventListener('pointerup',()=>{drag=null;});wrap.addEventListener('pointercancel',()=>{drag=null;});
 document.addEventListener('click',async e=>{
  const add=e.target.closest('[data-add]');
  if(add){const shape=add.dataset.add;
   const v=await promptDialog('Add '+shape+' step','Label (max '+C.MAX_LABEL+' characters)',shape==='start'?'Start':shape==='end'?'End':'New step',x=>C.labelError(x,C.MAX_LABEL,'Step'));
   if(v===null)return;if(diagram.nodes.length>=1000){toast('Step limit reached (1000). Export this diagram first.');return;}mutate(()=>C.addNode(diagram,v.trim()||'New step',shape));return;}
  const ren=e.target.closest('[data-rename]');
  if(ren){const n=diagram.nodes.find(x=>x.id===ren.dataset.rename);if(!n)return;
   const v=await promptDialog('Rename step','Label (max '+C.MAX_LABEL+' characters)',n.label,x=>C.labelError(x,C.MAX_LABEL,'Step'));if(v===null)return;
   if(!v.trim()){toast('Label cannot be empty.');return;}
   mutate(()=>C.renameNode(diagram,n.id,v));return;}
  const del=e.target.closest('[data-delnode]');
  if(del){const n=diagram.nodes.find(x=>x.id===del.dataset.delnode);if(!n)return;
   if(!await confirmDialog('Delete step','Delete "'+n.label+'" and its connections? Undo can restore it.','Delete'))return;
   mutate(()=>C.removeNode(diagram,n.id));return;}
  const de=e.target.closest('[data-deledge]');
  if(de){mutate(()=>{diagram.edges=diagram.edges.filter(x=>x.id!==de.dataset.deledge);});return;}
 });
 $('#connectBtn').addEventListener('click',()=>{
  pushHistory();
  const r=C.addEdge(diagram,$('#fromSel').value,$('#toSel').value,$('#edgeLabel').value.trim());
  if(!r.ok){history.pop();$('#connectMsg').textContent=r.error;render();return;}
  $('#edgeLabel').value='';$('#connectMsg').textContent='Connected.';save();render();});
 function undo(){if(!history.length)return;diagram=C.sanitize(JSON.parse(history.pop()));save();render();toast('Undone.');}
 $('#undoBtn').addEventListener('click',undo);
 document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'
  &&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)){e.preventDefault();undo();}});
 $('#search').addEventListener('input',render);
 $('#exportJson').addEventListener('click',()=>saveText('diagram.json',JSON.stringify({app:'ARJO Diagram',version:1,nodes:diagram.nodes,edges:diagram.edges},null,2)));
 $('#exportSvg').addEventListener('click',()=>saveText('diagram.svg',C.toSvg(diagram,true)));
 $('#copyMermaid').addEventListener('click',()=>copyText(C.toMermaid(diagram),'Mermaid text copied.'));
 $('#importJson').addEventListener('click',async()=>{const r=await window.appApi.openText({filters:[{name:'Diagram JSON',extensions:['json']}]});
  if(!r.ok){if(!r.canceled)toast(r.error);return;}
  try{const imported=C.parseImport(r.text);
   if(!await confirmDialog('Import diagram','Replace the current diagram ('+diagram.nodes.length+' step(s)) with '+imported.nodes.length+' imported step(s)? Undo can restore it.','Replace'))return;
   pushHistory();diagram=imported;save();render();
   toast('Imported '+diagram.nodes.length+' step(s). Undo restores the previous diagram.');}
  catch(err){toast('Import rejected: '+err.message+' Your diagram is unchanged.');}});
 $('#newBtn').addEventListener('click',async()=>{
  if(!await confirmDialog('New diagram','Start over? Undo can restore the current diagram.','New diagram'))return;
  pushHistory();diagram={nodes:[],edges:[]};save();render();});
}
