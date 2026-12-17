'use strict';
// DC feeder with an armature freewheel path, a resistive bank and a common breaker.
class Feeder {
  constructor(Detector) {
    this.detector = new Detector({threshold:80,window:16,required:8});
    this.volts = 48;
    this.torque = 0.55;
    this.resistance = 8;
    this.motor = true;
    this.heater = false;
    this.closed = true;
    this.fault = false;
    this.latched = false;
    this.acknowledged = false;
    this.speed = 0;
    this.armature = 0;
    this.energy = 0;
    this.tick = 0;
    this.events = [];
    this.records = [];
    this.capture = [];
    this.tripRecord = null;
    this.seed = 17471;
    this.gap = false;
    this.nextContact = 0;
    this.overloadTicks = 0;
    this.solve();
    this.log('CLOSE','Main breaker closed · motor connected');
  }
  log(kind,message) {
    this.events.unshift({time:this.tick*4,kind,message});
    if(this.events.length>100)this.events.pop();
  }
  solve() {
    const supply = this.closed && !this.gap;
    const conductance = this.heater ? 1/this.resistance : 0;
    const motorDraw = this.motor ? this.armature : 0;
    // KCL at the bus, with 0.15 ohm source and line resistance.
    this.bus = supply ? Math.max(0,(this.volts-0.15*motorDraw)/(1+0.15*conductance)) : 0;
    this.bankCurrent = this.bus*conductance;
    this.current = supply ? motorDraw+this.bankCurrent : 0;
    this.power = this.bus*this.current;
  }
  operate(action) {
    if(action==='breaker'){
      if(this.latched)return;
      this.closed=!this.closed;
      this.log(this.closed?'CLOSE':'OPEN','Main breaker operated manually');
    }else if(action==='ack'){
      if(!this.latched || this.acknowledged)return;
      this.acknowledged=true;
      this.log('ACK','Operator acknowledged trip');
    }else if(action==='reset'){
      if(!this.latched || this.fault || !this.acknowledged)return;
      this.latched=false;
      this.detector.reset();
      this.overloadTicks=0;
      this.log('RESET','Protection reset · breaker remains open');
    }else if(['motor','heater','fault'].includes(action)){
      this[action]=!this[action];
      const device={motor:'Motor branch',heater:'Resistor bank',fault:'Intermittent contact'}[action];
      this.log(action==='fault'&&this.fault?'FAULT':'SWITCH',device+(this[action]?' enabled':' disabled'));
      if(action==='fault')this.nextContact=this.tick;
    }
    if(!this.fault||!this.closed)this.gap=false;
    this.solve();
  }
  trip(reason){
    this.latched=true;
    this.closed=false;
    this.acknowledged=false;
    this.gap=false;
    this.tripRecord={reason,tick:this.tick,current:this.current,count:this.detector.count};
    this.capture=this.records.slice();
    this.log('TRIP',reason+' · '+this.current.toFixed(2)+' A · contacts opened');
    this.solve();
  }
  advance(steps) {
    const dt=4e-6;
    for(let i=0;i<steps;i++){
      this.tick++;
      if(this.closed && this.fault && this.tick>=this.nextContact){
        // Reproducible intermittent conduction with 1–3 sample dwell times.
        this.seed=(Math.imul(1664525,this.seed)+1013904223)>>>0;
        this.gap=!this.gap;
        this.nextContact=this.tick+1+(this.seed%3);
      }
      this.solve();
      const voltage=this.motor?this.bus:0;
      const di=(voltage-2.4*this.armature-0.16*this.speed)/0.004;
      this.armature=Math.max(0,this.armature+di*dt);
      const acceleration=(0.16*this.armature-this.torque-0.002*this.speed)/0.003;
      this.speed=Math.max(0,this.speed+acceleration*dt);
      this.solve();
      this.energy+=this.power*dt/3600;
      const sample=Math.min(32767,Math.round(this.current*1000));
      const result=this.detector.consume(sample);
      this.records.push([this.tick*4,sample,+result.hit,this.detector.count,result.state]);
      if(this.records.length>64)this.records.shift();
      this.overloadTicks=this.current>18?this.overloadTicks+1:0;
      if(this.closed && result.state===3)this.trip('Persistent arc-like signal');
      else if(this.closed && this.overloadTicks>=25000)this.trip('Overcurrent >18 A for 100 ms');
    }
  }
}
if(typeof module!=='undefined')module.exports=Feeder;
