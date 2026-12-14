import test from 'node:test';
import assert from 'node:assert/strict';
import {allowedOrigins,accessAllowed,createGateway} from '../firebase/functions/gateway.mjs';
function harness({token={uid:'trusted-uid',email:'hirsch.danny@gmx.de',email_verified:true},testUserUid='',origin='https://demo-project.web.app',method='POST',authorization='Bearer valid.token',path='/api/settings',originalUrl,body={dso:'example-key'},fail=false}={}){
 const calls=[],headers={origin,authorization,'content-type':'application/json'};
 const req={method,path,originalUrl,rawBody:Buffer.from(JSON.stringify(body)),get:name=>headers[name]};
 const res={statusCode:200,headers:{},set(k,v){this.headers[k]=v;return this;},status(code){this.statusCode=code;return this;},type(){return this;},json(value){this.body=value;return this;},send(value){this.body=value;return this;}};
 const handler=createGateway({verifyToken:async()=>{if(fail)throw Error();return token;},allowedEmails:()=>'hirsch.danny@gmx.de',testUserUid:()=>testUserUid,origins:allowedOrigins('demo-project'),engine:async(request,env,user)=>{calls.push({request,env,user,payload:request.method==='POST'?await request.json():null});return new Response('{"configured":true}',{status:200});},environment:()=>({private:true}),config:{},schema:{}});
 return {req,res,calls,run:()=>handler(req,res)};
}
test('only verified allowlisted Firebase users can use the API',async()=>{
 for(const params of [{authorization:''},{fail:true},{token:{uid:'attacker',email:'hirsch.danny@gmx.de',email_verified:false}},{token:{uid:'guest',email:'other@example.com',email_verified:true}},{origin:'https://evil.example'},{origin:undefined}]){const h=harness(params);if('origin'in params&&params.origin===undefined)h.req.get=name=>name==='origin'?undefined:'Bearer valid.token';await h.run();assert.ok([401,403].includes(h.res.statusCode));assert.equal(h.calls.length,0);}
 const h=harness();await h.run();assert.equal(h.res.statusCode,200);assert.equal(h.calls[0].user,'trusted-uid');assert.equal(h.res.headers['Access-Control-Allow-Origin'],'https://demo-project.web.app');assert.equal(h.calls[0].request.headers.get('Authorization'),null);
});
test('authenticated GET keeps a bounded plan query and cannot replace the trusted origin or path',async()=>{
 const h=harness({method:'GET',path:'/api/rp/plan',originalUrl:'https://evil.example/ignored?id=NL.IMRO.0200.bp1253-vas1'});
 await h.run();assert.equal(h.res.statusCode,200);assert.equal(h.calls[0].request.url,'https://demo-project.web.app/api/rp/plan?id=NL.IMRO.0200.bp1253-vas1');assert.equal(h.calls[0].request.headers.get('Authorization'),null);
 const big=harness({method:'GET',path:'/api/rp/plan',originalUrl:'/api/rp/plan?id='+ 'x'.repeat(2050)});await big.run();assert.equal(big.res.statusCode,414);assert.equal(big.calls.length,0);
});
test('CORS preflight reveals no account or keys; large and unsupported requests are rejected',async()=>{
 const preflight=harness({method:'OPTIONS',authorization:''});await preflight.run();assert.equal(preflight.res.statusCode,204);assert.equal(preflight.calls.length,0);
 const big=harness({body:{value:'x'.repeat(9000)}});await big.run();assert.equal(big.res.statusCode,413);
 const bad=harness({path:'/api/../settings'});await bad.run();assert.equal(bad.res.statusCode,404);
 assert.equal(allowedOrigins('demo-project','https://custom.example,http://unsafe.example,https://bad.example/path').size,3);
 assert.equal(accessAllowed({uid:'owner',email:'HIRSCH.DANNY@GMX.DE',email_verified:true},'hirsch.danny@gmx.de'),true);
});
test('only the pinned test UID with its password provider can enter, using its own storage identity',async()=>{
 const token={uid:'test-uid',email:'testuser02@planview-ecf9b.invalid',email_verified:false,firebase:{sign_in_provider:'password'}};
 const h=harness({token,testUserUid:'test-uid'});await h.run();assert.equal(h.res.statusCode,200);assert.equal(h.calls[0].user,'test-uid');
 for(const override of [{testUserUid:''},{token:{...token,uid:'different-user'}},{token:{...token,email:'other@example.com'}},{token:{...token,firebase:{sign_in_provider:'google.com'}}},{token:{...token,firebase:{sign_in_provider:'anonymous'}}},{fail:true}]){
  const denied=harness({token,testUserUid:'test-uid',...override});await denied.run();assert.ok([401,403].includes(denied.res.statusCode));assert.equal(denied.calls.length,0);
 }
 assert.equal(accessAllowed({email:'hirsch.danny@gmx.de',email_verified:true},'hirsch.danny@gmx.de'),false);
});
test('feedback accepts its bounded Unicode text without widening other request limits',async()=>{
 const body={text:'漢'.repeat(3000),category:'interface',submissionId:'d510e798-37ed-4257-8e8b-035891812ff4'};
 const feedback=harness({path:'/api/feedback',body});assert.ok(feedback.req.rawBody.length>8192);
 await feedback.run();assert.equal(feedback.res.statusCode,200);assert.equal(feedback.calls[0].payload.text.length,3000);
 const other=harness({path:'/api/interpret',body});await other.run();assert.equal(other.res.statusCode,413);assert.equal(other.calls.length,0);
 const oversized=harness({path:'/api/feedback',body:{text:'x'.repeat(17000)}});await oversized.run();assert.equal(oversized.res.statusCode,413);assert.equal(oversized.calls.length,0);
});

test('public access is tied to a verified Google trial, expiration blocks before any engine work',async()=>{
 const h=harness({method:'GET',path:'/api/status'});
 const token={uid:'public',email_verified:true,email:'public@example.test',firebase:{sign_in_provider:'google.com',identities:{'google.com':['12345']}}};
 let calls=0,expired=false;
 const options={verifyToken:async()=>token,allowedEmails:()=>'',ownerUid:()=>'owner',origins:allowedOrigins('demo-project'),environment:()=>({}),enrollTrial:async(uid,subject)=>({subject,expired,endsAt:'2026-12-26T00:00:00Z'}),engine:async(r,e,user,c,s,trial)=>{calls++;assert.equal(user,'public');assert.match(trial.subject,/^[a-f0-9]{64}$/);return Response.json({ok:true});}};
 await createGateway(options)(h.req,h.res);assert.equal(h.res.statusCode,200);
 expired=true;
 await createGateway(options)(h.req,h.res);assert.equal(h.res.statusCode,402);assert.equal(h.res.body.error,'trial_expired');assert.equal(calls,1);
});
