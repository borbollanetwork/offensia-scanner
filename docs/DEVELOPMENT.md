# Desenvolvimento e proveniência

## Estado recebido

O arquivo `offensia-scanner-v2.0.1.zip` contém somente `README.md`, `manifest.json`, `backend/index.js` e `frontend/index.js`. Os dois arquivos JavaScript são bundles compilados. O README dentro do ZIP descreve um monorepo TypeScript com `packages/` e um fluxo `pnpm install && pnpm build`, mas esses arquivos não foram incluídos. Ele é preservado dentro do ZIP original, não como instrução de build deste repositório.

O README da raiz e os guias em `docs/` documentam o pacote real. Nenhum arquivo do ZIP foi modificado durante a criação do repositório. O texto da aba **Sobre** está embutido no bundle do frontend, portanto editar o README da raiz não muda essa aba na versão instalada.

## Conferências disponíveis

Sem instalar o plugin, é possível conferir a sintaxe JavaScript com `node --check backend/index.js` e `node --check frontend/index.js`, inspecionar o `manifest.json` e comparar hashes do ZIP com o arquivo recebido. Isso não valida a API do Caido, a interface, os checks nem compatibilidade da versão.

## Caminho para manutenção

Para editar e melhorar com segurança, recupere a árvore de fontes original (incluindo `package.json`, lockfile, `caido.config.ts`, pacotes, testes e licença se houver) do autor ou de um checkout confiável. Coloque-a em uma branch separada, compare a versão gerada com o pacote 2.0.1, fixe o processo de build e teste em um projeto Caido de laboratório. Preserve o pacote original como baseline. Não converta comentários de caminho do bundle em afirmação de que as fontes estão disponíveis.

Se as fontes não puderem ser recuperadas, mudanças diretas nos bundles são possíveis tecnicamente, mas difíceis de revisar e reconstruir. Cada alteração exige uma nova versão do manifesto, instalação do ZIP gerado, testes de comportamento e comparação com o baseline. Esse trabalho não foi iniciado aqui.
