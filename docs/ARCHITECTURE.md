# Arquitetura do pacote 2.0.2

## Componentes

```mermaid
flowchart LR
  A[Caido: proxy e request salva] --> B[Backend: interceptação/API]
  B --> C[Registro de 51 checks]
  C --> D[SDK: request em scope]
  D --> E[Resposta e evidência]
  E --> F[Findings do plugin e do Caido]
  G[Frontend: Scan, Checks, Dashboard, Findings, Logs] <--> B
```

O `manifest.json` identifica o plugin `offensia-scanner`, versão `2.0.2`, e aponta para `backend/index.js` e `frontend/index.js`. O backend é derivado do bundle 2.0.1; o frontend é compilado de `frontend/source.js` com Anime.js. As fontes TypeScript originais não estão disponíveis.

## Fluxos

- **Passivo:** `onInterceptResponse` seleciona respostas em scope, registra tarefa na fila em memória e executa checks de tipo `passive`. O estado do perfil passivo habilita esse fluxo por padrão.
- **Ativo:** `startActiveScan(requestIDs, scanSelection)` exige IDs de checks selecionados e três flags explícitas (`crawl`, `directoryBruteforce`, `loginSqlProbes`). Rejeita seleção vazia, checks indisponíveis e requests fora de scope. O wrapper de envio verifica scope e conta requests antes de enviá-las pelo SDK do Caido.
- **Discovery:** `content-discovery` só entra quando crawling ou wordlist foi marcado. O check separa seeds/links da wordlist; crawling trabalha na mesma origem e pode enfileirar alvos descobertos dentro do orçamento. Wordlist isolada não segue links nem amplia o scope.
- **Evidência:** o backend guarda findings e sessões em memória e cria findings no Caido pelo SDK. A severidade e o estado de validação são campos separados; `suspected` é o padrão de achados não informativos sem status explícito.

## API interna frontend/backend

O backend registra `getChecks`, `getUserConfig`, `updateUserConfig`, `getQueueTasks`, `getQueueTask`, `clearQueueTasks`, `startActiveScan`, `getScanSession`, `getScanSessions`, `cancelScanSession`, `pauseScanSession`, `resumeScanSession`, `deleteScanSession`, `getFindings` e `clearFindings`. Não é uma API HTTP pública documentada para integrações externas; é a interface do plugin no Caido.

## Estado e limites

`ConfigStore.initialize`, `ConfigStore.switchProject` e `ScannerStore.initialize` não implementam persistência. Configuração, sessões, fila e lista própria de findings vivem em memória do backend. Trocar de projeto limpa sessões, fila e findings do plugin, cancela checks passivos em andamento e descarta achados tardios do projeto anterior; selecionar novamente o mesmo projeto não reinicia esses estados. Findings gravados pela API do Caido podem ter ciclo de vida próprio do projeto, que precisa ser verificado na instalação usada.

Logs de requests da sessão são limitados aos 200 registros mais recentes, embora o total enviado continue contado. Timeout por request no wrapper é limitado a 30 segundos. Os orçamentos e a checagem de scope reduzem tráfego acidental, mas não garantem que um check seja sem efeitos no alvo.
