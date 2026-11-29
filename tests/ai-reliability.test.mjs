import test from 'node:test';
import assert from 'node:assert/strict';
import {basicExtraction,extractAccount,translateReview} from '../server/intelligence.mjs';
const empty=()=>({place:null,task:null,period:null,landmark:null,alias:null});
const reply=value=>Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(value)}]}}]});
const model=value=>({key:'synthetic-only',provider:'gemini',fetcher:async()=>reply(value)});

test('Incomplete or wrongly typed model schemas fall back instead of claiming success',async()=>{
  for(const value of [null,[],{fields:{},language:'en'},{fields:{...empty(),place:42},language:'en'},{fields:{...empty(),place:['Jodhpur']},language:'en'},{fields:empty()},{fields:empty(),language:7},{fields:empty(),language:'en',extra:'untrusted'}]){
    const result=await extractAccount('Place: Jodhpur',model(value));
    assert.equal(result.method,'rules');assert.equal(result.reason,'model-unavailable');assert.equal(result.fields.place,'Jodhpur');
  }
});

test('A valid complete all-null model answer remains a successful unknown account',async()=>{
  const result=await extractAccount('I cannot remember where or when I worked.',model({fields:empty(),language:'en'}));
  assert.equal(result.method,'model');assert.equal(result.reason,null);assert.deepEqual(result.fields,empty());
});

test('Rules defer negated, other-speaker and corrected accounts to explicit manual review',async()=>{
  for(const text of [
    'I did not work in Jodhpur. My brother cut stone slabs at Raju shed near the railway crossing.',
    'My brother cut stone in Jodhpur. I worked in Jaipur.',
    'I first said Jaipur, but that was a mistake. I worked in Jodhpur.',
    'मैंने जोधपुर में काम नहीं किया। मेरे भाई ने पत्थर काटे।',
    'ನಾನು ಮೈಸೂರಿನಲ್ಲಿ ಕೆಲಸ ಮಾಡಿಲ್ಲ. ನನ್ನ ಅಣ್ಣ ಕಲ್ಲು ಕತ್ತರಿಸುತ್ತಿದ್ದ.',
  ]){
    assert.deepEqual(basicExtraction(text),empty());const result=await extractAccount(text,{key:''});
    assert.equal(result.reason,'manual-review-required');assert.equal(result.fallbackReason,'key-not-set');assert.deepEqual(result.fields,empty());
  }
});

test('Wrong model excerpts from a negated or other-speaker clause are discarded',async()=>{
  const text='I did not work in Jodhpur. My brother cut stone slabs at Raju shed near the railway crossing.';
  const result=await extractAccount(text,model({fields:{place:'Jodhpur',task:'cut stone slabs',period:null,landmark:'railway crossing',alias:'Raju shed'},language:'en'}));
  assert.deepEqual(result.fields,empty());assert.equal(result.reason,'manual-review-required');
});

test('A worker own positive clause survives another speaker and a retracted place',async()=>{
  for(const text of ['I cut stone in Jodhpur. My brother works in Jaipur.','I first said Jaipur, but that was a mistake. I cut stone in Jodhpur.','My brother and I cut stone in Jodhpur.','I cut stone with my brother in Jodhpur.']){
    const result=await extractAccount(text,model({fields:{...empty(),place:'Jodhpur',task:'cut stone'},language:'en'}));
    assert.equal(result.method,'model');assert.equal(result.fields.place,'Jodhpur');assert.equal(result.fields.task,'cut stone');
  }
});

test('Another speaker context continues across fragments until an explicit worker account',async()=>{
  const text='My brother worked in Jodhpur. Cut stone slabs at Raju shed near the railway crossing. I worked in Jaipur.';
  const result=await extractAccount(text,model({fields:{place:'Jaipur',task:'Cut stone slabs',period:null,landmark:'railway crossing',alias:'Raju shed'},language:'en'}));
  assert.equal(result.fields.place,'Jaipur');assert.equal(result.fields.task,null);assert.equal(result.fields.landmark,null);assert.equal(result.fields.alias,null);assert.equal(result.reason,'manual-review-required');
});

