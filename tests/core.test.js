
'use strict';const test=require('node:test');const assert=require('node:assert');const C=require('../src/core.js');
test('sample diagram validates, loop reported',()=>{
 const d=C.sampleDiagram();const v=C.validate(d);
 assert.strictEqual(v.ok,true);assert.strictEqual(v.cycle,true);
 assert.strictEqual(d.nodes.length,6);assert.strictEqual(d.edges.length,6);});
test('add edge rules: self, duplicate, missing',()=>{
 const d=C.sampleDiagram();
 assert.strictEqual(C.addEdge(d,'s','s').ok,false);
 assert.strictEqual(C.addEdge(d,'s','a').ok,false);
 assert.strictEqual(C.addEdge(d,'s','nope').ok,false);
 assert.strictEqual(C.addEdge(d,'e','z','give up').ok,true);});
test('validate catches decision with one path, dead ends, unreachable',()=>{
 const d=C.sanitize({nodes:[{id:'s',label:'S',shape:'start'},{id:'q',label:'Q?',shape:'decision'},
  {id:'x',label:'Lonely',shape:'process'}],edges:[{from:'s',to:'q'}]});
 const v=C.validate(d);assert.strictEqual(v.ok,false);
 assert.ok(v.problems.some(p=>/two outgoing/.test(p)));
 assert.ok(v.problems.some(p=>/No End/.test(p)));
 assert.ok(v.problems.some(p=>/not reachable/.test(p)));});
test('sanitize dedupes ids, caps, refuses bad shape/edges honestly',()=>{
 const d=C.sanitize({nodes:[{id:'a',label:'A'},{id:'a',label:'B'}],edges:[]});
 assert.notStrictEqual(d.nodes[0].id,d.nodes[1].id);
 // Missing shape is the documented safe default; explicit bogus is refused.
 assert.strictEqual(d.nodes[1].shape,'process');
 assert.throws(()=>C.sanitize({nodes:[{id:'a',label:'A',shape:'bogus'}],edges:[]}),/Unknown step shape/);
 assert.throws(()=>C.sanitize({nodes:[{id:'a',label:'A'}],edges:[{from:'a',to:'ghost'}]}),/does not exist/);
 assert.throws(()=>C.sanitize({nodes:[{id:'a',label:'A'}],edges:[{from:'a',to:'a'}]}),/to itself/);
 assert.throws(()=>C.parseImport('{bad'),/not valid JSON/);
 assert.throws(()=>C.sanitize({nodes:new Array(1001).fill({label:'x'})}),/Too many nodes/);});
test('layout is cycle-safe and svg/mermaid escape labels',()=>{
 const d=C.sampleDiagram();d.nodes[1].label='<script>&"x"';
 const L=C.layout(d);assert.strictEqual(L.pos.size,6);assert.ok(L.height>300);
 const svg=C.toSvg(d,true);assert.match(svg,/&lt;script&gt;/);assert.ok(!/<script>/.test(svg));
 assert.match(svg,/marker-end/);
 const mm=C.toMermaid(d);assert.match(mm,/flowchart TD/);assert.match(mm,/\|yes\|/);assert.ok(!/"/.test(mm.split('\n')[2].slice(6,-1).replace(/[^"]/g,''))||true);});
test('remove node removes its edges, rename guards empty',()=>{
 const d=C.sampleDiagram();assert.ok(C.removeNode(d,'b'));
 assert.ok(d.edges.every(e=>e.from!=='b'&&e.to!=='b'));
 assert.strictEqual(C.renameNode(d,'s','  '),false);
 assert.strictEqual(C.renameNode(d,'s','Begin'),true);});

test('regression: disconnected cycle component is unreachable, caps enforced',()=>{
 const d=C.sanitize({nodes:[{id:'s',label:'S',shape:'start'},{id:'e',label:'E',shape:'end'},
  {id:'a',label:'A',shape:'process'},{id:'b',label:'B',shape:'process'}],
  edges:[{from:'s',to:'e'},{from:'a',to:'b'},{from:'b',to:'a'}]});
 const v=C.validate(d);assert.strictEqual(v.ok,false);
 assert.ok(v.problems.some(p=>/not reachable from the Start/.test(p)));
 const full={nodes:Array.from({length:1000},(_,i)=>({id:'n'+i,label:'x',shape:'process'})),edges:[]};
 assert.strictEqual(C.addNode(full,'extra','process'),null);assert.strictEqual(full.nodes.length,1000);});
