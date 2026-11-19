# Changelog

## 3.1.3 — 2026-11-19

- Investigação profunda a partir de um achado (port do v2.0.x, fase 1): `apiGetFindingInvestigation`/`apiStartFindingInvestigation` encadeiam os proofs opt-in — Spring4Shell JSP; JSF triagem → DNS → RCE. A prova de comando JSF é travada por uma confirmação DNS específica da request **e** opt-in explícito; crawling/discovery ficam desligados. `ScanConfig` ganha `allowCrawling`/`allowDirectoryBruteforce`; `apiStartActiveScan` aceita seleção de checks por scan. A aba Findings ganha o bloco "Investigação profunda" com botões de etapa.
- Modelo de findings do v2.0.x (fase 2): findings agrupam ocorrências por request (e cookies afetados) numa única entrada; a classificação separa possibilidades (informativo + severidade sugerida) de vulnerabilidades confirmadas, e apenas confirmados são publicados nos Findings nativos do Caido, agrupados por host (`reporterForFinding` + dedupe por id). `HistoryHighlightStore` colore o HTTP History pela maior severidade verificada da request. `apiConfirmFinding` confirma manualmente (publica + colore todas as ocorrências); `apiGetHostRequests` enumera requests em escopo por host com paginação. A aba Findings mostra a severidade sugerida, o número de ocorrências e um botão "Confirmar como vulnerabilidade". A coloração do History depende da API GraphQL de metadados do Caido em execução.

## 3.1.2 — 2026-11-18

- Porta do motor de RCE da linha de distribuição v2.0.x para o monorepo 3.x (reconstruído a partir do bundle compilado e re-autorado para a engine deste repositório), trazendo checks que o 3.x não tinha:
  - `spring4shell-passive` (CVE-2022-22965): watch passivo que sinaliza parâmetros cujo nome alcança `class.module.classLoader` (e a cadeia de propriedades do AccessLogValve do Tomcat) em tráfego de query/form. Candidato `info`/`suspected`; não envia requests nem copia valores de parâmetro para o finding.
  - `spring4shell-jsp-proof` (CVE-2022-22965): prova ativa com opt-in explícito de escrita por scan. Grava um JSP somente-marcador (sem sink de comando — sem `Runtime.exec`, sem parâmetro `cmd`), verifica a execução e restaura best-effort as configurações comuns de access-log. Mapeado para `exploitable`.
  - `jsf-deser-active-triage`: follow-up ativo que re-busca uma página de formulário same-origin para confirmar que o campo de view-state JSF continua exposto. Informativo, sem payload.
  - `jsf-deser-dns-proof`: injeta um gadget URLDNS em `jsf_tree_64` e confirma a desserialização server-side por um callback OOB de DNS único. Mapeado para `validated`; pula com elegância quando o OOB não está configurado.
  - `jsf-deser-rce-proof` (CommonsCollections6): opt-in explícito por scan **e** um DNS-proof armazenado para o mesmo alvo; roda um `whoami` fixo e exfiltra apenas um rótulo de identidade DNS-safe por OOB. Mapeado para `exploitable`.
- `apiStartActiveScan` ganha seleção de checks por scan opcional com gates de opt-in (escrita JSP do Spring4Shell / RCE do JSF); o comportamento é inalterado quando nenhuma seleção é passada. Os proofs OOB usam o provider OOB do monorepo (`config.motor.oob`). O encoding dos gadgets é puro (base64 próprio + bloco gzip "stored"), mantendo o bundle do backend livre de builtins do Node.

## 3.1.1 — 2026-11-18

