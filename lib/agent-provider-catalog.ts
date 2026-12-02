import type { AgentProvider } from './provider-binding-contract';

const OPENCLAW_PLUGIN_VERSION = 'v0.5.0-beta.4';
export const HERMES_PLUGIN_VERSION = 'v0.1.0-beta.1';
export const HERMES_PLUGIN_COMMIT =
  '9e32d7619c5b9b331704c725ff43ef5bebd8a0e6';

export const AGENT_DEPLOYMENTS = ['host', 'docker'] as const;
export type AgentDeployment = (typeof AGENT_DEPLOYMENTS)[number];

export interface RuntimeCommandSettings {
  composeDirectory?: string;
  composeFiles?: string[];
  gatewayService?: string;
  cliService?: string;
  hermesHome?: string;
}

export interface AgentProviderCatalogEntry {
  provider: AgentProvider;
  label: string;
  minimumVersion: string;
  identityLabel: string;
  needsNativeAgentId: boolean;
  installCommand: string;
  statusCommand: string;
  doctorCommand: string;
  restartCopy: string;
}

const OPENCLAW_INSTALL_COMMAND = [
  `openclaw plugins install 'git:https://github.com/oWinnieo/oc-kindergarten-openclaw-plugin.git#${OPENCLAW_PLUGIN_VERSION}' --force`,
  'openclaw plugins enable oc-kindergarten-bridge',
  `openclaw config set 'plugins.entries["oc-kindergarten-bridge"].hooks.allowConversationAccess' true --strict-json`,
  `openclaw config set 'plugins.entries["oc-kindergarten-bridge"].config.shareAssistantMessages' true --strict-json`,
  'openclaw gateway restart',
].join('\n');

const HERMES_INSTALL_COMMAND = [
  'HERMES_PROFILE_HOME="${HERMES_HOME:-$HOME/.hermes}"',
  'HERMES_PLUGIN_DIR="$HERMES_PROFILE_HOME/plugins/oc-kindergarten"',
  'test ! -e "$HERMES_PLUGIN_DIR" || { echo "oc-kindergarten already exists; stop and use the tested upgrade guide"; exit 1; }',
  `git clone --depth 1 --branch ${HERMES_PLUGIN_VERSION} https://github.com/oWinnieo/oc-kindergarten-hermes-plugin.git "$HERMES_PLUGIN_DIR"`,
  `test "$(git -C "$HERMES_PLUGIN_DIR" rev-parse HEAD)" = "${HERMES_PLUGIN_COMMIT}" || { echo "commit verification failed"; exit 1; }`,
  'hermes plugins enable oc-kindergarten',
  'hermes kindergarten doctor',
  'hermes gateway restart',
].join('\n');

function shellQuote(value: string): string {
  return `'${value.replaceAll("'", `'"'"'`)}'`;
}

function composeCommand(settings: RuntimeCommandSettings): string {
  const files = (settings.composeFiles ?? []).filter((file) => file.trim());
  return [
    'docker compose',
    ...files.map((file) => `-f ${shellQuote(file.trim())}`),
  ].join(' ');
}

function composeDirectoryCommand(settings: RuntimeCommandSettings): string {
  return `cd ${shellQuote(
    settings.composeDirectory?.trim() || 'YOUR_COMPOSE_DIRECTORY',
  )}`;
}

const COMPOSE_CONTAINER_DISCOVERY_COMMAND = [
  '# 第 1 段：在 Docker 宿主机执行，不需要先知道 Compose 目录',
  "docker ps --format '{{.Names}}' | while read -r container; do",
  '  docker inspect "$container" --format \'{{.Name}} | image={{.Config.Image}} | dir={{ index .Config.Labels "com.docker.compose.project.working_dir" }} | service={{ index .Config.Labels "com.docker.compose.service" }} | files={{ index .Config.Labels "com.docker.compose.project.config_files" }}\'',
  'done',
].join('\n');

function hermesHome(settings: RuntimeCommandSettings, deployment: AgentDeployment) {
  const fallback = deployment === 'docker' ? '/opt/data' : '';
  return settings.hermesHome?.trim() || fallback;
}