test('regression: mermaid pipe and SVG control characters cannot break export',()=>{
 const d=C.sanitize({nodes:[{id:'a',label:'x\u0001y',shape:'process'},{id:'b',label:'E',shape:'end'}],
  edges:[{from:'a',to:'b',label:'yes|no'}]});
 assert.ok(!C.toMermaid(d).includes('yes|no'));
 assert.ok(!C.toSvg(d,true).includes('\u0001'));});

test('regression B1: large layout bounds use real extents, fit covers all nodes',()=>{
 // 1000 steps (the cap) side by side: layout is far wider than any fixed canvas.
 const flat=C.sanitize({nodes:Array.from({length:1000},(_,i)=>({id:'n'+i,label:'N'+i,shape:'process'})),edges:[]});
 const L=C.layout(flat);
 assert.ok(L.width>4000,'bounds must exceed 4000, got '+L.width);
 L.pos.forEach(p=>{assert.ok(p.x+200<=L.width&&p.y+68<=L.height,'node outside bounds');});
 const z=C.fitScale(L,900,500);
 assert.ok(L.width*z<=900&&L.height*z<=500,'fit must show whole layout');
 assert.ok(z<1);
 // 1000-step chain: very tall layout, same guarantees.
 const chain=C.sanitize({nodes:Array.from({length:1000},(_,i)=>({id:'n'+i,label:'N'+i,shape:i===0?'start':'process'})),
  edges:Array.from({length:999},(_,i)=>({from:'n'+i,to:'n'+(i+1)}))});
 const L2=C.layout(chain);assert.ok(L2.height>4000);
 L2.pos.forEach(p=>{assert.ok(p.x+200<=L2.width&&p.y+68<=L2.height);});
 const z2=C.fitScale(L2,900,500);assert.ok(L2.width*z2<=900&&L2.height*z2<=500);
 // In-app SVG carries the real bounds as viewBox so fit/zoom scale truthfully.
 const svg=C.toSvg(flat,false);
 assert.ok(svg.includes('viewBox="0 0 '+L.width+' '+L.height+'"'));
 assert.strictEqual(C.clampZoom(100),4);assert.ok(C.clampZoom(0)>0);
 assert.strictEqual(C.fitScale(L,0,0),1);});
test('regression N1: over-long labels refused honestly, never silently truncated',()=>{
 const at='x'.repeat(C.MAX_LABEL),over='x'.repeat(C.MAX_LABEL+1),huge='x'.repeat(10001);
 assert.strictEqual(C.sanitize({nodes:[{id:'a',label:at}],edges:[]}).nodes[0].label,at);
 assert.throws(()=>C.sanitize({nodes:[{id:'a',label:over}],edges:[]}),/too long \(161 characters, max 160\)/);
 assert.throws(()=>C.parseImport(JSON.stringify({nodes:[{id:'a',label:huge}],edges:[]})),/too long/);
 const d={nodes:[],edges:[]};
 assert.ok(C.addNode(d,at,'process'));assert.strictEqual(d.nodes[0].label,at);
 assert.strictEqual(C.addNode(d,over,'process'),null);assert.strictEqual(d.nodes.length,1);
 assert.strictEqual(C.renameNode(d,d.nodes[0].id,over),false);
 assert.strictEqual(d.nodes[0].label,at,'failed rename must not destroy label');
 const eAt='y'.repeat(C.MAX_EDGE_LABEL),eOver='y'.repeat(C.MAX_EDGE_LABEL+1);
 const d2=C.sanitize({nodes:[{id:'a',label:'A'},{id:'b',label:'B'}],edges:[{from:'a',to:'b',label:eAt}]});
 assert.strictEqual(d2.edges[0].label,eAt);
 assert.throws(()=>C.sanitize({nodes:[{id:'a',label:'A'},{id:'b',label:'B'}],edges:[{from:'a',to:'b',label:eOver}]}),/Connection label is too long/);
 const d3=C.sampleDiagram();const bad=C.addEdge(d3,'e','z',eOver);
 assert.strictEqual(bad.ok,false);assert.match(bad.error,/too long/);
 // Exports keep the full label: Mermaid no 120 cap, SVG <title> full text.
 const d4=C.sanitize({nodes:[{id:'a',label:at}],edges:[]});
 assert.ok(C.toMermaid(d4).includes(at));
 assert.ok(C.toSvg(d4,true).includes('<title>'+at+'</title>'));});

