const fs=require('fs'),assert=require('assert');
const src=['model.js','fields.js'].map(f=>fs.readFileSync(__dirname+'/'+f,'utf8')).join('\n');
const {KM,FIELDS,EXAMPLES}=new Function('module',src+';return {KM,FIELDS,EXAMPLES}')(undefined);
let n=0;const near=(a,b,e,m)=>{n++;assert(Math.abs(a-b)<=e,`${m}: got ${a}, want ${b}`)},ok=(v,m)=>{n++;assert(v,m)};
const mk=(parts,o={})=>KM.clean({parts,field:{shapes:o.shapes||[],length:null},limits:o.limits||{},poses:[{id:'p',name:'P',x:0,...(o.pose||{})}],piece:o.piece,air:o.air});
const fr=KM.make('frame',{id:'f'});
// 1 drag-free parabola: y = y0 + x tan a - g x^2 / (2 v^2 cos^2 a)
for(const [a,v] of [[45,30],[66,27],[20,40]]){const P=KM.flight({y0:24,angle:a,speed:v,k:0});for(const q of [P[20],P[60>P.length-2?P.length-2:60]]){const x=q.x/12,c=Math.cos(a*KM.D2R);near(q.y/12,2+x*Math.tan(a*KM.D2R)-32.174*x*x/(2*v*v*c*c),1e-6,'parabola '+a)}}
// 2 range on flat ground: v^2 sin 2a / g = 27.974 ft for 30 ft/s at 45 deg
{const P=KM.flight({y0:0,angle:45,speed:30,k:0,dt:0.001});near(P.at(-1).x/12,900/32.174,0.05,'range')}
// 3 vertical drop with drag reaches terminal speed sqrt(g/k), and matches v = vt tanh(g t / vt)
{const k=0.02,vt=Math.sqrt(32.174/k),P=KM.flight({y0:2000,angle:0,speed:0,k,maxT:1.005});near(-P.at(-1).vy,vt*Math.tanh(32.174*P.at(-1).t/vt),1e-4,'tanh')}
// 4 drag constant by hand: FUEL 5.91 in, 0.474 lb, Cd 0.5: A = 0.19050 ft^2, k = 0.0765*0.5*0.19050/(0.948) = 0.007686
near(KM.dragK(5.91,0.474,0.5),0.007686,2e-6,'k');
// 5 forward kinematics: elevator base (2,4) at 30 in, carriage middle at y=4+30+2=36; arm 10 in at 30 deg; child roller at the tip
{const d=mk([fr,KM.make('elevator',{id:'e',x:2,y:4,h:24,stages:1,travel:40}),KM.make('arm',{id:'a',parent:'e',x:0,y:0,len:10}),KM.make('arm',{id:'b',parent:'a',x:0,y:0,len:6}),KM.make('roller',{id:'r',parent:'b',x:0,y:0})],{pose:{j:{e:30,a:30,b:60}}});
 const k=KM.fk(d,d.poses[0]);near(k.ends.e.x,2,1e-9,'ex');near(k.ends.e.y,36,1e-9,'ey');near(k.ends.a.x,2+10*Math.sqrt(3)/2,1e-9,'ax');near(k.ends.a.y,41,1e-9,'ay');near(k.ends.r.x,2+8.660254,1e-5,'rx');near(k.ends.r.y,47,1e-9,'wrist straight up');
 // two frames, equal sliding: outer top 28, inner top 28+15 = 43
 near(Math.max(...k.shapes.filter(s=>s.stage===1).flatMap(s=>s.pts.map(p=>p.y))),43,1e-9,'stage top');}
// 6 tilted elevator leans forward: 90 deg tilt puts the carriage straight ahead
{const d=mk([fr,KM.make('elevator',{id:'e',x:0,y:10,tilt:90,travel:20})],{pose:{j:{e:8}}});const e=KM.fk(d,d.poses[0]).ends.e;near(e.x,10,1e-9,'tilt x');near(e.y,10,1e-9,'tilt y')}
// 7 CG: symmetric robot sits on the centerline; two masses by hand
{const d=mk([fr,KM.make('box',{id:'l',x:-8,y:12,weight:5}),KM.make('box',{id:'r',x:8,y:12,weight:5})]);near(KM.cg(KM.fk(d,d.poses[0]).masses).x,0,1e-9,'sym');near(KM.cg([{x:0,y:4,w:30},{x:10,y:24,w:10}]).x,2.5,1e-12,'cgx');near(KM.cg([{x:0,y:4,w:30},{x:10,y:24,w:10}]).y,9,1e-12,'cgy')}
// 8 tipping: wheelbase 24, all weight at 12 in high, centered: a = g * 12 / 12 = 1 g
{const d=mk([KM.make('frame',{id:'f',wheelbase:24,weight:0,battery:0,bumperWeight:0}),KM.make('box',{id:'b',x:0,y:12,weight:50})]);const t=KM.tipping(d,KM.fk(d,d.poses[0]));near(t.brake,32.174,1e-9,'1g');near(t.launch,32.174,1e-9,'1g back');
 d.parts[1].x=13;ok(!KM.tipping(d,KM.fk(d,d.poses[0])).stable,'cg outside wheels tips')}
