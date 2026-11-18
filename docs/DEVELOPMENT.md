# Desenvolvimento e proveniência

## Estado recebido

O arquivo `offensia-scanner-v2.0.1.zip` contém somente `README.md`, `manifest.json`, `backend/index.js` e `frontend/index.js`. Os dois arquivos JavaScript são bundles compilados. O README dentro do ZIP descreve um monorepo TypeScript com `packages/` e um fluxo `pnpm install && pnpm build`, mas esses arquivos não foram incluídos. O ZIP 2.0.1 permanece intacto como baseline.

Desde a versão 2.0.2, `frontend/source.js` é derivado do bundle compilado e serve de entrada para o build esbuild. O build incorpora Anime.js, gera `frontend/index.js`, inclui o README e o changelog atualizados na aba **Sobre** e cria o ZIP instalável. O backend continua editado no bundle derivado. As fontes TypeScript originais ainda não estão disponíveis.

## Construir e testar a candidata

Requisitos: Node.js 20 ou superior e npm. Validado localmente em Node.js 24.

```sh
npm ci
npm test
npm run build
```

O build produz `dist/offensia-scanner-v2.0.10.zip` e `dist/offensia-scanner-documentation-v2.0.10.zip`. O arquivo de plugin contém `manifest.json`, `README.md`, `THIRD-PARTY-NOTICES.md`, `backend/index.js` e `frontend/index.js`. O ZIP original 2.0.1 não é reescrito.

## Conferências disponíveis

Sem instalar o plugin, é possível rodar os testes sintéticos com `npm test`, conferir a sintaxe com `node --check backend/index.js` e `node --check frontend/index.js`, inspecionar o `manifest.json` e comparar hashes do ZIP original com o arquivo recebido. A interface pode ser exercitada em `tests/ui-harness.html` com SDK falso, sem enviar tráfego. Isso não valida a API do Caido, todos os checks nem compatibilidade da versão.

O agrupamento da versão 2.0.6 foi verificado num navegador local com quatro findings sintéticos em dois hosts: os grupos expandiram, a seleção mostrou o detalhe e a confirmação manual moveu um achado para a categoria confirmada sob o mesmo host. A visualização em uma área de 390px manteve o conteúdo na largura disponível. O SDK nativo foi coberto por testes de contrato com mock; o ZIP 2.0.6 ainda não foi instalado no Caido real.

Para 2.0.7, `tests/spring4shell.test.mjs` verifica o parser passivo, o opt-in duplo e a exigência do marcador na PoC com SDK simulado. `tests/rce-passive.test.mjs` cobre a triagem Java4Shell/nginx2root incorporada do PR #3, inclusive entradas sem candidato e as versões upstream corrigidas do nginx. Na preparação daquela versão, não houve prova de exploração em uma aplicação vulnerável. O diálogo foi conferido no harness local em desktop e 390px: o check de JSP inicia desligado, **Marcar visíveis** não o inclui e a dupla seleção habilita o scan. Em 390px, o payload sintético enviou somente o check JSP com `spring4ShellWriteProbe: true`, e a largura do documento ficou em 375px para viewport de 390px.

Para 2.0.8, `tests/spring4shell-lab.test.mjs` executa opcionalmente a PoC contra um laboratório descartável local, somente quando `OFFENSIA_S4S_LAB_URL` aponta para `http://127.0.0.1:<porta>` ou `http://localhost:<porta>`. A prova passou em Spring WebMVC 5.3.17, Tomcat 8.5.77 e JDK 11 com o contêiner Vulhub CVE-2022-22965. O teste confirmou o marcador e o JSP se removeu. Isso não valida automaticamente a integração via SDK real do Caido nem outros containers/rotas. A correção preserva GET, aguarda a rotação do access log e tenta a leitura do JSP até cinco vezes.

Para 2.0.10, testes sintéticos cobrem Setup OOB, streams URLDNS/CC6 com GZIP válido, nonce dos callbacks, repetição de achados passivos, enumeração de requests de um host e agrupamento SameSite. O painel Findings e o comando **Ver no History** foram inspecionados no harness em desktop; a checagem de 390px ocorreu na versão 2.0.9 e precisa ser repetida para este pacote. Os novos checks OOB ainda não foram instalados numa instância Caido com um serviço real de callbacks; esses testes locais não provam a execução no runtime nem a efetividade contra um alvo.

## Caminho para manutenção

Se a árvore de fontes original aparecer no futuro, compare-a com o ZIP 2.0.1 e integre-a numa branch separada. Não converta comentários de caminho do bundle em afirmação de que as fontes estão disponíveis. Preserve o pacote original como baseline e teste a versão candidata em um projeto Caido de laboratório antes de publicar uma release.

O código derivado ainda é menos fácil de manter que o projeto TypeScript original. Cada alteração funcional exige uma nova versão do manifesto, testes de comportamento, instalação do ZIP gerado e comparação com o baseline. A versão 2.0.10 está em teste; não substitui a release original até a validação no Caido.