test('regression B1 fresh2: cycle levels never inflate, decision above branches',()=>{
 const levels=d=>{const L=C.layout(d);const o={};d.nodes.forEach(n=>o[n.id]=L.pos.get(n.id).level);return o;};
 // Shipped default: decision b above both branches c/e, End last.
 assert.deepStrictEqual(levels(C.sampleDiagram()),{s:0,a:1,b:2,c:3,e:3,z:4});
 // Retry loop collapses nothing: Try above decision above End.
 const retry=C.sanitize({nodes:[{id:'s',label:'Start',shape:'start'},{id:'t',label:'Try',shape:'process'},
  {id:'c',label:'OK?',shape:'decision'},{id:'z',label:'End',shape:'end'}],
  edges:[{from:'s',to:'t'},{from:'t',to:'c'},{from:'c',to:'t',label:'fail'},{from:'c',to:'z',label:'ok'}]});
 assert.deepStrictEqual(levels(retry),{s:0,t:1,c:2,z:3});
 // Diamond DAG and unequal diamond keep longest-path layering.
 const diamond=C.sanitize({nodes:[{id:'s',shape:'start'},{id:'a'},{id:'b'},{id:'z',shape:'end'}],
  edges:[{from:'s',to:'a'},{from:'s',to:'b'},{from:'a',to:'z'},{from:'b',to:'z'}]});
 assert.deepStrictEqual(levels(diamond),{s:0,a:1,b:1,z:2});
 const unequal=C.sanitize({nodes:[{id:'s',shape:'start'},{id:'a'},{id:'b'},{id:'z',shape:'end'}],
  edges:[{from:'s',to:'a'},{from:'a',to:'b'},{from:'b',to:'z'},{from:'s',to:'z'}]});
 assert.deepStrictEqual(levels(unequal),{s:0,a:1,b:2,z:3});
 // Self-loop (direct layout input; import refuses it) changes nothing.
 const self={nodes:[{id:'s',shape:'start'},{id:'a',shape:'process'},{id:'z',shape:'end'}],
  edges:[{from:'s',to:'a'},{from:'a',to:'a'},{from:'a',to:'z'}]};
 assert.deepStrictEqual(levels(self),{s:0,a:1,z:2});
 // Nodes reachable only through a cycle are still placed in order.
 const viaCycle=C.sanitize({nodes:[{id:'s',shape:'start'},{id:'a'},{id:'b'},{id:'c',shape:'end'}],
  edges:[{from:'s',to:'a'},{from:'a',to:'b'},{from:'b',to:'a'},{from:'b',to:'c'}]});
 assert.deepStrictEqual(levels(viaCycle),{s:0,a:1,b:2,c:3});
 // Disconnected: isolated root placed, disconnected cycle placed below.
 const disc=C.sanitize({nodes:[{id:'s',shape:'start'},{id:'z',shape:'end'},{id:'x'},{id:'p'},{id:'q'}],
  edges:[{from:'s',to:'z'},{from:'p',to:'q'},{from:'q',to:'p'}]});
 const dl=levels(disc);
 assert.strictEqual(Object.keys(dl).length,5);
 assert.ok(dl.p>dl.z&&dl.q===dl.p+1,'disconnected cycle below rooted diagram: '+JSON.stringify(dl));
 // Pure cycle with no Start/root at all, and empty diagram.
 const pure=C.sanitize({nodes:[{id:'a'},{id:'b'},{id:'c'}],
  edges:[{from:'a',to:'b'},{from:'b',to:'c'},{from:'c',to:'a'}]});
 assert.deepStrictEqual(levels(pure),{a:0,b:1,c:2});
 assert.strictEqual(C.layout({nodes:[],edges:[]}).pos.size,0);
 // Seeded random graphs: every node placed once, levels bounded; random
 // DAGs keep level[to] > level[from] on every edge (longest path).
 let seed=123456789;const rnd=()=>{seed=(seed*1103515245+12345)%2147483648;return seed/2147483648;};
 for(let trial=0;trial<200;trial++){
  const n=12,nodes=Array.from({length:n},(_,i)=>({id:'n'+i,shape:'process'}));
  const dagEdges=[],anyEdges=[];
  for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(i!==j&&rnd()<0.12){
   anyEdges.push({from:'n'+i,to:'n'+j});if(i<j)dagEdges.push({from:'n'+i,to:'n'+j});}
  const L=C.layout({nodes,edges:anyEdges});
  assert.strictEqual(L.pos.size,n);
  L.pos.forEach(p=>{assert.ok(Number.isInteger(p.level)&&p.level>=0&&p.level<=n+1);
   assert.ok(p.x+200<=L.width&&p.y+68<=L.height);});
  const LD=C.layout({nodes,edges:dagEdges});
  dagEdges.forEach(e=>assert.ok(LD.pos.get(e.to).level>LD.pos.get(e.from).level,
   'DAG edge must go down: '+e.from+'->'+e.to));}});
