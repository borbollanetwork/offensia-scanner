# Arquitetura do pacote 2.0.12

## Componentes

```mermaid
flowchart LR
  A[Caido: proxy e request salva] --> B[Backend: interceptação/API]
  B --> C[Registro de 58 checks]
  C --> D[SDK: request em scope]
  D --> E[Resposta e evidência]
  E --> F[Possibilidades informativas no plugin]
  F -->|Confirmação documentada| H[Findings nativos do Caido]
  E --> I[Metadado de cor da request original no HTTP History]
  G[Frontend: Scan, Checks, Dashboard, Findings, Logs] <--> B
```

O `manifest.json` identifica o plugin `offensia-scanner`, versão `2.0.12`, e aponta para `backend/index.js` e `frontend/index.js`. O backend é derivado do bundle 2.0.1; o frontend é compilado de `frontend/source.js` com Anime.js. As fontes TypeScript originais não estão disponíveis.

## Fluxos

- **Passivo:** `onInterceptResponse` seleciona respostas em scope, registra tarefa na fila em memória e executa checks de tipo `passive`. O estado do perfil passivo habilita esse fluxo por padrão. Quando `passive.scopeIDs` está vazio, o backend consulta `sdk.scope.getAll()` e considera todos os presets de scope do projeto; se nenhum existir, não analisa requests.
- **Destaque no History:** quando um check passivo emite um achado, o backend usa o ID da request interceptada e a mutação GraphQL `updateRequestMetadata` para gravar a cor nativa do Caido. Possibilidades são sempre cinza; vulnerabilidades só recebem azul, amarelo, vermelho ou roxo após confirmação manual ou publicação automática de prova. Atualizações por request são serializadas e a maior severidade prevalece. A API GraphQL foi observada no Caido 0.59.1; uma versão futura pode mudar seu contrato. Os destaques persistem como metadados do projeto mesmo após a lista em memória do plugin ser limpa.
- **Ativo:** `startActiveScan(requestIDs, scanSelection)` exige IDs de checks selecionados e três flags explícitas (`crawl`, `directoryBruteforce`, `loginSqlProbes`). Rejeita seleção vazia, checks indisponíveis e requests fora de scope. O wrapper de envio verifica scope e conta requests antes de enviá-las pelo SDK do Caido.
- **Investigação de achado:** `getFindingInvestigation` reúne requests originais do mesmo achado e host, confere se ainda existem e estão em scope e indica as etapas aptas de cada request. `startFindingInvestigation` fixa um único check por execução: triagem, DNS ou comando para JSF; prova JSP para Spring4Shell. DNS exige uma POST salva com `jsf_tree_64`; comando exige DNS confirmado na mesma request original e opt-in próprio. A prova JSP também exige opt-in. Essas execuções não ativam crawling nem wordlist.
- **Discovery:** `content-discovery` só entra quando crawling ou wordlist foi marcado. O check separa seeds/links da wordlist; crawling trabalha na mesma origem e pode enfileirar alvos descobertos dentro do orçamento. Wordlist isolada não segue links nem amplia o scope.
- **Evidência:** o backend guarda findings e sessões em memória. Qualquer achado não confirmado tem severidade efetiva `info`, mesmo se a regra sugerir severidade maior; o valor sugerido fica em `suggestedSeverity`. Apenas `validationStatus: "confirmed"` e severidade baixa/média/alta/crítica podem criar Findings nativos do Caido. A confirmação manual exige criticidade e descrição da prova, e a publicação é concluída antes de promover o achado no painel. A PoC Spring4Shell exige seu marcador JSP exclusivo; a prova DNS JSF exige callback único; a prova RCE JSF exige antes a prova DNS na mesma request original e depois dois callbacks vinculados ao mesmo nonce.
- **Spring4Shell:** o check passivo examina nomes de parâmetros de query e formulários em tráfego interceptado; nenhuma request adicional é enviada. Ele ignora JSON, pois `@RequestBody` não constitui o caminho de data binding do exploit relatado. O check ativo separado exige `spring4ShellWriteProbe: true` por execução e selecioná-lo pelo ID. Seu wrapper de envio usa os limites de scope e orçamento existentes. A sequência consulta um JSP aleatório para evitar colisão, altera o AccessLogValve, dispara a escrita, tenta restaurar valores comuns e consulta o JSP para validar o marcador. A restauração não recupera configuração customizada original; a remoção pelo próprio JSP é tentativa, não garantia.
- **Triagem do PR #3:** os checks passivos `java4shell-detection` e `nginx2root-detection` cruzam metadados observáveis. Ambos ficam informativos no painel e destacam a request original em cinza. Não inferem confirmação de CVE pela presença de Java ou por um banner de versão.
- **Reporter nativo:** a publicação confirmada usa `OffensIA Scanner · <host>` no campo `reporter`, derivado da request associada à prova. O host é normalizado em minúsculas e sem ponto final para agrupar grafias equivalentes; subdomínios distintos não são combinados. O dedupe key por achado permanece igual. Registros antigos conservam seu reporter, pois o SDK de backend expõe criação e consulta, mas não atualização.
- **Tráfego:** o wrapper de `requests.send` exige scope, solicita `save: true` e emite log de pendente/concluída/falha para checks ativos e passivos. O log do plugin guarda metadados e ID da request, sem duplicar corpo ou query string. O [SDK do Caido](https://developer.caido.io/plugins/reference/sdks/backend/requests.html) persiste request e resposta para **Search**; nessa aba é preciso habilitar **Advanced → Source → Plugin**. O teste isolado no Caido 0.59.1 mostrou a request #2 em Search e apenas a request #1, enviada pelo proxy, em HTTP History. A [documentação do HTTP History](https://docs.caido.io/app/quickstart/http_history.html) descreve a aba como tráfego passado pelo proxy. Não há opção documentada no `RequestSendOptions` para atribuir esse tráfego ao HTTP History.

## API interna frontend/backend

O backend registra `getChecks`, `getUserConfig`, `updateUserConfig`, `getQueueTasks`, `getQueueTask`, `clearQueueTasks`, `startActiveScan`, `getFindingInvestigation`, `startFindingInvestigation`, `getScanSession`, `getScanSessions`, `cancelScanSession`, `pauseScanSession`, `resumeScanSession`, `deleteScanSession`, `getFindings`, `clearFindings`, `confirmFinding` e `getRequestLogs(limit)`. Não é uma API HTTP pública documentada para integrações externas; é a interface do plugin no Caido.

## Estado e limites

`ConfigStore.initialize`, `ConfigStore.switchProject` e `ScannerStore.initialize` não implementam persistência. Configuração, sessões, fila e lista própria de findings vivem em memória do backend. Trocar de projeto limpa sessões, fila e findings do plugin, cancela checks passivos em andamento e descarta achados tardios do projeto anterior; selecionar novamente o mesmo projeto não reinicia esses estados. Findings gravados pela API do Caido podem ter ciclo de vida próprio do projeto, que precisa ser verificado na instalação usada.

Logs de requests ficam em memória enquanto o projeto estiver aberto; a UI carrega 200 registros por vez e pode mostrar todos os registros guardados. A lista é limpa na troca de projeto e no reinício do plugin. Timeout por request no wrapper é limitado a 30 segundos. Os orçamentos e a checagem de scope reduzem tráfego acidental, mas não garantem que um check seja sem efeitos no alvo.
