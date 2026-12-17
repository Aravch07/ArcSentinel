'use strict';
function convertSignal(text,Detector,options){
  const lines=text.trim().split(/\r?\n/);
  const header=lines.shift().split(',').map(s=>s.trim().toLowerCase());
  const t=header.indexOf('time_s'),a=header.indexOf('current_a');
  if(t<0||a<0||lines.length<2||lines.length>32768)
    throw Error('Use time_s and current_a columns with 2–32,768 samples.');
  const detector=new Detector(options);
  let previous,firstHit=null,firstTrip=null;
  const rows=lines.map((line,index)=>{
    const cells=line.split(',');
    const time=Number(cells[t]),amps=Number(cells[a]);
    const mA=amps*1000;
    const floor=Math.floor(mA);
    const counts=Math.abs(mA-floor-.5)<1e-9?floor+(Math.abs(floor)%2):Math.round(mA);
    if(!cells[t]?.trim()||!cells[a]?.trim()||![time,amps].every(Number.isFinite))
      throw Error('Missing or invalid reading on row '+(index+2));
    if(index&&Math.abs(time-previous.time-4e-6)>8e-8)
      throw Error('Expected a 4 µs interval on row '+(index+2));
    if(counts< -32768||counts>32767)throw Error('Signed 16-bit overflow on row '+(index+2));
    const delta=index?Math.abs(counts-previous.counts):0;
    const {state,hit}=detector.consume(counts);
    if(hit&&firstHit===null)firstHit=index;
    if(state===3&&firstTrip===null)firstTrip=index;
    const hex=(counts&65535).toString(16).padStart(4,'0');
    previous={time,counts};
    return [index,time,amps,counts,hex,delta,+hit,detector.count,state,
      ['NORMAL','SWITCHING','SUSPICIOUS','ARC-LIKE'][state],+detector.baselineSeen,+detector.tripSeen];
  });
  const words=rows.map(row=>row[4]);
  const headerOut='index,time_s,current_a,counts,hex16,delta,hit,window_count,state_code,state,baseline_latched,trip_latched';
  return {rows,firstHit,firstTrip,final:rows.at(-1)[9],
    csv:[headerOut,...rows.map(row=>row.join(','))].join('\n')+'\n',
    mem:words.join('\n')+'\n',
    coe:'memory_initialization_radix=16;\nmemory_initialization_vector=\n'+words.join(',\n')+';\n'};
}
if(typeof module!=='undefined')module.exports=convertSignal;