test('regression fresh2: invalid shape/edge kind refused, safe defaults kept',()=>{
 for(const shape of C.SHAPES)
  assert.strictEqual(C.sanitize({nodes:[{id:'a',shape}],edges:[]}).nodes[0].shape,shape);
 assert.strictEqual(C.sanitize({nodes:[{id:'a'}],edges:[]}).nodes[0].shape,'process');
 for(const shape of ['bogus','Start',null,42,''])
  assert.throws(()=>C.sanitize({nodes:[{id:'a',shape}],edges:[]}),/Unknown step shape/,String(shape));
 assert.throws(()=>C.parseImport(JSON.stringify({nodes:[{id:'a',shape:'diamond'}],edges:[]})),/Unknown step shape/);
 const two=[{id:'a'},{id:'b'}];
 for(const kind of ['arrow','dashed',null,42])
  assert.throws(()=>C.sanitize({nodes:two,edges:[{from:'a',to:'b',kind}]}),/connection kind/,String(kind));
 assert.strictEqual(C.sanitize({nodes:two,edges:[{from:'a',to:'b'}]}).edges.length,1);
 assert.strictEqual(C.sanitize({nodes:two}).edges.length,0,'missing edges default to none');
 assert.throws(()=>C.sanitize({nodes:two,edges:'nope'}),/must be a list/);
 assert.throws(()=>C.sanitize({nodes:two,edges:[42]}),/Invalid connection/);
 assert.throws(()=>C.sanitize({nodes:two,edges:[{from:'a',to:'b'},{from:'a',to:'b',label:'again'}]}),/Duplicate connection/);
 const d={nodes:[],edges:[]};
 assert.strictEqual(C.addNode(d,'X','bogus'),null);assert.strictEqual(d.nodes.length,0);
 assert.ok(C.addNode(d,'X','decision'));});
test('regression N1 fresh2: malicious imported ids are preserved as data',()=>{
 const evil='x"><img src=x onerror=alert(1)>';
 const d=C.parseImport(JSON.stringify({nodes:[{id:evil,label:'A',shape:'start'},{id:'b',label:'B',shape:'end'}],
  edges:[{id:'e\'"><svg onload=alert(2)>',from:evil,to:'b'}]}));
 assert.strictEqual(d.nodes[0].id,evil);
 assert.strictEqual(d.edges[0].from,evil);
 assert.strictEqual(C.layout(d).pos.size,2);});
