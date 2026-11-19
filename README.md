# ◉ OffensIA Scanner

**Visibilidade contínua. Validação dirigida. Evidência antes de severidade.**

## Autoria e manutenção

O autor do OffensIA Scanner é **Renato Borbolla**. Quem editar, corrigir ou ampliar o plugin deve preservar os dados de autoria no `caido.config.ts`, no manifesto do pacote e nesta documentação:

- Nome: **Renato Borbolla**
- E-mail: `borbolla@simulacaoadversarial.com`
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

## Motor 3.1.3

A versão 3.1.3 traz, sobre a 3.1.1, o port das features da linha 2.x para a 3.x (detalhes no `CHANGELOG.md`):

- **Motor de RCE ampliado:** `spring4shell-passive` e `spring4shell-jsp-proof` (opt-in), `jsf-deser-active-triage`/`-dns-proof`/`-rce-proof` (OOB), além de `text4shell`, `log4shell` e o `rce-recon` benigno.
- **Investigação profunda a partir de um achado:** encadeia os proofs opt-in com gate de DNS confirmado e opt-in explícito.
- **Modelo de findings:** agrupamento de ocorrências por request, classificação (possibilidade × confirmado com severidade sugerida), publicação nativa por host, coloração do HTTP History, confirmação manual e enumeração de requests por host.

A base da 3.1.1 (avaliação passiva de Java4Shell e o scanner ofensivo das versões anteriores) é preservada:

- **`java4shell-exposure`** — check passivo de zero requests: mapeia superfícies de entrada Base64 (Authorization, cookies, query, form, JSON, SAML) com valores redigidos, correlaciona evidência Java e runtime exato quando divulgado, e reporta no máximo `suspected`. Nenhuma request é enviada e nenhum trigger é executado; detalhes e limitações em `docs/JAVA4SHELL.md`.
- **Lab local `lab/java4shell/`** — probe bounded e runner A/B offline para confirmação local da propriedade bounded com controle `-XX:-UseBASE64Intrinsics`. O lab não faz parte do pacote do plugin e não interage com nenhum alvo.
- **33 famílias + RichFaces** com baseline, controle negativo, oráculo e cobertura explícita.
- **Payload Forge** determinístico por seed, gerando milhares de variantes sem exceder o orçamento do scan.
- **OOB/OAST automático** com provisionamento do token Webhook.site/DNSHook sob demanda e reutilização da mesma zona durante o scan, sem formulário de massa de teste.
- **Browser CDP real** para XSS, CORS, CSRF, clickjacking e fluxos federados, sem Playwright nem dependência `ws`.
- **WebSocket sobre `net`** para conexões `ws://`; `wss://` e raw TLS são recusados explicitamente porque o QuickJS do Caido não oferece o módulo `tls`.
- **RichFaces** com `/DATA/`, `do`, JSF, URL64, URLDNS canônico e CC6 separado de desserialização, usando compressão pura em JavaScript em vez de `node:zlib`.
- **Cobertura** no frontend para acompanhar células testadas, negativas, validadas e bloqueadas.
- **Highlight** no HTTP History com Finding correspondente `[HIGHLIGHT]`, sem alterar a validação técnica.

Não há aba Motor nem campos obrigatórios de configuração. O scan é iniciado diretamente pela request salva, e a infraestrutura OOB é criada pelo plugin somente quando um check compatível precisa dela. Uma API key de DNSHook continua opcional no Environment para contas que exigem autenticação; ela não é exibida.

## Instalação e uso

1. Importe o ZIP em **Plugins → Install Package**.
2. Defina o scope no Caido e escolha um perfil em **OffensIA Scanner → Scan**.
3. Ajuste checks individuais na aba **Checks**.
4. Clique com o botão direito na request e escolha **Plugins → OffensIA Scanner → Scan with OffensIA**.
5. Acompanhe **Dashboard**; abra **Findings** para revisar os sinais.

Os probes de SQLi em login POST são opcionais na aba Scan e ficam desligados por padrão. Eles usam credenciais sintéticas, fazem até quatro requests por campo e podem acionar bloqueio por rate limit. O achado é potencial: o plugin não confirma identidade autenticada. Formulários com CSRF de uso único podem exigir uma request salva no HTTP History.

