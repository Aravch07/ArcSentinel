'use strict';
const csvTab=button(document.querySelector('nav'),'CSV lab',()=>{
  pause();
  document.body.classList.remove('operations');
  for(const tab of [roomTab,...tabs]){
    tab.classList.remove('active');
    tab.setAttribute('aria-pressed','false');
  }
  $('room').hidden=$('lab').hidden=$('guide').hidden=true;
  $('csvLab').hidden=false;
  $('title').textContent='CSV test lab';
  csvTab.classList.add('active');
});
roomTab.after(csvTab);
new MutationObserver(()=>{
  if($('csvLab').hidden)csvTab.classList.remove('active');
}).observe($('csvLab'),{attributes:true,attributeFilter:['hidden']});
let activeFile,page=0,batchId=0;
function saveText(name,text){
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
  link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}
function showRows(){
  const rows=activeFile.result.rows;
  const start=page*64;
  $('converted').innerHTML=table(['Index','Time (µs)','A','Counts','Hex','Δ','Hit','Count','Q','State','Baseline','Trip'],
    rows.slice(start,start+64).map(r=>[r[0],(r[1]*1e6).toFixed(2),...r.slice(2)]));
  $('converted').scrollTop=0;
  setText('pageCount',(start+1)+'–'+Math.min(rows.length,start+64)+' of '+rows.length);
  $('prevPage').disabled=page===0;
  $('nextPage').disabled=start+64>=rows.length;
}
function inspectFile(file){
  activeFile=file;
  $('inputDownload').disabled=false;
  const r=file.result;
  page=Math.floor((r.firstTrip??r.firstHit??0)/64);
  $('csvLab').lastElementChild.hidden=false;
  setText('outputTitle',file.name);
  setText('outputSummary','Final state '+r.final+' · '+(r.firstHit===null?'No baseline hit':'First hit at index '+r.firstHit)+
    ' · '+(r.firstTrip===null?'No trip':'Trip at index '+r.firstTrip+' ('+((r.rows[r.firstTrip][1]-r.rows[0][1])*1e6).toFixed(1)+' µs from start)'));
  showRows();
}
function convertBatch(files){
  $('batchResults').innerHTML=table(['Recording','Samples','Final state','Trip index',''],[]);
  const list=$('batchResults').querySelector('table');
  activeFile=null;
  $('inputDownload').disabled=true;
  $('csvLab').lastElementChild.hidden=true;
  for(const file of files){
    const row=list.insertRow();
    row.insertCell().textContent=file.name;
    try{
      if(file.error)throw Error(file.error);
      file.result=convertSignal(file.text,ArcDetector,settings);
      const r=file.result;
      for(const value of [r.rows.length,r.final,r.firstTrip??'None'])row.insertCell().textContent=value;
      button(row.insertCell(),'Inspect',()=>inspectFile(file));
      if(!activeFile)inspectFile(file);
    }catch(error){
      const cell=row.insertCell();cell.colSpan=4;cell.textContent=error.message;
    }
  }
}
function example(){
  batchId++;
  const name=$('testCase').value;
  convertBatch([{name:name+'.csv',text:exampleInputs[name]}]);
}
for(const name of Object.keys(exampleInputs))$('testCase').add(new Option(name.replaceAll('_',' '),name));
$('testCase').value='persistent_arc';
$('testCase').onchange=example;
$('batch').onchange=async e=>{
  const id=++batchId,files=Array.from(e.target.files);
  e.target.value='';
  if(!files.length)return;
  let bytes=0;
  const inputs=[];
  for(const file of files){
    bytes+=file.size;
    if(bytes>5000000||inputs.length>=32){
      inputs.push({name:'Batch limit',error:'Split into batches of up to 32 files and 5 MB.'});break;
    }
    try{inputs.push({name:file.name,text:await file.text()});}
    catch{inputs.push({name:file.name,error:'Could not read recording.'});}
  }
  if(id===batchId)convertBatch(inputs);
};
$('inputDownload').onclick=()=>saveText(activeFile.name,activeFile.text);
for(const ext of ['Csv','Mem','Coe']){
  $('out'+ext).onclick=()=>saveText(activeFile.name.replace(/\.csv$/i,'')+'_output.'+ext.toLowerCase(),activeFile.result[ext.toLowerCase()]);
}
$('prevPage').onclick=()=>{page--;showRows();};
$('nextPage').onclick=()=>{page++;showRows();};
$('toReplay').onclick=()=>{
  source=sources.length;
  captures[source]=activeFile.result.rows.map(row=>row[3]);
  if(!$('source').options[source])$('source').add(new Option('Imported CSV',source));
  $('source').value=source;
  openTab(0);
  $('defaults').click();
  seek((activeFile.result.firstTrip??(samples.length-1))+1);
};
example();
