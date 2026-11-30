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