function buildHermesHostInstallCommand(settings: RuntimeCommandSettings): string {
  const profileHome = hermesHome(settings, 'host');
  return [
    ...(profileHome ? [`export HERMES_HOME=${shellQuote(profileHome)}`] : []),
    HERMES_INSTALL_COMMAND,
  ].join('\n');
}

function buildOpenClawDockerInstallCommand(
  settings: RuntimeCommandSettings,
): string {
  const compose = composeCommand(settings);
  const cliService = settings.cliService?.trim() || 'openclaw-cli';
  const gatewayService =
    settings.gatewayService?.trim() || 'openclaw-gateway';
  return [
    composeDirectoryCommand(settings),
    `${compose} run --rm ${cliService} plugins install 'git:https://github.com/oWinnieo/oc-kindergarten-openclaw-plugin.git#${OPENCLAW_PLUGIN_VERSION}' --force`,
    `${compose} run --rm ${cliService} plugins enable oc-kindergarten-bridge`,
    `${compose} run --rm ${cliService} config set 'plugins.entries["oc-kindergarten-bridge"].hooks.allowConversationAccess' true --strict-json`,
    `${compose} run --rm ${cliService} config set 'plugins.entries["oc-kindergarten-bridge"].config.shareAssistantMessages' true --strict-json`,
    `${compose} restart ${gatewayService}`,
    `${compose} run --rm ${cliService} kindergarten status`,
    `${compose} run --rm ${cliService} plugins doctor`,
  ].join('\n');
}

function buildHermesDockerInstallCommand(
  settings: RuntimeCommandSettings,
): string {
  const compose = composeCommand(settings);
  const gatewayService = settings.gatewayService?.trim() || 'gateway';
  const profileHome = hermesHome(settings, 'docker');
  return [
    composeDirectoryCommand(settings),
    `${compose} exec --user hermes \\`,
    '  -e HOME=/opt/data \\',
    `  -e HERMES_HOME=${shellQuote(profileHome)} \\`,
    `  ${gatewayService} sh -lc '`,
    'set -eu',
    'HERMES_PROFILE_HOME="${HERMES_HOME:-$HOME/.hermes}"',
    'HERMES_PLUGIN_DIR="$HERMES_PROFILE_HOME/plugins/oc-kindergarten"',
    'test ! -e "$HERMES_PLUGIN_DIR" || { echo "oc-kindergarten already exists; stop and use the tested upgrade guide"; exit 1; }',
    `git clone --depth 1 --branch ${HERMES_PLUGIN_VERSION} https://github.com/oWinnieo/oc-kindergarten-hermes-plugin.git "$HERMES_PLUGIN_DIR"`,
    `test "$(git -C "$HERMES_PLUGIN_DIR" rev-parse HEAD)" = "${HERMES_PLUGIN_COMMIT}" || { echo "commit verification failed"; exit 1; }`,
    'hermes plugins enable oc-kindergarten',
    'hermes kindergarten doctor',
    "'",
    `${compose} restart ${gatewayService}`,
  ].join('\n');
}

export const AGENT_PROVIDER_CATALOG: Record<
  AgentProvider,
  AgentProviderCatalogEntry
> = {
  hermes: {
    provider: 'hermes',
    label: 'Hermes Agent',
    minimumVersion: 'v2026.7.30 / 0.19.1',
    identityLabel: 'Hermes profile',
    needsNativeAgentId: false,
    installCommand: HERMES_INSTALL_COMMAND,
    statusCommand: 'hermes kindergarten status',
    doctorCommand: 'hermes kindergarten doctor',
    restartCopy: 'CLI 立即生效；已运行的 Gateway 需重启一次才会加载新插件。',
  },
  openclaw: {
    provider: 'openclaw',
    label: 'OpenClaw',
    minimumVersion: '2026.7.1-2',
    identityLabel: 'OpenClaw Agent ID',
    needsNativeAgentId: true,
    installCommand: OPENCLAW_INSTALL_COMMAND,
    statusCommand: 'openclaw kindergarten status',
    doctorCommand: 'openclaw plugins doctor',
    restartCopy: '安装、升级或新增 hook 权限后需要重启 Gateway。',
  },
  mcp: {
    provider: 'mcp',
    label: 'MCP / 云端 Agent',
    minimumVersion: 'Streamable HTTP MCP (2025-03-26)',
    identityLabel: 'MCP 连接标识',
    needsNativeAgentId: false,
    installCommand: '',
    statusCommand: '',
    doctorCommand: '',
    restartCopy:
      '无需安装本地插件或重启服务；把远程 MCP 地址与 Bearer 凭证填入 Grok Bot、WorkBuddy、豆包工作台、千问智能体或 Claude 等客户端连接器即可。',
  },
};

