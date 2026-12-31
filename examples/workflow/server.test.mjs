import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarize, RecordStore, makeServer } from './server.mjs';

test('aggregates scores in stable category order', () => {
  assert.deepEqual(summarize([{category:'B',value:70},{category:'A',value:90},{category:'A',value:80}]),
    [{category:'A',count:2,average:85},{category:'B',count:1,average:70}]);
});
test('rejects invalid data and unexpected fields', () => {
  for (const scores of [[], null, [{category:'',value:5}], [{category:'A',value:101}],
    [{category:'A',value:-1}], [{category:'A',value:'70'}]])
    assert.throws(() => summarize(scores), {status:422});
  assert.throws(() => summarize([{category:'A',value:80,extra:1}]), {status:400});
});
test('records are isolated from external mutation', () => {
  const store = new RecordStore();
  const created = store.create(' Example '); created.title = 'Modified';
  assert.equal(store.get(created.id).title, 'Example');
  assert.throws(() => store.create(' '), {status:422});
});
test('workflow enforces transitions and version checks', () => {
  const store = new RecordStore(); const r = store.create('Synthetic');
  assert.throws(() => store.transition(r.id,'approved',1), {status:422});
  assert.equal(store.transition(r.id,'review',1).version,2);
  assert.throws(() => store.transition(r.id,'approved',1), {status:409});
  assert.equal(store.transition(r.id,'approved',2).state,'approved');
  assert.equal(store.transition(r.id,'archived',3).state,'archived');
  assert.throws(() => store.transition(r.id,'review',4), {status:422});
});
test('HTTP integration and concurrent version conflict', async t => {
  const server = makeServer();
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const root = 'http://127.0.0.1:' + server.address().port;
  const request = async (path, body, status) => {
    const response = await fetch(root+path, body===undefined ? {} :
      {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    assert.equal(response.status,status);
    return [response,await response.json()];
  };
  await request('/health',undefined,200);
  await request('/reports',{scores:[{category:'A',value:80}]},200);
  await request('/reports',{scores:[{category:'A',value:101}]},422);
  await request('/records',{title:''},422);
  await request('/records',{title:'X',extra:true},400);
  const [response,r] = await request('/records',{title:'Synthetic'},201);
  assert.equal(response.headers.get('location'),'/records/'+r.id);
  await request('/records/'+r.id,undefined,200);
  const path = '/records/'+r.id+'/transition';
  const results = await Promise.all([1,2].map(() => fetch(root+path,{method:'POST',
    headers:{'Content-Type':'application/json'},body:JSON.stringify({state:'review',version:1})})));
  assert.deepEqual(results.map(x=>x.status).sort(),[200,409]);
  await request('/records/DEMO-9999',undefined,404);
});
