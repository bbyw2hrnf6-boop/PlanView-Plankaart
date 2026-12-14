import {accessAllowed,reservedTester} from './login-policy.mjs';
import {googleSubject} from './google-trial.mjs';
export {accessAllowed} from './login-policy.mjs';
export function allowedOrigins(project,extra='') {
  return new Set([`https://${project}.web.app`,`https://${project}.firebaseapp.com`,...extra.split(',').map(s=>s.trim()).filter(Boolean)].filter(s=>{try{return new URL(s).origin===s&&s.startsWith('https://');}catch{return false;}}));
}
export function createGateway({verifyToken,allowedEmails,testUserUid=()=>'',testUser03Uid=()=>'',ownerUid=()=>'',enrollTrial,origins,engine,environment,config,schema}) {
  return async function gateway(req,res) {
    res.set('Cache-Control','private, no-store');res.set('X-Content-Type-Options','nosniff');res.set('Vary','Origin');
    const origin=req.get('origin');
    if(!origin||!origins.has(origin))return res.status(403).json({error:'origin_not_allowed'});
    res.set('Access-Control-Allow-Origin',origin);
    if(req.method==='OPTIONS') {
      res.set('Access-Control-Allow-Methods','GET, POST, OPTIONS');res.set('Access-Control-Allow-Headers','Authorization, Content-Type');res.set('Access-Control-Max-Age','600');return res.status(204).send('');
    }
    if(!['GET','POST'].includes(req.method))return res.status(405).json({error:'method_not_allowed'});
    const match=/^Bearer ([A-Za-z0-9_.-]+)$/.exec(req.get('authorization')||'');
    if(!match)return res.status(401).json({error:'sign_in_required'});
    let token;try{token=await verifyToken(match[1]);}catch{return res.status(401).json({error:'sign_in_required'});}
    const path=req.path;
    if(!/^\/api\/[a-z/-]+$/.test(path))return res.status(404).json({error:'unknown_endpoint'});
    const body=req.method==='POST'?req.rawBody:null;
    const bodyLimit=path==='/api/feedback'?16384:8192;
    if(body&&body.length>bodyLimit)return res.status(413).json({error:'request_too_large'});
    // Keep query parameters (RP plan ID), never a client-supplied host or path.
    const rawUrl=req.originalUrl||req.url||'';
    const search=rawUrl.includes('?')?'?'+rawUrl.split('?').slice(1).join('?').split('#')[0]:'';
    if(search.length>2048)return res.status(414).json({error:'request_too_large'});
    try {
      let trial;
      const firstTester=testUserUid(),thirdTester=testUser03Uid(),owner=ownerUid();
      if(!accessAllowed(token,allowedEmails(),firstTester,thirdTester,owner)){
        const subject=googleSubject(token);
        if(!subject || !enrollTrial || !owner || reservedTester(token,firstTester,thirdTester) || token.uid===owner)return res.status(403).json({error:'account_not_allowed'});
        trial=await enrollTrial(token.uid,subject);
        if(!trial)return res.status(403).json({error:'account_not_allowed'});
        if(trial.expired)return res.status(402).json({error:'trial_expired',endsAt:trial.endsAt});
      }
      const headers=new Headers({'Origin':origin,'Sec-Fetch-Site':'same-origin'});
      if(req.method==='POST')headers.set('Content-Type',req.get('content-type')||'');
      // The validated Firebase bearer token replaces Sites identity. Never trust a client UID.
      const request=new Request(origin+path+search,{method:req.method,headers,...(body?{body:new Uint8Array(body)}:{})});
      const result=await engine(request,environment(),token.uid,config,schema,trial);
      return res.status(result.status).type('application/json').send(await result.text());
    }catch{return res.status(503).json({error:'service_unavailable'});}
  };
}