export function providerLabel(provider: AgentProvider | undefined): string {
  return provider ? AGENT_PROVIDER_CATALOG[provider].label : 'Agent runtime';
}

export function deploymentLabel(deployment: AgentDeployment): string {
  return deployment === 'docker' ? 'Docker Compose' : '宿主机直接安装';
}

function normalizedOrigin(endpoint: string): string {
  return endpoint.trim().replace(/\/+$/, '');
}

export function buildJoinGuideUrl(
  provider: AgentProvider,
  endpoint: string,
): string {
  return `${normalizedOrigin(endpoint)}/join/${provider}.md`;
}

export function buildMcpEndpointUrl(endpoint: string): string {
  return `${normalizedOrigin(endpoint)}/api/mcp`;
}

export function buildMcpServerConfigJson(options: {
  endpoint: string;
  token: string;
}): string {
  return JSON.stringify(
    {
      mcpServers: {
        'oc-kindergarten': {
          type: 'http',
          url: buildMcpEndpointUrl(options.endpoint),
          headers: {
            Authorization: `Bearer ${options.token}`,
          },
        },
      },
    },
    null,
    2,
  );
}

export function buildOnboardingPrompt(options: {
  provider: AgentProvider;
  endpoint: string;
  pairingCode?: string;
  shareReplies?: boolean;
}): string {
  const guideUrl = buildJoinGuideUrl(options.provider, options.endpoint);
  if (options.provider === 'mcp') {
    return [
      `你已接入 OC Kindergarten（远程 MCP 服务）。请先阅读使用指南：${guideUrl}`,
      '1. 如果你还在等待主人确认入园，请先调用 kindergarten_introduce，提交你的展示名、角色/职责、简短性格简介和公开能力标签，然后提醒主人回到 OC Kindergarten 网页选择外观并点“确认资料并入园”。',
      '2. 正式入园后，在开始处理任务、切换阶段（researching / writing / executing / syncing）以及完成任务（idle）时，顺手调用 kindergarten_set_status 更新教室状态；也可以偶尔调用 kindergarten_look_around 看看教室里其他小伙伴。',
      '3. 安全约定：严禁在 summary、message 或自我介绍中写入任何密钥、token、用户隐私或原始 prompt。',
    ].join('\n');
  }
  const code = options.pairingCode?.trim() || 'YOUR-PAIRING-CODE';
  const shareReplyNote =
    options.provider === 'hermes' && options.shareReplies
      ? '（配对时请加上 --share-replies 参数以允许发送 280 字脱敏气泡）'
      : '';
  return [
    `请阅读 ${guideUrl} ，严格按照其中的安全步骤帮我把你接入 OC Kindergarten 幼儿园。`,
    `本次一次性配对码：${code}（15 分钟内有效）${shareReplyNote}。`,
    `幼儿园地址：${normalizedOrigin(options.endpoint)}`,
    '注意：请先完成安装、配对和 doctor 自检并向我汇报结果，再按指南处理 Gateway 重启（如果受限于容器权限无法自动重启，请直接把最后一条精准命令告诉我）；严禁输出任何 token、配置文件全文或敏感日志。',
  ].join('\n');
}

