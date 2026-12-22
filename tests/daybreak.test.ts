import {strict as assert} from 'node:assert';
import {existsSync, mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test, type TestContext} from 'node:test';
import {
  createAgentSession,
  DefaultResourceLoader,
  ModelRuntime,
  SessionManager,
  type SessionStartEvent,
  SettingsManager,
} from '@earendil-works/pi-coding-agent';
import daybreak from '../src/index.ts';

interface RequestBody {
  prompt_cache_key: string;
  access_programs?: unknown;
}

interface StartOptions {
  sessionManager?: SessionManager;
  flag?: string;
  reason?: SessionStartEvent['reason'];
}

function completedResponse() {
  return new Response(
    'data: {"type":"response.completed","response":{"id":"resp_test","status":"completed","output":[]}}\n\n',
    {headers: {'content-type': 'text/event-stream'}},
  );
}

async function setup(t: TestContext, respond = completedResponse) {
  const cwd = mkdtempSync(join(tmpdir(), 'pi-daybreak-'));
  const agentDir = join(cwd, 'agent');
  const requests: RequestBody[] = [];
  t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    requests.push(JSON.parse(await request.text()));
    assert.equal(request.url, 'https://api.openai.com/v1/responses');
    return respond();
  });
  const modelRuntime = await ModelRuntime.create({
    authPath: join(agentDir, 'auth.json'),
    modelsPath: null,
  });
  t.after(async () => {
    await modelRuntime.dispose();
    rmSync(cwd, {recursive: true, force: true});
  });
  await modelRuntime.setRuntimeApiKey('openai', 'sk-local-test');
  const model = modelRuntime.getModel('openai', 'gpt-5.6-sol');
  assert.ok(model);

  const errors: string[] = [];
  async function start({
    sessionManager = SessionManager.create(cwd, join(cwd, 'sessions')),
    flag,
    reason = 'startup',
  }: StartOptions = {}) {
    const settingsManager = SettingsManager.inMemory({retry: {enabled: false}});
    const resourceLoader = new DefaultResourceLoader({
      cwd, agentDir, settingsManager,
      noExtensions: true, noSkills: true, noContextFiles: true,
      noPromptTemplates: true, noThemes: true,
      extensionFactories: [daybreak],
    });
    await resourceLoader.reload();
    const {session} = await createAgentSession({
      cwd, agentDir, settingsManager, resourceLoader, sessionManager,
      modelRuntime, model, noTools: 'all',
      sessionStartEvent: {type: 'session_start', reason},
    });
    t.after(() => session.dispose());
    if (flag) session.extensionRunner.setFlagValue('daybreak-cyber', flag);
    await session.bindExtensions({onError: ({error}) => errors.push(error)});
    return session;
  }
  return {agentDir, errors, model, requests, start};
}

test('concurrent sessions share a provider but send independent selections', async (t) => {
  const {agentDir, requests, start} = await setup(t);
  const a = await start();
  await a.prompt('/daybreak daybreak_blue');
  const b = await start();
  await b.prompt('Fresh session');
  assert.equal(requests.length, 1);
  assert.ok(!('access_programs' in requests[0]));

  await b.prompt('/daybreak standard');
  await Promise.all([a.prompt('A'), b.prompt('B')]);
  assert.equal(requests.length, 3);
  const sent = new Map(requests.slice(1).map((body) => [body.prompt_cache_key, body.access_programs]));
  assert.deepEqual(sent.get(a.sessionId), {cyber: 'daybreak_blue'});
  assert.deepEqual(sent.get(b.sessionId), {cyber: 'standard'});
  assert.ok(!existsSync(join(agentDir, 'daybreak.json')));
});

test('reload and reopening the saved session restore its own most recent choice', async (t) => {
  const {requests, start} = await setup(t);
  const session = await start();
  await session.prompt('/daybreak daybreak_red');
  await session.prompt('Before reload');
  await session.reload();
  await session.prompt('After reload');
  await session.prompt('/daybreak daybreak_blue');
  const path = session.sessionFile;
  assert.ok(path);
  session.dispose();

  const resumed = await start({sessionManager: SessionManager.open(path), reason: 'resume'});
  await resumed.prompt('Resumed');
  await resumed.prompt('/daybreak default');
  await resumed.prompt('No override');
  assert.deepEqual(requests.map((body) => body.access_programs), [
    {cyber: 'daybreak_red'}, {cyber: 'daybreak_red'}, {cyber: 'daybreak_blue'}, undefined,
  ]);
});

test('on and off override only cyber, while default keeps the original request', async (t) => {
  const {errors, model, requests, start} = await setup(t);
  const session = await start();
  const programs = Object.freeze({other: 'keep', cyber: 'existing'});
  await session.setModel({...model, samplingParams: {access_programs: programs}});
  await session.prompt('/daybreak on');
  const leaf = session.sessionManager.getLeafId();
  await session.prompt('/daybreak on');
  await session.prompt('/daybreak status');
  assert.equal(session.sessionManager.getLeafId(), leaf);
  assert.deepEqual(errors, []);
  await session.prompt('/daybreak invalid');
  assert.equal(errors.length, 1);
  await session.prompt('Still on');
  await session.prompt('/daybreak off');
  await session.prompt('Explicit opt-out');
  await session.prompt('/daybreak default');
  await session.prompt('No override');
  assert.deepEqual(requests.map((body) => body.access_programs), [
    {other: 'keep', cyber: 'daybreak_blue'}, {other: 'keep', cyber: 'standard'}, programs,
  ]);
});

