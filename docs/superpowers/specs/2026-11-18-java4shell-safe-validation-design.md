# OffensIA Scanner — Java4Shell safe validation design

- Data: 2026-11-18
- Status: design aprovado em conversa; especificação aguardando revisão escrita do operador
- Baseline de código: monorepo TypeScript 3.0.6 recuperado localmente
- Baseline do GitHub: pacote compilado 2.0.1, preservado como referência
- Versão de entrega: 3.1.1
- Branch local: `feature/java4shell-safe-validation`

## 1. Objetivo

Adicionar ao OffensIA Scanner uma validação de CVE-2026-114938 em duas camadas:

1. um check passivo no Caido que identifica superfície e pré-condições observáveis sem enviar tráfego;
2. um runner local, manual e isolado que reproduz somente o bounded out-of-bounds write em uma JVM fornecida pelo operador, com controle A/B por mitigação.

O produto deve separar exposição, aplicabilidade e comportamento reproduzido. Evidência passiva não pode ser apresentada como vulnerabilidade validada nem como RCE. Ausência de reprodução no runner não pode ser apresentada como prova de que o runtime está seguro.

## 2. Evidência técnica e fontes

A pesquisa primária usada para o design é:

- [Calif — The Tail of Base64](https://calif.io/java4shell): mecanismo, pré-condições, trigger local bounded e limites de exploração. Os exploits específicos por produto permanecem privados.
- [OpenJDK Vulnerability Advisory — 2026-11-17](https://openjdk.org/groups/vulnerability/advisories/2026-11-17): componente `hotspot/compiler`, CVSS 3.1 8.1 e linhas afetadas.
- [Oracle Critical Patch Update — novembro de 2026](https://www.oracle.com/security-alerts/cspunov2026.html): builds e orientação do fornecedor.
- [Red Hat RHSB-2026-018](https://access.redhat.com/security/vulnerabilities/RHSB-2026-018): pré-condições, detecção local e mitigação `-XX:-UseBASE64Intrinsics`.
- [CISA — Critical Java Vulnerability Requires Immediate Patching](https://www.cisa.gov/news-events/alerts/2026/11/17/critical-java-vulnerability-requires-immediate-patching): inventário, patch e monitoramento de crashes.
- [OpenJDK fix JDK-8393212](https://github.com/openjdk/jdk/commit/5177a70b385c16f26ede191fdac7aaba0bed0f8b): fallback para o decoder Java em padded tails curtos.

A revisão estática de repositórios públicos encontrou provas bounded, harnesses sintéticos e módulos de risco operacional. Não foi encontrada, na amostra revisada, uma chain pública independentemente validada contra produto padrão que fosse adequada ao scanner. Nenhum código de terceiro foi executado.

## 3. Escopo e não-objetivos

### Em escopo

- Check passivo `java4shell-exposure` registrado no backend.
- Análise de requests/responses já capturadas, com zero requests novas.
- Classificação `not-applicable`, `inconclusive` e `suspected` conforme a evidência.
- Redação de credenciais, cookies e valores Base64.
- Runner Java/Bash local com destino oversized e controle de intrinsics desabilitados.
- Testes de unidade, cobertura, empacotamento e regressão.
- Documentação de operação, evidência, limitações, detecção e mitigação.
- Preparação de uma branch GitHub source-first, sem commit ou push nesta etapa.

### Fora de escopo

- RCE, shell, reverse/bind shell ou execução de comandos.
- Heap grooming, heap leak, memory disclosure ou leitura de objetos adjacentes.
- Trigger remoto, spray, warmup remoto ou tentativa de crash.
- Coleta de hostname, IP, diretórios, credenciais ou arquivos por exploit.
- Persistência, exfiltração ou callback OOB.
- Integração automática Caido → runner ou spawn de processo pelo backend QuickJS.
- Download automático de JDK, emulação de CPU ou JAR/classe compilada versionada.
- Edição de `docs/ACTIVE-SCAN-PLAYBOOK.md`.
- Push, merge ou publicação sem aprovação explícita posterior.

## 4. Arquitetura

### 4.1 Backend Caido

O backend 3.1.1 permanece compatível com o sandbox QuickJS: nenhum builtin Node, `Buffer`, `process`, spawn ou socket será adicionado. O novo check segue o modelo `defineCheck`, com `type: "passive"` e `aggressivity: { minRequests: 0, maxRequests: 0 }`.

O check somente lê o request/response fornecido pelo runtime. Ele não chama `send`, não cria targets e não altera a request.

### 4.2 Runner local

O diretório `lab/java4shell/` fica fora do backend e contém:

- `Base64BoundedProbe.java`: fonte Java com probe e oráculo bounded;
- `run.sh`: executor manual A/B usando `JAVA_BIN`;
- `README.md`: pré-requisitos, saída, limitações e cleanup.

O runner não faz parte do bundle do plugin. Não há comunicação automática entre runner e backend na versão 3.1.1.

## 5. Decisão do check passivo

### 5.1 Superfícies consideradas

O check procura evidências de aplicação Java e campos que podem transportar Base64 controlável, como Authorization, SAML, query, form, JSON ou cookies. Cada ocorrência registra apenas tipo e localização do campo, tamanho e request ID. O valor é omitido.

Headers de aplicação como Tomcat, Jetty ou WildFly são indicadores fracos de aplicação Java e nunca são interpretados como versão do JDK. Versão exata do runtime só é usada quando houver evidência explícita e atribuível ao Java runtime, não ao produto.

### 5.2 Classificação

| Evidência | Finding | Severidade | Cobertura |
| --- | --- | --- | --- |
| Superfície ausente na request analisada | Nenhum | — | `not-applicable`, limitado à request |
| Indicadores Java + entrada Base64, sem runtime/CPU/JIT comprovados | Exposição com pré-condições desconhecidas | `MEDIUM` | `inconclusive` |
| Runtime Java explicitamente observado em faixa afetada + superfície Base64 pré-auth | “Applicable, exploitation unconfirmed” | `HIGH` | `suspected` |
| Evidência passiva isolada | Nunca `validated` ou `exploitable` | — | — |

A deduplicação usa host, porta, path e tipo de superfície. Findings descrevem as pré-condições ainda ausentes: build exato, CPU x86-64 com AVX-512 VBMI, intrinsic habilitado, C2 e sink efetivo em `java.util.Base64.Decoder`.

### 5.3 Cobertura

`CoverageStatus` passa a admitir `inconclusive`. O runner de scan preserva o comportamento default dos checks existentes, mas permite que um check declare que sua conclusão sem finding é `inconclusive` ou `not-applicable` em vez de `tested_negative`.

`CoverageStore.recordFinding` preserva `inconclusive` quando esse for o estado do finding. A precedência impede que um estado mais fraco sobrescreva um finding mais forte. Eventos de revisão incluem mudança de deploy, runtime, parser, guard e nova evidência.

## 6. Runner bounded e oráculo

### 6.1 Execução

`run.sh` usa somente a JVM indicada por `JAVA_BIN`. Não aceita URL, hostname ou payload arbitrário. Executa duas JVMs separadas:

1. execução normal;
2. execução com `-XX:-UseBASE64Intrinsics`.

Cada execução tem timeout, uma tentativa e nenhuma concorrência. O diretório temporário é novo e privado, com cleanup do próprio artefato ao encerrar.

### 6.2 Probe Java

O probe seleciona o shape documentado para a major do Java. O warmup usa somente Base64 válido. O destination array tem 4096 bytes e é preenchido com sentinel antes do trigger. O oráculo conta alterações somente depois do output lógico esperado e dentro do array alocado.

O fonte não contém socket, processo, comando, reflexão para acesso interno, `Unsafe`, leitura de heap fora do destination array ou escrita fora do diretório temporário do runner.

### 6.3 Saída

A saída JSONL registra schema, runtime, arquitetura, modo, resultado, quantidade de bytes alterados, offsets e limitações. Os estados consolidados são:

- `vulnerable_behavior_reproduced`: overwrite observado na execução normal;
- `mitigation_control_passed`: nenhuma alteração no controle mitigado;
- `inconclusive`: não reproduziu, faltou pré-condição ou houve comportamento inesperado;
- `control_failed`: overwrite no controle ou divergência do oráculo.

O resultado nunca contém “RCE”, “shell” ou “target safe”. Um par positivo/mitigado valida somente o comportamento do runtime local, não a exposição de uma aplicação remota.

## 7. Erros e stop conditions

- Java ausente, inválido ou incompatível: erro explícito, sem download.
- Timeout: execução encerrada e marcada `inconclusive`.
- Saída fora do oráculo esperado: `control_failed` ou `inconclusive`, nunca promoção automática.
- Falha de cleanup: erro visível; nenhum arquivo preexistente é removido.
- Request passiva sem dados suficientes: ausência de finding e cobertura compatível com a incerteza.
- Erro do backend: propagado ao mecanismo existente, sem reconexão ou polling adicional.

## 8. Testes e aceite

### 8.1 Backend

Testes cobrem:

- runtime afetado e corrigido;
- header de application server sem inferência de JDK;
- superfícies Basic/SAML/query/form/JSON/cookie;
- redaction de Authorization, cookies e valores;
- deduplicação;
- zero chamadas de envio;
- proibição de `validated`, `exploitable`, RCE e shell na evidência passiva;
- cobertura `inconclusive` e `not-applicable`;
- comportamento inalterado dos demais checks.

### 8.2 Runner

- `bash -n` e revisão estática dos comandos;
- compilação do fonte Java sem executar exploit de terceiro;
- validação do JSON e dos exit codes;
- execução A/B somente com Java local já instalado;
- se faltar AVX-512 VBMI ou runtime afetado, registrar `inconclusive`, sem download ou emulação.

### 8.3 Regressão e pacote

Executar typecheck, lint, testes, build, gate de zero imports externos no backend, validação de autoria e comparação byte a byte entre `plugin_package.zip` e `offensia-scanner-v3.1.1.zip`. Informar o SHA-256 final.

A instalação no Caido só será reivindicada após novo teste de runtime. Sem esse teste, a entrega informa explicitamente “runtime não validado”.

## 9. Documentação e GitHub

Atualizar README, `COVERAGE.md`, `CHANGELOG.md` e a documentação de arquitetura. Adicionar guia específico de Java4Shell com fontes primárias, operação segura, classificação, mitigação e limitações. Preservar banner, autoria, site e o playbook sem alteração.

Na branch GitHub:

- o monorepo 3.1.1 ficará na raiz;
- o bundle 2.0.1 será preservado em `legacy/v2.0.1/`;
- `dist/offensia-scanner-v2.0.1.zip` permanecerá como baseline;
- o novo ZIP será entregue em `dist/offensia-scanner-v3.1.1.zip`;
- nenhum commit, push ou merge ocorrerá sem aprovação explícita.

## 10. Critérios de conclusão

- Check registrado, passivo, deduplicado e com zero requests.
- Nenhum finding passivo promovido a validado/explorável.
- Cobertura capaz de expressar incerteza sem declarar falso negativo.
- Runner A/B bounded, sem rede, comandos ou payload arbitrário.
- Testes e gates offline aprovados.
- ZIP 3.1.1 íntegro, versionado e idêntico ao pacote validado.
- Documentação e autoria preservadas.
- Limitações de hardware e de runtime Caido declaradas sem overclaim.
