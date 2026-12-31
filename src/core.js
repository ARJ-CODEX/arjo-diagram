
'use strict';
(function(root){
let seq=0;
function newId(){seq+=1;return 'd'+Date.now().toString(36)+seq.toString(36)+Math.floor(Math.random()*1e6).toString(36);}
const SHAPES=['start','process','decision','input','end'];
const MAX_NODES=1000,MAX_EDGES=3000,MAX_LABEL=160,MAX_EDGE_LABEL=80;
function cleanLabel(raw,fallback,max,what){
 // Never silently truncate a label: over the cap is an honest refusal.
 const t=String(raw==null?fallback:raw).replace(/[\u0000-\u001f\u007f]+/g,' ').trim();
 if(t.length>max)throw new Error(what+' label is too long ('+t.length+' characters, max '+max+'). Shorten it and try again; nothing was changed.');
 return t||fallback;
}
function labelError(raw,max,what){
 const t=String(raw==null?'':raw).replace(/[\u0000-\u001f\u007f]+/g,' ').trim();
 return t.length>max?what+' label is too long ('+t.length+' characters, max '+max+').':null;
}
function cleanNode(o,seen){
 if(!o||typeof o!=='object'||Array.isArray(o))throw new Error('Invalid node in import.');
 // A missing shape defaults to Process (safe, documented), but an explicit
 // unknown shape is refused honestly instead of silently becoming Process.
 if(o.shape!==undefined&&!SHAPES.includes(o.shape))
  throw new Error('Unknown step shape in import (expected start, process, decision, input, or end). Fix the shape and try again; nothing was changed.');
 let id=typeof o.id==='string'&&o.id?o.id.slice(0,80):newId();if(seen.has(id))id=newId();seen.add(id);
 return{id,label:cleanLabel(o.label,'Step',MAX_LABEL,'Step'),
  shape:o.shape===undefined?'process':o.shape};
}
function sanitize(input){
 const src=input&&typeof input==='object'?input:null;
 if(!src||!Array.isArray(src.nodes))throw new Error('Import must contain a list of nodes.');
 if(src.nodes.length>MAX_NODES)throw new Error('Too many nodes (max '+MAX_NODES+').');
 const seen=new Set();const nodes=src.nodes.map(o=>cleanNode(o,seen));
 const ids=new Set(nodes.map(n=>n.id));const edges=[];const edgeSeen=new Set();
 // Missing connections default to none, but a present non-list, an unknown
 // connection kind, or an invalid connection is refused honestly instead of
 // being silently dropped/coerced (same rule as over-long labels).
 if(src.edges!==undefined&&!Array.isArray(src.edges))throw new Error('Import connections must be a list. Nothing was changed.');
 const rawEdges=src.edges===undefined?[]:src.edges;
 if(rawEdges.length>MAX_EDGES)throw new Error('Too many connections (max '+MAX_EDGES+').');
 for(const e of rawEdges){
  if(!e||typeof e!=='object'||Array.isArray(e))throw new Error('Invalid connection in import. Nothing was changed.');
  if(e.kind!==undefined)throw new Error('Unsupported connection kind in import: only plain connections are supported. Remove the "kind" field and try again; nothing was changed.');
  const from=String(e.from||''),to=String(e.to||'');
  if(!ids.has(from)||!ids.has(to))throw new Error('A connection in the import points to a step that does not exist. Nothing was changed.');
  if(from===to)throw new Error('A connection in the import connects a step to itself. Nothing was changed.');
  const key=from+'->'+to;
  if(edgeSeen.has(key))throw new Error('Duplicate connection in import. Nothing was changed.');
  edgeSeen.add(key);
  let id=typeof e.id==='string'&&e.id?e.id.slice(0,80):newId();if(seen.has(id))id=newId();seen.add(id);
  edges.push({id,from,to,label:cleanLabel(e.label,'',MAX_EDGE_LABEL,'Connection')});}
 return{nodes,edges};
}
function parseImport(text){let data;try{data=JSON.parse(text);}catch(_){throw new Error('That file is not valid JSON.');}return sanitize(data);}
function addNode(d,label,shape){
 if(d.nodes.length>=MAX_NODES)return null;
 if(shape!==undefined&&!SHAPES.includes(shape))return null;
 if(labelError(label,MAX_LABEL,'Step'))return null;
 const n=cleanNode({label:label||'New step',shape},new Set(d.nodes.map(x=>x.id)));
 d.nodes.push(n);return n;
}
function addEdge(d,from,to,label){
 if(from===to)return{ok:false,error:'A step cannot connect to itself.'};
 const ids=new Set(d.nodes.map(n=>n.id));
 if(!ids.has(from)||!ids.has(to))return{ok:false,error:'Choose both steps to connect.'};
 if(d.edges.some(e=>e.from===from&&e.to===to))return{ok:false,error:'Those steps are already connected.'};
 if(d.edges.length>=MAX_EDGES)return{ok:false,error:'Connection limit reached ('+MAX_EDGES+').'};
 const le=labelError(label,MAX_EDGE_LABEL,'Connection');if(le)return{ok:false,error:le};
 const edge={id:newId(),from,to,label:cleanLabel(label,'',MAX_EDGE_LABEL,'Connection')};d.edges.push(edge);
 return{ok:true,edge};
}
function removeNode(d,id){
 const before=d.nodes.length;
 d.nodes=d.nodes.filter(n=>n.id!==id);
 d.edges=d.edges.filter(e=>e.from!==id&&e.to!==id);
 return d.nodes.length<before;
}
function renameNode(d,id,label){
 const n=d.nodes.find(x=>x.id===id);const t=String(label||'').replace(/[\u0000-\u001f\u007f]+/g,' ').trim();
 if(!n||!t||t.length>MAX_LABEL)return false;n.label=t;return true;
}
function validate(d){
 const problems=[];
 const starts=d.nodes.filter(n=>n.shape==='start');
 const ends=d.nodes.filter(n=>n.shape==='end');
 if(!d.nodes.length)problems.push('The diagram is empty.');
 if(d.nodes.length&&!starts.length)problems.push('No Start step.');
 if(starts.length>1)problems.push('More than one Start step.');
 if(d.nodes.length&&!ends.length)problems.push('No End step.');
 const out=new Map(),into=new Map();
 d.nodes.forEach(n=>{out.set(n.id,0);into.set(n.id,0);});
 d.edges.forEach(e=>{out.set(e.from,(out.get(e.from)||0)+1);into.set(e.to,(into.get(e.to)||0)+1);});
 const adj0=new Map();d.nodes.forEach(n=>adj0.set(n.id,[]));
 d.edges.forEach(e=>{if(adj0.has(e.from))adj0.get(e.from).push(e.to);});
 const reached=new Set();const stack=starts.map(n=>n.id);
 while(stack.length){const id=stack.pop();if(reached.has(id))continue;reached.add(id);
  for(const k of adj0.get(id)||[])stack.push(k);}
 for(const n of d.nodes){
  if(n.shape==='decision'&&out.get(n.id)<2)problems.push('Decision "'+n.label+'" needs at least two outgoing paths.');
  if(n.shape!=='end'&&d.nodes.length>1&&out.get(n.id)===0)problems.push('"'+n.label+'" leads nowhere.');
  if(starts.length&&d.nodes.length>1&&!reached.has(n.id))problems.push('"'+n.label+'" is not reachable from the Start step.');}
 // cycle detection (iterative DFS colors)
 const adj=new Map();d.nodes.forEach(n=>adj.set(n.id,[]));
 d.edges.forEach(e=>adj.get(e.from).push(e.to));
 const color=new Map();let cycle=false;
 for(const start of d.nodes){
  if(color.get(start.id))continue;
  const stack=[[start.id,0]];color.set(start.id,1);
  while(stack.length){const top=stack[stack.length-1];const kids=adj.get(top[0]);
   if(top[1]<kids.length){const k=kids[top[1]++];const c=color.get(k)||0;
    if(c===1)cycle=true;else if(c===0){color.set(k,1);stack.push([k,0]);}}
   else{color.set(top[0],2);stack.pop();}}}
 return{problems,cycle,ok:problems.length===0};
}
function layout(d){
 // Levels are longest paths over the graph with DFS back edges removed.
 // A back edge is the loop-closing edge (retry path, self-loop): ignoring
 // only those keeps DAG portions layered by longest path while a cycle can
 // never inflate/revisit a level, so a decision stays above its branches.
 // Components unreachable from any Start/root are placed below the rooted
 // diagram; every node is placed exactly once.
 const adj=new Map();d.nodes.forEach(n=>adj.set(n.id,[]));
 const indeg=new Map();d.nodes.forEach(n=>indeg.set(n.id,0));
 d.edges.forEach(e=>{if(adj.has(e.from)&&adj.has(e.to)){adj.get(e.from).push(e.to);indeg.set(e.to,indeg.get(e.to)+1);}});
 const visited=new Set(),onStack=new Set(),back=new Map();
 const dfs=start=>{
  if(visited.has(start))return;
  const stack=[[start,0]];visited.add(start);onStack.add(start);
  while(stack.length){const top=stack[stack.length-1];const kids=adj.get(top[0]);
   if(top[1]<kids.length){const k=kids[top[1]++];
    if(onStack.has(k)){if(!back.has(top[0]))back.set(top[0],new Set());back.get(top[0]).add(k);}
    else if(!visited.has(k)){visited.add(k);onStack.add(k);stack.push([k,0]);}}
   else{onStack.delete(top[0]);stack.pop();}}};
 d.nodes.filter(n=>n.shape==='start'||indeg.get(n.id)===0).forEach(n=>dfs(n.id));
 if(!visited.size&&d.nodes.length)dfs(d.nodes[0].id);
 const rooted=new Set(visited);
 d.nodes.forEach(n=>dfs(n.id));
 const isBack=(from,to)=>back.has(from)&&back.get(from).has(to);
 const level=new Map();
 const assign=(ids,base)=>{
  const inSet=new Set(ids);const pending=new Map();const queue=[];
  ids.forEach(id=>{pending.set(id,0);level.set(id,base);});
  d.edges.forEach(e=>{if(inSet.has(e.from)&&inSet.has(e.to)&&!isBack(e.from,e.to))
   pending.set(e.to,pending.get(e.to)+1);});
  ids.forEach(id=>{if(pending.get(id)===0)queue.push(id);});
  for(let qi=0;qi<queue.length;qi++){const id=queue[qi];
   for(const k of adj.get(id)){if(!inSet.has(k)||isBack(id,k))continue;
    if(level.get(k)<level.get(id)+1)level.set(k,level.get(id)+1);
    pending.set(k,pending.get(k)-1);if(pending.get(k)===0)queue.push(k);}}};
 const rootedIds=d.nodes.filter(n=>rooted.has(n.id)).map(n=>n.id);
 const restIds=d.nodes.filter(n=>!rooted.has(n.id)).map(n=>n.id);
 assign(rootedIds,0);
 let maxLevel=0;level.forEach(v=>{maxLevel=Math.max(maxLevel,v);});
 if(restIds.length)assign(restIds,rootedIds.length?maxLevel+1:0);
 const byLevel=new Map();
 d.nodes.forEach(n=>{const l=level.get(n.id);if(!byLevel.has(l))byLevel.set(l,[]);byLevel.get(l).push(n);});
 const pos=new Map();
 byLevel.forEach((list,l)=>{
  list.forEach((n,i)=>pos.set(n.id,{x:30+i*240,y:30+l*130,level:l}));});
 // Bounds come from the real layout extents (node box is 200x68), never a
 // fixed canvas size, so every node is inside the reported bounds.
 let right=0,bottom=0;
 pos.forEach(p=>{right=Math.max(right,p.x+200);bottom=Math.max(bottom,p.y+68);});
 return{pos,width:Math.max(300,right+30),height:Math.max(170,bottom+30)};
}
function fitScale(bounds,viewW,viewH){
 // Scale that fits the whole layout inside the viewport (all nodes visible).
 if(!bounds||!(bounds.width>0)||!(bounds.height>0)||!(viewW>0)||!(viewH>0))return 1;
 return Math.min(viewW/bounds.width,viewH/bounds.height);
}
function clampZoom(z){return Math.min(4,Math.max(0.001,Number(z)||1));}
function escXml(s){return String(s==null?'':s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));}
function shapeSvg(n,p){
 const label=escXml(n.label.length>26?n.label.slice(0,25)+'\u2026':n.label);
 const cx=p.x+100,cy=p.y+34;let body='';
 if(n.shape==='decision')body='<polygon points="'+cx+','+p.y+' '+(p.x+200)+','+cy+' '+cx+','+(p.y+68)+' '+p.x+','+cy+'" class="nodebox"/>';
 else if(n.shape==='start'||n.shape==='end')body='<rect x="'+p.x+'" y="'+p.y+'" width="200" height="68" rx="34" class="nodebox"/>';
 else if(n.shape==='input')body='<polygon points="'+(p.x+24)+','+p.y+' '+(p.x+200)+','+p.y+' '+(p.x+176)+','+(p.y+68)+' '+p.x+','+(p.y+68)+'" class="nodebox"/>';
 else body='<rect x="'+p.x+'" y="'+p.y+'" width="200" height="68" rx="10" class="nodebox"/>';
 return body+'<title>'+escXml(n.label)+'</title><text x="'+cx+'" y="'+(cy+5)+'" text-anchor="middle">'+label+'</text>';
}
function toSvg(d,standalone){
 const L=layout(d);let edges='',boxes='';
 for(const e of d.edges){const a=L.pos.get(e.from),b=L.pos.get(e.to);if(!a||!b)continue;
  const x1=a.x+100,y1=a.y+68,x2=b.x+100,y2=b.y;
  edges+='<path class="edge" fill="none" marker-end="url(#arrow)" d="M '+x1+' '+y1+' C '+x1+' '+(y1+36)+', '+x2+' '+(y2-36)+', '+x2+' '+y2+'"/>';
  if(e.label)edges+='<text x="'+((x1+x2)/2+6)+'" y="'+((y1+y2)/2)+'" class="edge-label">'+escXml(e.label)+'</text>';}
 d.nodes.forEach(n=>{boxes+=shapeSvg(n,L.pos.get(n.id));});
 const defs='<defs><marker id="arrow" markerWidth="9" markerHeight="9" refX="7" refY="3" orient="auto"><path d="M0,0 L8,3 L0,6 z" fill="#e8b028"/></marker></defs>';
 const style=standalone?'<style>.nodebox{fill:#2a2016;stroke:#c41420;stroke-width:2}text{fill:#f3e7d3;font-family:sans-serif;font-size:14px}.edge{stroke:#e8b028;stroke-width:2}.edge-label{fill:#e8b028;font-size:12px}</style>':'';
 const bg=standalone?'<rect width="100%" height="100%" fill="#17110c"/>':'';
 const head=standalone?'<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="'+L.width+'" height="'+L.height+'" viewBox="0 0 '+L.width+' '+L.height+'">'
  :'<svg width="'+L.width+'" height="'+L.height+'" viewBox="0 0 '+L.width+' '+L.height+'" role="img" aria-label="Flowchart">';
 return head+style+bg+defs+edges+boxes+'</svg>'+(standalone?'\n':'');
}
function toMermaid(d){
 const name=new Map();d.nodes.forEach((n,i)=>name.set(n.id,'N'+i));
 const clean=s=>String(s).replace(/["\n\r|]/g,' ');
 const lines=['flowchart TD'];
 for(const n of d.nodes){const id=name.get(n.id),label=clean(n.label);
  if(n.shape==='decision')lines.push('  '+id+'{"'+label+'"}');
  else if(n.shape==='start'||n.shape==='end')lines.push('  '+id+'(["'+label+'"])');
  else if(n.shape==='input')lines.push('  '+id+'[/"'+label+'"/]');
  else lines.push('  '+id+'["'+label+'"]');}
 for(const e of d.edges)lines.push('  '+name.get(e.from)+' -->'+(e.label?'|'+clean(e.label)+'|':'')+' '+name.get(e.to));
 return lines.join('\n')+'\n';
}
function sampleDiagram(){
 return sanitize({nodes:[
  {id:'s',label:'Start',shape:'start'},{id:'a',label:'Read order',shape:'input'},
  {id:'b',label:'In stock?',shape:'decision'},{id:'c',label:'Pack and ship',shape:'process'},
  {id:'e',label:'Wait for delivery',shape:'process'},{id:'z',label:'End',shape:'end'}],
  edges:[{from:'s',to:'a'},{from:'a',to:'b'},{from:'b',to:'c',label:'yes'},
   {from:'b',to:'e',label:'no'},{from:'e',to:'b'},{from:'c',to:'z'}]});
}
const api={newId,SHAPES,MAX_NODES,MAX_EDGES,MAX_LABEL,MAX_EDGE_LABEL,labelError,sanitize,parseImport,addNode,addEdge,removeNode,renameNode,validate,layout,fitScale,clampZoom,toSvg,toMermaid,sampleDiagram};
if(typeof module!=='undefined'&&module.exports)module.exports=api;root.DiagramCore=api;
})(typeof window!=='undefined'?window:globalThis);
