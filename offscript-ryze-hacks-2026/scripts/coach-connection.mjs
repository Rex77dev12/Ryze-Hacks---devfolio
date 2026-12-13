// Connection test for the AI coach: the official SDK, our adapter and our
// checks, against a stand-in server on this machine that replays fixed replies.
// It proves the plumbing and every fallback. It says nothing about how good a
// real model's hints are: use `npm run eval:tutor -- --live` with a key for that.
// Run: npm install --no-save @anthropic-ai/sdk && npm run coach:connection
import http from 'node:http';
import { createStore } from '../src/server/store.js';
import { advance, createSession, current, submit } from '../src/core/session.js';
import { createRemoteProvider } from '../src/tutor/remote.js';
import { SOURCES, requestHint } from '../src/tutor/tutor.js';

const thinking = { type: 'thinking', thinking: '', signature: 'stand-in' };
const say = (o) => ({ type: 'text', text: JSON.stringify(o) });
const CASES = {
  'a good hint': { want: SOURCES.AI, content: (r) => [thinking, say({ hint: 'Think about what has to work before a name can become an address.', question: 'Which check would show that?', nextProbeId: r.allowedProbeIds[0] || '' })] },
  'a hint that gives the answer': { want: SOURCES.BUILT_IN, content: () => [thinking, say({ hint: 'The problem is the record. You should change the record.', question: 'Ready?', nextProbeId: '' })] },
  'a refusal': { want: SOURCES.BUILT_IN, stop: 'refusal', content: () => [] },
  'a reply cut short': { want: SOURCES.BUILT_IN, stop: 'max_tokens', content: () => [thinking] },
  'an overloaded service': { want: SOURCES.BUILT_IN, status: 529 },
  'a service that hangs': { want: SOURCES.BUILT_IN, hang: true },
};

let active;
let last;
const standIn = http.createServer((req, res) => {
  let raw = '';
  req.on('data', (c) => { raw += c; });
  req.on('end', () => {
    last = JSON.parse(raw);
    if (active.hang) return;
    const body = active.status
      ? { type: 'error', error: { type: 'overloaded_error', message: 'stand-in' } }
      : { id: 'msg_standin', type: 'message', role: 'assistant', model: last.model, content: active.content(JSON.parse(last.messages[0].content)), stop_reason: active.stop || 'end_turn', stop_sequence: null, usage: { input_tokens: 0, output_tokens: 0 } };
    res.writeHead(active.status || 200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  });
});
await new Promise((r) => { standIn.listen(0, '127.0.0.1', r); });

// Only ever talks to the stand-in: the address and the key are both local.
process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${standIn.address().port}`;
const provider = await createRemoteProvider({ ANTHROPIC_API_KEY: 'stand-in-only', OFFSCRIPT_TUTOR_MODEL: 'stand-in', OFFSCRIPT_TUTOR_TIMEOUT_MS: '500' });
let failed = 0;
if (!provider) {
  console.error('The SDK is not installed: npm install --no-save @anthropic-ai/sdk');
  failed = 1;
} else {
  for (const [name, c] of Object.entries(CASES)) {
    active = c;
    const store = createStore();
    const s = createSession({ family: 'dns', secret: name });
    store.put(s);
    submit(s, { scenarioId: current(s).scenario.public.id, revision: s.revision, answer: { diagnosisId: null, evidence: [], changeIds: [], predictionId: null } });
    advance(s, { revision: s.revision, to: 'practice' }, name);
    const { hint } = await requestHint(store, s.id, { scenarioId: current(s).scenario.public.id, revision: s.revision }, { provider, env: {} });
    const ok = hint.source === c.want;
    if (!ok) failed += 1;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: the learner sees "${hint.source}"`);
  }
  const { system, messages, ...settings } = last;
  console.log(`sent: ${JSON.stringify({ ...settings, output_config: { ...settings.output_config, format: 'json_schema' } })}`);
}
standIn.closeAllConnections();
standIn.close();
process.exitCode = failed ? 1 : 0;
