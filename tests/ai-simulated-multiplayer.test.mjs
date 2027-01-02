import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
test('simulated multiplayer records separate AI-only practice for five accounts',()=>{
 const accounts=Array.from({length:8},(_,i)=>({id:'ai-'+i,name:'AI'+i,mainRole:i===0?'hunter':'survivor',equipped:{hunterCharacter:'ivy',survivorCharacter:'itako'},traits:{teamwork:.8,efficiency:.7,prediction:.6,skillUse:.7,rescueSense:.8,aggression:.5},mastery:{survivor:{},hunter:{}},saveCount:0}));
 const api={accounts,save(){this.saved=true;}};
 const window={SoulHuntAIAccounts:api,document:null,dispatchEvent(){},addEventListener(){},CustomEvent:function(type,opts){this.type=type;this.detail=opts.detail;}};
 const context={window,Math,Date,Map,Set,console,CustomEvent:window.CustomEvent,setInterval:()=>1,clearInterval(){}};
 vm.runInNewContext(fs.readFileSync(new URL('../ai-simulated-multiplayer.js',import.meta.url),'utf8'),context);
 const result=window.SoulHuntAISimulatedMultiplayer.playOne();
 assert.ok(result);
 assert.equal(result.survivors.length,4);
 assert.ok(['hunter','survivors','draw'].includes(result.winner));
 const touched=accounts.filter(a=>a.behaviorMemory?.simulatedMultiplayer?.matches===1);
 assert.equal(touched.length,5);
 assert.ok(accounts.every(a=>a.stats===undefined));
 assert.equal(api.saved,true);\n assert.ok(window.SoulHuntAISimulatedMultiplayer.profiles.survivor.knight.skill > window.SoulHuntAISimulatedMultiplayer.profiles.survivor.dopagagi.skill);\n assert.ok(window.SoulHuntAISimulatedMultiplayer.profiles.hunter.nurse.mobility > window.SoulHuntAISimulatedMultiplayer.profiles.hunter.flab.mobility);\n assert.equal(window.SoulHuntAISimulatedMultiplayer.summary().matches,1);\n assert.equal(accounts.reduce((n,a)=>n+(a.stats?.matches||0),0),0);
});