- Adiciona `java4shell-exposure` (CVE-2026-114938, heap overflow do intrinsic de decode Base64 AVX-512 do OpenJDK): check passivo de zero requests que mapeia superfícies de entrada Base64 redigidas e evidência Java, reportando no máximo `suspected` — nunca validated/exploitable; nenhum trigger é enviado ao alvo.
- Adiciona lab local e offline em `lab/java4shell/` (probe bounded + runner A/B) para confirmação local da propriedade bounded — out-of-bounds write de exatos 62 bytes além do output lógico, dentro de um destination array controlado pelo próprio probe — com controle mitigado `-XX:-UseBASE64Intrinsics`. O runner usa somente o JDK local do operador, não aceita alvo nem payload, e nenhum artefato do lab entra no pacote do plugin.
- Documentação dedicada em `docs/JAVA4SHELL.md` com fontes primárias, estados passivos seguros, uso do runner, mitigações e limitações explícitas. Atualiza manifest e documentação para 3.1.1.

## 3.1.0 — 2026-11-18

- Adiciona motor de RCE alta/crítica com política dividida por classe de vulnerabilidade: CVEs de injeção recebem validação ativa benigna; CVEs de corrupção de memória recebem somente detecção (sem trigger, para não causar DoS destrutivo).
- `java4shell-detection` (CVE-2026-114938, heap overflow do Base64 AVX-512 do OpenJDK): fingerprint passivo de stack JVM; detecção-só, nunca explora. `nginx2root-detection` (cluster CVE-2026-123007, Xint Nov/2026): faixa de versão do banner `Server` 1.9.5–1.31.8 (corrigido em 1.31.9); detecção-só.
- `text4shell` (CVE-2022-42889): confirmação via callback OOB benigno (`${url:...}`, sem `${script:...}`). `spring4shell` (CVE-2022-22965): diferencial de status 400 na ligação `class.module.classLoader`, sem escrever webshell.
- `rce-recon`: sobre injeção de comando com eco in-band, executa apenas reconhecimento read-only (hostname, IP interno/externo, diretórios) entre marcadores; nenhuma escrita.
- Reescreve `log4shell` de `ldap://127.0.0.1` para callback OOB real de JNDI em parâmetros e headers (CRITICAL/validated), com assinatura in-band como candidato HIGH/suspected.
- Consolida a estabilização do runtime QuickJS do Caido: backend sem builtins Node, sockets crus e navegador headless neutralizados, utilitários puro-JS de bytes/criptografia.
- Documento de pesquisa em `docs/RCE-ENGINE-CVE-RESEARCH.md`. 168 testes, typecheck e bundle sem builtins Node. Atualiza manifest e documentação para 3.1.0.

## 3.0.4 — 2026-11-18

- Adiciona validação do backend empacotado e do ZIP versionado, restringindo imports aos módulos suportados pelo QuickJS do Caido e verificando manifest, autoria e igualdade dos artefatos.
- Interrompe o polling do frontend após três falhas consecutivas do backend, apresentando a mensagem de erro real em vez de um loop infinito de reconexão.
- Exibe falhas reais de carregamento dos checks na aba correspondente.
- Atualiza manifest e documentação para 3.0.4.

## 3.0.3 — 2026-11-18

- Corrige a resolução de `fflate` para `fflate/browser`, removendo do bundle o `createRequire` de `module` e o shim de `worker_threads` que impediam o backend de iniciar no Caido.
- Adiciona teste de regressão exigindo que todos os imports de compressão usem a variante browser e mantém RichFaces/GZIP sem alteração comportamental.
- Atualiza manifest e documentação para 3.0.3.

## 3.0.2 — 2026-11-17

- Corrige a inicialização do backend no runtime QuickJS do Caido, removendo os imports de `ws`, `tls` e `node:zlib` que impediam a conexão.
- Implementa WebSocket `ws://` sobre `net`, com handshake, frames, fragmentação e ping/pong; recusa explicitamente `wss://` e raw TLS por ausência de suporte no runtime.
- Substitui a compressão Node por `fflate`, preservando RichFaces e o limite de descompressão.
- Remove a aba Motor e provisiona automaticamente um token Webhook.site/DNSHook sob demanda, reutilizando a zona durante o scan e sem campos de massa de teste.
- Adiciona testes de regressão para compatibilidade, provisioning e interface; valida 156 testes, typecheck, lint e carregamento do backend empacotado.
- A importação no app exige usuário autorizado; a tentativa com a conta convidada da API local foi recusada com `PERMISSION_DENIED` e não foi contornada.

