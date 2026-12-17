'use strict';
// Orthographic 3D scene. Each face is projected from world coordinates and
// ordered by its camera depth. All controls share the live electrical model.
const floorCanvas=document.getElementById('floor');
let floorMode=true, yaw=-.24, tilt=.62, dragStart=null;
let floorTargets=[], bladeAngle=0, lastFloorTime=0;
function setFloorMode(){
  floorCanvas.style.display=floorMode?'block':'none';
  $('plantDiagram').style.display=floorMode?'none':'block';
  $('homeView').hidden=!floorMode;
  $('floorHelp').style.display=floorMode?'flex':'none';
  $('perspective').textContent=floorMode?'Single-line view':'3D view';
}
$('perspective').onclick=()=>{floorMode=!floorMode;setFloorMode();refreshRoom();};
$('homeView').onclick=()=>{yaw=-.24;tilt=.62;refreshRoom();};
setFloorMode();
floorCanvas.onpointerdown=e=>{
  floorCanvas.setPointerCapture(e.pointerId);
  dragStart={x:e.clientX,y:e.clientY,yaw,tilt};
};
floorCanvas.onpointermove=e=>{
  if(!dragStart)return;
  yaw=Math.max(-.83,Math.min(.83,dragStart.yaw+(e.clientX-dragStart.x)*.005));
  tilt=Math.max(.37,Math.min(1.05,dragStart.tilt+(e.clientY-dragStart.y)*.004));
  drawFloor(plant,shaftAngle,flowDistance);
};
floorCanvas.onpointercancel=()=>{dragStart=null;};
floorCanvas.onpointerup=e=>{
  if(!dragStart)return;
  if(Math.hypot(e.clientX-dragStart.x,e.clientY-dragStart.y)<6){
    const x=e.offsetX*800/floorCanvas.clientWidth,y=e.offsetY*405/floorCanvas.clientHeight;
    const target=floorTargets.find(t=>Math.hypot(t.x-x,t.y-y)<t.radius);
    if(target)operate(target.action);
  }
  dragStart=null;
};
function drawFloor(f,angle,flow){
  const ctx=floorCanvas.getContext('2d');
  ctx.setTransform(2,0,0,2,0,0);
  ctx.clearRect(0,0,800,405);
  const now=performance.now();
  const amount=reduced.matches?1:Math.min(1,(now-lastFloorTime)/120);
  lastFloorTime=now;
  bladeAngle+=((f.closed?0:1.05)-bladeAngle)*amount;
  const cos=Math.cos(yaw),sin=Math.sin(yaw),ct=Math.cos(tilt),st=Math.sin(tilt);
  const scale=Math.min(1.06,354/(st*(640*Math.abs(sin)+322*cos)+110*ct));
  function project([x,y,z]){
    const depth=x*sin+y*cos;
    return [400+scale*(x*cos-y*sin),229+scale*(depth*st-z*ct),depth*ct+z*st];
  }
  const shapes=[];
  function polygon(points,fill,edge='#0a171e',width=1){
    const p=points.map(project);
    shapes.push({p,depth:p.reduce((sum,q)=>sum+q[2],0)/p.length,fill,edge,width});
  }
  function box(x,y,z,w,d,h,top,front,side){
    const a=[x-w/2,y-d/2,z],b=[x+w/2,y-d/2,z],c=[x+w/2,y+d/2,z],e=[x-w/2,y+d/2,z];
    const [A,B,C,E]=[a,b,c,e].map(([x,y,z])=>[x,y,z+h]);
    polygon([A,B,C,E],top);
    polygon([e,c,C,E],front);
    polygon(sin>0?[b,c,C,B]:[a,e,E,A],side);
  }
  function paint(){
    shapes.sort((a,b)=>a.depth-b.depth);
    for(const shape of shapes){
      ctx.beginPath();
      for(const point of shape.p)ctx.lineTo(point[0],point[1]);
      ctx.closePath();ctx.fillStyle=shape.fill;ctx.fill();
      ctx.strokeStyle=shape.edge;ctx.lineWidth=shape.width;ctx.stroke();
    }
    shapes.length=0;
  }
  function path(points,color,width,dash=[]){
    ctx.beginPath();
    for(const p of points){const [x,y]=project(p);ctx.lineTo(x,y);}
    ctx.strokeStyle=color;ctx.lineWidth=width*scale;ctx.lineJoin='round';ctx.lineCap='round';
    ctx.setLineDash(dash);ctx.lineDashOffset=-flow;ctx.stroke();ctx.setLineDash([]);
  }
  function cable(points,on,amps){
    path(points,'#091014',10);
    path(points,on?'#158d87':'#50658e',6);
    if(amps>.005)path(points,'#a4ffdb',3,[6,20]);
  }
  function disk(x,y,z,r,fill,edge){
    const points=Array.from({length:40},(_,i)=>[x+r*Math.cos(i*Math.PI/20),y,z+r*Math.sin(i*Math.PI/20)]);
    polygon(points,fill,edge,2);
  }
  const steel=['#e2eaff','#849ed4','#526ea4'], dark=['#7895d5','#345183','#20375f'];
  box(0,0,-16,700,354,16,'#223967','#081531','#122548');paint();
  for(let i=-320;i<=320;i+=40)path([[i,-172,0],[i,172,0]],'#324d7c',1);
  for(let i=-160;i<=160;i+=40)path([[-345,i,0],[345,i,0]],'#324d7c',1);
  // Cast soft equipment shadows onto the projected deck.
  for(const [x,y,w,h] of [[-273,0,60,69],[-154,0,55,44],[228,-90,85,65],[230,95,84,48]]){
    const [px,py]=project([x,y,0]);
    ctx.save();
    ctx.translate(px+6,py+6);ctx.scale(w*scale,h*scale*st);
    const shadow=ctx.createRadialGradient(0,0,.2,0,0,1.4);
    shadow.addColorStop(0,'#040c23c9');shadow.addColorStop(1,'#040c2300');
    ctx.fillStyle=shadow;ctx.fillRect(-1.5,-1.5,3,3);ctx.restore();
  }
  const on=f.closed&&!f.gap;
  cable([[-235,0,5],[-188,0,5]],true,f.current);
  cable([[-116,0,5],[-72,0,5]],f.closed,f.current);
  cable([[-41,0,5],[0,0,5]],on,f.current);
  for(const [y,connected,amps] of [[-91,f.motor,f.armature],[95,f.heater,f.bankCurrent]]){
    cable([[0,0,5],[0,y,5],[53,y,5]],on,on&&connected?amps:0);
    cable([[105,y,5],[220,y,5]],on&&connected,on&&connected?amps:0);
    box(78,y,2,64,57,26,...steel);
    box(78,y,28,48,36,5,...dark);
    box(78,y+(connected?7:-7),33,36,14,9,...(connected?['#83efbf','#408875','#225246']:['#fcae88','#bd5c3c','#824237']));
  }
  box(-273,0,1,89,111,100,...steel);
  box(-273,56,19,68,3,68,...dark);
  box(-273,59,62,48,3,12,'#9aeecf','#69dcaf','#296b5b');
  for(let i=0;i<4;i++)box(-273,59,27+i*7,46,3,2,...dark);
  box(-154,0,0,92,78,14,...dark);
  for(const x of [-183,-125])box(x,0,14,15,26,19,'#f5c485','#ca8f55','#805532');
  box(-58,0,1,44,44,16,...steel);
  for(const x of [-71,-45])box(x,0,17,14,23,10,'#ffd18d','#bb8346','#82522d');
  box(226,95,1,146,92,24,...dark);
  for(let x=167;x<300;x+=14)box(x,95,25,7,73,24,...(on&&f.heater?['#ffb36e','#c2653e','#7e3d2f']:steel));
  box(227,-90,1,151,104,12,...dark);
  const bodyColor=on&&f.motor?'#295cca':'#536890';
  for(let i=0;i<32;i++){
    const a=i*Math.PI/16,b=(i+1)*Math.PI/16;
    const point=(t,y)=>[228+48*Math.cos(t),y,62+48*Math.sin(t)];
    polygon([point(a,-141),point(b,-141),point(b,-40),point(a,-40)],Math.sin(a)>.55?'#619bff':bodyColor,'#244a98');
  }
  paint();
  disk(228,-38,62,48,'#0b1c44','#a7c7ff');paint();
  for(let i=0;i<6;i++){
    const a=angle+i*Math.PI/3;
    const point=(t,r)=>[228+r*Math.cos(t),-36,62+r*Math.sin(t)];
    polygon([point(a,6),point(a+.2,39),point(a+.86,38),point(a+.4,6)],on&&f.motor?'#90f1d1':'#98a8b1');
  }
  paint();disk(228,-34,62,10,'#506e78','#c3dbdf');paint();
  path([[-183,0,35],[-183+58*Math.cos(bladeAngle),0,35+58*Math.sin(bladeAngle)]],f.closed?'#99ffce':'#ff9063',10);
  if(f.fault){
    if(on&&f.current>.01)path([[-67,0,28],[-59,0,49],[-53,0,32],[-47,0,45]],'#ffb460',4);
    else path([[-66,0,28],[-56,0,38]],red,4);
  }else path([[-67,0,28],[-47,0,28]],'#efbe84',5);
  floorTargets=[];
  function tag(point,label,action,color,radius){
    const [px,py]=project(point);
    const y=Math.max(15,Math.min(390,py));
    ctx.font='bold 14px monospace';ctx.textAlign='center';
    const w=ctx.measureText(label).width+16;
    const x=Math.max(w/2+3,Math.min(797-w/2,px));
    ctx.fillStyle='#07142ce8';ctx.beginPath();ctx.roundRect(x-w/2,y-12,w,23,5);ctx.fill();
    ctx.fillStyle=color;ctx.fillText(label,x,y+4);
    if(action)floorTargets.push({x,y,action,radius});
  }
  tag([-273,0,125],f.volts+' V DC',null,blue);
  tag([-154,65,4],f.latched?'QF1 TRIP':f.closed?'QF1 ON':'QF1 OFF','breaker',f.closed?green:red,37);
  tag([-58,57,4],f.fault?'FAULT':'GAP','fault',f.fault?red:muted,27);
  tag([78,-91,67],'K1','motor',f.motor?green:muted,28);
  tag([78,95,67],'K2','heater',f.heater?green:muted,28);
  tag([235,-143,122],'M1 · '+rpm().toFixed(0)+' rpm','motor',green,42);
  tag([232,152,10],'R1 · '+f.resistance+' Ω','heater',amber,34);
  for(const [x,y,z,action,radius] of [[-154,0,32,'breaker',38],[-58,0,20,'fault',23],[78,-91,28,'motor',27],[78,95,28,'heater',27],[228,-74,58,'motor',52],[228,95,30,'heater',48]]){
    const [sx,sy]=project([x,y,z]);floorTargets.push({x:sx,y:sy,action,radius:radius*scale});
  }
}
