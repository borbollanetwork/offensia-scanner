# Revisão do PR #8

O [PR #8](https://github.com/eep0x10/offensia-scanner/pull/8) reúne a reescrita 3.1 do plugin Caido e uma extensão independente para Burp Suite. A revisão foi feita contra `main` na versão 2.0.12, preservando as decisões já aplicadas após o PR #3. O PR não foi integrado porque substituiria o plugin atual e reintroduziria os problemas abaixo. A branch `release/3.x` e as tags publicadas pelo colaborador preservam o trabalho para uma proposta separada.

## Impedimentos verificados

| Área | Evidência no PR | Comportamento necessário |
| :--- | :--- | :--- |
| Seleção do scan | `packages/frontend/src/index.ts` chama `startActiveScan(ids)` sem `scanSelection`; `packages/backend/src/api/index.ts` aceita seleção ausente e, nesse caso, executa todos os checks habilitados | Cada scan ativo escolhe seus módulos; crawling e wordlist não iniciam por padrão |
| Prova JSF | `apiGetFindingInvestigation` libera RCE após DNS `validated` no mesmo host e path, mesmo quando a prova pertence a outra request original | DNS confirmado na **mesma request salva** antes de oferecer RCE, além do opt-in da execução |
| OOB | `packages/frontend/src/motor-config.test.ts` exige ausência de formulário de configuração; o backend provisiona DNSHook automaticamente | A aba Setup permite definir a zona DNS e a API de callbacks usada pelos módulos |
| Autoria | `README.md` e `caido.config.ts` apresentam apenas Renato Borbolla | Creditar também Eric Evideira Paulo conforme solicitado |
| Build reproduzível | `pnpm install --frozen-lockfile` falhou com `ERR_PNPM_LOCKFILE_CONFIG_MISMATCH` no pnpm 11.22.0 disponível nesta estação | Lockfile e configuração precisam concordar antes de validar a entrega |

O PR tem 302 arquivos alterados e mistura duas plataformas. O código Burp em `burp/` não é importado pelo Caido; suas versões e tags seguem uma linha própria. Uma proposta futura deve separar essa extensão e ser validada com seu build e testes específicos. Para a linha Caido 3.x, é preciso portar e demonstrar os controles vigentes em testes de contrato e numa instância isolada, sem executar probes em alvos reais durante a revisão.

## Estado da linha principal

Os checks passivos Java4Shell e nginx2root propostos anteriormente já foram adaptados para `main` no [PR #3](PR3-REVIEW.md). O check Java4Shell atual exige, na mesma request, um sinal de aplicação Java e uma superfície Base64 observada; o check 3.x do PR #8 sinaliza a pilha Java mesmo sem entrada Base64. A linha 2.0.12 também mantém a investigação dirigida por request, a classificação informativa até prova, o agrupamento por host, a coloração da request original e a configuração OOB local. Nenhum achado contra um alvo real foi confirmado por esta revisão.