## 3.0.1 — 2026-11-17

- Adiciona placeholders com exemplos fictícios e dicas persistentes em todos os campos da aba Motor.
- Inclui quadro Configuração rápida com o mínimo para scan básico, localização de request IDs e aviso de segurança do laboratório.
- Associa dicas aos campos com `aria-describedby` e preserva a configuração existente do motor.
- Atualiza versão do manifest e documentação para 3.0.1.

## 3.0.0 — 2026-11-17

- Implementa o motor completo com 33 famílias de vulnerabilidades e módulo dedicado RichFaces.
- Adiciona scheduler global com cap, delay por host, backoff, circuit breaker, timeouts e escopo efetivo.
- Introduz Payload Forge determinístico com milhares de variantes por encoding, parser, método, content-type, identidade e canal.
- Integra OOB/DNSHook e JSON genérico com health check, correlação exata e rate limiting.
- Adiciona browser CDP real para XSS, CORS, CSRF e clickjacking, WebSocket e raw HTTP em lab.
- Implementa RichFaces `/DATA/`, `do`, JSF, URL64, padding, URLDNS canônico e CC6 separado de desserialização/RCE.
- Entrega baseline, controle negativo, oráculos, perturbação e cobertura por superfície para todas as famílias.
- Adiciona áreas Motor e Cobertura no frontend, identidades por request ID e highlight com Finding `[HIGHLIGHT]` deduplicado.
- Atualiza README, arquitetura, playbook e matriz de cobertura. Preserva autoria original de Renato Borbolla.
- Valida 126 testes, typecheck dos quatro pacotes e build em `dist/offensia-scanner-v3.0.0.zip` e `dist/plugin_package.zip`.

## 2.0.3 — 2026-11-17

- Ocupa o centro do banner com uma apresentação do OffensIA MCP e link para o projeto.
- Amplia o radar e adiciona detalhes visuais de descoberta, validação e evidência.
- Inclui a marca original do Caido no rodapé do banner, com identificação de plugin comunitário.
- Ajusta a grade do banner para larguras menores.
- Dashboard mostra apenas sessões ativas em andamento e um gráfico de vulnerabilidades confirmadas por severidade.
- Findings separa possibilidades informativas de vulnerabilidades confirmadas. Confirmação manual exige criticidade e descrição da reprodução; somente confirmadas são publicadas nos Findings nativos do Caido.
- Logs registra chamadas dos checks ativos e passivos, com paginação e ID da request; o envio solicita persistência no banco do Caido.
- Teste isolado no Caido 0.59.1: a request gerada pelo check apareceu em **Search** ao habilitar a origem **Plugin**, mas não em **HTTP History**. A interface de Logs agora indica esse caminho.
- Checks podem marcar uma prova automática com `validationStatus: "confirmed"`; o bundle recebido não possui tal marcação, portanto seus achados começam informativos até validação manual.

## 2.0.2 — 2026-11-16

- Redesenha o banner com radar animado, pontos de sinal e etapas de descoberta, validação e evidência.
- Adiciona suporte a `prefers-reduced-motion` para desativar a animação do radar.
- Exige seleção explícita de checks antes de cada scan ativo; seleção vazia não inicia tráfego.
- Separa crawling e descoberta por wordlist em opções independentes, desligadas ao abrir o diálogo.
- Move o opt-in de probes SQLi em login POST para cada execução.
- Isola findings por troca de projeto, cancela checks passivos em andamento e ignora resultados tardios de scans do projeto anterior.
- Adiciona build reproduzível do frontend a partir do bundle recebido, com Anime.js e testes sintéticos sem tráfego de scanner.

## 2.0.1 — 2026-11-16

