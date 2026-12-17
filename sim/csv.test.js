const assert=require('node:assert/strict');
const fs=require('node:fs');
const convert=require('../web/convert');
const Detector=require('../web/detector');
const settings={threshold:80,window:16,required:8};
const expected={normal:['NORMAL',null],switching:['SWITCHING',null],
  suspicious:['SUSPICIOUS',null],persistent_arc:['ARC-LIKE',71],
  arc_then_recovery:['NORMAL',47],below_threshold:['NORMAL',null],
  exact_threshold:['ARC-LIKE',71],signed_transient:['SWITCHING',null]};
const output=process.argv[2];
let summary='file,samples,first_hit_index,first_trip_index,final_state,trip_latched\n';
for(const [name,outcome] of Object.entries(expected)){
  const input=fs.readFileSync('web/examples/'+name+'.csv','utf8');
  const r=convert(input,Detector,settings);
  assert.deepEqual([r.final,r.firstTrip],outcome);
  assert.equal(r.rows.length,128);
  for(const row of r.rows)assert.equal((parseInt(row[4],16)<<16)>>16,row[3]);
  summary+=[name+'.csv',r.rows.length,r.firstHit,r.firstTrip,r.final,r.rows.at(-1)[11]].join(',')+'\n';
  if(output){
    fs.writeFileSync(output+'/inputs/'+name+'.csv',input);
    for(const ext of ['csv','coe','mem'])fs.writeFileSync(output+'/outputs/'+name+'_output.'+ext,r[ext]);
  }
}
if(output)fs.writeFileSync(output+'/expected_results.csv',summary);
console.log(summary);
