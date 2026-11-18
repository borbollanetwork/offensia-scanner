# OffensIA Scanner 3.1.1 — arquitetura e lacunas

Estado auditado: 2026-11-17. Fonte: `packages/` do projeto, sem teste ativo em terceiros.

## Inventário

- `shared`: configuração, tipos de findings, motor, OOB, browser, identidades, lab, payloads e cobertura.
- `engine`: `defineCheck`, scheduler global de requests, política de escopo, concorrência, timeouts, rate/backoff e circuit breaker.
- `backend`: checks, descoberta, evidência, OOB, browser CDP, WebSocket, raw HTTP, advisories, payload forge e findings.
- `frontend`: Dashboard, Findings, Checks, Scan, Cobertura, Logs e Sobre.

O scan ativo recebe IDs de requests salvas. O engine executa checks por request e descoberta parametrizada limitada. Código-fonte fora do array `checks` não conta como cobertura executada.

## Fluxo principal

`request salva → validação de escopo → checks da seed → content-discovery → fila limitada de URLs parametrizadas → checks contextuais → baseline/controle/oráculo → evidência/cobertura → highlight/finding`

A fila preserva o limite global de requests e o scope do Caido. O perfil controla orçamento e alvos descobertos. O scheduler controla requests por host, delay, `Retry-After`, timeouts e parada por latência/`5xx`.

## Componentes do motor

### Scheduler e segurança

- `RequestPolicy`: cap global, delay por host, backoff e circuit breaker.
- `registry`: cria SDK com escopo por check e registra requests, duração, falhas e progresso.
- `RequestSpec` oficial para HTTP normal; `net` apenas para raw desync em lab. Raw TLS é recusado porque o módulo `tls` não existe no QuickJS do Caido.
- `coverage`: células explícitas por superfície e estado, sem converter ausência de sinal em segurança comprovada.

### Evidência e Payload Forge

- `baseline`: normaliza conteúdo dinâmico sem apagar marcadores.
- `EvidenceBuilder`: controle negativo, sonda, oráculo e estado de validação.
- `payloads`: variantes por encoding, parser, método, content-type, identidade e canal. O gerador é determinístico por seed e não envia tráfego.
- `sanitizeText`: preserva dados completos nos Findings locais; redação somente com `mode: "export"`.

### OOB/OAST

- `DnshookProvider`: criação automática do token por `POST /token`, zona `<uuid>.dnshook.site` reutilizada por configuração, `/token/<uuid>/requests`, `Api-Key` opcional, polling serializado, health check via Cloudflare DoH, eventos DNS exatos e `Retry-After`.
- `GenericJsonProvider`: JSON em `data` ou `events` com `type`, `hostname`, `created_at`; HTTPS obrigatório fora de localhost.
- Callbacks provam interação, não automaticamente RCE, exfiltração ou acesso interno. Ausência de callback é `inconclusive`.

### Browser e protocolos

- `BrowserService`: Chromium do sistema via CDP e WebSocket próprio sobre `net`, perfil temporário, origens allowlisted e cleanup de processo/perfil.
- `WebSocketClient`: handshake, mensagens e origem limitados a `ws://`; `wss://` é recusado por indisponibilidade do runtime.
- `RawHttpClient`: bytes exatos para desync em lab, sem conexão fora da allowlist; raw TLS é recusado explicitamente.
- Não há download de browser ou Playwright no pacote.

### RichFaces

- `/DATA/` e `do`: stream Java → zlib → Base64 URL64 `+→-`, `/→.`, `=→_`, padding keep/strip e variante `!` detectada.
- Oráculo de três estados: `decrypt`, `readObject` e callback URLDNS.
- URLDNS canônico preserva `hashCode=-1`; CC6 offline exige marcador e saída `whoami` na mesma janela.
- `jsf_tree_64` usa GZIP/Base64. POST exige formulário novo e mesma origem. Campos pareados têm matriz A/B/AB.

### Findings e highlight

- Findings técnicos distinguem `informational`, `suspected`, `validated`, `exploitable`, `false-positive` e `inconclusive`.
- `java4shell-exposure` é um check passivo de zero requests: analisa somente a request/response já observada, redige valores Base64 e nunca excede `suspected`. A confirmação local bounded fica no lab offline `lab/java4shell/` (fora do pacote), documentada em `docs/JAVA4SHELL.md`.
- `highlightRequest` atualiza `RequestMetadata.color` no frontend e cria Finding nativo `[HIGHLIGHT]` com `validationStatus=informational`, request ID, check e dedupe por request/check/estágio.
- Highlight não altera nem substitui a conclusão técnica da vulnerabilidade.

## Fases entregues

| Fase | Estado | Evidência |
| --- | --- | --- |
| Fundamentos compartilhados | Entregue | Tipos, normalização e defaults sem segredos |
| Scheduler e política | Entregue | Cap, delay, backoff, circuit breaker e escopo testados |
| Evidência e OOB | Entregue | Baseline, controle, oráculo, health check e correlação |
| Browser e protocolos | Entregue | CDP real, WebSocket e raw local com cleanup |
| Payload Forge | Entregue | >1.000 variantes únicas por seed |
| 33 famílias + RichFaces | Entregue | Registro único e testes por oráculo |
| Frontend Cobertura | Entregue | Sem aba Motor; OOB automático e highlights |
| Documentação/build | Em validação final | 156 testes, typecheck e artefato versionado |

## Riscos técnicos restantes

1. Algumas famílias dependem de fixtures reais do operador; sem elas, o resultado deve ser `blocked` ou `inconclusive`, não `tested_negative`.
2. Desync, CC6 e upload executável permanecem lab-gated; ativá-los em produção exige política e cleanup verificados.
3. O scanner não deve afirmar cobertura completa de todos os parsers, estados e variantes de um alvo. A matriz registra limites e pré-condições.
4. DNSHook, Cloudflare e resolvers recebem nomes de controle/callbacks. Apenas marcadores podem ser enviados; dados reais nunca entram em labels DNS.
5. Dados completos permanecem nos Findings do projeto. Compartilhar exports exige revisão de segredos e PII.
6. Benchmark com alvos públicos não foi executado. Eficácia é medida por testes locais e não por afirmação de cobertura total.

## Próximas melhorias candidatas

- Mais fixtures RichFaces 3.x/4.x e codecs alternativos em laboratório.
- Paginação OOB para zonas com alto volume.
- Expansão de source maps e browser para SPAs complexas.
- Matriz de autorização mais rica por tenant/propriedade/canal e relatórios exportáveis sanitizados.
- Benchmark de precisão/recall em Juice Shop/WebGoat e corpus local adicional.
