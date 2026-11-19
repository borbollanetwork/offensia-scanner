const Ae = `# ◉ OffensIA Scanner

**Visibilidade contínua. Validação dirigida. Evidência antes de severidade.**

## Autoria e manutenção

O autor do OffensIA Scanner é **Renato Borbolla**. Quem editar, corrigir ou ampliar o plugin deve preservar os dados de autoria no \`caido.config.ts\`, no manifesto do pacote e nesta documentação:

- Nome: **Renato Borbolla**
- E-mail: \`borbolla@simulacaoadversarial.com\`
- Site: **https://renatoborbolla.com**

Contribuições podem ser creditadas separadamente. Não substitua o autor original por quem fez uma edição ou por uma ferramenta de IA.

Plugin web/API para Caido com análise passiva, checks ativos sob demanda e discovery limitado. O painel mostra progresso, controles de execução e detalhes dos achados.

| Ação | Onde | Resultado |
| --- | --- | --- |
| Monitorar respostas | Proxy em escopo | Checks passivos |
| Iniciar scan | Clique direito na linha do HTTP History ou dentro do editor da request | Checks ativos e passivos habilitados |
| Ajustar intensidade | Aba Scan | Seis perfis, de Passivo a Bug Bounty |
| Revisar evidência | Aba Findings | Sinal, descrição e motivo do check |

> O editor precisa de uma request salva no banco do Caido. Para um draft sem ID, envie ou salve a request primeiro. O scan usa a versão salva.

## Motor 3.0.4

A versão 3.0.4 preserva o scanner ofensivo ampliado e corrige sua execução no runtime QuickJS do Caido:

- **33 famílias + RichFaces** com baseline, controle negativo, oráculo e cobertura explícita.
- **Payload Forge** determinístico por seed, gerando milhares de variantes sem exceder o orçamento do scan.
- **OOB/OAST automático** com provisionamento do token Webhook.site/DNSHook sob demanda e reutilização da mesma zona durante o scan, sem formulário de massa de teste.
- **Browser CDP real** para XSS, CORS, CSRF, clickjacking e fluxos federados, sem Playwright nem dependência \`ws\`.
- **WebSocket sobre \`net\`** para conexões \`ws://\`; \`wss://\` e raw TLS são recusados explicitamente porque o QuickJS do Caido não oferece o módulo \`tls\`.
- **RichFaces** com \`/DATA/\`, \`do\`, JSF, URL64, URLDNS canônico e CC6 separado de desserialização, usando compressão pura em JavaScript em vez de \`node:zlib\`.
- **Cobertura** no frontend para acompanhar células testadas, negativas, validadas e bloqueadas.
- **Highlight** no HTTP History com Finding correspondente \`[HIGHLIGHT]\`, sem alterar a validação técnica.

Não há aba Motor nem campos obrigatórios de configuração. O scan é iniciado diretamente pela request salva, e a infraestrutura OOB é criada pelo plugin somente quando um check compatível precisa dela. Uma API key de DNSHook continua opcional no Environment para contas que exigem autenticação; ela não é exibida.

## Instalação e uso

1. Importe o ZIP em **Plugins → Install Package**.
2. Defina o scope no Caido e escolha um perfil em **OffensIA Scanner → Scan**.
3. Ajuste checks individuais na aba **Checks**.
4. Clique com o botão direito na request e escolha **Plugins → OffensIA Scanner → Scan with OffensIA**.
5. Acompanhe **Dashboard**; abra **Findings** para revisar os sinais.

Os probes de SQLi em login POST são opcionais na aba Scan e ficam desligados por padrão. Eles usam credenciais sintéticas, fazem até quatro requests por campo e podem acionar bloqueio por rate limit. O achado é potencial: o plugin não confirma identidade autenticada. Formulários com CSRF de uso único podem exigir uma request salva no HTTP History.

O scan ativo e o crawler respeitam o scope do Caido. A aba Scan mostra apenas o controle numérico de threads de checks (1 a 4). O perfil determina o orçamento interno de tráfego e de alvos descobertos: Leve 600/5, Médio 2.500/20, Agressivo 5.000/50, Try Harder 8.000/75 e Bug Bounty 10.000/100. O Dashboard mostra requests enviadas e threads ativas. Findings de sensitive-discoverer e secrets-disclosure mostram os matches completos. Esses valores ficam no projeto do Caido e podem constar de exports; restrinja acesso ao projeto e saneie relatórios antes de compartilhar. O crawler segue links da mesma origem, com limites de profundidade e volume por perfil. Pause, Resume e Stop atuam entre etapas e requests; uma request em andamento pode terminar antes da parada.

## Interpretação

O sensitive-discoverer analisa corpos de respostas em escopo, sem filtrar extensão ou Content-Type, até 5 MB por resposta. Isso cobre texto presente em HTML, JSON, JavaScript, XML, CSV, logs e arquivos servidos pelo alvo. Formatos comprimidos, cifrados ou com texto encapsulado exigem parser específico. O crawler continua limitado pelo perfil, scope e orçamento de requests; referências a subdomínios são apenas sinais e não ampliam o scope.

As regras foram selecionadas e adaptadas para JavaScript a partir de [Trendyol awesome-regex-list](https://github.com/Trendyol/awesome-regex-list), [Gitleaks](https://github.com/gitleaks/gitleaks) e dos conceitos de seção/refiner do [PortSwigger Sensitive Discoverer](https://github.com/PortSwigger/sensitive-discoverer). Magic bytes seguem a [Web Security Academy](https://portswigger.net/web-security/deserialization/exploiting). Um marcador de serialização não comprova deserialization insegura.

O pacote local \`JavaDeserializationTools-main.zip\` foi inspecionado estaticamente. Seus JARs são ponteiros Git LFS, sem binários executáveis no ZIP. O scanner usa assinaturas passivas de streams Java em bytes, Base64 e hex, inclusive em parâmetros URL-encoded. Não executa geradores de gadget nem testa RCE automaticamente.


**Sinal → hipótese → reprodução controlada → falsificação independente → impacto contextual.** Um match de regex, um banner ou um path acessível não confirma exploração. Checks automáticos não substituem validação manual de autorização e lógica de negócio.

## Histórico recente

- **3.0.4:** validação do artefato empacotado e interrupção do polling após três falhas, exibindo o erro real do backend.
- **3.0.3:** correção da resolução de \`fflate\` para \`fflate/browser\`, eliminando o erro \`could not load module 'module'\` no QuickJS.
- **3.0.2:** compatibilidade do backend com QuickJS/Caido, remoção da aba Motor e provisioning automático de DNSHook/Webhook durante o scan.
- **3.0.1:** exemplos de preenchimento e guia rápido na aba Motor, com orientação sobre campos opcionais, request IDs e laboratório.
- **3.0.0:** motor completo com 33 famílias + RichFaces, Payload Forge, OOB/DNSHook, browser CDP, WebSocket/raw HTTP, scheduler global, cobertura e highlight no HTTP History.

- **2.0.3:** banner em três áreas, radar maior, apresentação do OffensIA MCP e marca Caido.

- **2.0.2:** banner com visual de radar e fluxo de descoberta, validação e evidência.

- **2.0.1:** valores completos nos findings de dados sensíveis; detecção passiva de streams Java URL-encoded e hex; pacote Java revisado sem executar JARs.

- **1.7.0:** somente Threads como controle numérico; orçamento interno por perfil; status de validação separado da severidade; dedupe por path.

- **1.6.0:** URLs parametrizadas descobertas entram em fila limitada e passam por sete checks de injeção; amostras sensíveis mascaradas. Inventário e lacunas em \`SCANNER-ARCHITECTURE.md\` e \`COVERAGE.md\`.
- **1.5.5:** probe opcional e limitado de SQLi em login POST, com baseline e repetição.
- **1.5.4:** validação booleana numérica de SQLi com repetição dos pares de controle.
- **1.5.3:** crawler com query e JS, mais valores de parâmetros e teto padrão de 2.000 requests.
- **1.5.2:** 43 regras de dados sensíveis, dedupe por path/valor e detecção passiva de magic bytes de serialização.

- **1.5.1:** painel em toda a largura; limites e contadores de requests e threads; evidências completas no sensitive-discoverer.

- **1.5.0:** banner de segurança web com fluxo HTTP ilustrativo; site do autor destacado no README.
- **1.4.6:** orientação explícita para preservar a autoria e os dados do autor durante manutenção.
- **1.4.5:** mostra a causa de scans com status FAILED no Dashboard e no log do Caido.
- **1.4.4:** aba Logs com requests e resumo das respostas, aba Sobre com README/Changelog, Stop com estado de parada e botão Apagar.
- **1.4.3:** mantém sessões e scans em andamento quando o Caido seleciona novamente o mesmo projeto.
- **1.4.2:** menu de scan no editor da request, aviso para drafts sem ID e documentação atualizada.
- **1.4.1:** crawler recursivo limitado, sensitive discovery, perfis, Pause/Resume/Stop, progresso por check e ajuste de layout.

O histórico completo está em \`CHANGELOG.md\` no código-fonte.

---

Advanced passive and active vulnerability scanner plugin for [Caido](https://caido.io), built on the architecture of the [community scanner](https://github.com/caido-community/scanner) and expanded with detection logic derived from PayloadsAllTheThings, InternalAllTheThings, HackTricks, and field pentest knowledge.

## Architecture

Monorepo (pnpm workspaces):

\`\`\`
packages/
  shared/    shared types (Severity, Finding, CheckMetadata, config, session)
  engine/    step-based check execution engine (defineCheck, continueWith, done)
  backend/   check registry, passive/active scan orchestration, API, checks/
  frontend/  dashboard, findings, checks, perfis e menu de request
\`\`\`

### How a check works

Each check is a folder under \`packages/backend/src/checks/<id>/index.ts\` using the
step-based state machine from the engine:

\`\`\`ts
import { continueWith, defineCheck, done, Severity } from "engine";
import { extractParameters, hasParameters, keyStrategy } from "../../utils";
import { Tags } from "../tags";

export default defineCheck<State>(({ step }) => {
  step("findParameters", (state, context) => { /* ... */ });
  step("testPayloads", async (state, context) => {
    const { request, response } = await context.sdk.requests.send(spec);
    // inspect response, return done({ findings: [...] }) or continueWith(...)
  });
  return { metadata: { /* id, name, type, tags, severities, aggressivity */ },
           dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
           initState: () => ({ ... }),
           when: (target) => hasParameters(target) };
});
\`\`\`

- **Passive checks** run automatically on in-scope proxied responses.
- **Active checks** run on demand via the request context menu ("Scan with OffensIA").
- Payload volume scales with \`context.config.aggressivity\` (low / medium / high).

## Check coverage

**Injection e parsers:** SSRF, XXE, SQLi booleano/temporal, command injection,
SSTI, NoSQL, LDAP, XPath, SSI, deserialization, path traversal e exceptional
conditions.

**HTTP e intermediários:** desync em lab, cache poisoning/deception, CRLF,
prototype pollution, Host header e API inventory/schema/content-type/HPP.

**Cliente e browser:** reflected/stored/DOM XSS, CORS, clickjacking, CSRF,
OAuth/OIDC/SAML, WebSocket, postMessage, SSE e source maps.

**Identidade e negócio:** BOLA/BFLA/BOPLA, mass assignment, JWT, sessão/MFA,
rate limit limitado, webhooks, race/idempotência e business logic.

**Arquivos e exposição:** upload inerte, backups/debug/errors, secrets e
source maps, com dados completos no projeto do Caido.

**Componentes:** fingerprint para CVE/advisory/KEV com pré-condições, sem afirmar
exploração por banner isolado.

**RichFaces:** \`/DATA/\`, \`do\`, \`jsf_tree_64\`, streams em formulários, URL64,
padding, URLDNS canônico, CC6 com marcador + saída e isolamento A/B.

Checks que leem arquivos reais, credenciais de metadata, fazem DoS, brute force,
overwrite ou exfiltração de dado real não são registrados para execução automática.
Desync, CC6 e upload executável permanecem lab-gated com canários e limites explícitos.

The Scan tab selects one of six profiles. The Checks tab enables individual
checks for new scans. Pause and Resume suspend new steps and requests; Stop
cancels after any request already in flight returns.

Content discovery reads \`robots.txt\` and \`sitemap.xml\`, follows same-origin HTML
links within depth/path caps, and scans fetched response bodies for sensitive
signals. A listed or reachable path alone is not a confirmed vulnerability.

## Build

\`\`\`bash
pnpm install
pnpm build        # produces plugin_package.zip
\`\`\`

Install the resulting \`dist/plugin_package.zip\` in Caido via Plugins → Install Package.

> Only run active checks against targets you are authorized to test.
`, Te = `# Changelog

## 3.1.0 — 2026-11-18

- Adiciona motor de RCE alta/crítica com política dividida por classe de vulnerabilidade: CVEs de injeção recebem validação ativa benigna; CVEs de corrupção de memória recebem somente detecção (sem trigger, para não causar DoS destrutivo).
- \`java4shell-detection\` (CVE-2026-114938, heap overflow do Base64 AVX-512 do OpenJDK): fingerprint passivo de stack JVM; detecção-só, nunca explora. \`nginx2root-detection\` (cluster CVE-2026-123007, Xint Nov/2026): faixa de versão do banner \`Server\` 1.9.5–1.31.8 (corrigido em 1.31.9); detecção-só.
- \`text4shell\` (CVE-2022-42889): confirmação via callback OOB benigno (\`\${url:...}\`, sem \`\${script:...}\`). \`spring4shell\` (CVE-2022-22965): diferencial de status 400 na ligação \`class.module.classLoader\`, sem escrever webshell.
- \`rce-recon\`: sobre injeção de comando com eco in-band, executa apenas reconhecimento read-only (hostname, IP interno/externo, diretórios) entre marcadores; nenhuma escrita.
- Reescreve \`log4shell\` de \`ldap://127.0.0.1\` para callback OOB real de JNDI em parâmetros e headers (CRITICAL/validated), com assinatura in-band como candidato HIGH/suspected.
- Documento de pesquisa em \`docs/RCE-ENGINE-CVE-RESEARCH.md\`. 168 testes, typecheck e bundle sem builtins Node. Atualiza manifest e documentação para 3.1.0.

## 3.0.4 — 2026-11-18

- Adiciona validação do backend empacotado e do ZIP versionado, restringindo imports aos módulos suportados pelo QuickJS do Caido e verificando manifest, autoria e igualdade dos artefatos.
- Interrompe o polling do frontend após três falhas consecutivas do backend, apresentando a mensagem de erro real em vez de um loop infinito de reconexão.
- Exibe falhas reais de carregamento dos checks na aba correspondente.
- Atualiza manifest e documentação para 3.0.4.

## 3.0.3 — 2026-11-18

- Corrige a resolução de \`fflate\` para \`fflate/browser\`, removendo do bundle o \`createRequire\` de \`module\` e o shim de \`worker_threads\` que impediam o backend de iniciar no Caido.
- Adiciona teste de regressão exigindo que todos os imports de compressão usem a variante browser e mantém RichFaces/GZIP sem alteração comportamental.
- Atualiza manifest e documentação para 3.0.3.

## 3.0.2 — 2026-11-17

- Corrige a inicialização do backend no runtime QuickJS do Caido, removendo os imports de \`ws\`, \`tls\` e \`node:zlib\` que impediam a conexão.
- Implementa WebSocket \`ws://\` sobre \`net\`, com handshake, frames, fragmentação e ping/pong; recusa explicitamente \`wss://\` e raw TLS por ausência de suporte no runtime.
- Substitui a compressão Node por \`fflate\`, preservando RichFaces e o limite de descompressão.
- Remove a aba Motor e provisiona automaticamente um token Webhook.site/DNSHook sob demanda, reutilizando a zona durante o scan e sem campos de massa de teste.
- Adiciona testes de regressão para compatibilidade, provisioning e interface; valida 156 testes, typecheck, lint e carregamento do backend empacotado.
- A importação no app exige usuário autorizado; a tentativa com a conta convidada da API local foi recusada com \`PERMISSION_DENIED\` e não foi contornada.

## 3.0.1 — 2026-11-17

- Adiciona placeholders com exemplos fictícios e dicas persistentes em todos os campos da aba Motor.
- Inclui quadro Configuração rápida com o mínimo para scan básico, localização de request IDs e aviso de segurança do laboratório.
- Associa dicas aos campos com \`aria-describedby\` e preserva a configuração existente do motor.
- Atualiza versão do manifest e documentação para 3.0.1.

## 3.0.0 — 2026-11-17

- Implementa o motor completo com 33 famílias de vulnerabilidades e módulo dedicado RichFaces.
- Adiciona scheduler global com cap, delay por host, backoff, circuit breaker, timeouts e escopo efetivo.
- Introduz Payload Forge determinístico com milhares de variantes por encoding, parser, método, content-type, identidade e canal.
- Integra OOB/DNSHook e JSON genérico com health check, correlação exata e rate limiting.
- Adiciona browser CDP real para XSS, CORS, CSRF e clickjacking, WebSocket e raw HTTP em lab.
- Implementa RichFaces \`/DATA/\`, \`do\`, JSF, URL64, padding, URLDNS canônico e CC6 separado de desserialização/RCE.
- Entrega baseline, controle negativo, oráculos, perturbação e cobertura por superfície para todas as famílias.
- Adiciona áreas Motor e Cobertura no frontend, identidades por request ID e highlight com Finding \`[HIGHLIGHT]\` deduplicado.
- Atualiza README, arquitetura, playbook e matriz de cobertura. Preserva autoria original de Renato Borbolla.
- Valida 126 testes, typecheck dos quatro pacotes e build em \`dist/offensia-scanner-v3.0.0.zip\` e \`dist/plugin_package.zip\`.

## 2.0.3 — 2026-11-17

- Ocupa o centro do banner com uma apresentação do OffensIA MCP e link para o projeto.
- Amplia o radar e adiciona detalhes visuais de descoberta, validação e evidência.
- Inclui a marca original do Caido no rodapé do banner, com identificação de plugin comunitário.
- Ajusta a grade do banner para larguras menores.

## 2.0.2 — 2026-11-16

- Redesenha o banner com radar animado, pontos de sinal e etapas de descoberta, validação e evidência.
- Adiciona suporte a \`prefers-reduced-motion\` para desativar a animação do radar.

## 2.0.1 — 2026-11-16

- Alinha os testes e a documentação aos findings que mostram os matches completos de secrets e PII no Caido.
- Preserva valores literais em blocos Markdown mesmo quando contêm crases.
- Detecta streams Java em Base64 URL-encoded e hex, validando magic bytes e token inicial do stream.
- Revisa estaticamente \`JavaDeserializationTools-main.zip\`; seus JARs são ponteiros Git LFS. Nenhum gerador de gadget é executado ou empacotado.

## 1.7.0 — 2026-11-16

- Remove controles numéricos de requests e alvos descobertos da aba Scan; mantém apenas Threads.
- Define orçamentos internos por perfil para evitar tráfego ilimitado; documenta os limites.
- Adiciona \`validationStatus\` aos findings e renomeia o instante para \`detectedAt\`; severidade não implica validação.
- Evita dedupe indevido de achados ativos em paths diferentes.

## 1.6.0 — 2026-11-16

- Liga URLs parametrizadas descobertas por \`content-discovery\` a uma fila limitada de novos alvos.
- Executa sete checks de injeção nesses alvos, mantendo scope e limite global de requests.
- Expõe limite configurável de alvos descobertos (0–100; padrão 20) e atualiza a contagem de alvos/checks.
- Mascara amostras de secrets e PII em \`sensitive-discoverer\` e \`secrets-disclosure\`; preserva o ID da request para revisão no Caido.
- Adiciona inventário, lacunas e matriz de cobertura com estados parciais e ausentes.

## 1.5.5 — 2026-11-16

- Adiciona opção explícita para probes de SQLi em formulários POST de login. Desabilitada por padrão.
- Testa o payload \`' OR 1=1 --\` separadamente em username e password com credenciais sintéticas, baseline repetido e confirmação de sinal.
- Restringe os probes a formulários de login identificados e mantém campos ocultos, inclusive tokens presentes no HTML.
- Reporta apenas erro SQL diferencial ou redirect de autenticação reproduzível como achado potencial; identidade autenticada não é confirmada.

## 1.5.4 — 2026-11-16

- Prioriza payload booleano numérico quando o valor original é numérico.
- Repete baseline e pares TRUE/FALSE antes de registrar um diferencial de SQLi.
- Classifica o diferencial como potencial até confirmar controle da consulta e impacto.

## 1.5.3 — 2026-11-16

- Preserva até dois valores distintos por parâmetro encontrado em links; prioriza valores não zero.
- Compara erro SQL com a resposta base para evitar classificar mensagens preexistentes como SQLi.
- Amplia o crawler para URLs com query, scripts JavaScript e redirects no mesmo origin, com limites por perfil.
- Aumenta o teto padrão de requests para 2.000; o limite configurado continua obrigatório.
- Testa XSS refletido em todos os parâmetros e exige reprodução antes do finding; execução no navegador permanece pendente.

## 1.5.2 — 2026-11-16

- Amplia o sensitive-discoverer para 43 regras selecionadas, com filtros de contexto, entropia, CPF/CNPJ, Luhn, IPv4 e IBAN.
- Analisa corpos de resposta sem filtro por extensão ou Content-Type, até 5 MB por resposta; informa limites no README.
- Mantém achados distintos por path e valor, sem duplicar respostas idênticas.
- Adiciona sinais passivos de serialização Java, PHP, Python, Ruby e .NET em bytes, Base64 e texto.
- Retira do registro o check ativo de deserialization que alterava parâmetros e elevava magic bytes a vulnerabilidade.


## 1.5.1 — 2026-11-16

- Remove o limite de 1200px do painel para ocupar toda a área disponível no Caido.
- Adiciona limite configurável de requests por scan (1 a 10.000), threads de checks (1 a 4) e contadores no Dashboard.
- Aplica os limites no executor e encerra a sessão quando o teto de requests é atingido.
- Mostra os valores completos detectados por sensitive-discoverer e secrets-disclosure nos findings; os valores passam a ficar armazenados no projeto do Caido.

## 1.5.0 — 2026-11-16

- Destaca o site do autor em negrito na seção de autoria do README.
- Redesenha o banner com visual de segurança web, grid técnico e painel ilustrativo de request/response.
- Corrige \`FAILED 0/50\`: o SDK do Caido não aceita \`undefined\` como segundo argumento de \`inScope\`.
- Aplica a mesma correção ao filtro do scan passivo e adiciona teste de regressão.

## 1.4.6 — 2026-11-16

- Documenta a preservação do nome, e-mail e site do autor original nas futuras edições do plugin.

## 1.4.5 — 2026-11-16

- Exibe o erro de sessões \`FAILED\` no Dashboard e no log do backend do Caido.
- Mostra até três erros recentes de checks no cartão da sessão.
- Isola falhas de \`when()\` e \`dedupeKey()\` por check, sem derrubar a sessão inteira.
- Informa perda de conexão após três falhas consecutivas de polling.

## 1.4.4 — 2026-11-16

- Adiciona aba Logs com método, host, path, status, tamanho e duração das últimas 200 requests por sessão. Corpos e query strings não são armazenados no log.
- Adiciona aba Sobre com README e Changelog renderizados dos arquivos do projeto.
- Stop mostra estado \`stopping\` imediatamente, bloqueia novos envios e limita requests em curso a 30 segundos.
- Adiciona botão Apagar para remover uma sessão; scans ativos recebem cancelamento antes da remoção.

## 1.4.3 — 2026-11-16

- Evita limpar sessões e cancelar scans quando o Caido emite \`ProjectChange\` para o projeto já selecionado.
- Mantém a limpeza e o cancelamento quando o ID do projeto realmente muda.

## 1.4.2 — 2026-11-16

- Registra **Scan with OffensIA** no menu do editor de request, além do menu das linhas no HTTP History.
- Aceita o ID da request salva; mostra aviso quando um draft ainda não tem ID.
- Atualiza README com início rápido, perfis e interpretação dos achados.

## 1.4.1 — 2026-11-16

- Crawler recursivo limitado à mesma origem, com HTML, \`robots.txt\` e \`sitemap.xml\`.
- Busca de dados sensíveis nas respostas obtidas durante discovery.
- Controles Pause, Resume e Stop; progresso por check e etapa.
- Seis perfis de scan e controles individuais dos checks.
- Ajuste de altura e rolagem para evitar sobreposição ao rodapé do Caido.
- Retira do registro automático checks com leitura de arquivos, metadata cloud, mutação ou potencial de DoS.

## 1.3.1 — 2026-11-16

- Identidade visual OffensIA e dados do autor atualizados.
- Painel de detalhes dos findings.

## 1.2.0

- Ataque a insertion points descobertos em formulários e links.
- Detecção de versões obsoletas do servidor.
`, oe = "#e6e9ef", te = "#aab4c3", j = "#30394a", ze = "#171c26", xe = "#fb923c";
function P(n, d) {
  const p = document.createElement(n);
  return p.style.cssText = d, p;
}
function Q(n, d) {
  const p = /(\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)]+)\))/g;
  let m = 0;
  for (const i of d.matchAll(p)) {
    const v = i.index ?? 0;
    if (n.append(document.createTextNode(d.slice(m, v))), i[2]) {
      const C = P("strong", `color:${oe};font-weight:700`);
      C.textContent = i[2], n.append(C);
    } else if (i[3]) {
      const C = P("code", `color:${xe};background:#242b38;padding:1px 5px;border-radius:4px`);
      C.textContent = i[3], n.append(C);
    } else if (i[4] && i[5]) {
      const C = i[5];
      if (/^https:\/\/[^\s]+$/i.test(C)) {
        const I = P("a", "color:#93c5fd;text-decoration:none");
        I.href = C, I.target = "_blank", I.rel = "noopener noreferrer", I.textContent = i[4], n.append(I);
      } else
        n.append(document.createTextNode(i[4]));
    }
    m = v + i[0].length;
  }
  n.append(document.createTextNode(d.slice(m)));
}
function Pe(n) {
  const d = P("article", `color:${te};font-size:12.5px;line-height:1.65;overflow-wrap:anywhere`), p = n.replace(/\r\n/g, `
`).split(`
`);
  for (let m = 0; m < p.length; m++) {
    const i = p[m].trim();
    if (!i) continue;
    if (i.startsWith("```")) {
      const T = P("pre", `white-space:pre-wrap;overflow-wrap:anywhere;background:#10151f;border:1px solid ${j};border-radius:9px;padding:12px;color:#cbd5e1;font-size:11.5px`), q = [];
      for (; ++m < p.length && !p[m].trim().startsWith("```"); ) q.push(p[m]);
      T.textContent = q.join(`
`), d.append(T);
      continue;
    }
    if (i === "---") {
      d.append(P("hr", `border:0;border-top:1px solid ${j};margin:20px 0`));
      continue;
    }
    const v = /^(#{1,3})\s+(.+)$/.exec(i);
    if (v) {
      const T = v[1].length, q = P(
        T === 1 ? "h2" : T === 2 ? "h3" : "h4",
        `color:${oe};font-size:${T === 1 ? 22 : T === 2 ? 16 : 13}px;margin:${T === 1 ? 0 : 20}px 0 10px;line-height:1.3`
      );
      Q(q, v[2]), d.append(q);
      continue;
    }
    if (i.startsWith("|")) {
      const T = [];
      for (; m < p.length && p[m].trim().startsWith("|"); ) {
        const J = p[m].trim().slice(1, -1).split("|").map((S) => S.trim());
        J.every((S) => /^:?-{3,}:?$/.test(S)) || T.push(J), m++;
      }
      m--;
      const q = P("div", "overflow-x:auto;margin:14px 0"), k = P("table", `border-collapse:collapse;width:100%;min-width:500px;color:${te}`);
      T.forEach((J, S) => {
        const O = document.createElement("tr");
        J.forEach((X) => {
          const E = P(S === 0 ? "th" : "td", `border-bottom:1px solid ${j};padding:9px;text-align:left;vertical-align:top;${S === 0 ? `color:${oe};background:#202838` : ""}`);
          Q(E, X), O.append(E);
        }), k.append(O);
      }), q.append(k), d.append(q);
      continue;
    }
    const C = /^([-*]|\d+\.)\s+(.+)$/.exec(i);
    if (C) {
      const T = /^\d/.test(C[1]), q = P(T ? "ol" : "ul", "margin:9px 0 14px;padding-left:22px");
      for (; m < p.length; ) {
        const k = /^([-*]|\d+\.)\s+(.+)$/.exec(p[m].trim());
        if (!k || /^\d/.test(k[1]) !== T) break;
        const J = P("li", "margin:4px 0");
        Q(J, k[2]), q.append(J), m++;
      }
      m--, d.append(q);
      continue;
    }
    const I = i.startsWith(">"), W = P(I ? "blockquote" : "p", I ? `margin:14px 0;padding:10px 14px;background:#202838;border-left:3px solid ${xe};border-radius:6px` : "margin:0 0 12px");
    Q(W, I ? i.slice(1).trim() : i), d.append(W);
  }
  return d;
}
function qe() {
  const n = P("section", `background:${ze};border:1px solid ${j};border-radius:12px;padding:18px 20px;max-height:min(62vh,700px);overflow-y:auto`), d = P("div", "display:flex;gap:8px;margin-bottom:18px"), p = document.createElement("div"), m = (i) => {
    p.replaceChildren(Pe(i === "README" ? Ae : Te));
    for (const v of Array.from(d.querySelectorAll("button")))
      v.style.background = v.textContent === i ? "#f97316" : "#202838", v.style.color = v.textContent === i ? "#111721" : te;
  };
  for (const i of ["README", "Changelog"]) {
    const v = P("button", `border:1px solid ${j};border-radius:8px;padding:7px 14px;cursor:pointer;font-size:12px;font-weight:700`);
    v.type = "button", v.textContent = i, v.addEventListener("click", () => m(i)), d.append(v);
  }
  return n.append(d, p), m("README"), n;
}
const Ce = "3.0.4";
function De(n) {
  return n >= 3;
}
function ge(n) {
  return n instanceof Error ? n.message : String(n);
}
function Ie(n) {
  return n.reduce((d, p) => {
    const m = p.status;
    return d[m] = (d[m] ?? 0) + 1, d;
  }, {});
}
function Je(n) {
  const d = n.name.startsWith("[HIGHLIGHT]");
  return {
    isHighlight: d,
    badge: d ? "HIGHLIGHT" : "vulnerability"
  };
}
const fe = "/offensia-scanner", ae = "offensia-scanner.scan-request", Oe = new URL("data:image/png;base64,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", import.meta.url).href, a = {
  text: "#e6e9ef",
  muted: "#9aa4b2",
  faint: "#6b7483",
  bg: "#12161f",
  card: "#171c26",
  cardAlt: "#1c222e",
  border: "#2a3140",
  accent: "#f97316",
  accentSoft: "rgba(249,115,22,0.16)",
  green: "#22c55e",
  greenText: "#4ade80",
  blue: "#3b82f6",
  blueText: "#60a5fa"
}, w = {
  critical: "#f87171",
  high: "#fb923c",
  medium: "#fbbf24",
  low: "#60a5fa",
  info: "#94a3b8"
}, G = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
  info: 4
};
function e(n, d = {}, p = []) {
  const m = document.createElement(n);
  for (const [i, v] of Object.entries(d))
    i === "style" ? m.setAttribute("style", v) : i === "className" ? m.className = v : m[i] = v;
  for (const i of p)
    m.append(typeof i == "string" ? document.createTextNode(i) : i);
  return m;
}
function be(n) {
  const d = w[n] ?? w.info;
  return e(
    "span",
    {
      style: `display:inline-block;padding:2px 9px;border-radius:999px;color:#0b0f17;font-size:10.5px;font-weight:700;letter-spacing:.03em;text-transform:uppercase;background:${d};`
    },
    [n]
  );
}
function Ee(n, d) {
  const p = w[n] ?? w.info;
  return e(
    "span",
    {
      style: `display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:8px;background:${a.cardAlt};border:1px solid ${a.border};font-size:12px;color:${a.text};`
    },
    [
      e("span", {
        style: `width:9px;height:9px;border-radius:50%;background:${p};display:inline-block;`
      }),
      `${n} `,
      e("strong", { style: `color:${p};` }, [String(d)])
    ]
  );
}
function Ne(n) {
  var le;
  const d = e("div", {
    style: `height:100%;max-height:100%;min-height:0;box-sizing:border-box;overflow-y:auto;overscroll-behavior:contain;padding:24px clamp(16px,3vw,36px) 28px;font-family:system-ui,-apple-system,sans-serif;color:${a.text};width:100%;`
  }), p = e("header", {
    style: "position:relative;overflow:hidden;border:1px solid #3b4c60;border-radius:18px;padding:clamp(22px,4vw,38px) clamp(22px,4vw,38px) 53px;margin-bottom:18px;background:radial-gradient(circle at 88% 38%,rgba(34,197,94,.13),transparent 29%),radial-gradient(circle at 0% 100%,rgba(249,115,22,.12),transparent 33%),linear-gradient(rgba(96,165,250,.045) 1px,transparent 1px),linear-gradient(90deg,rgba(96,165,250,.045) 1px,transparent 1px),linear-gradient(120deg,#192638 0%,#131e2b 58%,#111a24 100%);background-size:auto,auto,28px 28px,28px 28px,auto;box-shadow:0 18px 42px rgba(0,0,0,.22),inset 0 1px rgba(255,255,255,.04);"
  }), m = e("div", {
    style: "position:absolute;right:-140px;top:-200px;width:480px;height:480px;border:1px solid rgba(34,197,94,.11);border-radius:50%;box-shadow:0 0 0 58px rgba(34,197,94,.025),0 0 0 118px rgba(96,165,250,.018);pointer-events:none;"
  }), i = e("div", {
    style: "position:absolute;left:0;top:34px;bottom:34px;width:3px;background:linear-gradient(180deg,transparent,#fb923c 25%,#fb923c 55%,transparent);box-shadow:0 0 20px rgba(249,115,22,.5);pointer-events:none;"
  }), v = e("span", {
    style: "display:inline-grid;place-items:center;width:42px;height:42px;border-radius:12px;background:linear-gradient(145deg,#fb923c,#ea580c);color:#111721;font-size:23px;font-weight:900;box-shadow:0 8px 22px rgba(249,115,22,.25);"
  }, ["O"]), C = e("div", {
    style: "display:flex;align-items:center;gap:12px;margin-bottom:17px;position:relative;"
  }, [
    v,
    e("span", { style: `font-size:11px;font-weight:800;letter-spacing:.16em;color:${a.accent};` }, ["OFFENSIA / SECURITY TOOLING"]),
    e("span", { style: `font-size:10px;color:${a.muted};border:1px solid #596273;border-radius:999px;padding:3px 9px;margin-left:auto;white-space:nowrap;` }, [`v${Ce}`])
  ]), I = e("div", { style: "min-width:0;align-self:center;" }, [
    e("div", { style: "display:inline-flex;align-items:center;gap:7px;margin-bottom:13px;color:#93c5fd;font:700 10px ui-monospace,monospace;letter-spacing:.13em;" }, [
      e("span", { style: `width:6px;height:6px;border-radius:50%;background:${a.green};box-shadow:0 0 9px ${a.green};` }),
      "VISIBILIDADE DA SUPERFÍCIE WEB / API"
    ]),
    e("h1", { style: "position:relative;margin:0 0 8px;font-size:clamp(26px,3vw,38px);line-height:1.12;letter-spacing:-.04em;font-weight:800;color:#f4f6fa;" }, ["OffensIA Scanner"]),
    e("p", { style: "position:relative;max-width:570px;margin:0 0 18px;color:#b6c0ce;font-size:13px;line-height:1.6;" }, [
      "Descubra sinais. Valide vulnerabilidades. Acompanhe cada evidência no tráfego."
    ]),
    e("div", { style: "position:relative;display:flex;flex-wrap:wrap;gap:8px;" }, [
      e("span", { style: "padding:6px 10px;border:1px solid rgba(96,165,250,.27);border-radius:7px;background:rgba(59,130,246,.10);color:#93c5fd;font-size:11px;font-weight:700;" }, ["PASSIVE MONITORING"]),
      e("span", { style: "padding:6px 10px;border:1px solid rgba(249,115,22,.28);border-radius:7px;background:rgba(249,115,22,.10);color:#fdba74;font-size:11px;font-weight:700;" }, ["ACTIVE VALIDATION"])
    ])
  ]), W = e("div", {
    style: "position:relative;min-width:0;box-sizing:border-box;align-self:stretch;padding:20px 22px;border:1px solid rgba(96,165,250,.20);border-radius:13px;background:linear-gradient(145deg,rgba(15,29,43,.82),rgba(10,22,32,.45));box-shadow:inset 3px 0 rgba(96,165,250,.55),inset 0 1px rgba(255,255,255,.035);"
  }, [
    e("div", { style: "color:#60a5fa;font:700 10px ui-monospace,monospace;letter-spacing:.15em;margin-bottom:14px;" }, ["// OFFENSIA MCP · ECOSSISTEMA"]),
    e("h2", { style: "margin:0 0 10px;color:#f0f6fc;font-size:clamp(17px,1.6vw,22px);line-height:1.25;letter-spacing:-.025em;" }, ["Segurança ofensiva com contexto."]),
    e("p", { style: `margin:0 0 16px;max-width:470px;color:${a.muted};font-size:12.5px;line-height:1.6;` }, [
      "O OffensIA MCP orquestra pentests autorizados com controle de escopo, validação de hipóteses e evidências rastreáveis."
    ]),
    e("div", { style: "display:flex;flex-wrap:wrap;gap:7px;margin-bottom:16px;" }, [
      ...["MCP NATIVE", "SCOPE CONTROL", "EVIDENCE FIRST"].map((o) => e("span", { style: "padding:5px 7px;border:1px solid rgba(96,165,250,.23);border-radius:5px;background:rgba(96,165,250,.06);color:#9dc8fa;font:700 9px ui-monospace,monospace;letter-spacing:.05em;" }, [o]))
    ]),
    e("a", {
      href: "https://github.com/borbollanetwork/OffensIA",
      target: "_blank",
      rel: "noopener noreferrer",
      style: "display:inline-flex;align-items:center;gap:8px;padding:8px 11px;border:1px solid rgba(249,115,22,.38);border-radius:7px;background:rgba(249,115,22,.10);color:#fdba74;text-decoration:none;font-size:11px;font-weight:700;"
    }, ["Conhecer o OffensIA MCP", "↗"]),
    e("div", { style: `margin-top:17px;padding-top:12px;border-top:1px solid rgba(96,165,250,.13);color:${a.faint};font:10px ui-monospace,monospace;letter-spacing:.08em;` }, ["DISCOVER  /  VALIDATE  /  DOCUMENT"]),
    e("div", { className: "offensia-hero-trace", style: "display:none;position:absolute;right:38px;top:42px;min-width:265px;padding:12px 16px;border:1px solid rgba(96,165,250,.17);border-radius:9px;background:rgba(5,17,26,.44);font:10px ui-monospace,monospace;line-height:2;color:#93c5fd;" }, [
      e("div", { style: "color:#6b7483;letter-spacing:.1em;" }, ["// FLUXO ILUSTRATIVO"]),
      e("div", {}, ["01  ├─  MAPEAR SUPERFÍCIE"]),
      e("div", { style: "color:#fdba74;" }, ["02  ├─  VALIDAR SINAIS"]),
      e("div", { style: "color:#86efac;" }, ["03  └─  REUNIR EVIDÊNCIAS"])
    ])
  ]), T = e("div", {
    style: "position:relative;flex:none;width:205px;height:205px;border:1px solid rgba(74,222,128,.28);border-radius:50%;overflow:hidden;background:radial-gradient(circle,rgba(34,197,94,.09) 0 2px,transparent 3px),repeating-radial-gradient(circle,transparent 0 37px,rgba(74,222,128,.16) 38px,transparent 39px),linear-gradient(transparent calc(50% - .5px),rgba(74,222,128,.16) 50%,transparent calc(50% + .5px)),linear-gradient(90deg,transparent calc(50% - .5px),rgba(74,222,128,.16) 50%,transparent calc(50% + .5px)),#0d1c22;box-shadow:inset 0 0 32px rgba(0,0,0,.48),0 0 28px rgba(34,197,94,.08);"
  }, [
    e("div", { className: "offensia-radar-sweep", style: "position:absolute;inset:0;border-radius:50%;background:conic-gradient(from 0deg,transparent 0deg 310deg,rgba(74,222,128,.02) 310deg,rgba(74,222,128,.30) 359deg,transparent 360deg);transform-origin:center;" }),
    e("span", { style: "position:absolute;left:62%;top:27%;width:7px;height:7px;border-radius:50%;background:#fb923c;box-shadow:0 0 0 5px rgba(249,115,22,.13),0 0 14px #fb923c;" }),
    e("span", { style: "position:absolute;left:29%;top:62%;width:6px;height:6px;border-radius:50%;background:#4ade80;box-shadow:0 0 0 4px rgba(74,222,128,.12),0 0 12px #4ade80;" }),
    e("span", { style: "position:absolute;left:75%;top:68%;width:5px;height:5px;border-radius:50%;background:#60a5fa;box-shadow:0 0 11px #60a5fa;" }),
    e("span", { style: "position:absolute;left:50%;top:50%;width:6px;height:6px;transform:translate(-50%,-50%);border:1px solid #86efac;border-radius:50%;background:#12342a;" })
  ]), q = e("div", {
    style: "position:relative;box-sizing:border-box;min-width:0;padding:14px 16px 15px;border:1px solid #3a5b55;border-radius:14px;background:linear-gradient(145deg,rgba(11,25,31,.94),rgba(11,18,28,.96));box-shadow:0 20px 38px rgba(0,0,0,.28),inset 0 1px rgba(255,255,255,.04);font-family:ui-monospace,SFMono-Regular,monospace;"
  }, [
    e("div", { style: "display:flex;align-items:center;gap:7px;margin-bottom:12px;color:#8ee5ad;font-size:10px;font-weight:700;letter-spacing:.14em;" }, [
      e("span", { style: "width:6px;height:6px;border-radius:50%;background:#4ade80;box-shadow:0 0 9px #4ade80;" }),
      "RADAR DE SUPERFÍCIE",
      e("span", { style: `margin-left:auto;color:${a.faint};font-size:9px;font-weight:500;letter-spacing:.08em;` }, ["VISUALIZAÇÃO"])
    ]),
    e("div", { style: "display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:14px;" }, [
      T,
      e("div", { style: "display:grid;gap:12px;min-width:116px;" }, [
        ...[["01", "DESCOBERTA", "#60a5fa"], ["02", "VALIDAÇÃO", "#fb923c"], ["03", "EVIDÊNCIA", "#4ade80"]].map(([o, l, g]) => e("div", { style: `border-left:2px solid ${g};padding-left:9px;` }, [
          e("div", { style: `color:${g};font-size:9px;letter-spacing:.1em;` }, [o]),
          e("div", { style: `color:${a.text};font-size:10px;font-weight:700;letter-spacing:.07em;margin-top:3px;` }, [l])
        ]))
      ])
    ])
  ]);
  q.setAttribute("aria-hidden", "true"), (le = W.querySelector(".offensia-hero-trace")) == null || le.setAttribute("aria-hidden", "true"), p.append(m, i, C, e("div", {
    className: "offensia-hero-layout",
    style: "position:relative;display:grid;grid-template-columns:minmax(290px,1fr) minmax(280px,1.08fr) minmax(390px,420px);align-items:stretch;gap:clamp(16px,2.5vw,32px);"
  }, [I, W, q]), e("div", {
    style: "position:absolute;right:clamp(22px,4vw,38px);bottom:11px;display:flex;align-items:center;gap:7px;color:#9aa4b2;font:700 10px ui-monospace,monospace;letter-spacing:.08em;"
  }, [
    e("span", {}, ["PLUGIN COMUNITÁRIO PARA"]),
    e("img", { src: Oe, alt: "Logo Caido", style: "width:25px;height:25px;object-fit:contain;" }),
    e("span", { style: "color:#d99e4a;font-size:11px;letter-spacing:.12em;" }, ["Caido"])
  ])), d.append(p), d.append(e("p", { style: `margin:0 0 14px;color:${a.muted};font-size:12px;` }, [
    "Checks passivos analisam o tráfego em escopo. Para iniciar checks ativos, clique com o botão direito em uma request e escolha 'Scan with OffensIA'."
  ]));
  const k = e("div", {
    style: `display:flex;align-items:center;gap:10px;padding:11px 14px;border-radius:10px;margin-bottom:14px;background:${a.card};border:1px solid ${a.border};border-left:3px solid ${a.faint};`
  }), J = e("span", {
    style: `width:10px;height:10px;border-radius:50%;background:${a.faint};display:inline-block;flex:none;`
  }), S = e("span", { style: `font-weight:700;font-size:13px;color:${a.muted};` }, ["Idle"]), O = e("span", { style: `color:${a.faint};margin-left:auto;font-size:11.5px;` }, [""]);
  k.append(J, S, O), d.append(k);
  const X = ["Dashboard", "Findings", "Checks", "Scan", "Cobertura", "Logs", "Sobre"];
  let E = "Dashboard";
  const D = {
    Dashboard: e("div"),
    Findings: e("div"),
    Checks: e("div"),
    Scan: e("div"),
    Cobertura: e("div"),
    Logs: e("div"),
    Sobre: qe()
  };
  D.Checks.style.maxHeight = "min(62vh, 620px)", D.Checks.style.overflowY = "auto", D.Checks.style.paddingRight = "6px";
  const ne = {}, se = (o) => `padding:7px 16px;border:none;cursor:pointer;font-size:12.5px;font-weight:600;border-radius:8px;background:${o ? a.accent : "transparent"};color:${o ? "#0b0f17" : a.muted};transition:all .15s;`, re = e("div", {
    style: `display:flex;gap:4px;margin-bottom:16px;background:${a.cardAlt};padding:4px;border-radius:10px;width:fit-content;border:1px solid ${a.border};`
  }), ie = (o) => {
    E = o;
    for (const l of X)
      D[l].style.display = l === o ? "block" : "none", ne[l].style.cssText = se(l === o);
    R(), o === "Cobertura" && ye();
  };
  for (const o of X) {
    const l = e("button", { style: se(o === E) }, [o]);
    l.addEventListener("click", () => ie(o)), ne[o] = l, re.append(l);
  }
  d.append(re);
  const de = e("div");
  for (const o of X) de.append(D[o]);
  d.append(de), d.append(
    e("style", {}, ["@keyframes oai-pulse{0%{opacity:1;transform:scale(1)}50%{opacity:.4;transform:scale(.8)}100%{opacity:1;transform:scale(1)}}@keyframes oai-scan{0%{transform:translateX(-110%)}100%{transform:translateX(510%)}}@keyframes offensia-radar{to{transform:rotate(360deg)}}.offensia-radar-sweep{animation:offensia-radar 9s linear infinite}@media(max-width:1220px){.offensia-hero-layout{grid-template-columns:minmax(280px,1fr) minmax(390px,420px)!important}.offensia-hero-layout>div:nth-child(2){grid-column:1/-1;grid-row:2}.offensia-hero-layout>div:nth-child(3){grid-column:2;grid-row:1}}@media(max-width:760px){.offensia-hero-layout{grid-template-columns:minmax(0,1fr)!important}.offensia-hero-layout>div:nth-child(2),.offensia-hero-layout>div:nth-child(3){grid-column:1;grid-row:auto}}@media (prefers-reduced-motion:reduce){.offensia-radar-sweep{animation:none}}"])
  ), d.append(e("style", {}, ["@media (min-width:761px) and (max-width:1220px){.offensia-hero-trace{display:block!important}}"]));
  const he = (o, l) => {
    const g = o.filter((b) => b.status === "running"), y = o.filter((b) => b.status === "paused"), t = o.filter((b) => b.status === "stopping"), s = l.filter((b) => b.status === "running"), h = (/* @__PURE__ */ new Date()).toLocaleTimeString(), u = (b, A) => {
      J.style.cssText = `width:10px;height:10px;border-radius:50%;background:${b};display:inline-block;flex:none;${A ? "animation:oai-pulse 1s infinite;" : ""}`;
    };
    if (g.length > 0) {
      u(a.green, !0);
      const b = g.reduce((c, r) => c + r.checksTotal, 0), A = g.reduce((c, r) => c + r.checksCompleted, 0);
      S.textContent = s.length > 0 ? `ATIVO + PASSIVO — ${g.length} sessão(ões), ${s.length} tarefa(s)` : `SCAN EXECUTANDO — ${g.length} sessão(ões) ativa(s)`, S.style.color = a.greenText, k.style.borderLeftColor = a.green, k.style.background = "rgba(34,197,94,0.10)", O.textContent = `${A}/${b} checks · ${h}`;
    } else if (t.length > 0)
      u(a.accent, !0), S.textContent = `PARANDO — ${t.length} sessão(ões); aguardando request em curso`, S.style.color = a.accent, k.style.borderLeftColor = a.accent, k.style.background = a.card, O.textContent = h;
    else if (y.length > 0)
      u(a.accent, !1), S.textContent = `SCAN PAUSADO — ${y.length} sessão(ões)`, S.style.color = a.accent, k.style.borderLeftColor = a.accent, k.style.background = a.card, O.textContent = h;
    else if (s.length > 0)
      u(a.blue, !0), S.textContent = `PASSIVO EXECUTANDO — ${s.length} tarefa(s)`, S.style.color = a.blueText, k.style.borderLeftColor = a.blue, k.style.background = "rgba(59,130,246,0.10)", O.textContent = h;
    else {
      u(a.faint, !1);
      const b = o.length > 0 ? o[o.length - 1] : void 0;
      S.textContent = b ? `SCAN PARADO — última sessão: ${b.status}` : "Idle — nenhum scan executado", S.style.color = a.muted, k.style.borderLeftColor = a.faint, k.style.background = a.card, O.textContent = h;
    }
  }, N = (o) => e("h2", { style: `font-size:13px;font-weight:700;margin:0 0 10px;color:${a.text};text-transform:uppercase;letter-spacing:.04em;` }, [o]), L = (o) => e("div", { style: `color:${a.faint};font-size:13px;padding:18px;text-align:center;border:1px dashed ${a.border};border-radius:10px;` }, [o]), ve = (o, l) => {
    const g = D.Dashboard;
    g.replaceChildren(), g.append(N("Sessões de Scan Ativo")), o.length === 0 && g.append(L("Nenhuma sessão de scan ativo ainda."));
    for (const t of [...o].reverse()) {
      const s = t.checksTotal > 0 ? Math.round(t.checksCompleted / t.checksTotal * 100) : 0, h = t.status === "running" ? a.greenText : t.status === "paused" || t.status === "stopping" ? a.accent : t.status === "completed" ? a.green : t.status === "failed" ? w.high : a.muted, u = e("div", {
        style: `background:${a.card};border:1px solid ${a.border};border-radius:12px;padding:14px 16px;margin-bottom:12px;`
      });
      u.append(
        e("div", { style: "display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;" }, [
          e("strong", { style: `font-size:13px;color:${a.text};font-family:ui-monospace,monospace;` }, [t.id]),
          e("span", { style: `font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:${h};` }, [t.status])
        ]),
        e("div", { style: `font-size:12px;color:${a.muted};margin-bottom:9px;` }, [
          `${t.requestIDs.length + (t.discoveredTargets ?? 0)} alvo(s) · ${t.checksCompleted}/${t.checksTotal} checks · ${t.findings.length} achado(s) · perfil ${t.config.profile ?? "padrão"}`
        ]),
        e("div", { style: `font-size:11.5px;color:${a.muted};margin-bottom:9px;` }, [
          `${t.requestsTotal} requests · ${t.progress.filter((c) => c.status === "running").length} / ${t.config.concurrentChecks} threads ativas`
        ]),
        e("div", { style: `height:8px;background:${a.cardAlt};border-radius:999px;overflow:hidden;position:relative;` }, [
          e("div", { style: `height:100%;width:${s}%;background:linear-gradient(90deg,${a.accent},#fb923c);transition:width .4s;border-radius:999px;` }),
          ...t.status === "running" ? [e("div", { style: "position:absolute;top:0;left:0;width:18%;height:100%;background:linear-gradient(90deg,transparent,rgba(251,146,60,.75),transparent);animation:oai-scan 2.2s linear infinite;" })] : []
        ])
      ), t.interruptReason === "RequestLimit" && u.append(e("div", { style: `margin-top:10px;color:${a.accent};font-size:12px;` }, ["Scan encerrado no limite de requests configurado."])), t.error && t.interruptReason !== "RequestLimit" && u.append(e("div", {
        style: `margin-top:10px;padding:10px 12px;border-radius:8px;background:rgba(248,113,113,.10);border:1px solid rgba(248,113,113,.35);color:${w.high};font-size:12px;overflow-wrap:anywhere;`
      }, [`Falha do scan: ${t.error}`]));
      const b = t.progress.filter((c) => c.status === "failed" && c.errorMessage);
      for (const c of b.slice(-3)) u.append(e("div", {
        style: `margin-top:6px;color:${w.high};font-size:11px;overflow-wrap:anywhere;`
      }, [`${c.checkID}: ${c.errorMessage}`]));
      const A = t.progress.filter((c) => c.status === "running");
      if (A.length > 0)
        for (const c of A.slice(0, 3)) {
          const r = U.find((z) => z.id === c.checkID), x = e("div", { style: `margin-top:11px;padding:10px 12px;border-radius:8px;background:${a.cardAlt};border:1px solid ${a.border};` });
          x.append(
            e("div", { style: `color:${a.greenText};font-size:12px;font-weight:700;` }, [(r == null ? void 0 : r.name) ?? c.checkID]),
            e("div", { style: `color:${a.muted};font-size:11.5px;line-height:1.5;margin-top:3px;` }, [(r == null ? void 0 : r.description) ?? "Executando validação no alvo selecionado."]),
            e("div", { style: `color:${a.faint};font-size:10.5px;margin-top:5px;font-family:ui-monospace,monospace;` }, [
              `Etapa: ${c.stepName ?? "iniciando"} · requests enviadas: ${c.requestsSent ?? 0}`
            ])
          ), u.append(x);
        }
      {
        const c = e("div", { style: "display:flex;gap:8px;margin-top:12px;" }), r = (x, z, K) => {
          const M = e("button", { type: "button", style: `padding:6px 12px;border:1px solid ${z};border-radius:7px;background:transparent;color:${z};cursor:pointer;font-size:11px;font-weight:700;` }, [x]);
          return M.addEventListener("click", K), M;
        };
        t.status === "running" && c.append(r("Pause", a.accent, () => {
          n.backend.pauseScanSession(t.id), R();
        })), t.status === "paused" && c.append(r("Resume", a.greenText, () => {
          n.backend.resumeScanSession(t.id), R();
        })), (t.status === "running" || t.status === "paused") && c.append(r("Stop", w.high, () => {
          n.backend.cancelScanSession(t.id).then(() => R());
        })), c.append(r("Apagar", a.muted, () => {
          n.backend.deleteScanSession(t.id).then(() => R());
        })), u.append(c);
      }
      g.append(u);
    }
    g.append(e("div", { style: "height:18px;" }), N("Fila Passiva"));
    const y = [...l].reverse().slice(0, 15);
    if (y.length === 0)
      g.append(L("Nenhuma tarefa passiva ainda."));
    else {
      const t = e("div", { style: `background:${a.card};border:1px solid ${a.border};border-radius:12px;overflow:hidden;` });
      y.forEach((s, h) => {
        const u = s.status === "running" ? a.blue : s.status === "completed" ? a.green : s.status === "failed" ? w.high : a.faint;
        t.append(e("div", {
          style: `display:flex;align-items:center;gap:10px;padding:9px 14px;${h > 0 ? `border-top:1px solid ${a.border};` : ""}font-size:12px;`
        }, [
          e("span", { style: `width:8px;height:8px;border-radius:50%;background:${u};flex:none;` }),
          e("span", { style: `color:${a.text};font-family:ui-monospace,monospace;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;` }, [`${s.request.method} ${s.request.host}${s.request.path}`]),
          e("span", { style: `color:${a.muted};` }, [`${s.executedChecks.length} checks`]),
          e("span", { style: `color:${u};text-transform:uppercase;font-size:10px;font-weight:700;` }, [s.status])
        ]));
      }), g.append(t);
    }
  };
  let V;
  const ce = (o) => {
    const l = D.Findings;
    l.replaceChildren();
    const g = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
    for (const r of o) g[r.severity] = (g[r.severity] ?? 0) + 1;
    const y = e("div", { style: "display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;gap:12px;flex-wrap:wrap;" });
    y.append(N(`Achados do Scanner (${o.length})`));
    const t = e("button", {
      style: `padding:5px 12px;font-size:11.5px;font-weight:600;border:1px solid ${a.border};border-radius:8px;cursor:pointer;background:${a.cardAlt};color:${a.muted};`
    }, ["Limpar"]);
    if (t.addEventListener("click", () => void n.backend.clearFindings()), y.append(t), l.append(y), o.length === 0) {
      l.append(L("Nenhum achado registrado ainda."));
      return;
    }
    const s = e("div", { style: "display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;" });
    for (const r of ["critical", "high", "medium", "low", "info"])
      g[r] > 0 && s.append(Ee(r, g[r]));
    l.append(s);
    const h = [...o].sort(
      (r, x) => (G[r.severity] ?? 9) - (G[x.severity] ?? 9) || x.detectedAt - r.detectedAt
    ), u = e("div", {
      style: "display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px;align-items:start;"
    }), b = e("div"), A = e("aside", {
      style: `background:${a.card};border:1px solid ${a.border};border-radius:12px;padding:16px;min-height:130px;white-space:pre-wrap;overflow-wrap:anywhere;`
    }), c = h.find((r) => r.id === V);
    c ? A.append(
      e("h3", { style: "margin:0 0 10px;font-size:15px;" }, [c.name]),
      be(c.severity),
      e("span", { style: `display:inline-block;margin-left:8px;color:${a.muted};font-size:11px;` }, [`Validação: ${c.validationStatus}`]),
      e("p", { style: `color:${a.muted};font-size:12px;` }, [
        `${c.checkID} · ${c.host ?? ""}${c.path ?? ""}`
      ]),
      e("div", { style: `font-size:12.5px;line-height:1.55;color:${a.text};` }, [
        c.description || "Sem detalhes fornecidos pelo check."
      ])
    ) : A.append(L("Selecione um achado para ver o que foi detectado e por quê."));
    for (const r of h) {
      const x = w[r.severity] ?? w.info, z = e("button", {
        type: "button",
        style: `display:block;width:100%;text-align:left;cursor:pointer;background:${V === r.id ? a.cardAlt : a.card};border:1px solid ${V === r.id ? x : a.border};border-left:4px solid ${x};border-radius:10px;padding:11px 14px;margin-bottom:9px;`
      });
      z.addEventListener("click", () => {
        V = r.id, ce(o);
      }), z.append(
        e("div", { style: "display:flex;gap:9px;align-items:center;margin-bottom:5px;" }, [
          be(r.severity),
          e("span", { style: `font-size:10px;color:${a.muted};` }, [r.validationStatus]),
          ...Je(r).isHighlight ? [e("span", { style: `font-size:9px;font-weight:700;color:${a.accent};` }, ["HIGHLIGHT"])] : [],
          e("strong", { style: `font-size:13px;color:${a.text};` }, [r.name])
        ]),
        e("div", { style: `font-size:11.5px;color:${a.muted};font-family:ui-monospace,monospace;` }, [
          `${r.checkID} · ${r.host ?? ""}${r.path ?? ""}`
        ])
      ), b.append(z);
    }
    u.append(b, A), l.append(u);
  }, ye = async () => {
    const o = D.Cobertura;
    o.replaceChildren(), o.append(N("Cobertura por superfície"));
    const l = await n.backend.getCoverage(), g = Ie(l);
    for (const [t, s] of Object.entries(g))
      o.append(e("div", { style: `padding:8px 10px;border-bottom:1px solid ${a.border};font-size:12px;color:${a.muted};` }, [`${t}: ${s}`]));
    const y = e("div", { style: "display:grid;gap:6px;margin-top:12px;" });
    for (const t of l)
      y.append(e("div", { style: `display:flex;justify-content:space-between;gap:12px;padding:8px 10px;border:1px solid ${a.border};border-radius:7px;font-size:11.5px;color:${a.muted};` }, [
        e("span", {}, [t.surface]),
        e("strong", {}, [t.status])
      ]));
    o.append(y);
  };
  let U = [], f;
  const ke = [
    { id: "passive", label: "Passivo", detail: "Analisa somente o tráfego capturado. O menu não inicia requests ativos." },
    { id: "light", label: "Leve", detail: "Poucos payloads, crawl de um nível e baixo volume de requests." },
    { id: "medium", label: "Médio", detail: "Cobertura equilibrada; crawl de dois níveis e wordlist limitada." },
    { id: "aggressive", label: "Agressivo", detail: "Corpus completo atual; crawl de três níveis com limites definidos." },
    { id: "try-harder", label: "Try Harder", detail: "Amplia o crawl para quatro níveis, 80 links e 120 pontos de teste." },
    { id: "bug-bounty", label: "Bug Bounty", detail: "Amplia o crawl para cinco níveis, 120 links e 200 pontos de teste." }
  ], B = () => {
    const o = D.Scan;
    o.replaceChildren(), o.append(N("Perfil de scan"), e("p", { style: `color:${a.muted};font-size:12px;margin:0 0 14px;` }, [
      "Escolha o volume antes de iniciar o scan pelo menu da request. Os limites valem para novos scans."
    ]));
    const l = e("div", { style: "display:flex;gap:14px;flex-wrap:wrap;margin:0 0 18px;" });
    ((s, h, u, b, A) => {
      const c = e("label", { style: `display:grid;gap:6px;min-width:170px;color:${a.muted};font-size:12px;` }, [s]), r = e("input", {
        type: "number",
        min: String(u),
        max: String(b),
        step: "1",
        value: String(A),
        style: `background:${a.card};color:${a.text};border:1px solid ${a.border};border-radius:8px;padding:9px 11px;`
      });
      r.addEventListener("change", () => {
        const x = Number(r.value);
        if (!Number.isInteger(x) || x < u || x > b || !f) {
          r.value = String(A);
          return;
        }
        n.backend.updateUserConfig({ defaults: { ...f.defaults, [h]: x } }).then((z) => {
          f = z, B();
        }).catch(() => {
          r.value = String(A);
        });
      }), c.append(r), l.append(c);
    })("Threads (checks simultâneos)", "concurrentChecks", 1, 4, (f == null ? void 0 : f.defaults.concurrentChecks) ?? 1), o.append(l), o.append(e("p", { style: `color:${a.muted};font-size:11.5px;margin:0 0 14px;` }, ["O perfil escolhido define o volume e a profundidade; Threads controla apenas checks simultâneos."]));
    const y = e("label", { style: `display:flex;align-items:flex-start;gap:9px;margin:0 0 18px;color:${a.text};font-size:12px;` }), t = e("input", { type: "checkbox" });
    t.checked = (f == null ? void 0 : f.defaults.allowLoginSqlProbes) ?? !1, t.addEventListener("change", () => {
      f && n.backend.updateUserConfig({ defaults: { ...f.defaults, allowLoginSqlProbes: t.checked } }).then((s) => {
        f = s, B();
      }).catch(() => {
        t.checked = (f == null ? void 0 : f.defaults.allowLoginSqlProbes) ?? !1;
      });
    }), y.append(t, e("span", {}, ["Testar SQLi em formulários de login POST (até 4 tentativas por campo; usa credenciais sintéticas). Pode acionar bloqueio por rate limit."])), o.append(y);
    for (const s of ke) {
      const h = (f == null ? void 0 : f.scanMode) === s.id, u = e("button", {
        type: "button",
        style: `display:block;width:100%;text-align:left;padding:13px 15px;margin-bottom:8px;border-radius:10px;cursor:pointer;background:${h ? a.accentSoft : a.card};border:1px solid ${h ? a.accent : a.border};color:${a.text};`
      });
      u.append(
        e("strong", { style: `display:block;font-size:13px;color:${h ? a.accent : a.text};` }, [s.label, h ? " · selecionado" : ""]),
        e("span", { style: `display:block;margin-top:4px;font-size:11.5px;color:${a.muted};` }, [s.detail])
      ), u.addEventListener("click", () => {
        n.backend.updateUserConfig({ scanMode: s.id }).then((b) => {
          f = b, B();
        });
      }), o.append(u);
    }
  };
  let H = "";
  const F = () => {
    const o = D.Checks;
    o.replaceChildren();
    const l = U.filter((u) => u.type === "active"), g = U.filter((u) => u.type === "passive"), y = e("div", { style: "display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px;flex-wrap:wrap;" });
    y.append(N(`Checks Registrados (${U.length})`));
    const t = e("input", {
      value: H,
      placeholder: "Filtrar checks…",
      style: `padding:6px 11px;font-size:12.5px;border:1px solid ${a.border};border-radius:8px;background:${a.bg};color:${a.text};min-width:200px;outline:none;`
    });
    t.addEventListener("input", () => {
      H = t.value.toLowerCase(), F(), t.focus();
    }), y.append(t), o.append(y);
    const s = e("div", { style: "display:flex;gap:8px;margin-bottom:14px;" }, [
      e("span", { style: `font-size:11.5px;color:${w.high};background:rgba(251,146,60,.12);border:1px solid rgba(251,146,60,.3);border-radius:7px;padding:3px 10px;` }, [`${l.length} ativos`]),
      e("span", { style: `font-size:11.5px;color:${a.blueText};background:rgba(59,130,246,.12);border:1px solid rgba(59,130,246,.3);border-radius:7px;padding:3px 10px;` }, [`${g.length} passivos`])
    ]);
    o.append(s), o.append(e("p", { style: `color:${a.muted};font-size:11.5px;margin:0 0 13px;` }, [
      "Use a caixa à direita para habilitar cada check. Alterações valem para novos scans."
    ]));
    const h = (u, b, A) => {
      const c = b.filter((x) => !H || x.name.toLowerCase().includes(H) || x.id.toLowerCase().includes(H) || x.tags.some((z) => z.includes(H))).sort((x, z) => x.name.localeCompare(z.name));
      if (c.length === 0) return;
      o.append(e("div", { style: `font-size:11px;font-weight:700;color:${A};text-transform:uppercase;letter-spacing:.05em;margin:4px 0 8px;` }, [`${u} (${c.length})`]));
      const r = e("div", { style: `background:${a.card};border:1px solid ${a.border};border-radius:12px;overflow:hidden;margin-bottom:16px;` });
      c.forEach((x, z) => {
        var ue;
        const K = e("div", {
          style: `display:flex;align-items:center;gap:11px;padding:9px 14px;${z > 0 ? `border-top:1px solid ${a.border};` : ""}`
        });
        K.append(
          e("span", { style: `width:7px;height:7px;border-radius:50%;background:${A};flex:none;` }),
          e("span", { style: `font-size:12.5px;color:${a.text};flex:1;` }, [x.name]),
          ...[...x.severities].sort((Z, ee) => (G[Z] ?? 9) - (G[ee] ?? 9)).map((Z) => e("span", {
            style: `width:9px;height:9px;border-radius:50%;background:${w[Z] ?? w.info};flex:none;`,
            title: Z
          }))
        );
        const M = x.type === "active" ? f == null ? void 0 : f.activeOverrides : f == null ? void 0 : f.passive.overrides, me = ((ue = M == null ? void 0 : M[x.id]) == null ? void 0 : ue.enabled) !== !1, _ = e("input", {
          type: "checkbox",
          checked: me,
          title: `${me ? "Desativar" : "Ativar"} ${x.name}`,
          style: `margin-left:12px;accent-color:${a.accent};cursor:pointer;`
        });
        _.addEventListener("change", () => {
          if (!f) return;
          const Z = { ...M, [x.id]: { enabled: _.checked } }, ee = x.type === "active" ? { activeOverrides: Z } : { passive: { ...f.passive, overrides: Z } };
          n.backend.updateUserConfig(ee).then((we) => {
            f = we, F();
          });
        }), K.append(_), r.append(K);
      }), o.append(r);
    };
    h("Ativos", l, w.high), h("Passivos", g, a.blueText);
  }, Se = (o) => {
    const l = D.Logs;
    l.replaceChildren(), l.append(N("Tráfego do scan"), e("p", {
      style: `color:${a.muted};font-size:12px;margin:0 0 14px;`
    }, ["Últimas 200 requests por sessão. A lista mostra método, host, path, status, tamanho e duração; não armazena corpos nem query strings."]));
    const g = o.flatMap((t) => (t.requestLogs ?? []).map((s) => ({ session: t, log: s }))).sort((t, s) => s.log.at - t.log.at || s.log.id - t.log.id).slice(0, 200);
    if (g.length === 0) {
      l.append(L("Nenhuma request ativa registrada. Inicie um scan e acompanhe os probes aqui."));
      return;
    }
    const y = e("div", { style: `background:${a.card};border:1px solid ${a.border};border-radius:12px;overflow:hidden;` });
    g.forEach(({ session: t, log: s }, h) => {
      const u = s.status === "completed" ? a.greenText : s.status === "failed" ? w.high : a.accent, b = e("div", { style: `padding:10px 14px;${h ? `border-top:1px solid ${a.border};` : ""}` });
      b.append(
        e("div", { style: "display:flex;align-items:center;gap:9px;flex-wrap:wrap;" }, [
          e("strong", { style: `font-size:11px;color:${u};font-family:ui-monospace,monospace;` }, [s.method]),
          e("span", { style: `color:${a.text};font-size:12px;font-family:ui-monospace,monospace;overflow-wrap:anywhere;flex:1;` }, [`${s.host}${s.path}`]),
          e("span", { style: `color:${u};font-size:11px;font-weight:700;` }, [
            s.status === "pending" ? "AGUARDANDO" : s.status === "failed" ? s.error ?? "FALHOU" : `HTTP ${s.responseCode ?? "?"}`
          ])
        ]),
        e("div", { style: `color:${a.faint};font-size:10.5px;margin-top:4px;` }, [
          `${new Date(s.at).toLocaleTimeString()} · ${t.id} · ${s.checkID}` + (s.status === "completed" ? ` · ${s.responseBytes ?? 0} bytes · ${s.durationMs ?? 0} ms` : s.durationMs !== void 0 ? ` · ${s.durationMs} ms` : "")
        ])
      ), y.append(b);
    }), l.append(y);
  };
  (async () => {
    try {
      [U, f] = await Promise.all([n.backend.getChecks(), n.backend.getUserConfig()]), F(), B();
    } catch (o) {
      D.Checks.append(L(`Falha ao carregar checks pelo backend: ${ge(o)}`));
    }
  })();
  let Y = 0, pe = !1, $;
  const R = async () => {
    if (!pe)
      try {
        const [o, l, g] = await Promise.all([
          n.backend.getScanSessions(),
          n.backend.getQueueTasks(),
          n.backend.getFindings()
        ]);
        he(o, l), Y = 0, E === "Dashboard" && ve(o, l), E === "Findings" && ce(g), E === "Logs" && Se(o);
      } catch (o) {
        Y += 1, De(Y) && (pe = !0, $ !== void 0 && clearInterval($), S.textContent = `Backend indisponível: ${ge(o)}`, S.style.color = w.high, k.style.borderLeftColor = w.high, O.textContent = "Polling interrompido. Revise os logs do Caido e reinstale o plugin.");
      }
  };
  return R(), $ = setInterval(() => void R(), 1500), ie("Dashboard"), d;
}
function Re(n) {
  n.backend.onEvent("highlight", (p) => {
    n.graphql.updateRequestMetadata({
      id: p.requestID,
      input: { color: p.color }
    }).catch(() => {
    });
  });
  const d = Ne(n);
  n.navigation.addPage(fe, { body: d }), n.sidebar.registerItem("OffensIA Scanner", fe, { icon: "fas fa-radiation" }), n.commands.register(ae, {
    name: "Scan with OffensIA",
    group: "OffensIA Scanner",
    run: (p) => {
      const m = p.type === "RequestRowContext" ? p.requests.map((i) => i.id) : p.type === "RequestContext" && "id" in p.request ? [p.request.id] : [];
      if (m.length === 0) {
        n.window.showToast("Envie ou salve a request antes de iniciar o scan.", { variant: "error" });
        return;
      }
      n.backend.startActiveScan(m).then(
        () => n.window.showToast("OffensIA active scan started", { variant: "success" }),
        (i) => n.window.showToast(
          `OffensIA scan blocked: ${i instanceof Error ? i.message : String(i)}`,
          { variant: "error" }
        )
      );
    }
  }), n.menu.registerItem({
    type: "RequestRow",
    commandId: ae,
    leadingIcon: "fas fa-radiation"
  }), n.menu.registerItem({
    type: "Request",
    commandId: ae,
    leadingIcon: "fas fa-radiation"
  });
}
export {
  Re as init
};
