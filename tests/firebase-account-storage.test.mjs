import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createAccountStorage} from '../firebase/browser/account-storage.mjs';

const saved='planview-saved-v1',history='planview-search-history';
function fixture(){
 const entries=new Map([[saved,'[{"notes":"legacy"}]'],[history,'[{"query":"legacy query"}]']]),reads=[];
 const storage={
   key:i=>[...entries.keys()][i],get length(){return entries.size;},
   getItem:key=>{reads.push(key);return entries.get(key)??null;},
   setItem:(key,value)=>entries.set(key,value),removeItem:key=>entries.delete(key)
 };
 const user={uid:'owner'};
 const gate=createAccountStorage({storage:()=>storage,currentUid:()=>user.uid,onChange(){}});
 return {gate,user,entries,storage,reads};
}
test('locked and stale sessions touch no underlying data, including after an in-flight sign-out',async()=>{
 const {gate,user,reads}=fixture();
 assert.equal(gate.store.getItem(saved),null);assert.throws(()=>gate.store.setItem(saved,'[]'));
 const opening=gate.activate('project',user.uid);gate.lock();
 assert.equal(await opening,false);
 assert.equal(gate.store.getItem(saved),null);assert.throws(()=>gate.store.removeItem(history));
 await gate.activate('project',user.uid);
 user.uid='other';
 assert.equal(gate.store.getItem(saved),null);assert.throws(()=>gate.store.setItem(saved,'[]'));
 assert.deepEqual(reads,[]);
});
test('legacy import requires owner confirmation and cannot replace an existing account',async()=>{
 const {gate,user,entries,reads}=fixture();
 let prompts=0;const ask=()=>{prompts++;return false;};
 await gate.activate('project',user.uid,{confirmMove:ask});
 assert.equal(prompts,0);
 await gate.activate('project',user.uid,{isAdmin:true,confirmMove:ask});
 assert.equal(prompts,1);assert.deepEqual(reads,[]);
 assert.equal(gate.store.getItem(saved),null);assert.ok(entries.has(saved));
 gate.store.setItem(saved,'[{"notes":"keep"}]');
 await gate.activate('project',user.uid,{isAdmin:true,confirmMove:ask});
 assert.equal(prompts,1);assert.match(gate.store.getItem(saved),/keep/);assert.ok(entries.has(history));
});
test('confirmed move copies and verifies all entries before clearing originals, preserving them on quota error',async()=>{
 const {gate,user,entries,storage}=fixture();
 const records=[...entries],write=storage.setItem;
 let errors=0;const approved={isAdmin:true,confirmMove:()=>true,onImportError:()=>errors++};
 storage.setItem=(key,value)=>{if(key.endsWith(history))throw Error('quota');write(key,value);};
 await gate.activate('project',user.uid,approved);
 assert.equal(errors,1);assert.deepEqual([...entries],records);assert.equal(gate.store.getItem(saved),null);
 storage.setItem=write;
 await gate.activate('project',user.uid,approved);
 assert.equal(errors,1);
 for(const [key,value] of records){assert.equal(entries.has(key),false);assert.equal(gate.store.getItem(key),value);}
 await gate.activate('different-project',user.uid);
 assert.equal(gate.store.getItem(saved),null);
});