test('the startup flag never changes the saved choice or a new session', async (t) => {
  const {requests, start} = await setup(t);
  const original = await start();
  await original.prompt('/daybreak standard');
  await original.prompt('Save');
  const path = original.sessionFile;
  assert.ok(path);
  original.dispose();

  const flag = 'daybreak_blue';
  const session = await start({sessionManager: SessionManager.open(path), flag});
  await session.prompt('Temporary override');
  await session.reload();
  await session.prompt('Restored');
  const fresh = await start({flag, reason: 'new'});
  await fresh.prompt('Fresh');
  assert.deepEqual(requests.map((body) => body.access_programs), [
    {cyber: 'standard'}, {cyber: flag}, {cyber: 'standard'}, undefined,
  ]);
});

test('tree navigation restores the selection at the branch point', async (t) => {
  const {requests, start} = await setup(t);
  const session = await start();
  await session.prompt('/daybreak daybreak_blue');
  await session.prompt('Branch here');
  const leaf = session.sessionManager.getLeafId();
  assert.ok(leaf);
  await session.prompt('/daybreak standard');
  await session.prompt('Different branch');
  await session.navigateTree(leaf, {summarize: false});
  await session.prompt('Back on the original branch');
  assert.deepEqual(requests.map((body) => body.access_programs), [
    {cyber: 'daybreak_blue'}, {cyber: 'standard'}, {cyber: 'daybreak_blue'},
  ]);
});

test('other providers, APIs and nonstandard endpoints are untouched', async (t) => {
  const {model, start} = await setup(t);
  const session = await start();
  await session.prompt('/daybreak daybreak_blue');
  await session.modelRuntime.setRuntimeApiKey('anthropic', 'local-test');
  const payload = {model: model.id};
  for (const override of [
    {provider: 'anthropic'}, {api: 'openai-completions'}, {baseUrl: 'https://example.org/v1'},
  ]) {
    await session.setModel({...model, ...override});
    assert.equal(await session.extensionRunner.emitBeforeProviderRequest(payload), payload);
  }
  await session.setModel(model);
  assert.deepEqual(await session.extensionRunner.emitBeforeProviderRequest(payload), {
    model: model.id, access_programs: {cyber: 'daybreak_blue'},
  });
});

test('invalid explicit requests abort before HTTP and can be corrected', async (t) => {
  const {errors, model, requests, start} = await setup(t);
  const session = await start({flag: 'invalid'});
  await session.prompt('Bad flag');
  await session.prompt('/daybreak standard');
  await session.setModel({...model, samplingParams: {access_programs: null}});
  await session.prompt('Bad access programs');
  await session.setModel({...model, samplingParams: {model: 'different'}});
  await session.prompt('Wrong model');
  assert.equal(requests.length, 0);
  assert.equal(errors.length, 3);
  await session.setModel(model);
  await session.prompt('Valid request');
  assert.deepEqual(requests.map((body) => body.access_programs), [{cyber: 'standard'}]);
});

test('a fork inherits only the selection on its copied path and can change it independently', async (t) => {
  const {requests, start} = await setup(t);
  const parent = await start();
  await parent.prompt('/daybreak on');
  await parent.prompt('Fork here');
  const path = parent.sessionFile;
  const leaf = parent.sessionManager.getLeafId();
  assert.ok(path && leaf);
  await parent.prompt('/daybreak off');

  const sessionManager = SessionManager.open(path, parent.sessionManager.getSessionDir());
  sessionManager.createBranchedSession(leaf);
  const fork = await start({sessionManager, reason: 'fork'});
  await fork.prompt('Inherited');
  await fork.prompt('/daybreak default');
  await fork.prompt('Reset');
  await parent.prompt('Unchanged');
  assert.deepEqual(requests.map((body) => body.access_programs), [
    {cyber: 'daybreak_blue'}, {cyber: 'daybreak_blue'}, undefined, {cyber: 'standard'},
  ]);
});

test('the menu, cancellation, status and footer agree on the session selection', async (t) => {
  const {errors, requests, start} = await setup(t);
  const session = await start();
  const messages: string[] = [];
  let status: string | undefined;
  let cancel = false;
  session.extensionRunner.setUIContext({
    ...session.extensionRunner.getUIContext(),
    select: async (_title, options) => cancel ? undefined : options.find((label) => label.includes('Blue')),
    notify: (message) => { messages.push(message); },
    setStatus: (_key, text) => { status = text; },
  }, 'rpc');
  await session.prompt('/daybreak');
  assert.match(status ?? '', /blue/i);
  cancel = true;
  await session.prompt('/daybreak');
  await session.prompt('/daybreak status');
  assert.match(messages.at(-1) ?? '', /daybreak_blue/);
  await session.prompt('After cancellation');
  assert.deepEqual(requests.map((body) => body.access_programs), [{cyber: 'daybreak_blue'}]);
  await session.prompt('/daybreak default');
  assert.equal(status, undefined);
  assert.deepEqual(errors, []);
});

test('OpenAI denial is returned without a second request or a mode change', async (t) => {
  const {requests, start} = await setup(t, () => Response.json({
    error: {message: 'access_program_not_enabled', type: 'permission_error'},
  }, {status: 403}));
  const session = await start();
  await session.prompt('/daybreak on');
  await session.prompt('Denied');
  const reply = session.messages.at(-1);
  assert.ok(reply?.role === 'assistant' && reply.stopReason === 'error');
  assert.match(reply.errorMessage ?? '', /access_program_not_enabled/);
  assert.equal(requests.length, 1);
  await session.prompt('User tries again');
  assert.deepEqual(requests.map((body) => body.access_programs), [
    {cyber: 'daybreak_blue'}, {cyber: 'daybreak_blue'},
  ]);
});
