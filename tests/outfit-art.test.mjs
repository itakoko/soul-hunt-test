import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const characters = [
  'itako','gambler','doctor','mercenary','traveler','helper','magician','collector',
  'offense','farmer','dopagagi','knight','flab','ivy','marie','idora','nurse'
];

function makeContext(){
  const calls=[];
  const ctx={
    calls,
    save(){calls.push('save');},restore(){calls.push('restore');},
    translate(){},scale(){},clearRect(){},fillRect(){},beginPath(){},
    ellipse(){},fill(){},stroke(){},moveTo(){},lineTo(){},closePath(){},arc(){},
    createLinearGradient(){return {addColorStop(){}}}
  };
  return ctx;
}

test('all 17 characters have renderable initial and redesigned R outfit previews',async()=>{
  const source=await readFile(new URL('../outfit-art.js',import.meta.url),'utf8');
  const basePreviewCalls=[];
  const sandbox={window:{SoulHuntBaseCharacterPreview:{draw(_ctx,id){basePreviewCalls.push(id);return true;}}}};
  vm.runInNewContext(source,sandbox);
  const art=sandbox.window.SoulHuntOutfitArt;
  assert.ok(art);
  assert.deepEqual(Array.from(art.characters).sort(),[...characters].sort());
  for(const id of characters){
    const ctx=makeContext();
    const canvas={width:180,height:210,getContext:()=>ctx};
    art.drawPreview(canvas,id,{id:'default_'+id,is_default:true});
    art.drawPreview(canvas,id,{id:'mist_'+id,is_default:false,style:{color:'#26384b',accent:'#e8d49b',motif:'star'}});
    art.drawMatch(ctx,90,200,.52,id,{id:'mist_'+id,is_default:false,style:{color:'#26384b',accent:'#e8d49b',motif:'star',design:'unique-r'}});
    assert.ok(ctx.calls.length>0,id+' should draw preview and match artwork');
    assert.ok(ctx.calls.filter(call=>call==='save').length>=1,id+' should draw the match overlay');
  }
  assert.equal(basePreviewCalls.filter(id=>id==='itako').length,2,'Itako initial and R previews must both use the real initial outfit renderer');
  for(const id of characters.slice(1))assert.equal(basePreviewCalls.filter(value=>value===id).length,1,id+' initial outfit must use the real renderer');
});
