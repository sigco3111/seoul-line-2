import test from 'node:test';
import assert from 'node:assert/strict';
import {Run,stamp} from '../drive/src/sim.js';
import {missions,missionPlan,missionResult,missionRecords,recordKey} from '../drive/src/missions.js';
import route from '../drive/data/route.json' with {type:'json'};
import network from '../drive/data/network.json' with {type:'json'};
const routes=[route,...network.services];
const get=id=>missions.find(m=>m.id===id);
function trial(m){const p=missionPlan(routes,m),s=new Run(routes[p.service]);s.startAt(p.start.s);s.setMission(m,p.finishIndex);return s}
function arrive(s,{late=0,error=.2,recovered=false,comfort=100}={}){
 s.command(1);s.time=s.due+late+.001;s.s=s.target.s+error;s.ride.loss=100-comfort;
 if(recovered){s.state='missed';s.recover()}else s.arrive();
 s.door();for(let i=0;i<10;i++)s.tick(.2);
 if(s.idx!==s.finishIndex){for(let i=0;i<250&&!s.complete&&s.state!=='ready';i++)s.tick(.2)}
 else for(let i=0;i<20&&!s.complete;i++)s.tick(.2);
}
test('all missions have a valid increasing start/finish on the intended line',()=>{
 for(const m of missions){const p=missionPlan(routes,m);assert.ok(p.seconds>0);assert.ok(p.end.s>p.start.s);assert.equal(p.finishIndex,m.origin+m.legs)}
 assert.equal(missionPlan(routes,get('first')).end.name,'잠실');
 assert.equal(missionPlan(routes,get('comfort')).end.name,'신답');
 assert.equal(missionPlan(routes,get('schedule')).end.name,'양천구청');
});
test('mission rules are isolated from free driving and block automatic operation',()=>{
 const s=new Run(route);s.assist=true;s.realDwell=false;s.startAt(1800);s.setMission(get('precision'),4);
 assert.equal(s.assist,false);assert.equal(s.realDwell,true);assert.equal(s.finishIndex,4);
 s.setAuto(true);assert.equal(s.state,'ready');assert.equal(s.auto,false);
 s.reset();assert.equal(s.assist,true);assert.equal(s.realDwell,false);assert.equal(s.mission,null);
 s.setMission(get('delay'),4);assert.equal(s.time,stamp('19:00:25'));assert.equal(s.due,stamp('19:02:00'));
});
test('first mission ends at Jamsil and scores only a completed route',()=>{
 const s=trial(get('first'));assert.equal(missionResult(s),null);arrive(s);assert.equal(missionResult(s),null);
 arrive(s);assert.equal(s.complete,true);assert.equal(s.target.name,'잠실');assert.equal(missionResult(s).stars,3);
 assert.equal(missionResult(s).points,s.scores);
});
test('precision reports recovered stops honestly and honors inclusive centimetre bounds',()=>{
 const m=get('precision'),good=trial(m);
 for(let i=0;i<m.legs;i++){
   arrive(good,{error:i===0?-.3:.3});
   if(!good.complete){good.door();for(let j=0;j<30;j++)good.tick(.2)}
 }
 assert.equal(missionResult(good).stars,3);
 const altered={mission:m,complete:true,stopsMade:good.stopsMade.map((o,i)=>i?o:{...o,recovered:true})};
 assert.equal(missionResult(altered).stars,0);
});
test('delay goals use the real terminal timetable and count overspeed/EB separately',()=>{
 const m=get('delay'),stop={recovered:false,cm:17,points:80,late:5,penalty:0,ebUsed:false};
 const s={mission:m,complete:true,stopsMade:[stop,stop,stop,stop]};assert.equal(missionResult(s).stars,3);
 s.stopsMade[3]={...stop,late:-6,ebUsed:true};assert.equal(missionResult(s).stars,1);
});
test('best records prefer stars then points, survive reload and ignore invalid data',()=>{
 const values=new Map(),storage=()=>({getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)}),r=missionRecords(storage);
 assert.equal(r.save('first',{stars:2,points:80}),true);assert.equal(r.save('first',{stars:1,points:100}),false);
 assert.equal(r.save('first',{stars:2,points:81}),true);assert.equal(r.save('first',{stars:3,points:70}),true);
 assert.deepEqual(missionRecords(storage).best.first,{stars:3,points:70});
 values.set(recordKey,'{"first":{"stars":999,"points":100}}');assert.equal(missionRecords(storage).best.first,undefined);
});

// Drive the actual fixed-tick physics and manual acceleration/braking, rather
// than writing the clock or arrival records directly. No autoplay for credit.
test('the delayed departure is recoverable within the limit using manual inputs',()=>{
 const s=trial(get('delay'));
 for(let i=0;i<4000&&!s.complete;i++){
   if(s.state==='ready')s.command(4);
   if(s.state==='run'){
     const limit=s.limit/3.6;
     const cap=s.s<1380?Math.min(limit,Math.sqrt((65/3.6)**2+(1380-s.s)*1.04)):
       s.s<1835?Math.min(limit,Math.sqrt((55/3.6)**2+(1835-s.s)*1.04)):limit;
     const desired=cap-.5;
     s.command(s.left<12?4:s.v>desired+.16?-3:s.v<desired-.16?4:0);
   }
   s.tick(.15);
 }
 assert.equal(s.stopsMade[0].late>0,true);
 assert.equal(missionResult(s)?.stars,3);
 assert.equal(s.stopsMade.some(o=>o.auto||o.penalty),false);
});
