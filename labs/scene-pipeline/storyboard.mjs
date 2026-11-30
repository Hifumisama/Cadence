import assert from 'node:assert/strict';
// Rows, columns, canvas ratio. Five frames remain five; no invented filler.
const layouts={1:[1,1,'16:9'],2:[2,1,'1:1'],3:[3,1,'2:3'],4:[2,2,'16:9'],5:[5,1,'9:16'],6:[3,2,'4:3']};
export function compileBoard(board,clip,identity){
  const valid=s=>typeof s==='string'&&s.trim().length>0;
  if(!Array.isArray(board?.panels)||!layouts[board.panels.length])throw Error('Expected 1–6 structured panels');
  // Accept both director notations; do not infer missing shots from the board itself.
  const ranges=[...clip.plan.matchAll(/\b(?:S\s*|Shot\s+)([1-6])\s*(?:[:(]\s*)?(?:from\s+)?(\d+(?:\.\d+)?)\s*(?:s(?:ec(?:onds?)?)?\s*)?(?:[-–—]|\bto\b)\s*(\d+(?:\.\d+)?)/gi)].map(m=>({shot:Number(m[1]),start:Number(m[2]),end:Number(m[3])}));
  const expected=[...new Set(ranges.map(r=>r.shot))];
  if(!expected.length)throw Error('Cannot identify planned shots in '+clip.id+'; expected S1 0.0-3.0 or Shot 1 from 0 to 3');
  if(ranges.length!==expected.length||ranges.some((r,i)=>r.shot!==i+1||r.start<0||r.end<=r.start||r.end>clip.duration))throw Error('Invalid or ambiguous shot ranges in '+clip.id);
  let prev=0;
  for(const p of board.panels){
    if(!Number.isInteger(p.shot)||!expected.includes(p.shot)||p.shot<prev||!Number.isFinite(p.time)||p.time<0||p.time>=clip.duration||!valid(p.framing)||!valid(p.visible)||!valid(p.pose)||!valid(p.background))throw Error('Invalid panel in '+clip.id);
    const range=ranges.find(r=>r.shot===p.shot);
    if(p.time<range.start||p.time>=range.end)throw Error('Panel instant outside shot S'+p.shot+' in '+clip.id);
    prev=p.shot;
  }
  if(expected.some(s=>!board.panels.some(p=>p.shot===s)))throw Error('Missing planned shot in '+clip.id);
  if(board.panels.some((p,i)=>i&&p.time<=board.panels[i-1].time))throw Error('Panel times must increase');
  if(!valid(identity))throw Error('Missing visual identity');
  const [rows,columns,aspect_ratio]=layouts[board.panels.length];
  const panels=board.panels.map((p,i)=>({...p,row:Math.floor(i/columns)+1,column:i%columns+1}));
  const image_prompt=[
    'Create one cinematic storyboard contact sheet containing exactly '+panels.length+' distinct finished film stills. Arrange '+rows+' rows and '+columns+' columns of equal rectangular cells, filling a '+aspect_ratio+' canvas. Read left to right, then top to bottom. Thin straight dividers only; no outer margin, blank cells or inset images.',
    'Shared visual design (apply only to subjects and details visible in each cell): '+identity.replace(/\b16:9\b/g,''),
    ...panels.map(p=>'Row '+p.row+', column '+p.column+': '+p.framing+'. '+p.visible+'. '+p.pose+'. '+p.background+'.'),
    'Each cell depicts a single frozen instant with clear silhouettes and physically readable positions. Maintain the same established character designs whenever they appear. Show only the specified subjects in each cell. No text, letters, numbers, captions or speech bubbles.'
  ].join('\n\n');
  return {layout:{rows,columns,aspect_ratio},frames:panels,panels:panels.map(p=>'Row '+p.row+', column '+p.column+' = S'+p.shot+' at '+p.time+'s: '+[p.framing,p.visible,p.pose,p.background].join('. ')).join('\n'),image_prompt};
}
export function testBoard(){
  const p={framing:'wide',visible:'two fighters',pose:'standing apart',background:'courtyard'};
  for(let n=1;n<=6;n++){
    const clip={id:'C01',duration:10,plan:Array.from({length:n},(_,i)=>'S'+(i+1)+' '+i+'-'+(i+1)).join('; ')};
    const board={panels:Array.from({length:n},(_,i)=>({...p,shot:i+1,time:i+.5}))};
    const out=compileBoard(board,clip,'painted animation 16:9');
    assert.equal(out.layout.rows*out.layout.columns,n);
    assert.equal(out.frames.length,n);
    assert.ok(out.image_prompt.includes('exactly '+n+' distinct'));
    assert.throws(()=>compileBoard({panels:[]},clip,'style'));
    if(n>1)assert.throws(()=>compileBoard({panels:board.panels.slice(1)},clip,'style'));
  }
  // Regression: exact director notation from the reported C01.
  const reported={id:'C01',duration:10,plan:'Opening state: quiet. Shot 1 from 0 to 3: wide. Shot 2 from 3 to 5.5: medium. Shot 3 from 5.5 to 8: tracking. Shot 4 from 8 to 10: low close. Continuity: unchanged.'};
  const board={panels:[1.5,4,7,9].map((time,i)=>({...p,shot:i+1,time}))};
  const result=compileBoard(board,reported,'painted animation');
  assert.deepEqual(result.layout,{rows:2,columns:2,aspect_ratio:'16:9'});
  assert.throws(()=>compileBoard({panels:board.panels.map((f,i)=>i===1?{...f,time:2.5}:f)},reported,'style'),/outside shot/);
  assert.throws(()=>compileBoard({panels:board.panels.slice(0,3)},reported,'style'),/Missing planned shot/);

}

export function compileSceneBoard(doc,clips){
  const valid=s=>typeof s==='string'&&s.trim().length>0;
  if(!['purpose','characters','setting','style'].every(k=>valid(doc?.[k]))||!Array.isArray(doc.sheets)||!doc.sheets.length)throw Error('Invalid scene storyboard');
  const offsets=new Map();let total=0;
  for(const c of clips){offsets.set(c.id,{start:total,end:total+c.duration});total+=c.duration}
  let previous=-1;
  const sheets=doc.sheets.map((sheet,i)=>{
    if(!Array.isArray(sheet?.panels)||!layouts[sheet.panels.length])throw Error('Each sheet requires 1–6 panels');
    const [rows,columns,aspect_ratio]=layouts[sheet.panels.length];
    const frames=sheet.panels.map((p,j)=>{
      if(!Number.isFinite(p.time)||p.time<=previous||p.time<0||p.time>=total||!valid(p.description))throw Error('Invalid or non-chronological scene panel');
      previous=p.time;
      const clip_id=clips.find(c=>p.time>=offsets.get(c.id).start&&p.time<offsets.get(c.id).end).id;
      return {time:p.time,description:p.description,clip_id,row:Math.floor(j/columns)+1,column:j%columns+1};
    });
    const panels=frames.map(p=>'Row '+p.row+', column '+p.column+': '+p.description).join('\n\n');
    return {id:'B'+String(i+1).padStart(2,'0'),layout:{rows,columns,aspect_ratio},frames,panels,image_prompt:[
      'A cinematic storyboard sheet depicting '+doc.purpose+' through '+frames.length+' sequential film stills.',
      'The sheet consists of '+rows+' rows and '+columns+' columns of equally sized panels, arranged in chronological reading order from left to right and top to bottom. Each panel captures a distinct, meaningful moment of the same scene.',
      'Characters: '+doc.characters,
      'Setting: '+doc.setting,
      panels,
      'Visual treatment: '+doc.style,
      'The panels preserve character identity and environmental continuity while depicting different moments, compositions and actions. Each panel is a separate cinematic image. The image contains no text, letters or numbers.'
    ].join('\n\n')};
  });
  // Choose one existing sheet per clip, preferring coverage, then nearest scene time.
  const assignments=clips.map(c=>{
    const {start,end}=offsets.get(c.id),mid=(start+end)/2;
    const ranked=sheets.map(s=>({s,count:s.frames.filter(p=>p.clip_id===c.id).length,distance:Math.min(...s.frames.map(p=>Math.abs(p.time-mid)))})).sort((a,b)=>b.count-a.count||a.distance-b.distance);
    return {clip_id:c.id,sheet_id:ranked[0].s.id,has_local_panel:ranked[0].count>0};
  });
  return {sheets,assignments};
}
export function testSceneBoard(){
  const clips=[{id:'C01',duration:10},{id:'C02',duration:10},{id:'C03',duration:10}];
  const doc={purpose:'a duel',characters:'two fighters',setting:'court',style:'painted',sheets:[{panels:[{time:1,description:'wide'},{time:25,description:'close'}]}]};
  const out=compileSceneBoard(doc,clips);
  assert.equal(out.sheets[0].layout.aspect_ratio,'1:1');
  assert.equal(out.assignments[1].has_local_panel,false);
  assert.equal(out.assignments[2].sheet_id,'B01');
  assert.throws(()=>compileSceneBoard({...doc,sheets:[{panels:[{time:30,description:'x'}]}]},clips));
  assert.throws(()=>compileSceneBoard({...doc,sheets:[{panels:[{time:2,description:'x'},{time:1,description:'y'}]}]},clips));
}