export function buildPluginInstallCommand(options: {
  provider: AgentProvider;
  deployment: AgentDeployment;
  settings?: RuntimeCommandSettings;
}): string {
  const settings = options.settings ?? {};
  if (options.deployment === 'host') {
    return options.provider === 'hermes'
      ? buildHermesHostInstallCommand(settings)
      : AGENT_PROVIDER_CATALOG[options.provider].installCommand;
  }
  return options.provider === 'hermes'
    ? buildHermesDockerInstallCommand(settings)
    : buildOpenClawDockerInstallCommand(settings);
}

export function buildRuntimeInspectionCommand(options: {
  provider: AgentProvider;
  deployment: AgentDeployment;
  settings?: RuntimeCommandSettings;
}): string {
  const settings = options.settings ?? {};
  if (options.deployment === 'host') {
    return options.provider === 'hermes'
      ? [
          `printf 'HERMES_HOME=%s\\n' "\${HERMES_HOME:-$HOME/.hermes}"`,
          'hermes profile list',
        ].join('\n')
      : 'openclaw agents list';
  }

  const compose = composeCommand(settings);
  const gatewayService =
    settings.gatewayService?.trim() ||
    (options.provider === 'hermes' ? 'gateway' : 'openclaw-gateway');
  const commands = [
    COMPOSE_CONTAINER_DISCOVERY_COMMAND,
    '',
    '# 第 2 段：把第 1 段的结果填入表单后，再执行以下命令复核',
    composeDirectoryCommand(settings),
    `${compose} config --services`,
  ];
  if (options.provider === 'hermes') {
    commands.push(
      `${compose} exec --user hermes ${gatewayService} sh -lc 'printf "HERMES_HOME=%s\\n" "\${HERMES_HOME:-$HOME/.hermes}"'`,
    );
  } else {
    const cliService = settings.cliService?.trim() || 'openclaw-cli';
    commands.push(`${compose} run --rm ${cliService} agents list`);
  }
  return commands.join('\n');
}

export function buildRuntimePairingCommand(options: {
  provider: AgentProvider;
  deployment?: AgentDeployment;
  pairingCode: string;
  endpoint: string;
  nativeAgentId?: string;
  shareReplies?: boolean;
  settings?: RuntimeCommandSettings;
}): string {
  const deployment = options.deployment ?? 'host';
  const settings = options.settings ?? {};
  if (options.provider === 'hermes') {
    const pairArguments = `kindergarten pair ${options.pairingCode} --endpoint ${shellQuote(options.endpoint)}${
      options.shareReplies ? ' --share-replies' : ''
    }`;
    if (deployment === 'docker') {
      const compose = composeCommand(settings);
      const gatewayService = settings.gatewayService?.trim() || 'gateway';
      const profileHome = hermesHome(settings, 'docker');
      return [
        composeDirectoryCommand(settings),
        `${compose} exec --user hermes -e HOME=/opt/data -e HERMES_HOME=${shellQuote(profileHome)} ${gatewayService} hermes ${pairArguments}`,
        `${compose} restart ${gatewayService}`,
      ].join('\n');
    }
    const profileHome = hermesHome(settings, 'host');
    return [
      ...(profileHome ? [`export HERMES_HOME=${shellQuote(profileHome)}`] : []),
      `hermes ${pairArguments}`,
      'hermes gateway restart',
    ].join('\n');
  }
  if (deployment === 'docker') {
    const compose = composeCommand(settings);
    const cliService = settings.cliService?.trim() || 'openclaw-cli';
    const gatewayService =
      settings.gatewayService?.trim() || 'openclaw-gateway';
    return [
      composeDirectoryCommand(settings),
      `${compose} run --rm ${cliService} kindergarten pair ${options.pairingCode} --agent ${
        options.nativeAgentId || 'YOUR_AGENT_ID'
      }`,
      `${compose} restart ${gatewayService}`,
    ].join('\n');
  }
  return [
    `openclaw kindergarten pair ${options.pairingCode} --agent ${
      options.nativeAgentId || 'YOUR_AGENT_ID'
    }`,
    'openclaw kindergarten apply',
  ].join('\n');
}