- Alinha os testes e a documentação aos findings que mostram os matches completos de secrets e PII no Caido.
- Preserva valores literais em blocos Markdown mesmo quando contêm crases.
- Detecta streams Java em Base64 URL-encoded e hex, validando magic bytes e token inicial do stream.
- Revisa estaticamente `JavaDeserializationTools-main.zip`; seus JARs são ponteiros Git LFS. Nenhum gerador de gadget é executado ou empacotado.

As entradas de 2.0.1 descrevem o pacote recebido e seu README original. Não há fontes, testes ou tags anteriores neste arquivo para validar todo o histórico de versões citado no material original. As versões 2.0.2 e 2.0.3 são derivadas do bundle recebido. A validação instalada de 2.0.3 foi limitada a um projeto temporário local, um check ativo e uma request gerada pelo plugin; não valida os demais checks nem o comportamento em alvos reais.

## 1.7.0 — 2026-11-16

- Remove controles numéricos de requests e alvos descobertos da aba Scan; mantém apenas Threads.
- Define orçamentos internos por perfil para evitar tráfego ilimitado; documenta os limites.
- Adiciona `validationStatus` aos findings e renomeia o instante para `detectedAt`; severidade não implica validação.
- Evita dedupe indevido de achados ativos em paths diferentes.

## 1.6.0 — 2026-11-16

- Liga URLs parametrizadas descobertas por `content-discovery` a uma fila limitada de novos alvos.
- Executa sete checks de injeção nesses alvos, mantendo scope e limite global de requests.
- Expõe limite configurável de alvos descobertos (0–100; padrão 20) e atualiza a contagem de alvos/checks.
- Mascara amostras de secrets e PII em `sensitive-discoverer` e `secrets-disclosure`; preserva o ID da request para revisão no Caido.
- Adiciona inventário, lacunas e matriz de cobertura com estados parciais e ausentes.

## 1.5.5 — 2026-11-16

- Adiciona opção explícita para probes de SQLi em formulários POST de login. Desabilitada por padrão.
- Testa o payload `' OR 1=1 --` separadamente em username e password com credenciais sintéticas, baseline repetido e confirmação de sinal.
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
- Corrige `FAILED 0/50`: o SDK do Caido não aceita `undefined` como segundo argumento de `inScope`.
- Aplica a mesma correção ao filtro do scan passivo e adiciona teste de regressão.

## 1.4.6 — 2026-11-16

- Documenta a preservação do nome, e-mail e site do autor original nas futuras edições do plugin.

## 1.4.5 — 2026-11-16

- Exibe o erro de sessões `FAILED` no Dashboard e no log do backend do Caido.
- Mostra até três erros recentes de checks no cartão da sessão.
- Isola falhas de `when()` e `dedupeKey()` por check, sem derrubar a sessão inteira.
- Informa perda de conexão após três falhas consecutivas de polling.

## 1.4.4 — 2026-11-16

- Adiciona aba Logs com método, host, path, status, tamanho e duração das últimas 200 requests por sessão. Corpos e query strings não são armazenados no log.
- Adiciona aba Sobre com README e Changelog renderizados dos arquivos do projeto.
- Stop mostra estado `stopping` imediatamente, bloqueia novos envios e limita requests em curso a 30 segundos.
- Adiciona botão Apagar para remover uma sessão; scans ativos recebem cancelamento antes da remoção.

## 1.4.3 — 2026-11-16

- Evita limpar sessões e cancelar scans quando o Caido emite `ProjectChange` para o projeto já selecionado.
- Mantém a limpeza e o cancelamento quando o ID do projeto realmente muda.

## 1.4.2 — 2026-11-16

- Registra **Scan with OffensIA** no menu do editor de request, além do menu das linhas no HTTP History.
- Aceita o ID da request salva; mostra aviso quando um draft ainda não tem ID.
- Atualiza README com início rápido, perfis e interpretação dos achados.

## 1.4.1 — 2026-11-16

- Crawler recursivo limitado à mesma origem, com HTML, `robots.txt` e `sitemap.xml`.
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