// 9 limits: arm straight out 20 in from the frame middle, frame 28: 6 in extension
{const d=mk([fr,KM.make('arm',{id:'a',x:0,y:20,len:20,j0:0})],{limits:{ext:5,maxH:20,startH:30,perimeter:100,weight:40}});const e=KM.extents(d,d.poses[0]);near(e.extFront,6,1e-9,'ext');near(e.top,21,1e-9,'top');const c=KM.poseChecks(d,d.poses[0]).filter(c=>c.level==='bad').map(c=>c.text).join('|');ok(/Too tall by 1 in/.test(c)&&/Extends 6 in past the frame, limit 5/.test(c),c);const g=KM.designChecks(d).map(c=>c.level).join();ok(g==='bad,bad',g)}
// 10 sweep: arm from 0 to 180 passes straight up: 12+16=28, end poses are only 13 high
{const d=mk([fr,KM.make('arm',{id:'a',x:0,y:12,len:16})],{limits:{maxH:25,ext:12}});d.poses=[{...d.poses[0],id:'a1',name:'A',j:{a:0}},{...d.poses[0],id:'a2',name:'B',j:{a:180}}];const s=KM.sweepChecks(d);ok(s.length===1&&/swings up to 28 in/.test(s[0].text),JSON.stringify(s))}
// 11 collisions and reach
{const d=mk([fr],{shapes:[{id:'w',kind:'rect',label:'W',x:16,y:0,w:10,h:10}]});const c=KM.collisions(d,d.poses[0]);ok(c.length&&c.every(q=>q.bumper),'bumper hit');near(c[0].depth,1.25,1e-9,'depth 17.25-16')}
near(KM.overlap([{x:0,y:0},{x:4,y:0},{x:4,y:4},{x:0,y:4}],[{x:2,y:-5},{x:2,y:9}]),2,1e-9,'line through box');
near(KM.overlap([{x:0,y:0},{x:4,y:0},{x:4,y:4},{x:0,y:4}],[{x:5,y:-5},{x:5,y:9}]),0,1e-9,'line beside box');
{const d=mk([fr,KM.make('arm',{id:'a',x:0,y:20,len:20,j0:0})],{shapes:[{id:'t',kind:'target',label:'T',x:30,y:18,w:4,h:4}]});const r=KM.reach(d,d.poses[0],'a',d.field.shapes[0]);ok(!r.hit&&r.heightOk,'reach');near(r.dx,10,1e-9,'dx');near(r.range[0],9,0.01,'from x=9 (30-1-20)');near(r.range[1],15,0.01,'to x=15')}
// 12 fixed shot without drag: the far edge loses one radius r, the near edge loses r / sin(entry angle), because the ball comes in at a slant
{const d=mk([fr,KM.make('shooter',{id:'s',x:0,y:24,speed:30,j0:60})],{shapes:[{id:'t',kind:'target',label:'T',x:300,y:70,w:40,h:2,open:'top'}],piece:{d:6,weight:.5},air:{cd:0}});const t=d.field.shapes[0],z=KM.safeZone(d,d.poses[0],'s',t);
 const h=4,v=30*Math.sin(Math.PI/3),T=(v+Math.sqrt(v*v-2*32.174*h))/32.174,X=30*.5*T*12;const en=Math.atan2(32.174*T-v,15);near(z.width,40-3-3/Math.sin(en),0.15,'width');near(z.best[1],340-3-X,0.1,'far end');
 const s=KM.shoot(d,{...d.poses[0],x:320-X},'s',t);ok(s.result.hit,'hit');near(s.result.entry,Math.atan2(32.174*T-v,15)/KM.D2R,0.7,'entry angle')}
// 13 facing the other way mirrors everything
{const d=EXAMPLES.shot(),p=d.poses[2],t=d.field.shapes.find(s=>s.id==='h5');const z=KM.safeZone(d,p,'sh',t),m=JSON.parse(JSON.stringify(d));m.field.length=null;const flip=s=>{if(s.x1!==undefined){s.x1=-s.x1;s.x2=-s.x2}else s.x=-s.x-(s.w||0)};m.field.shapes.forEach(flip);const z2=KM.safeZone(m,{...p,x:-p.x,face:-1},'sh',m.field.shapes.find(s=>s.id==='h5'));near(z2.width,z.width,0.05,'mirror')}
// 14 drag shortens the shot; examples are clean; every design survives a round trip
ok(KM.flight({y0:24,angle:60,speed:30,k:.0077}).at(-1).x<KM.flight({y0:24,angle:60,speed:30,k:0}).at(-1).x,'drag');
for(const k of ['shot','lift']){const d=EXAMPLES[k]();assert.deepStrictEqual(KM.clean(JSON.parse(JSON.stringify(d))),d);n++;const bad=[...KM.designChecks(d),...d.poses.flatMap(p=>KM.poseChecks(d,p)),...KM.sweepChecks(d)].filter(c=>c.level==='bad');ok(!bad.length,k+': '+bad.map(c=>c.text).join('|'))}
// 15 every built-in shape has a source; bad files are refused; loops of parents are cut
for(const f of [FIELDS[2025],FIELDS[2026]])for(const s of f.shapes)ok(s.rules.length&&(!s.approx||s.note),s.label);
assert.throws(()=>KM.clean({a:1}));{const d=KM.clean({parts:[{type:'arm',id:'a',parent:'b'},{type:'arm',id:'b',parent:'a'}]});ok(KM.fk(d,d.poses[0]).shapes.every(s=>s.pts.every(p=>Number.isFinite(p.x))),'loop')}
{const pk=KM.fromPack(JSON.parse(fs.readFileSync(__dirname+'/../packs/2023.json')));ok(pk.shapes.length&&pk.limits.perimeter===120,'pack')}
console.log(n+' checks passed');