test('A normal labelled interviewer plus one worker keeps the worker own useful answers',async()=>{
  const text='Interviewer: Where did you work?\nWorker: I cut stone at Raju shed near the railway crossing in Jodhpur.\nInterviewer: When?\nWorker: two monsoons before lockdown.';
  const fields={place:'Jodhpur',task:'cut stone',period:'two monsoons before lockdown',landmark:'railway crossing',alias:'Raju shed'};
  const result=await extractAccount(text,model({fields,language:'en'}));
  assert.deepEqual(result.fields,fields);assert.equal(result.method,'model');assert.equal(result.reason,null);
});

test('Punctuation inside a valid exact excerpt does not itself discard it',async()=>{
  const result=await extractAccount('I worked at Dr. Raju shed in Jodhpur.',model({fields:{...empty(),alias:'Dr. Raju shed',place:'Jodhpur'},language:'en'}));
  assert.equal(result.fields.alias,'Dr. Raju shed');
});

test('Explicit unknown labelled values stay blank in rules',()=>{
  assert.equal(basicExtraction('Place: unknown\nWork: cut stone').place,null);
});

test('Display translation rejects changed, reordered or dropped remembered years',async()=>{
  const original={...empty(),place:'Jodhpur',task:'cut stone',period:'2018-2020'};
  for(const period of ['2032-2033','2020-2018',null]){
    const result=await translateReview(original,'hi',model({...original,period}));
    assert.equal(result.available,false);assert.deepEqual(result.fields,original);assert.equal(original.period,'2018-2020');
  }
});

test('Display translation permits the same years in Devanagari and Kannada digits',async()=>{
  const original={...empty(),period:'2018-2020'};
  for(const [language,period]of[['hi','२०१८–२०२०'],['kn','೨೦೧೮–೨೦೨೦']]){
    const result=await translateReview(original,language,model({...original,period}));assert.equal(result.available,true);assert.equal(result.fields.period,period);
  }
});

test('Period translation compares supported number words without claiming semantic certification',async()=>{
  const original={...empty(),period:'two monsoons before lockdown'};
  assert.equal((await translateReview(original,'hi',model({...original,period:'लॉकडाउन से पहले तीन बरसात'}))).available,false);
  assert.equal((await translateReview(original,'hi',model({...original,period:'लॉकडाउन से पहले दो बरसात'}))).available,true);
});

// Regression coverage added after the frozen first-pass challenge; not held-out evidence.
test('Explicit disownership and third-person subjects block any job verb, with own work still usable',async()=>{
  for(const text of [
    "This is someone else's account, not mine. She shaped tiles at Nila works in Makrana beside the market during 2014. I never worked there.",
    'He stacked tiles at Nila works in Makrana beside the market during 2014.',
    'They packed tiles at Nila works in Makrana beside the market during 2014.',
    'Not my work history. Packed tiles at Nila works in Makrana beside the market during 2014.',
  ]){
    const result=await extractAccount(text,model({fields:{place:'Makrana',task:text.includes('shaped')?'shaped tiles':text.includes('stacked')?'stacked tiles':text.includes('Packed')?'Packed tiles':'packed tiles',period:'2014',landmark:'beside the market',alias:'Nila works'},language:'en'}));
    assert.deepEqual(result.fields,empty());assert.equal(result.reason,'manual-review-required');assert.deepEqual(basicExtraction(text),empty());
  }
  const text='She shaped tiles in Makrana. I worked in Sira.';
  const result=await extractAccount(text,model({fields:{...empty(),place:'Sira',task:'shaped tiles'},language:'en'}));
  assert.equal(result.fields.place,'Sira');assert.equal(result.fields.task,null);
});

test('Joint-work exceptions cannot admit a third-person clause and extended family stays separate',async()=>{
  const text='She shaped tiles in Kota while I worked with my brother in Sira.';
  const result=await extractAccount(text,model({fields:{...empty(),place:'Kota',task:'shaped tiles'},language:'en'}));
  assert.deepEqual(result.fields,empty());assert.equal(result.reason,'manual-review-required');
  const source='My cousin assembled blocks in Bundi. I cut stone in Sira.';
  const reviewed=await extractAccount(source,model({fields:{...empty(),place:'Sira',task:'assembled blocks'},language:'en'}));
  assert.equal(reviewed.fields.place,'Sira');assert.equal(reviewed.fields.task,null);
  for(const own of ['I worked with my aunt in Sira.','My aunt and I worked in Sira.']){
    const kept=await extractAccount(own,model({fields:{...empty(),place:'Sira'},language:'en'}));assert.equal(kept.fields.place,'Sira');
  }
});
