// Device-local data is private to the verified Firebase identity in the app.
// This is namespacing, not encryption against someone who controls the device.
const workspaceKey='planview-comparison-workspace-v1';
const privateKeys=['planview-saved-v1','planview-search-history','planview-compare-v2',workspaceKey];

function importLegacy(storage,prefix,confirmMove){
  // Legacy records contain no owner IDs. Do not preview or assign them on
  // sign-in. Only an explicit move to an empty account is safe to offer.
  const keys=new Set();
  for(let i=0;i<storage.length;i++)keys.add(storage.key(i));
  if(!privateKeys.some(k=>keys.has(k))||privateKeys.some(k=>keys.has(prefix+k))||!confirmMove())return;
  const records=privateKeys.filter(k=>keys.has(k)).map(key=>{
    const raw=storage.getItem(key),parsed=JSON.parse(raw);
    if(!parsed||typeof parsed!=='object'||Array.isArray(parsed)!==(key!==workspaceKey))throw Error('Invalid local record');
    if(storage.getItem(prefix+key)!==null)throw Error('Account already contains data');
    return [key,raw];
  });
  const copied=[];
  try{
    for(const [key,raw] of records){
      storage.setItem(prefix+key,raw);copied.push(prefix+key);
      if(storage.getItem(prefix+key)!==raw)throw Error('Local copy failed');
    }
    if(records.some(([key,raw])=>storage.getItem(key)!==raw))throw Error('Local data changed');
  }catch(error){
    for(const key of copied)storage.removeItem(key);
    throw error;
  }
  // No source is removed before every copy has been verified.
  for(const [key] of records)storage.removeItem(key);
}

export function createAccountStorage({currentUid,storage=()=>window.localStorage,onChange}){
  let active=null,generation=0;
  function scopedKey(key){
    if(!active||active.uid!==currentUid()||!privateKeys.includes(key))return null;
    return active.prefix+key;
  }
  function writableKey(key){
    const target=scopedKey(key);
    if(!target)throw Error('No verified account');
    return target;
  }
  const store=Object.freeze({
    getItem(key){const target=scopedKey(key);return target?storage().getItem(target):null;},
    setItem(key,value){const target=writableKey(key);storage().setItem(target,value);},
    removeItem(key){const target=writableKey(key);storage().removeItem(target);}
  });
  function lock(){
    generation++;
    if(active){active=null;onChange();}
  }
  async function activate(projectId,uid,{isAdmin=false,confirmMove,onImportError}={}){
    lock();
    if(!uid||!projectId||uid!==currentUid())return false;
    const version=generation;
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([projectId,uid])));
    if(version!==generation||uid!==currentUid())return false;
    const prefix='planview-account-'+Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('')+':';
    if(isAdmin&&confirmMove){
      try{importLegacy(storage(),prefix,confirmMove);}catch{onImportError?.();}
    }
    if(version!==generation||uid!==currentUid())return false;
    active={uid,prefix};onChange();return true;
  }
  return {store,activate,lock};
}
