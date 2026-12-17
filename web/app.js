'use strict';
const $ = id => document.getElementById(id);
const names = ['Normal','Switching','Suspicious','Arc-like'];
const colors = ['#56e7cd','#81bfff','#ffbf64','#ff7986'];
const {captures,settings,metrics} = arcsentinelData;
const sources = [...names.map((name,i)=>'SW '+i.toString(2).padStart(2,'0')+' · '+name),
                 'Excerpt · normal','Excerpt · switch','Excerpt · arc A','Excerpt · arc B'];
let source=0, selected=3, position=0, timer=null, trace=[], samples=[];
let config={...settings};
const blank={sample:0,state:0,delta:0,count:0,baseline:false,trip:false,hit:false};
function button(parent,title,action) {
  const element=document.createElement('button');
  element.textContent=title;
  element.onclick=action;
  parent.append(element);
  return element;
}
sources.forEach((name,i)=>$('source').add(new Option(name,i)));
$('source').value=source;
const ports=pinGroups.map(([name],i)=>button($('ports'),name,()=>selectPort(i)));
function selectPort(i) {
  selected=i;
  ports.forEach((port,j)=>port.classList.toggle('active',i===j));
  const [name,pins,info]=pinGroups[i];
  $('pinInfo').textContent=name+' · '+pins+' — '+info;
  render();
}
$('board').onclick=event=>{
  const bounds=$('board').getBoundingClientRect();
  const x=(event.clientX-bounds.left)*720/bounds.width;
  const y=(event.clientY-bounds.top)*423/bounds.height;
  if(y>338 && x>588 && x<664) {
    source=(source<4?source:0)^(x>627?1:2);
    $('source').value=source;
    loadSource();
    selectPort(2);
  } else if(Math.hypot(x-564,y-231)<26) {
    manualOpen=false;seek(0); selectPort(1);
  } else if(y>300) selectPort(3);
  else if(x<232 && y>170) selectPort(y<200?5:4);
  else if(x<230) selectPort(0);
};
function loadSource() {
  pause();
  manualOpen=false;
  samples=captures[source];
  const detector=new ArcDetector(config);
  trace=samples.map((sample,i)=>{
    const result=detector.consume(sample);
    return {...result,delta:i?Math.abs(sample-samples[i-1]):0,count:detector.count,
            baseline:detector.baselineSeen,trip:detector.tripSeen};
  });
  $('seek').max=samples.length;
  $('end').textContent=samples.length+' samples';
  seek(0);
}
function pause() {
  clearInterval(timer);
  timer=null;
}
function seek(n) {
  pause();
  position=Math.max(0,Math.min(n,samples.length));
  render();
}
function play() {
  if(timer!==null) {pause();render();return;}
  if(manualOpen)return;
  if(position===samples.length) position=0;
  timer=setInterval(()=>{
    position++;
    if(position===samples.length) pause();
    render();
  },1000/Number($('speed').value));
  render();
}
function render() {
  const current=trace[position-1]||blank;
  const done=position===samples.length;
  $("seek").value=position;
  $("seek").disabled=manualOpen;
  $('play').textContent=timer!==null?'Ⅱ Pause':done?'↻ Replay':'▶ Play';
  $('status').textContent=done?'COMPLETE':timer!==null?'RUNNING':position?'PAUSED':'READY';
  $('step').disabled=done||manualOpen;
  $('play').disabled=manualOpen;
  $('progress').textContent=position+' / '+samples.length;
  $('classification').textContent=names[current.state];
  $('light').parentElement.style.color=colors[current.state];
  $('bits').textContent='Q = '+current.state.toString(2).padStart(2,'0');
  $('registers').innerHTML=[['Sample index',position?position-1:'–'],['Current',position?(current.sample/1000).toFixed(3)+' A':'–'],
    ['|Δ| / threshold',current.delta+' / '+config.threshold],['Hit bit',Number(current.hit)]]
    .map(([k,v])=>'<span>'+k+'<b>'+v+'</b></span>').join('');
  $('history').innerHTML=Array.from({length:16},(_,i)=>trace[position-16+i]?.hit?'<i class="hit"></i>':'<i></i>').join('');
  $('hits').textContent=current.count+' hits · need '+config.required;
  $('base').classList.toggle('on',current.baseline);
  $('trip').classList.toggle('on',current.trip);
  $('reason').textContent=position?[
    'The window is clear. Earlier alarm indicators stay latched until reset.',
    'The last hit just left the window. The disturbance cleared before reaching the trip count.',
    'The window contains activity below the trip count. The detector is checking persistence.',
    'The hit count reached the persistence threshold. LD5 holds the simulated trip until reset.'
  ][current.state]:'Press Play or drag the timeline to inspect the detector. Select a pin group to highlight its route.';
  drawBoard($('board'),selected,current.state,source<4?source:null,[current.baseline,current.trip],done);
  updateCircuit(current);
  drawChart();
}
function drawChart(){
  const canvas=$('chart'), width=canvas.clientWidth, height=canvas.clientHeight;
  if(!width)return;
  const dpr=window.devicePixelRatio||1;
  canvas.width=width*dpr;canvas.height=height*dpr;
  const ctx=canvas.getContext('2d');
  ctx.scale(dpr,dpr);
  const low=Math.min(...samples), high=Math.max(...samples);
  const span=Math.max(1,high-low);
  const x=i=>76+i*(width-89)/(samples.length-1);
  ctx.font='12px monospace';
  ctx.fillStyle='#92a9bd';
  ctx.strokeStyle='#233344';
  for(let i=0;i<=4;i++){
    const tick=Math.round(i*(samples.length-1)/4);
    ctx.fillText(tick,x(tick)-9,226);
    ctx.fillRect(x(tick),9,0.35,201);
  }
  const rows=[
    ['I (mA)',18,58,r=>(r.sample-low)/span,'#56e7cd'],
    ['HIT',101,15,r=>Number(r.hit),'#ffc36a'],
    ['Q [1:0]',141,24,r=>r.state/3,'#84aaff'],
    ['TRIP',187,16,r=>Number(r.trip),'#ff7986']
  ];
  for(const [label,y,h,value,color] of rows){
    ctx.fillStyle=color;
    ctx.fillText(label,2,y+h/2+4);
    ctx.strokeStyle='#253346';ctx.beginPath();ctx.moveTo(76,y+h);ctx.lineTo(width-13,y+h);ctx.stroke();
    ctx.lineWidth=1.6;
    ctx.strokeStyle=color;
    ctx.beginPath();
    trace.forEach((r,i)=>{
      const py=y+h*(1-value(r));
      if(i)ctx.lineTo(x(i),y+h*(1-value(trace[i-1])));
      ctx.lineTo(x(i),py);
    });
    ctx.stroke();
  }
  const cursor=x(Math.max(0,position-1));
  ctx.fillStyle='rgba(7,15,25,.48)';ctx.fillRect(cursor,0,width-cursor,210);
  ctx.fillStyle='#f2f8ff';ctx.fillRect(cursor,3,1.5,207);
}
$('chart').onclick=e=>!manualOpen&&seek(1+Math.round((e.offsetX-76)/($('chart').clientWidth-89)*(samples.length-1)));
$('play').onclick=play;
$('step').onclick=()=>seek(position+1);
$('reset').onclick=()=>{manualOpen=false;seek(0);};
$('seek').oninput=e=>seek(Number(e.target.value));
$('speed').onchange=()=>{if(timer!==null){pause();play();}};
$('source').onchange=e=>{source=Number(e.target.value);loadSource();};
$('apply').onclick=()=>{
  if(!['threshold','required'].every(id=>$(id).value && $(id).reportValidity())) {
    $('error').textContent='Enter an integer threshold from 1 to 65535 and a hit count from 1 to 16.';return;
  }
  $('error').textContent='';
  config={...settings,threshold:Number($('threshold').value),required:Number($('required').value)};
  loadSource();
};
$('defaults').onclick=()=>{
  $('threshold').value=settings.threshold;
  $('required').value=settings.required;
  $('apply').click();
};
$('file').onchange=async e=>{
  const file=e.target.files[0];
  if(!file)return;
  try {
    if(file.size>2500000)throw Error('File exceeds 2.5 MB.');
    const rows=(await file.text()).trim().split(/\r?\n/);
    if(rows.shift().trim()!=='time_s,current_a'||rows.length<2||rows.length>32768)throw Error('Check header and sample count.');
    let previous;
    const values=rows.map((line,i)=>{
      const cells=line.split(',');
      const [time,amps]=cells.map(Number);
      const sample=Math.round(amps*1000);
      if(cells.length!==2||cells.some(v=>!v.trim())||![time,amps].every(Number.isFinite)
         ||(i&&Math.abs(time-previous-4e-6)>8e-8)||sample < -32768||sample>32767)
        throw Error('Check timestamp or signed current at row '+(i+2)+'.');
      previous=time;
      return sample;
    });
    source=sources.length;captures[source]=values;
    if(!$('source').options[source])$('source').add(new Option('Imported CSV',source));
    $('source').value=source;
    $('error').textContent='';
    loadSource();
  }catch(error){$('error').textContent=error.message;}
  e.target.value='';
};
$('export').onclick=()=>{
  const rows=trace.map((r,i)=>[i,r.sample,r.delta,+r.hit,r.count,r.state,+r.baseline,+r.trip,config.threshold,config.required].join(','));
  const blob=new Blob(['index,counts,delta,hit,count,state,baseline_latched,trip_latched,threshold,required\n'+rows.join('\n')],{type:'text/csv'});
  const link=document.createElement('a');
  link.href=URL.createObjectURL(blob);link.download='arcsentinel-trace.csv';link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
};
new ResizeObserver(drawChart).observe($('chart'));
loadSource();

