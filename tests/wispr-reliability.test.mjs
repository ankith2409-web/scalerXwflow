import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {createWisprHandler,discoverWispr,wisprDisconnectCookies} from '../server/wispr.mjs';
import {parseWisprTranscript} from '../src/workspace/wispr-content.ts';

async function fixture({token={access_token:'synthetic-private-access',expires_in:3600,token_type:'Bearer'},upstream401=false}={}){
  const origin='https://workecho.test',jar=new Map(),calls=[];
  const handler=createWisprHandler({secret:randomBytes(32).toString('base64url'),origin,fetcher:async(url,init={})=>{
    calls.push({url,init});
    if(url.includes('oauth-protected-resource'))return Response.json({resource:'https://api.wisprflow.ai/connect/mcp',authorization_servers:['https://mcp-auth.wisprflow.com']});
    if(url.includes('oauth-authorization-server'))return Response.json({issuer:'https://mcp-auth.wisprflow.com',authorization_endpoint:'https://mcp-auth.wisprflow.com/authorize',token_endpoint:'https://mcp-auth.wisprflow.com/token',registration_endpoint:'https://mcp-auth.wisprflow.com/register'});
    if(url.endsWith('/register'))return Response.json({client_id:'synthetic-client'});
    if(url.endsWith('/token'))return Response.json(token);
    if(url.endsWith('/connect/mcp')){
      if(upstream401)return new Response('private upstream error',{status:401});
      const rpc=JSON.parse(init.body);if(rpc.method==='notifications/initialized')return new Response(null,{status:202});
      const result=rpc.method==='initialize'?{protocolVersion:'2025-06-18'}:{structuredContent:{meeting:{transcript:{text:'Worker: I cut stone in Jodhpur.'},summary:'Derived summary'}}};
      return Response.json({jsonrpc:'2.0',id:rpc.id,result});
    }
    throw new Error('Unexpected provider request');
  }});
  const call=async(path,method='GET',data)=>{
    const response=await handler(new Request(origin+path,{method,headers:{origin,'content-type':'application/json',cookie:[...jar].map(([k,v])=>k+'='+v).join('; ')},body:data===undefined?undefined:JSON.stringify(data)}));
    for(const raw of response.headers.getSetCookie()){const [pair]=raw.split(';'),i=pair.indexOf('=');if(pair.slice(i+1))jar.set(pair.slice(0,i),pair.slice(i+1));else jar.delete(pair.slice(0,i));}
    return response;
  };
  const start=await call('/api/wispr/connect','POST');assert.equal(start.status,200);const auth=new URL((await start.json()).url);
  return {call,calls,jar,authorize:()=>call('/api/wispr/callback?code=synthetic-authorization&state='+auth.searchParams.get('state'))};
}

test('Wispr sign-out cookie helper expires every credential chunk and pending OAuth state',()=>{
  const cookies=wisprDisconnectCookies();assert.equal(cookies.length,4);
  for(const name of ['we_wispr_0','we_wispr_1','we_wispr_2','we_wispr_pending'])assert.ok(cookies.some(value=>value.startsWith(name+'=;')&&value.includes('Path=/; Secure; HttpOnly; SameSite=')&&value.endsWith('Max-Age=0')));
});

test('Wispr rejects mismatched issuer metadata before registration',async()=>{
  let calls=0;await assert.rejects(discoverWispr(async()=>{calls++;return Response.json(calls===1?{authorization_servers:['https://mcp-auth.wisprflow.com']}:{issuer:'https://api.wisprflow.ai',authorization_endpoint:'https://mcp-auth.wisprflow.com/authorize',token_endpoint:'https://mcp-auth.wisprflow.com/token',registration_endpoint:'https://mcp-auth.wisprflow.com/register'});}),{status:503});
  assert.equal(calls,2);
});

test('Wispr rejects empty, expired and unsupported OAuth credentials without claiming connection',async()=>{
  for(const token of [{access_token:'',expires_in:3600},{access_token:'synthetic',expires_in:-1},{access_token:'synthetic',expires_in:0},{access_token:'synthetic',expires_in:'invalid'},{access_token:'synthetic',expires_in:3600,token_type:'MAC'}]){
    const f=await fixture({token});const response=await f.authorize();assert.equal(response.status,503);
    assert.equal((await(await f.call('/api/wispr/status')).json()).connected,false);assert.equal(f.jar.has('we_wispr_pending'),false);
  }
});

test('Wispr401 clears old cookies so reconnect is recoverable',async()=>{
  const f=await fixture({upstream401:true});assert.equal((await f.authorize()).status,200);
  const response=await f.call('/api/wispr/meetings','POST',{query:'synthetic'});assert.equal(response.status,401);assert.equal(response.headers.getSetCookie().length,4);
  assert.ok(!(await response.text()).includes('private upstream error'));
  assert.equal((await(await f.call('/api/wispr/status')).json()).connected,false);
});

test('Wispr imports the selected original transcript with bounded provider arguments',async()=>{
  const f=await fixture();assert.equal((await f.authorize()).status,200);
  const response=await f.call('/api/wispr/transcript','POST',{meeting_id:'synthetic-interview'});assert.equal(response.status,200);
  const result=await response.json();assert.equal(parseWisprTranscript(result),'Worker: I cut stone in Jodhpur.');
  const rpc=f.calls.filter(c=>c.url.endsWith('/connect/mcp')&&c.init.method==='POST').map(c=>JSON.parse(c.init.body)).find(c=>c.method==='tools/call');
  assert.equal(rpc.params.name,'get_meeting');assert.equal(rpc.params.arguments.meeting_id,'synthetic-interview');assert.equal(rpc.params.arguments.view_transcript.char_limit,12000);
  const before=f.calls.length;
  for(const data of [null,[],{}, {meeting_id:'   '}])assert.equal((await f.call('/api/wispr/transcript','POST',data)).status,400);
  assert.equal(f.calls.length,before,'Invalid local requests never reach the provider');
});
