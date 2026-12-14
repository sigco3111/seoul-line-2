import {stamp} from './sim.js';

const avg=(stops,key)=>Math.round(stops.reduce((n,s)=>n+s[key],0)/(stops.length||1));
const count=(stops,test)=>stops.filter(test).length;
const signs=n=>n===0?'정시':`${Math.abs(n)}초 ${n>0?'지연':'조착'}`;
const goal=(label,read,passes,display=String)=>({label,read,passes,display});
const within=(n,max)=>Math.abs(n)<=max;
const clean=goal('위치 복구 없이 완주',s=>count(s,o=>o.recovered),n=>n===0,n=>`${n}회 복구`);
const mean=(key,min,label,unit)=>goal(label,s=>avg(s,key),n=>n>=min,n=>`${n}${unit}`);
const perStop=(label,test)=>goal(label,s=>count(s,test),(n,total)=>n===total,n=>`${n}개 역`);
const lastTime=max=>goal(`종착역 시간 오차 ±${max}초`,s=>s.at(-1)?.late,n=>n!=null&&within(n,max),n=>n==null?'미도착':signs(n));
const precise=(o,n)=>!o.recovered&&within(o.cm,n);
export const missions=[
 {id:'first',title:'첫 임무',tag:'입문',route:null,origin:0,legs:2,assist:true,art:'Bridge',
  tip:'잠실철교를 건너 두 역에 정차하세요. 제동은 정차 보조가 도와줍니다.',
  goals:[clean,mean('points',75,'역별 점수 평균 75점 이상','점'),perStop('모든 역 정차 오차 ±60 cm',o=>precise(o,60))]},
 {id:'delay',title:'지연 회복',tag:'시간표',route:null,origin:0,legs:4,assist:true,delay:25,art:'BlueHour',
  tip:'강변에서 25초 늦게 출발합니다. 제한속도를 지키며 종착 시각을 맞추세요.',
  goals:[clean,lastTime(5),goal('모든 구간에서 과속·비상 제동 없음',s=>count(s,o=>o.penalty>0||o.ebUsed),n=>n===0,n=>`${n}개 구간 위반`)]},
 {id:'precision',title:'정밀 정차',tag:'완전 수동',route:null,origin:1,legs:3,assist:false,art:'Jamsil',
  tip:'정차 보조 없이 정지선에 맞추세요. 정차 후에는 D 또는 출입문 버튼을 누르세요.',
  goals:[clean,perStop('모든 역 정차 오차 ±100 cm',o=>precise(o,100)),perStop('모든 역 정차 오차 ±30 cm',o=>precise(o,30))]},
 {id:'comfort',title:'부드러운 출근길',tag:'승차감',route:'seongsu',origin:0,legs:2,assist:true,art:'seongsu',
  tip:'성수지선에서 가속과 제동을 부드럽게 이어 가세요.',
  goals:[clean,mean('comfort',85,'평균 승차감 85% 이상','%'),mean('comfort',90,'평균 승차감 90% 이상','%')]},
 {id:'schedule',title:'시간표대로',tag:'정시 운행',route:'sinjeong',origin:0,legs:2,assist:true,art:'sinjeong',
  tip:'신정지선에서 두 역의 도착 시각을 맞추세요. 예정 시각보다 먼저 도착해도 시간 오차가 됩니다.',
  goals:[clean,perStop('모든 역 시간 오차 ±10초',o=>within(o.late,10)),perStop('모든 역 시간 오차 ±3초',o=>within(o.late,3))]}
];
export function missionPlan(routes,m){
 const service=m.route==null?0:routes.findIndex(r=>r.key===m.route);
 const stops=routes[service]?.stations;
 const start=stops?.[m.origin],finishIndex=m.origin+m.legs,end=stops?.[finishIndex];
 if(!start||!end)throw RangeError('미션 운행 구간');
 return {service,start,end,finishIndex,seconds:stamp(end.arrival)-stamp(start.departure)-(m.delay||0)}
}
export function missionResult(sim){
 const m=sim.mission,s=sim.stopsMade;
 if(!m||!sim.complete||s.length!==m.legs)return null;
 const goals=m.goals.map(g=>{
   const value=g.read(s);
   return {label:g.label,passed:g.passes(value,m.legs),value:g.display(value)}
 });
 return {goals,stars:count(goals,g=>g.passed),points:avg(s,'points')}
}
export const recordKey='seoul-line2.missions.v1';
export function missionRecords(storage){
 let data;
 try{data=JSON.parse(storage().getItem(recordKey))}catch{}
 const best=Object.create(null);
 for(const {id} of missions){
   const r=data?.[id];
   if(Number.isInteger(r?.stars)&&r.stars>=0&&r.stars<=3&&Number.isInteger(r.points)&&r.points>=0&&r.points<=100)
     best[id]={stars:r.stars,points:r.points};
 }
 return {best,save(id,result){
   if(!result||!missions.some(m=>m.id===id))return false;
   const {stars,points}=result,previous=best[id];
   if(previous&&(stars<previous.stars||stars===previous.stars&&points<=previous.points))return false;
   best[id]={stars,points};
   try{storage().setItem(recordKey,JSON.stringify(best))}catch{}
   return true
 }}
}
