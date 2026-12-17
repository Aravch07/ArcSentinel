'use strict';
let plant, trends, frozen=false, previousFrame=0, shaftAngle=0, flowDistance=0;
const green='#50e3bb', red='#ff776f', muted='#a4b5d6', amber='#fbc56d', blue='#81baff';
const roomTab=document.querySelector('nav button');
const parameters={volts:'V',torque:'N·m',resistance:'Ω'};
const switches={mainCB:'breaker',motorCB:'motor',bankCB:'heater',arcCB:'fault',ack:'ack',clearLatch:'reset'};

function showRoom(){
  $('csvLab').hidden=true;
  pause();
  for(const tab of tabs){
    tab.classList.remove('active');
    tab.setAttribute('aria-pressed','false');
  }
  roomTab.classList.add('active');
  $('room').hidden=false;
  $('lab').hidden=true;
  $('guide').hidden=true;
  document.body.classList.add('operations');
  previousFrame=performance.now();
  refreshRoom();
}
function rpm(){return plant.speed*30/Math.PI;}
function snapshot(){
  trends.push([plant.tick*4e-6,plant.current,plant.bus,rpm()]);
  if(trends.length>501)trends.shift();
}
function restartRoom(){
  plant=new Feeder(ArcDetector);
  trends=[];
  frozen=false;
  previousFrame=performance.now();
  shaftAngle=flowDistance=0;
  for(const key of Object.keys(parameters))$(key).value=plant[key];
  snapshot();
  refreshRoom();
}
function operate(action){
  plant.operate(action);
  refreshRoom();
}
for(const [id,action] of Object.entries(switches))$(id).onclick=()=>operate(action);
for(const [key,unit] of Object.entries(parameters)){
  $(key).oninput=()=>{
    plant[key]=Number($(key).value);
    plant.solve();
    refreshRoom();
  };
  $(key).onchange=()=>plant.log('SET',key+' = '+plant[key]+' '+unit);
}
$('restart').onclick=restartRoom;
$('hold').onclick=()=>{frozen=!frozen;previousFrame=performance.now();refreshRoom();};
$('single').onclick=()=>{advanceRoom(1);refreshRoom();};
function exportRows(name,header,rows){
  const file=new Blob([[header,...rows.map(row=>row.join(','))].join('\n')],{type:'text/csv'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(file);a.download=name;
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
$('saveTrend').onclick=()=>exportRows('feeder.csv','seconds,current_a,bus_v,rpm',trends);
$('saveTrip').onclick=()=>exportRows('trip.csv','time_us,current_ma,hit,window_count,state',plant.capture);

function advanceRoom(steps){
  while(steps>0){
    const chunk=Math.min(steps,5000-plant.tick%5000);
    plant.advance(chunk);
    steps-=chunk;
    if(!reduced.matches){
      shaftAngle+=plant.speed*chunk*4e-6*.045;
      flowDistance+=Math.min(200,plant.current*14)*chunk*4e-6;
    }
    if(plant.tick%5000===0)snapshot();
  }
}
function frame(time){
  requestAnimationFrame(frame);
  if($('room').hidden||frozen||time-previousFrame<30)return;
  const elapsed=Math.min(100,time-previousFrame);
  previousFrame=time;
  advanceRoom(Math.round(elapsed*250*Number($('rate').value)));
  refreshRoom();
}
function setText(id,value){
  if($(id).textContent!==value)$(id).textContent=value;
}
function refreshRoom(){
  const f=plant;
  for(const key of Object.keys(parameters)){
    const range=$(key);
    range.style.setProperty('--fill',100*(range.value-range.min)/(range.max-range.min)+'%');
  }
  const status=f.latched?'TRIPPED':f.closed?'ENERGIZED':'ISOLATED';
  setText('lineStatus',status);
  $('lineStatus').className=f.latched?'bad':f.closed?'good':'';
  setText('simClock',(frozen?'PAUSED  ':'LIVE  ')+(f.tick*4e-6).toFixed(frozen?6:2)+' s');
  setText('hold',frozen?'Resume':'Pause');
  $('single').disabled=!frozen;
  const meters=[['Bus voltage',f.bus.toFixed(2),'V'],['Feeder current',f.current.toFixed(2),'A'],
    ['Load power',f.power.toFixed(0),'W'],['Motor speed',rpm().toFixed(0),'rpm'],
    ['Relay window',f.detector.count,'/ 16']];
  if(!$('meters').children.length){
    $('meters').innerHTML=meters.map(([label,,unit])=>
      '<div><small>'+label+'</small><b></b><em>'+unit+'</em><i></i></div>').join('');
    $('relayBits').innerHTML='<i></i>'.repeat(16);
  }
  meters.forEach(([,value],i)=>{
    const meter=$('meters').children[i];
    meter.querySelector('b').textContent=value;
    meter.style.setProperty('--level',Math.min(100,100*value/[48,32,1500,3000,16][i])+'%');
  });
  const bits=f.latched?f.capture:f.records;
  Array.from($('relayBits').children).forEach((bit,i)=>{
    bit.classList.toggle('filled',Boolean(bits.at(i-16)?.[2]));
  });
  $('relayBits').title=f.latched?'Threshold hits at trip':'Most recent threshold hits';
  $('arcCB').classList.toggle('faultActive',f.fault);
  $('simClock').classList.toggle('paused',frozen);
  for(const [key,unit] of Object.entries(parameters))setText(key+'Value',f[key]+' '+unit);
  setText('mainCB',f.closed?'Open main':'Close main');
  setText('motorCB',f.motor?'Stop motor':'Start motor');
  setText('bankCB',f.heater?'Disconnect bank':'Connect bank');
  setText('arcCB',f.fault?'Remove fault':'Inject arc');
  $('mainCB').disabled=f.latched;
  $('ack').disabled=!f.latched||f.acknowledged;
  $('clearLatch').disabled=!f.latched||!f.acknowledged||f.fault;
  setText('relay',f.latched?'LOCKOUT':f.overloadTicks?'OVERLOAD':names[f.detector.state].toUpperCase());
  $('relay').className=f.latched?'bad':'good';
  let advice='Arc pickup 8 of 16 · 80 mA change. Overcurrent pickup 18 A · 100 ms.';
  if(!f.closed)advice='Main open. Close the breaker to energize connected branches.';
  if(f.fault)advice='Intermittent fault enabled. A trip requires sufficient current changes.';
  if(f.latched){
    const next=!f.acknowledged?'Acknowledge alarm.':f.fault?'Remove fault before reset.':'Reset relay, then close main.';
    advice=f.tripRecord.reason+'. '+next;
  }
  setText('interlock',advice);
  setText('energy',f.energy.toFixed(3)+' Wh delivered');
  const journal=$('journal');
  if(journal.firstEvent!==f.events[0]){
    journal.firstEvent=f.events[0];
    journal.innerHTML=f.events.map(e=>'<div><time>'+(e.time/1e6).toFixed(3)+'</time><b class="'+
      (['FAULT','TRIP'].includes(e.kind)?'bad':'')+'">'+e.kind+'</b><span>'+e.message+'</span></div>').join('');
  }
  if(floorMode)drawFloor(f,shaftAngle,flowDistance);
  else drawFeeder();
  setText('branchReadout','M1 '+(f.closed&&f.motor&&!f.gap?f.armature:0).toFixed(1)+' A · R1 '+f.bankCurrent.toFixed(1)+' A');
  plotRoom('trend',trends,[[1,32,green],[2,50,blue],[3,3000,amber]],false);
  const trip=f.tripRecord;
  $('saveTrip').disabled=!trip;
  $('captureChart').hidden=!trip;
  $('captureChart').style.display=trip?'block':'none';
  setText('captureText',trip?trip.reason+' at '+(trip.tick*4e-6).toFixed(6)+' s · '+trip.count+
    ' hits at trip · green = current (mA), amber = window count.':'Armed. The last 64 detector samples will freeze here when the breaker trips.');
  if(trip)plotRoom('captureChart',f.capture,[[1,Math.max(100,...f.capture.map(r=>r[1])),green],[3,16,amber]],true);
}

function drawFeeder(){
  const c=$('plantDiagram').getContext('2d'),f=plant;
  c.setTransform(2,0,0,2,0,0);
  c.clearRect(0,0,760,320);
  c.lineJoin='round';c.lineCap='round';
  function text(value,x,y,color='#c2d3da',size=15){
    c.font='bold '+size+'px monospace';c.fillStyle=color;c.textAlign='center';c.fillText(value,x,y);
  }
  function line(points,color,width=3){
    c.strokeStyle=color;c.lineWidth=width;c.beginPath();
    for(const p of points)c.lineTo(...p);
    c.stroke();
  }
  function wire(points,on,current){
    line(points,on?green:'#455966',4);
    if(current>.005){
      c.setLineDash([3,24]);c.lineDashOffset=-flowDistance;
      line(points,'#f3ffff',5);c.setLineDash([]);
    }
  }
  function ring(x,y,r,color){
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);
    c.fillStyle='#101c24';c.fill();c.strokeStyle=color;c.lineWidth=3;c.stroke();
  }
  function contact(x,y,closed,on,tag){
    const color=closed?(on?green:muted):red;
    line([[x-22,y],[x+22,closed?y:y-26]],color,5);
    for(const d of [-22,22])ring(x+d,y,5,color);
    text(tag,x,y+27,color,14);
  }
  for(let x=10;x<760;x+=20)for(let y=10;y<320;y+=20){
    c.fillStyle='#22333d';c.fillRect(x,y,1.5,1.5);
  }
  const on=f.closed&&!f.gap;
  const motorOn=on&&f.motor,bankOn=on&&f.heater;
  const motorA=motorOn?f.armature:0;
  ring(58,149,31,blue);text('DC',58,156,blue,21);
  text(f.volts+' V',58,207);
  wire([[89,149],[138,149]],true,f.current);
  contact(160,149,f.closed,true,'QF1');
  wire([[182,149],[239,149]],f.closed,f.current);
  if(f.fault){
    line([[239,149],[250,134],[254,161],[266,137],[271,149]],amber,4);
    text('FAULT',255,188,amber);
  }else wire([[239,149],[271,149]],on,f.current);
  wire([[271,149],[325,149]],on,f.current);
  line([[325,49],[325,258]],on?green:muted,8);
  text('BUS A',325,29);
  text(f.bus.toFixed(1)+' V',325,290,on?green:muted);
  wire([[325,81],[410,81]],on,motorA);
  contact(432,81,f.motor,on,'K1');
  wire([[454,81],[568,81]],motorOn,motorA);
  ring(611,81,42,motorOn?green:muted);
  c.save();c.translate(611,81);c.rotate(shaftAngle);
  for(let i=0;i<5;i++){
    c.rotate(2*Math.PI/5);c.beginPath();c.moveTo(0,0);
    c.bezierCurveTo(-10,-23,4,-44,23,-23);c.lineTo(0,0);
    c.fillStyle=motorOn?green:muted;c.fill();
  }
  c.restore();ring(611,81,6,muted);
  text('M1',703,75);text('MOTOR',703,96,muted,13);
  text(motorA.toFixed(2)+' A',513,63,motorOn?green:muted);
  wire([[325,229],[410,229]],on,f.bankCurrent);
  contact(432,229,f.heater,on,'K2');
  wire([[454,229],[568,229]],bankOn,f.bankCurrent);
  line([[568,229],[576,229],[584,214],[598,244],[612,214],[626,244],[640,214],[647,229],[656,229]],bankOn?green:muted,4);
  text('R1',703,224);text(f.resistance+' Ω',703,246,muted,13);
  text(f.bankCurrent.toFixed(2)+' A',513,211,bankOn?green:muted);
  text('MAIN',160,91);text(f.latched?'TRIPPED':f.closed?'CLOSED':'OPEN',160,204,f.closed?green:red);
  text(f.current.toFixed(2)+' A',160,234,muted);
}
$('plantDiagram').onclick=e=>{
  const x=e.offsetX*760/e.target.clientWidth,y=e.offsetY*320/e.target.clientHeight;
  if(Math.hypot(x-160,y-149)<46)operate('breaker');
  if(Math.hypot(x-255,y-149)<40)operate('fault');
  if(x>386&&x<660&&Math.abs(y-81)<48)operate('motor');
  if(x>386&&x<660&&Math.abs(y-229)<48)operate('heater');
};

function plotRoom(id,rows,series,captured){
  const canvas=$(id),w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!rows.length)return;
  if(canvas.width!==2*w||canvas.height!==2*h){canvas.width=2*w;canvas.height=2*h;}
  const c=canvas.getContext('2d');
  c.setTransform(2,0,0,2,0,0);c.clearRect(0,0,w,h);
  c.font='12px monospace';
  const start=rows[0][0],total=captured?Math.max(4,rows.at(-1)[0]-start):10;
  const left=64,right=w-25;
  series.forEach(([column,max,color],j)=>{
    const lane=(h-23)/series.length,base=(j+1)*lane;
    const ink=color===green?'#008673':color===blue?'#2758db':'#bd6310';
    c.fillStyle=ink;
    c.fillText(max+(captured?(j?' hit':' mA'):[' A',' V',' rpm'][j]),0,base-lane+15);
    c.fillStyle='#dbe3f1';c.fillRect(left,base,right-left,1);
    c.strokeStyle=ink;c.lineWidth=2;c.beginPath();
    for(const r of rows){
      const x=left+(r[0]-start)/total*(right-left);
      c.lineTo(x,base-r[column]/max*(lane-10));
    }
    c.stroke();
    const lastX=left+(rows.at(-1)[0]-start)/total*(right-left);
    c.lineTo(lastX,base);c.lineTo(left,base);c.closePath();
    const shade=c.createLinearGradient(0,base-lane,0,base);
    shade.addColorStop(0,ink+'33');shade.addColorStop(1,ink+'03');
    c.fillStyle=shade;c.fill();
  });
  for(let i=0;i<=4;i++){
    const x=left+(right-left)*i/4;
    c.fillStyle='#dce5f2';c.fillRect(x,4,.6,h-26);
    c.fillStyle='#546480';
    const label=captured?Math.round(total*(i/4-1))+'µs':(start+total*i/4).toFixed(1)+'s';
    c.fillText(label,x-15,h-5);
  }
}
restartRoom();
showRoom();
requestAnimationFrame(frame);