O scan ativo e o crawler respeitam o scope do Caido. A aba Scan mostra apenas o controle numérico de threads de checks (1 a 4). O perfil determina o orçamento interno de tráfego e de alvos descobertos: Leve 600/5, Médio 2.500/20, Agressivo 5.000/50, Try Harder 8.000/75 e Bug Bounty 10.000/100. O Dashboard mostra requests enviadas e threads ativas. Findings de sensitive-discoverer e secrets-disclosure mostram os matches completos. Esses valores ficam no projeto do Caido e podem constar de exports; restrinja acesso ao projeto e saneie relatórios antes de compartilhar. O crawler segue links da mesma origem, com limites de profundidade e volume por perfil. Pause, Resume e Stop atuam entre etapas e requests; uma request em andamento pode terminar antes da parada.

## Burp Suite (extensão)

Além do plugin para Caido, o projeto inclui uma **extensão para o Burp Suite** em `burp/`, reimplementada na **Montoya API** (Java) — o Burp não roda o TypeScript do Caido, então os checks são reescritos. Cresce em ondas rumo ao alvo de 33 famílias. A **v0.5.0** cobre:

- **Assinaturas passivas:** segredos, banners de servidor/versão (nginx2root, triagem Java4Shell), desserialização JSF/Java, data-binding do Spring4Shell, **CORS** malconfigurado, **CSP fraco**, **clickjacking**, **HSTS ausente**, **mixed content**, **IP interno exposto**, **source map**, **JWT** (`alg:none`, sem `exp`, HMAC simétrico), **erro verboso/stack trace**, flags de cookie e headers de segurança ausentes, e dados sensíveis na URL.
- **Ativos in-band:** recon benigno de command injection (read-only), **SSTI**, **SQLi** (error-based, **boolean-based blind**, **time-based blind**), **NoSQL**, **LDAP**, **XPath**, **SSI**, **path traversal**, **CRLF**, **email header injection**, **open redirect**, **reflected XSS**, **host header injection**, **GraphQL introspection**, **CORS ativo**, **cache poisoning** (candidato) e **descoberta de arquivos/endpoints sensíveis** (`.git`, `.env`, Actuator, etc.).
- **Ativos out-of-band** via **Burp Collaborator:** **Log4Shell**, **Text4Shell**, **SSRF** e **XXE**.

Famílias que exigem browser, estado multi-request ou duas identidades (stored/DOM XSS, request smuggling, authz BOLA/BFLA, OAuth/SAML, CSRF, sessão/MFA, WebSocket, lógica de negócio/race, upload) ficam fora de um scan check stateless — cobertas pelo motor Caido ou teste manual.

Build com JDK 21+ e Gradle 7+ (`cd burp && gradle jar`) — ou `javac` direto (instruções em `burp/README.md`); instale o `.jar` em **Extensions → Add → Java**. A release da extensão Burp é publicada à parte (tag `burp-v0.5.0`), separada do pacote do Caido.

## Interpretação

O sensitive-discoverer analisa corpos de respostas em escopo, sem filtrar extensão ou Content-Type, até 5 MB por resposta. Isso cobre texto presente em HTML, JSON, JavaScript, XML, CSV, logs e arquivos servidos pelo alvo. Formatos comprimidos, cifrados ou com texto encapsulado exigem parser específico. O crawler continua limitado pelo perfil, scope e orçamento de requests; referências a subdomínios são apenas sinais e não ampliam o scope.

