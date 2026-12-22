import type {ExtensionAPI, ExtensionContext} from '@earendil-works/pi-coding-agent';

const ENTRY_TYPE = 'pi-daybreak';
const MODES = [
  {value: 'default', label: 'Default (no override)'},
  {value: 'standard', label: 'Standard (Daybreak off)'},
  {value: 'daybreak_blue', label: 'Daybreak Blue'},
  {value: 'daybreak_red', label: 'Daybreak Red'},
] as const;
const MODE_NAMES = MODES.map(({value}) => value);
const COMMANDS = ['on', 'off', 'status', ...MODE_NAMES];
const INVALID_MODE = 'Invalid Daybreak mode. Use /daybreak to choose a new mode.';

type Mode = typeof MODE_NAMES[number];
type Selection = Mode | 'invalid';

function parseMode(value: unknown): Selection {
  return MODE_NAMES.find((mode) => mode === value) ?? 'invalid';
}

function savedMode(ctx: ExtensionContext): Selection {
  const entry = ctx.sessionManager.getBranch().findLast(
    (entry) => entry.type === 'custom' && entry.customType === ENTRY_TYPE,
  );
  if (entry?.type !== 'custom') return 'default';
  return parseMode(entry.data);
}

function directOpenAIModel({model}: ExtensionContext) {
  if (model?.provider === 'openai' && model.api === 'openai-responses' &&
      model.baseUrl === 'https://api.openai.com/v1') {
    return model;
  }
  return undefined;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function withMode(payload: unknown, modelId: string, mode: Exclude<Mode, 'default'>) {
  if (!isObject(payload) || payload.model !== modelId) {
    throw new Error('Daybreak could not verify the OpenAI request model.');
  }
  const programs = payload.access_programs;
  if (programs !== undefined && !isObject(programs)) {
    throw new Error('Daybreak expected access_programs to be an object.');
  }
  return {...payload, access_programs: {...programs, cyber: mode}};
}

async function chooseMode(arg: string, ctx: ExtensionContext, current: Selection) {
  if (arg === 'on') return 'daybreak_blue';
  if (arg === 'off') return 'standard';
  if (arg || !ctx.hasUI) return parseMode(arg);

  const choice = await ctx.ui.select(
    `Daybreak for this session. Current: ${current}`,
    MODES.map(({label}) => label),
  );
  if (choice === undefined) return undefined;
  return MODES.find(({label}) => label === choice)?.value ?? 'invalid';
}

export default function daybreak(pi: ExtensionAPI) {
  let startupOverride: Selection | undefined;
  const currentMode = (ctx: ExtensionContext) => startupOverride ?? savedMode(ctx);

  function updateStatus(ctx: ExtensionContext) {
    if (!ctx.hasUI) return;
    const mode = currentMode(ctx);
    const suffix = directOpenAIModel(ctx) ? '' : ' (inactive)';
    const label = mode === 'default' ? undefined : `Daybreak: ${mode.replace('daybreak_', '')}${suffix}`;
    ctx.ui.setStatus(ENTRY_TYPE, label);
    if (mode === 'invalid') ctx.ui.notify(INVALID_MODE, 'error');
  }

  pi.registerFlag('daybreak-cyber', {
    type: 'string',
    description: `Temporary mode for the initial session: ${MODE_NAMES.join(', ')}`,
  });
  pi.on('session_start', ({reason}, ctx) => {
    const flag = reason === 'startup' ? pi.getFlag('daybreak-cyber') : undefined;
    startupOverride = flag === undefined ? undefined : parseMode(flag);
    updateStatus(ctx);
  });
  pi.on('session_tree', (_event, ctx) => updateStatus(ctx));
  pi.on('model_select', (_event, ctx) => updateStatus(ctx));

  pi.registerCommand('daybreak', {
    description: 'Choose the OpenAI Daybreak mode for this session',
    getArgumentCompletions(prefix) {
      if (COMMANDS.includes(prefix)) return null;
      return COMMANDS.filter((value) => value.startsWith(prefix))
        .map((value) => ({value, label: value}));
    },
    async handler(args, ctx) {
      const arg = args.trim();
      let mode = currentMode(ctx);
      if (arg !== 'status') {
        const next = await chooseMode(arg, ctx, mode);
        if (next === undefined) return;
        if (next === 'invalid') throw new Error(`Usage: /daybreak ${COMMANDS.join(' | ')}`);
        await ctx.waitForIdle();
        if (next !== savedMode(ctx)) pi.appendEntry<Mode>(ENTRY_TYPE, next);
        startupOverride = undefined;
        mode = next;
        updateStatus(ctx);
      }
      if (mode === 'invalid') throw new Error(INVALID_MODE);
      if (!ctx.hasUI) return;
      const scope = startupOverride ? 'Temporary' : 'Session';
      let note = 'OpenAI determines access.';
      if (mode === 'default') note = 'No request override.';
      else if (!directOpenAIModel(ctx)) note = 'Inactive outside direct OpenAI Responses.';
      ctx.ui.notify(`${scope} Daybreak selection: ${mode}. ${note}`, 'info');
    },
  });

  pi.on('before_provider_request', ({payload}, ctx) => {
    const model = directOpenAIModel(ctx);
    if (!model) return;
    try {
      const mode = currentMode(ctx);
      if (mode === 'invalid') throw new Error(INVALID_MODE);
      if (mode !== 'default') return withMode(payload, model.id, mode);
    } catch (error) {
      ctx.abort();
      throw error;
    }
  });
}
