import test from 'node:test';
import assert from 'node:assert/strict';
import {parseWisprMeetings,parseWisprTranscript} from '../src/workspace/wispr-content.ts';

test('Wispr meeting parsing tolerates malformed items and deduplicates known structured envelopes',()=>{
  const payload={content:[{type:'text',text:'Provider progress'},{type:'text',text:JSON.stringify({meetings:[null,42,{id:''},{id:'one',title:'Fictional interview'},{id:'one',title:'duplicate'},{meeting_id:'two',name:'Second interview'}]})}]};
  assert.deepEqual(parseWisprMeetings(payload),[{id:'one',title:'Fictional interview'},{id:'two',title:'Second interview'}]);
  assert.deepEqual(parseWisprMeetings({structuredContent:{data:{results:[{meeting_id:'three'}]}}}),[{id:'three',title:'Recorded meeting'}]);
});

test('Wispr imports only the explicit original transcript and preserves speaker labels and source script',()=>{
  const text='Interviewer: Where?\nWorker: ನಾನು ಮೈಸೂರಿನಲ್ಲಿ ಕೆಲಸ ಮಾಡಿದೆ.';
  assert.equal(parseWisprTranscript({structuredContent:{meeting:{transcript:{text},summary:'Different summary'}}}),text);
  assert.equal(parseWisprTranscript({content:[{type:'text',text:JSON.stringify({transcript_text:text})}]}),text);
  assert.equal(parseWisprTranscript({summary:'A generated account',content:'Derived meeting notes'}),'');
});

test('Wispr rejects explicit truncated, offset and continuation metadata before import',()=>{
  const text='Fictional worker excerpt';
  for(const payload of [{transcript:{text,truncated:true}},{transcript:{text,is_truncated:true}},{transcript:{text,total_chars:1000}},{transcript:{text,start_char:20}},{transcript:text,has_more:true},{transcript:text,next_cursor:'next-page'},{transcript:'x'.repeat(12001)},{transcript:text,view_transcript:{truncated:true}}])assert.throws(()=>parseWisprTranscript(payload),/Transcript too long/);
  assert.equal(parseWisprTranscript({transcript:{text,total_chars:text.length,start_char:0,truncated:false}}),text);
});

test('Wispr parser bounds recursive envelopes and skips errors without importing notes',()=>{
  const cycle={};cycle.structuredContent=cycle;assert.deepEqual(parseWisprMeetings(cycle),[]);
  assert.equal(parseWisprTranscript({isError:true,transcript:'not an account'}),'');
  assert.equal(parseWisprTranscript({content:[{type:'text',text:'A plain meeting summary'}]}),'');
});