As regras foram selecionadas e adaptadas para JavaScript a partir de [Trendyol awesome-regex-list](https://github.com/Trendyol/awesome-regex-list), [Gitleaks](https://github.com/gitleaks/gitleaks) e dos conceitos de seção/refiner do [PortSwigger Sensitive Discoverer](https://github.com/PortSwigger/sensitive-discoverer). Magic bytes seguem a [Web Security Academy](https://portswigger.net/web-security/deserialization/exploiting). Um marcador de serialização não comprova deserialization insegura.

O pacote local `JavaDeserializationTools-main.zip` foi inspecionado estaticamente. Seus JARs são ponteiros Git LFS, sem binários executáveis no ZIP. O scanner usa assinaturas passivas de streams Java em bytes, Base64 e hex, inclusive em parâmetros URL-encoded. Não executa geradores de gadget nem testa RCE automaticamente.


**Sinal → hipótese → reprodução controlada → falsificação independente → impacto contextual.** Um match de regex, um banner ou um path acessível não confirma exploração. Checks automáticos não substituem validação manual de autorização e lógica de negócio.

## Histórico recente

- **3.1.1:** check passivo `java4shell-exposure` (CVE-2026-114938) de zero requests, lab local bounded em `lab/java4shell/` e documentação dedicada em `docs/JAVA4SHELL.md`.
- **3.1.0:** motor de RCE dividido por classe — validação ativa benigna para CVEs de injeção e detecção-só para CVEs de corrupção de memória.
- **3.0.4:** validação do artefato empacotado e interrupção do polling após três falhas, exibindo o erro real do backend.
- **3.0.3:** correção da resolução de `fflate` para `fflate/browser`, eliminando o erro `could not load module 'module'` no QuickJS.
- **3.0.2:** compatibilidade do backend com QuickJS/Caido, remoção da aba Motor e provisioning automático de DNSHook/Webhook durante o scan.
- **3.0.1:** exemplos de preenchimento e guia rápido na aba Motor, com orientação sobre campos opcionais, request IDs e laboratório.
- **3.0.0:** motor completo com 33 famílias + RichFaces, Payload Forge, OOB/DNSHook, browser CDP, WebSocket/raw HTTP, scheduler global, cobertura e highlight no HTTP History.

- **2.0.3:** banner em três áreas, radar maior, apresentação do OffensIA MCP e marca Caido.

- **2.0.2:** banner com visual de radar e fluxo de descoberta, validação e evidência.

- **2.0.1:** valores completos nos findings de dados sensíveis; detecção passiva de streams Java URL-encoded e hex; pacote Java revisado sem executar JARs.

- **1.7.0:** somente Threads como controle numérico; orçamento interno por perfil; status de validação separado da severidade; dedupe por path.

- **1.6.0:** URLs parametrizadas descobertas entram em fila limitada e passam por sete checks de injeção; amostras sensíveis mascaradas. Inventário e lacunas em `SCANNER-ARCHITECTURE.md` e `COVERAGE.md`.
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

O histórico completo está em `CHANGELOG.md` no código-fonte.

---

Advanced passive and active vulnerability scanner plugin for [Caido](https://caido.io), built on the architecture of the [community scanner](https://github.com/caido-community/scanner) and expanded with detection logic derived from PayloadsAllTheThings, InternalAllTheThings, HackTricks, and field pentest knowledge.

## Architecture

Monorepo (pnpm workspaces):

```
packages/
  shared/    shared types (Severity, Finding, CheckMetadata, config, session)
  engine/    step-based check execution engine (defineCheck, continueWith, done)
  backend/   check registry, passive/active scan orchestration, API, checks/
  frontend/  dashboard, findings, checks, perfis e menu de request
```

### How a check works

Each check is a folder under `packages/backend/src/checks/<id>/index.ts` using the
step-based state machine from the engine:

```ts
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
```

- **Passive checks** run automatically on in-scope proxied responses.
- **Active checks** run on demand via the request context menu ("Scan with OffensIA").
- Payload volume scales with `context.config.aggressivity` (low / medium / high).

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

**RichFaces:** `/DATA/`, `do`, `jsf_tree_64`, streams em formulários, URL64,
padding, URLDNS canônico, CC6 com marcador + saída e isolamento A/B.

Checks que leem arquivos reais, credenciais de metadata, fazem DoS, brute force,
overwrite ou exfiltração de dado real não são registrados para execução automática.
Desync, CC6 e upload executável permanecem lab-gated com canários e limites explícitos.

The Scan tab selects one of six profiles. The Checks tab enables individual
checks for new scans. Pause and Resume suspend new steps and requests; Stop
cancels after any request already in flight returns.

Content discovery reads `robots.txt` and `sitemap.xml`, follows same-origin HTML
links within depth/path caps, and scans fetched response bodies for sensitive
signals. A listed or reachable path alone is not a confirmed vulnerability.

## Build

```bash
pnpm install
pnpm build        # produces plugin_package.zip
```

Install the resulting `dist/plugin_package.zip` in Caido via Plugins → Install Package.

> Only run active checks against targets you are authorized to test.
