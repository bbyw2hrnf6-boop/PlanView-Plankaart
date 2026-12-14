'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'../..');
const output=path.join(root,'.firebase-build/public');
const local='https://planview-test.invalid';
const site='https://planview-ecf9b.web.app';
const api='https://europe-west1-planview-ecf9b.cloudfunctions.net';
const types={'.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.gz':'application/gzip'};
const bundleFixture=async()=>{
  const sdk=path.join(__dirname,'sdk-fixture.mjs');
  const esbuild=require(path.join(root,'firebase/node_modules/esbuild'));
  const result=await esbuild.build({entryPoints:[path.join(root,'firebase/browser/auth.mjs')],write:false,
    bundle:true,minify:true,format:'iife',target:'es2022',alias:{'firebase/app':sdk,'firebase/auth':sdk}});
  return result.outputFiles[0].contents;
};

async function run(browser,role,width,fixture) {
  const hosted=role==='hosted';
  const context=await browser.newContext({viewport:{width,height:844},hasTouch:width<600,serviceWorkers:'block'});
  try {
    const page=await context.newPage();
    page.setDefaultTimeout(15000);
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    let resume;
    const pending=new Promise(resolve=>{resume=resolve;});
    if(!hosted){
      await page.addInitScript(scenario=>{window.__planviewScenario=scenario;},role);
      await context.route('**/*',async route=>{
        const req=route.request(),url=new URL(req.url());
        if(url.origin===api){
          const headers={'Access-Control-Allow-Origin':local,'Access-Control-Allow-Headers':'Authorization,Content-Type','Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
          if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
          if(!url.pathname.endsWith('/api/status'))return route.fulfill({status:200,headers,json:{}});
          if(req.headers().authorization!=='Bearer test-session')return route.fulfill({status:401,headers,json:{error:'sign_in_required'}});
          if(role==='expired')return route.fulfill({status:402,headers,json:{error:'trial_expired'}});
          const json={credentialScope:'shared',canManageKeys:role==='admin',
            accountType:role==='tester'?'test-user':role==='trial'?'google-trial':'owner',
            trialEndsAt:new Date(Date.now()+86400000).toISOString(),testerName:'testuser03'};
          return route.fulfill({status:200,headers,json});
        }
        if(url.origin!==local)return route.abort();
        if(url.pathname==='/__/firebase/init.json'){
          if(role==='signed-out')await pending;
          return route.fulfill({json:{projectId:'planview-ecf9b'}});
        }
        if(url.pathname==='/firebase-auth.js')return route.fulfill({contentType:'text/javascript',body:Buffer.from(fixture)});
        const file=path.resolve(output,'.'+(url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname)));
        if(!file.startsWith(output+path.sep))return route.abort();
        try{return await route.fulfill({body:await fs.readFile(file),contentType:types[path.extname(file)]||'application/octet-stream'});}
        catch{return route.fulfill({status:404});}
      });
    }
    await page.goto(hosted?site:local,{waitUntil:'domcontentloaded'});
    const login=page.locator('#pv-google-login');
    if(role==='signed-out'||hosted){
      await login.waitFor({state:'visible'});
      if(!hosted){
        assert.equal(await page.locator('#pv-test-login [type=submit]').isDisabled(),true);
        assert.equal(await login.isDisabled(),true);
        resume();
      }
      await page.waitForSelector('#pv-google-login:enabled');
      if(!await page.locator('#pv-test-username').isVisible())await page.locator('.pv-login-test-toggle').click();
      await page.locator('#pv-test-username').selectOption({value:'testuser03'});
      await page.locator('#pv-test-password').focus();
      assert.equal(await page.locator('#pv-test-username').inputValue(),'testuser03');
      assert.equal(await page.locator('dialog[open]#pv-firebase-gate').count(),1);
    }else{
      await page.waitForSelector('body[data-account-scope="'+role+'"]');
      const gate=page.locator('#pv-firebase-gate');
      if(role==='expired'){
        await gate.waitFor({state:'visible'});
        assert.ok((await page.locator('#pv-firebase-error').textContent()).trim());
      }else{
        await gate.waitFor({state:'hidden'});
        await page.locator('#map.leaflet-container').waitFor({state:'visible'});
        const rect=await page.locator('#map').boundingBox();
        assert.ok(rect.height>=240 && rect.width>=280);
        if(width<600){
          await page.locator('#pv-mobile-nav [data-view=explore]').click();
          await page.locator('#mobile-map-options summary').click();
          await page.locator('#phone-close-tools').click();
          assert.equal(await page.locator('#mobile-map-options[open]').count(),0);
        }else{
          await page.locator('#language').selectOption('de');
          await page.waitForSelector('html[lang=de]',{state:'attached'});
        }
      }
    }
    assert.deepEqual(errors,[]);
    console.log('Passed',role,width);
  }finally{await context.close();}
}

async function main(){
  const hosted=process.argv.includes('--hosted');
  const fixture=hosted?null:await bundleFixture();
  if(process.argv.includes('--bundle-only'))return;
  const browser=await chromium.launch();
  try{
    for(const role of hosted?['hosted']:['signed-out','admin','tester','trial','expired']){
      for(const width of [390,1440])await run(browser,role,width,fixture);
    }
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
