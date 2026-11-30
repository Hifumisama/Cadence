import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {compileBoard,testBoard,compileSceneBoard,testSceneBoard} from './storyboard.mjs';

const root=path.dirname(fileURLToPath(import.meta.url));
const skills=JSON.parse(fs.readFileSync(path.join(root,'skills.json'),'utf8'));
const html=fs.readFileSync(path.join(root,'index.html'));
const headings=['subject_definitions','summary','retention_analysis','detailed_description','overall_soundscape','non_diegetic_music'];
let run=null, active=false, images=new Map();
const dump=x=>JSON.stringify(x,null,2);
const folder=()=>path.join(root,'runs',run.id);
function save(){
  fs.mkdirSync(folder(),{recursive:true});
  const file=path.join(folder(),'trace.json');
  fs.writeFileSync(file+'.tmp',dump(run));
  fs.renameSync(file+'.tmp',file);
}
function endpoint(url,route){
  const u=new URL(url);
  if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.search||u.hash)throw Error('Invalid API URL');
  return u.href.replace(/\/+$/,'').replace(/\/v1$/,'')+'/v1/'+route;
}
function headers(){return {'Content-Type':'application/json',...(process.env.LAB_API_KEY?{Authorization:'Bearer '+process.env.LAB_API_KEY}:{})}}
async function call(id,role,data,image){
  const messages=[{role:'system',content:skills[role]},{role:'user',content:dump(data)}];
  const node={id,role,status:'running',messages:structuredClone(messages),reference:image?id+'.image':null,output:'',reasoning:'',started:Date.now()/1000};
  if(image)messages[1].content=[{type:'text',text:dump(data)},{type:'image_url',image_url:{url:image}}];
  const s=run.settings;
  const opts={model:s.model,stream:true,max_tokens:s.max_tokens,temperature:s.temperature,chat_template_kwargs:{enable_thinking:s.thinking}};
  node.request_options=opts;run.nodes.push(node);save();
  const start=Date.now();
  let finish=null,usage=null,lastSave=0;
  function consume(obj){
    if(obj.error)throw Error(JSON.stringify(obj.error));
    usage=obj.usage??usage;
    for(const c of obj.choices??[]){
      const d=c.delta??c.message??{};
      node.output+=d.content??'';
      node.reasoning+=d.reasoning_content??d.reasoning??'';
      finish=c.finish_reason??finish;
    }
    if(Date.now()-lastSave>1000){save();lastSave=Date.now()}
  }
  try{
    const r=await fetch(endpoint(s.url,'chat/completions'),{method:'POST',headers:{...headers(),Accept:'text/event-stream'},body:JSON.stringify({...opts,messages}),signal:AbortSignal.timeout(s.timeout*1000),redirect:'error'});
    if(!r.ok)throw Error('HTTP '+r.status+': '+(await r.text()).slice(0,8192));
    if(r.headers.get('content-type')?.includes('text/event-stream')){
      let pending='',done=false;
      const decoder=new TextDecoder();
      function line(l){if(!l.startsWith('data:'))return;const payload=l.slice(5).trim();if(payload==='[DONE]'){done=true;return}if(payload)consume(JSON.parse(payload))}
      for await(const chunk of r.body){
        pending+=decoder.decode(chunk,{stream:true});
        const lines=pending.split('\n');pending=lines.pop();
        for(const l of lines){line(l.trim());if(done)break}
        if(done)break;
      }
      if(!done){pending+=decoder.decode();if(pending.trim())line(pending.trim())}
    }else consume(await r.json());
    if(finish!=='stop'||!node.output.trim())throw Error('Incomplete response; finish_reason='+finish);
    Object.assign(node,{status:'done',finish_reason:finish,usage,elapsed:(Date.now()-start)/1000});save();
    return node.output;
  }catch(e){Object.assign(node,{status:'error',error:e.message,finish_reason:finish,usage,elapsed:(Date.now()-start)/1000});save();throw e}
}
function checkDirector(doc,target){
  if(typeof doc?.visual_identity!=='string'||!doc.visual_identity.trim()||!Array.isArray(doc.clips)||!doc.clips.length)throw Error('Missing visual identity or clips');
  const ids=new Set();
  for(const c of doc.clips){
    if(typeof c.id!=='string'||!/^C[0-9]{2,3}$/.test(c.id)||ids.has(c.id))throw Error('Invalid or duplicate clip ID');
    ids.add(c.id);
    if(!Number.isFinite(c.duration)||c.duration<4||c.duration>10)throw Error('Clip duration outside 4–10 seconds');
    if(typeof c.plan!=='string'||!c.plan.trim())throw Error('Missing clip plan');
  }
  if(Math.abs(doc.clips.reduce((a,c)=>a+c.duration,0)-target)>0.001)throw Error('Clip durations do not sum to target');
  return doc.clips;
}
function checkVideo(text,duration){
  const warnings=[];
  const found=[...text.matchAll(/^([a-z_]+):/gm)].map(m=>m[1]);
  if(JSON.stringify(found)!==JSON.stringify(headings))warnings.push('H3 section names/order differ from expected format');
  const cuts=[...text.matchAll(/\[Shot (\d+)\]\s+At (\d+):(\d{2})\.(\d{3})/g)];
  const times=cuts.map(m=>Number(m[2])*60+Number(m[3])+Number(m[4])/1000);
  if(times.some((t,i)=>t<=0||t>=duration||(i&&t<=times[i-1])))warnings.push('Invalid local cut times');
  if(cuts.some((m,i)=>Number(m[1])!==i+2))warnings.push('Non-consecutive timed shots');
  if(!text.includes('[Shot 1]')||!text.includes('[reference generation]'))warnings.push('Missing opening shot or task prefix');
  return warnings;
}
async function execute(phase){
  try{
    run.status='running';save();
    if(phase==='plan'){
      const author=run.brief;
      const architecture=await call('01','architect',author);
      const context={author,architecture};
      context.screenplay=await call('02','screenwriter',context);
      context.direction=JSON.parse(await call('03','director',context));
      run.clips=checkDirector(context.direction,author.duration).map(c=>({...c}));run.context=context;save();
    }
    if(phase==='plan'||phase==='boards'){
      const context=run.context;
      if(run.settings.board_mode==='scene'){
        const doc=JSON.parse(await call('board-scene','storyboard_scene',context));
        const node={id:'compile-scene',role:'image_compiler',status:'running',messages:[{role:'input',content:dump(doc)}],output:'',reasoning:'',started:Date.now()/1000};
        run.nodes.push(node);save();
        try{
          run.scene_board=compileSceneBoard(doc,run.clips);
          for(const sheet of run.scene_board.sheets)fs.writeFileSync(path.join(folder(),sheet.id+'-image.txt'),sheet.image_prompt);
          node.output=dump(run.scene_board);node.status='done';save();
        }catch(e){node.status='error';node.error=e.message;save();throw e}
      }else for(const c of run.clips){
        const structured=run.settings.board_mode==='structured';
        const board=JSON.parse(await call('board-'+c.id,structured?'storyboard_structured':'storyboard',{...context,selected_clip:c}));
        if(structured){
          const node={id:'compile-'+c.id,role:'image_compiler',status:'running',messages:[{role:'input',content:dump({board,clip:c,identity:context.direction.visual_identity})}],output:'',reasoning:'',started:Date.now()/1000};
          run.nodes.push(node);save();
          try{c.storyboard=compileBoard(board,c,context.direction.visual_identity);node.output=dump(c.storyboard);node.status='done';fs.writeFileSync(path.join(folder(),c.id+'-image.txt'),c.storyboard.image_prompt);save();continue}
          catch(e){node.status='error';node.error=e.message;save();throw e}
        }
        if(['panels','image_prompt'].some(k=>typeof board[k]!=='string'||!board[k].trim()))throw Error('Invalid storyboard output for '+c.id);
        c.storyboard=board;save();
      }
      if(run.settings.mode==='vision'){run.status='waiting_images';save();return}
    }
    for(const c of run.clips){
      if(c.video_prompt)continue;
      const assignment=run.scene_board?.assignments.find(a=>a.clip_id===c.id);
      const sheet=assignment&&run.scene_board.sheets.find(s=>s.id===assignment.sheet_id);
      const image=images.get(sheet?.id??c.id);
      if(run.settings.mode==='vision'&&!image)throw Error('Missing reference for '+c.id);
      c.video_prompt=await call('video-'+c.id,sheet?'video_scene':'video',{...run.context,selected_clip:c,...(sheet?{reference_assignment:assignment,reference_sheet:{id:sheet.id,layout:sheet.layout,frames:sheet.frames}}:{}),reference_status:image?'actual image attached':'planned reference only'},image);
      c.warnings=checkVideo(c.video_prompt,c.duration);
      fs.writeFileSync(path.join(folder(),c.id+'-video.txt'),c.video_prompt);save();
    }
    run.status='done';save();
  }catch(e){run.status='error';run.error=e.message;save()}
  finally{active=false}
}
function start(phase){active=true;void execute(phase)}
function send(res,data,status=200,mime='application/json',extra={}){
  const body=Buffer.isBuffer(data)?data:Buffer.from(typeof data==='string'?data:dump(data));
  res.writeHead(status,{'Content-Type':mime,'Content-Length':body.length,'Cache-Control':'no-store',...extra});res.end(body);
}
async function read(req){
  if(req.headers['content-type']?.split(';')[0]!=='application/json')throw Error('JSON request required');
  let size=0;const chunks=[];
  for await(const chunk of req){size+=chunk.length;if(size>22*1024*1024)throw Error('Request too large');chunks.push(chunk)}
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
async function handler(req,res){
  try{
    const u=new URL(req.url,'http://127.0.0.1');
    const route=u.pathname;
    if(req.method==='GET'){
      if(route==='/')return send(res,html,200,'text/html; charset=utf-8');
      if(route==='/state')return send(res,run?{...run,uploaded:[...images.keys()]}:null);
      if(route==='/export'&&run)return send(res,run,200,'application/json',{'Content-Disposition':'attachment; filename=scene-lab-'+run.id+'.json'});
      if(route==='/image'&&run&&u.searchParams.get('run')===run.id){
        const image=images.get(u.searchParams.get('clip'));
        if(image){const [head,encoded]=image.split(',');return send(res,Buffer.from(encoded,'base64'),200,head.slice(5).split(';')[0])}
      }
      return send(res,{error:'Not found'},404);
    }
    if(req.method!=='POST')return send(res,{error:'Method not allowed'},405);
    if(req.headers.origin&&req.headers.origin!=='http://'+req.headers.host)throw Error('Cross-origin request rejected');
    const d=await read(req);
    if(route==='/models'){
      const r=await fetch(endpoint(d.url,'models'),{headers:headers(),signal:AbortSignal.timeout(10000),redirect:'error'});
      if(!r.ok)throw Error('HTTP '+r.status);
      return send(res,(await r.json()).data.map(x=>x.id));
    }
    if(route==='/start'){
      if(active||run?.status==='waiting_images')throw Error('An experiment is already active');
      if(typeof d.pitch!=='string'||!d.pitch.trim()||typeof d.model!=='string'||!d.model.trim())throw Error('Pitch et alias du modèle obligatoires');
      endpoint(d.url,'models');
      if(!Number.isInteger(d.duration)||d.duration<4||d.duration>120)throw Error('Duration must be an integer from 4 to 120');
      if(!['draft','vision'].includes(d.mode)||!Number.isInteger(d.max_tokens)||d.max_tokens<256||d.max_tokens>65536||!Number.isFinite(d.timeout)||d.timeout<10||d.timeout>3600||!Number.isFinite(d.temperature)||d.temperature<0||d.temperature>2||typeof d.thinking!=='boolean')throw Error('Invalid generation settings');
      const settings=Object.fromEntries(['mode','url','model','max_tokens','timeout','temperature','thinking'].map(k=>[k,d[k]]));
      settings.board_mode=d.board_mode??'scene';
      if(!['scene','structured','legacy'].includes(settings.board_mode))throw Error('Invalid storyboard mode');
      run={id:new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomUUID().slice(0,6),status:'running',brief:{pitch:d.pitch,intent:d.intent,duration:d.duration,dialogue:d.dialogue,music:d.music,aspect_ratio:'16:9',max_clip_duration:10},settings,nodes:[],clips:[]};
      if(d.replay){
        const t=d.replay;
        if(!t.context||typeof t.context.architecture!=='string'||typeof t.context.screenplay!=='string')throw Error('Trace does not contain completed narrative stages');
        const clips=checkDirector(t.context.direction,d.duration);
        if(JSON.stringify(t.brief)!==JSON.stringify(t.context.author))throw Error('Inconsistent trace author context');
        if(t.brief.duration!==d.duration)throw Error('Replay duration differs from trace');
        run.brief=t.brief;run.context=t.context;
        run.clips=clips.map(c=>({id:c.id,duration:c.duration,plan:c.plan}));
        run.nodes=(t.nodes??[]).filter(n=>['01','02','03'].includes(n.id)&&n.status==='done').map(n=>({...n,reused:true}));
        run.replayed_from=t.id;
      }
      images=new Map();save();start(d.replay?'boards':'plan');return send(res,{id:run.id});
    }
    if(route==='/image'||route==='/continue'){
      if(active||!run||run.id!==d.run_id||run.status!=='waiting_images')throw Error('Run is not waiting for images');
      if(route==='/image'){
        if(!(run.scene_board?.sheets??run.clips).some(c=>c.id===d.clip))throw Error('Unknown clip');
        if(typeof d.data!=='string'||!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(d.data))throw Error('Unsupported image');
        const raw=Buffer.from(d.data.split(',')[1],'base64');
        if(raw.length>15*1024*1024)throw Error('Image too large');
        fs.writeFileSync(path.join(folder(),'video-'+d.clip+'.image'),raw);images.set(d.clip,d.data);return send(res,{ok:true});
      }
      if((run.scene_board?.sheets??run.clips).some(c=>!images.has(c.id)))throw Error('Import all storyboard images first');
      start('video');return send(res,{ok:true});
    }
    return send(res,{error:'Unknown endpoint'},404);
  }catch(e){if(!res.headersSent)send(res,{error:e.message},400);else res.end()}
}
function selfTest(){
  testBoard();testSceneBoard();
  const good={visual_identity:'x',clips:[{id:'C01',duration:10,plan:'x'},{id:'C02',duration:4,plan:'y'}]};
  assert.equal(checkDirector(good,14).length,2);
  assert.throws(()=>checkDirector(good,15));
  assert.throws(()=>checkDirector({...good,clips:[{id:'C01',duration:11,plan:'x'}]},11));
  const prompt='subject_definitions:\nsummary:\n[reference generation]\nretention_analysis:\ndetailed_description:\n[Shot 1]\n[Shot 2] At 00:02.500, x\noverall_soundscape:\nnon_diegetic_music:';
  assert.deepEqual(checkVideo(prompt,4),[]);
  assert.ok(checkVideo(prompt,2).length);
  assert.equal(endpoint('http://localhost:8080/v1/','models'),'http://localhost:8080/v1/models');
  console.log('Scene lab validation self-test passed.');
}
if(process.argv.includes('--self-test'))selfTest();
else{
  const i=process.argv.indexOf('--port');
  const port=i<0?8765:Number(process.argv[i+1]);
  if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid port');
  http.createServer(handler).listen(port,'127.0.0.1',()=>console.log('Scene lab: http://127.0.0.1:'+port));
}
