// The breaker and load are a visual model driven by the latched RTL output.
let manualOpen=false;
const loop=document.getElementById('loop');
const pen=loop.getContext('2d');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let opening=0, motorAngle=0, motorSpeed=1, phase=0, lastTime=0;
let powered=true, sparking=false, switching=false, tripped=false;

function updateCircuit(current){
  tripped=current.trip;
  powered=!manualOpen&&!tripped;
  sparking=powered && current.count>0 && [3,6,7].includes(source);
  switching=powered && [1,5].includes(source) && current.count>0;
  const label=tripped?'TRIPPED':manualOpen?'OPEN':'CLOSED';
  $('contact').textContent=label;
  $('contact').className=tripped?'danger':manualOpen?'isolated':'';
  $('breaker').textContent=tripped?'Reset trip':manualOpen?'Close breaker':'Open breaker';
  $('event').textContent=tripped?'Trip latched. The contacts opened and cut power to the motor.':
    manualOpen?'Breaker open. Close it to restart the supply and reset the detector.':
    sparking?'Arc across the gap. The FPGA is counting changes in the last 16 samples.':
    switching?'Load changed. The motor slows briefly while the detector checks persistence.':
    current.state===1?'Transient cleared. The breaker stayed closed.':
    'Motor powered. Open the breaker or inject a disturbance to test the circuit.';
}

document.getElementById('breaker').onclick=()=>{
  if(tripped||manualOpen){
    manualOpen=false;
    seek(0);
  }else{
    manualOpen=true;
    pause();
    render();
  }
};
function disturb(bank,offset){
  source=bank;
  $('source').value=bank;
  loadSource();
  seek(offset);
  $('speed').value='5';
  play();
}
document.getElementById('fault').onclick=()=>disturb(3,61);
document.getElementById('switching').onclick=()=>disturb(1,108);
loop.onclick=e=>{
  const x=e.offsetX*780/loop.clientWidth,y=e.offsetY*360/loop.clientHeight;
  if(x>175&&x<350&&y<165)$('breaker').click();
  else if(x>385&&x<555&&y<155)$('fault').click();
  else if(Math.hypot(x-658,y-184)<87)$('switching').click();
};

function stroke(points,color,width=2){
  pen.strokeStyle=color;pen.lineWidth=width;
  pen.beginPath();
  for(const [x,y] of points)pen.lineTo(x,y);
  pen.stroke();
}
function circle(x,y,r,fill,outline,width=2){
  pen.beginPath();pen.arc(x,y,r,0,Math.PI*2);
  pen.fillStyle=fill;pen.fill();
  if(outline){pen.strokeStyle=outline;pen.lineWidth=width;pen.stroke();}
}
function caption(message,x,y,color='#c3cdd1',size=14){
  pen.textAlign='center';pen.fillStyle=color;
  pen.font='bold '+size+'px monospace';pen.fillText(message,x,y);
}
function drawLoop(now){
  requestAnimationFrame(drawLoop);
  if(!loop.clientWidth || now-lastTime<28)return;
  const dt=Math.min(.06,(now-lastTime)/1000);
  lastTime=now;
  const target=powered?0:1;
  opening+=(target-opening)*(reduced.matches?1:Math.min(1,dt*12));
  motorSpeed+=((powered?(switching ? 0.38 : 1):0)-motorSpeed)*dt*3;
  if(!reduced.matches){
    motorAngle+=motorSpeed*dt*3.3;
    if(powered)phase=(phase+dt*69)%34;
  }
  pen.setTransform(2,0,0,2,0,0);
  pen.fillStyle='#121c21';pen.fillRect(0,0,780,360);
  for(let x=10;x<780;x+=20)for(let y=10;y<360;y+=20){
    pen.fillStyle='#2b383c';pen.fillRect(x,y,1.5,1.5);
  }
  const active='#77edb9',off='#596b72',hot='#ff9f55',white='#e9f2ee';
  const wire=powered?active:off;
  pen.lineCap='round';pen.lineJoin='round';
  const angle=-opening*.68;
  const tip=[210+110*Math.cos(angle),104+110*Math.sin(angle)];
  const gap=sparking?20:0;
  const paths=[[[96,155],[96,104],[210,104]],[[320,104],[464-gap,104]],
    [[464+gap,104],[658,104],[658,119]],[[658,249],[658,294],[96,294],[96,217]]];
  for(const path of paths)stroke(path,wire,4);
  if(powered){
    pen.setLineDash([3,31]);pen.lineDashOffset=-phase;
    for(const path of paths)stroke(path,'#f2fff6',6);
    pen.setLineDash([]);
  }
  for(const [x,y,d] of [[156,104,1],[570,104,1],[387,294,-1]]){
    stroke([[x-8*d,y-7],[x,y],[x-8*d,y+7]],wire,3);
  }
  caption('DC SOURCE',96,262);
  for(const [y,w] of [[155,32],[171,16],[200,32],[217,16]])stroke([[96-w,y],[96+w,y]],white,5);
  stroke([[96,171],[96,200]],white,3);
  caption('+',46,161,active,22);caption('−',46,223,white,22);
  caption('BREAKER',265,144);
  stroke([[210,104],tip],powered?white:hot,9);
  for(const x of [210,320])circle(x,104,10,'#142126',wire,4);
  circle(...tip,5,white);
  caption('SERIES GAP',464,144);
  for(const x of [447-gap,481+gap]){
    pen.fillStyle='#cc9560';pen.fillRect(x-17,94,34,20);
    pen.fillStyle='#ffdc9a';pen.fillRect(x-17,97,34,4);
  }
  if(sparking){
    pen.shadowBlur=19;pen.shadowColor='#ff761d';
    const spark=Array.from({length:9},(_,i)=>[444+i*5,104+(i===0||i===8?0:Math.sin(i*17+(reduced.matches?0:now*.036))*14)]);
    stroke(spark,'#ff9c31',7);stroke(spark,'#fff9d5',3);
    pen.shadowBlur=0;
  }
  circle(658,184,65,'#1b2a31',wire,4);
  circle(658,184,55,'#0d171c','#41525a');
  pen.save();pen.translate(658,184);pen.rotate(motorAngle);
  for(let i=0;i<6;i++){
    pen.rotate(Math.PI/3);pen.beginPath();pen.moveTo(0,-7);
    pen.bezierCurveTo(3,-48,28,-54,34,-32);
    pen.quadraticCurveTo(13,-28,6,0);pen.fillStyle=powered?'#a2dcca':'#607177';pen.fill();
  }
  pen.restore();circle(658,184,12,'#1a2d32',white,2);
  caption('MOTOR',658,78);
  caption(powered?'POWER ON':'POWER OFF',658,274,wire,13);
  const message=tripped?'TRIP · CIRCUIT OPEN':manualOpen?'CIRCUIT OPEN':sparking?'ARC IN GAP':switching?'LOAD CHANGE':'CURRENT FLOW';
  caption(message,370,212,powered&&!sparking?active:hot,21);
  caption(tripped?'LD5 = 1  /  OUTPUT LATCHED':manualOpen?'MANUAL ISOLATION':'LD5 = 0  /  MONITORING',370,238,'#a4b5ba',13);
  caption('RETURN',377,325,'#9eb0b6',13);
}
requestAnimationFrame(drawLoop);
