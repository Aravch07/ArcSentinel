// Component locations are illustrative. Pin names correspond to the XDC.
const pinGroups = [
  ['Clock','W5','100 MHz oscillator feeds the synchronous logic.',154,123],
  ['Reset','U18','BTNC clears the detector and loads SW1:SW0.',564,231],
  ['Switches','V17 V16','SW0 and SW1 select the ROM bank at reset.',643,378],
  ['LEDs','U16 E19 U19 V19 W18 U15 U14','LD0–LD3 show state. LD4 and LD5 latch alarms. LD6 marks completion.',620,330],
  ['Display','W7 W6 U8 V8 U5 V5 U7 V7','Active-low segments A–G and decimal point display the state code.',152,239],
  ['Anodes','U2 U4 V4 W4','AN0 enables the rightmost digit. AN1–AN3 stay high.',102,208]
];
function drawBoard(canvas,selected,state,bank,alarms,done) {
  const c = canvas.getContext('2d');
  c.setTransform(2,0,0,2,0,0);
  c.clearRect(0,0,720,423);
  function box(x,y,w,h,color,r=2) {
    c.fillStyle=color;
    c.beginPath(); c.roundRect(x,y,w,h,r); c.fill();
  }
  function dot(x,y,r,color) {
    c.beginPath(); c.arc(x,y,r,0,Math.PI*2); c.fillStyle=color; c.fill();
  }
  function label(value,x,y,size=10,color='#dcf3eb') {
    c.fillStyle=color;c.font='bold '+size+'px monospace';c.textAlign='center';c.fillText(value,x,y);
  }
  function line(points,color,width=1) {
    c.beginPath(); c.moveTo(...points[0]);
    for(const point of points.slice(1)) c.lineTo(...point);
    c.lineWidth=width;c.strokeStyle=color;c.stroke();
  }
  const black='#101923',metal='#a6b4be',gold='#e4bd72',teal='#58f4ce';
  box(18,23,684,384,'#06141a',17);
  box(18,18,684,384,'#357f76',17);
  box(20,20,680,379,'#105449',16);
  for(let i=0;i<36;i++) {
    const y=100+i*5;
    for(const side of [-1,1]) {
      const reach=85+(i%9)*7;
      const offset=(i-18)*2;
      line([[350,y],[350+side*reach,y],[350+side*(reach+35),y+offset],
            [350+side*(185+i%7*12),y+offset]],'#277568',1.2);
      dot(350+side*(185+i%7*12),y+offset,2,'#528d7d');
    }
    line([[263+i*5,177],[263+i*5,267],[263+i*5+(i-18)*4,303],[263+i*5+(i-18)*4,359]],'#297466');
  }
  for(const x of [42,678]) for(const y of [42,379]) {
    dot(x,y,11,gold);dot(x,y,7,'#0c2630');
  }
  for(const [n,x] of [176,303,430,557].entries()){
    box(x-50,21,100,30,black);
    for(let j=0;j<12;j++)box(x-45+j%6*16,25+Math.floor(j/6)*12,10,8,'#414b52');
    label(['JA','JB','JC','JXADC'][n],x,64);
  }
  box(59,9,53,46,metal,4);box(64,12,43,12,black);
  label('USB-JTAG',86,67);
  label('BASYS 3',117,97,19);
  box(130,111,48,24,metal);label('100M',154,127,12,black);
  for(let i=0;i<15;i++) {
    const x=223+i*18;
    for(const y of [83,288]){
      box(x,y,10,6,metal);box(x+2,y,6,6,'#483d34');
    }
  }
  for(let i=0;i<4;i++){
    const x=53+i*44;
    box(x,193,43,83,'#071318',4);
    const segments=[[9,6,25,5],[34,11,5,25],[34,42,5,25],[9,67,25,5],[4,42,5,25],[4,11,5,25],[9,36,25,5]];
    segments.forEach(([dx,dy,w,h],j)=>{
      const active=i===3 && ([63,6,91,79][state] & (1<<j));
      box(x+dx,193+dy,w,h,active?'#ff7062':'#34292a');
    });
    dot(x+38,269,2,'#4f3535');
    label('AN'+(3-i),x+21,187);
  }
  for(const [x,y,name] of [[564,231,'C'],[564,176,'U'],[564,286,'D'],[508,231,'L'],[620,231,'R']]){
    box(x-18,y-18,36,36,metal,4);dot(x,y,14,black);dot(x,y-2,11,'#334453');label(name,x,y+2);
  }
  label('BTNC · RESET',564,143,11);
  label('POWER',640,98);dot(640,76,6,teal);
  for(let i=0;i<16;i++){
    const x=646-i*38;
    const active=i<4?state===i:i===4?alarms[0]:i===5?alarms[1]:i===6&&done;
    box(x-8,320,16,10,black);
    c.shadowBlur=active?20:0;c.shadowColor=i===5?'#ff655e':teal;
    box(x-6,322,12,6,active?(i===5?'#ff655e':i===4?'#ffc450':teal):'#456461');
    c.shadowBlur=0;
    label('LD'+i,x,316,9);
    box(x-11,340,22,37,black);
    box(x-8,bank!==null&&(bank&(1<<i))?342:359,16,16,metal);
    label('SW'+i,x,390,10);
  }
  const [,pins,,tx,ty]=pinGroups[selected];
  const start=tx<350?282:418;
  const bend=tx<350?250:460;
  const path=[[start,184],[bend,184],[bend,ty],[tx,ty]];
  line(path,'#092e2a',6);line(path,'#ffce75',2.5);
  dot(tx,ty,7,'#ffce75');dot(tx,ty,3,black);
  box(278,112,146,146,'#081417',6);
  box(283,117,136,136,'#1b262b',5);
  dot(294,128,3,metal);
  label('XILINX',351,155,18,metal);label('Artix-7',351,183,22);
  label('XC7A35T',351,205,14,metal);label('CPG236',351,224,11,metal);
  label(pins.split(' ')[0],start===282?257:445,174,13,'#ffda94');
}