selectPort(3);
const stages=[
  ['ROM','The sample controller combines the two switch bits with a 7-bit sample index. Four banks of 128 signed words occupy 8,192 bits. The synchronous ROM supplies data to the detector on the next rising edge.'],
  ['Difference','A register stores the previous valid sample. A 17-bit subtractor handles the full signed input range. Taking its absolute value gives a magnitude from 0 to 65,535. The first sample only initializes the register.'],
  ['Comparator','The default threshold is 80 counts, or 80 mA. A change equal to the limit counts as a hit. The baseline alarm latches on the first hit.'],
  ['Shift register','A 16-bit shift register retains the newest hit bits. On each valid sample, the counter adds the incoming hit and subtracts the oldest bit. Five bits represent counts from 0 through 16.'],
  ['Classifier','Eight hits inside the 16-sample window trigger the default arc-like classification. The confirmation flag remembers whether an event ever reached the limit, so an arc that clears avoids the switching indication.'],
  ['Outputs','The two-bit state selects one of LD0–LD3 and drives the seven-segment decoder. Separate flip-flops remember baseline and trip assertions. BTNC clears both.']
];
function table(headers,rows) {
  return '<div class="scroll"><table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+
    '</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(cell=>'<td>'+cell+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
}
function card(title,content) {
  return '<article><h2>'+title+'</h2>'+content+'</article>';
}
const repo='https://github.com/Aravch07/ArcSentinel/blob/main/';
const views=['Replay','FPGA connections','Digital logic','State machine','Test results','Demo guide'];
button(document.querySelector('nav'),'Control room',()=>showRoom());
const tabs=views.map((title,index)=>button(document.querySelector('nav'),title,()=>openTab(index)));
function openTab(index){
  $('room').hidden=true;
  document.body.classList.remove('operations');
  document.querySelector('nav button').classList.remove('active');
  pause();
  tabs.forEach((tab,i)=>{tab.classList.toggle('active',index===i);tab.setAttribute('aria-pressed',index===i);});
  $('title').textContent=index?views[index]:'Arc-fault test bench';
  $('lab').hidden=index!==0;
  const guide=$('guide');
  guide.hidden=index===0;
  if(!index){render();return;}
  if(index===1){
    const signals=['clk','btnC','sw','led','seg','an'];
    const pinRows=pinGroups.flatMap(([group,pins],i)=>pins.split(' ').map((pin,j)=>{
      const port=i<2?signals[i]:i===4&&j===7?'dp':signals[i]+'['+j+']';
      const usage=[['100 MHz'],['Active high'],['Bank bit 0','Bank bit 1'],[...names,'Baseline latched','Trip latched','ROM done'],
        ['A','B','C','D','E','F','G','Decimal point'],['Rightmost digit','Digit 1','Digit 2','Leftmost digit']];
      return [group,port,pin,i<3?'Input':'Output',usage[i][j]];
    }));
    guide.innerHTML=card('Basys 3 · XC7A35T-1CPG236C','<p>Each port maps to an Artix-7 package pin using LVCMOS33. The board illustration traces logical connections. Physical copper routing and component positions are illustrative. Onboard peripherals use internal board wiring.</p>'+
      table(['Group','Verilog port','Package pin','Direction','Function'],pinRows)+
      '<p><a href="'+repo+'vivado/basys3.xdc">Project constraints ↗</a> · <a href="https://github.com/Digilent/digilent-xdc/blob/master/Basys-3-Master.xdc">Digilent master XDC ↗</a></p>');
  }
  if(index===2){
    guide.innerHTML=card('Signal path','<div class="flow" id="flow"></div><p id="explain"></p>')+
      card('Clock and timing','<p>The Basys 3 clock period is 10 ns. A clock enable spaces demo samples by 10 million cycles, or 0.1 seconds. The original synthetic recordings use a 4 µs interval. Browser playback changes the viewing speed while preserving sample order.</p><p>The browser updates outputs at sample boundaries. The RTL registers alarm history one clock later and issues ROM done on the last read. Use the Verilog testbench for exact clock timing.</p>')+
      card('Hardware modules',table(['Source','Role'],['sample_input','arc_detector','arcsentinel_top','display_controller'].map((name,i)=>['<a href="'+repo+'rtl/'+name+'.v">'+name+'.v ↗</a>',['Address and valid control','Arithmetic, window and state','Input synchronization and alarm latches','Active-low segment decoder'][i]])));
    const blocks=stages.map(([name,info],i)=>button($('flow'),name,()=>{
      blocks.forEach((b,j)=>b.classList.toggle('active',i===j));$('explain').textContent=info;
    }));
    blocks[0].click();
  }
  if(index===3){
    guide.innerHTML=card('Registered classifier','<p>At each valid sample, let C be the new window count and K the required hit count. The rows below are evaluated after the oldest hit leaves and the new hit enters.</p>'+
      table(['Q','State','Condition','LED'],[
        ['00','Normal','C = 0, except the switching condition','LD0'],
        ['01','Switching','C falls to zero after an unconfirmed event','LD1'],
        ['10','Suspicious','0 < C < K','LD2'],
        ['11','Arc-like','C ≥ K','LD3']])+
      '<p>Reset initializes Q to 00. When valid is low, the detector holds its registers. A confirmed event retains its confirmation flag until the count reaches zero.</p>')+
      card('Worked example at default settings','<p>In the arc-like demo, sample 64 changes from 0 to 80 counts. The baseline fires immediately. Alternating samples produce seven more hits, reaching Q = 11 at index 71. In the switching demo, a single change at index 111 leaves the window at index 127. The final display holds 1 because replay ends there.</p>');
  }
  if(index===4){
    const pct=n=>(Number(n)*100).toFixed(2)+'%';
    guide.innerHTML=card('Held-out test set','<p>These fixed results use the default 80-count threshold and 8-of-16 rule. Each detector received the same 24 synthetic captures. A recording counts as positive if it triggers at least once.</p>'+
      table(['Detector','Accuracy','Precision','Recall','F1','False-alarm rate','Median delay'],metrics.map(m=>[m.method,...[m.accuracy,m.precision,m.recall,m.f1,m.false_alarm_rate].map(pct),m.median_latency_us+' µs']))+
      table(['Detector','True positives','False positives','False negatives','True negatives'],metrics.map(m=>[m.method,m.tp,m.fp,m.fn,m.tn])))+
      card('Verification and trade-off','<p>Persistence reduced false positives from 13 to 1 among 16 non-arc captures. Both methods detected all 8 arc-like captures. The median post-onset delay increased by 36 µs.</p><p>Eight operating groups were reserved for calibration and eight for testing. Icarus Verilog matched the Python reference on 12,288 held-out samples. The 512 board demo samples exercise the four display states separately. Hardware utilization, timing closure and real electrical performance remain unmeasured.</p><p><a href="'+repo+'results/recordings.csv">Inspect individual results ↗</a></p>');
  }
  if(index===5){
    guide.innerHTML=card('Operate the circuit','<p>Open the breaker to interrupt the animated current and watch the motor coast to rest. Closing it starts a fresh run. Inject arc and Switch load jump to just before a disturbance in the corresponding demo bank. A latched trip opens the breaker until reset. The detector continues reading the stored trace after the trip.</p><p>The motor and current path illustrate the protection output. The replay channel is independent of the animated load. Its values and timings come from the stored samples. The browser adds the virtual breaker and motor to the FPGA alarm signals.</p>')+card('Demonstrate switching rejection','<p>Start with the isolated switching edge. Watch LD4 latch, then inspect the window as the hit moves left and disappears. LD5 stays off. Next, replay the arc-like bank to see repeated hits assert the simulated trip.</p><div id="examples" class="flow"></div>')+
      card('Try a threshold experiment','<p>Set the threshold to 81 and replay the 80-count arc-like demo. The comparator rejects every change. Restore the defaults and change the required hits from 8 to 12. The trip now occurs four samples later.</p>')+
      card('Using the virtual board','<p>Click SW0 or SW1 to change banks and restart. Click the centre button to reset. The four excerpt inputs come from generated test recordings. CSV import and excerpts bypass the demo bank switches. The gold line highlights a representative route for each group.</p><p>Export CSV includes the full simulated run, even when paused. This lab uses prerecorded inputs and a simulated trip output only.</p>');
    names.forEach((name,i)=>button($('examples'),name,()=>{
      source=i;$('source').value=i;$('defaults').click();openTab(0);play();
    }));
  }
}
openTab(0);
