<div align="center">

<img src="docs/assets/banner.svg" alt="OffensIA Scanner: requisições analisadas até gerar evidências" width="100%">

# OffensIA Scanner

### Scanner web e API para Caido com escopo, limites e evidências

![Versão](https://img.shields.io/badge/vers%C3%A3o-3.1.0-EA6B24?style=flat-square) ![Caido](https://img.shields.io/badge/plataforma-Caido-26364A?style=flat-square) ![Distribuição](https://img.shields.io/badge/distribui%C3%A7%C3%A3o-pacote%20compilado-26364A?style=flat-square)

[Instalar](#instalação-rápida) · [Usar](#fluxo-de-uso) · [Motor de RCE](#motor-de-rce-31) · [Documentação](#documentação)

</div>

O **OffensIA Scanner 3.1.0** analisa respostas interceptadas por checks passivos e executa checks ativos sob demanda a partir de requests salvas no Caido. O scan é iniciado direto pela request (sem aba de configuração obrigatória); a aba **Checks** controla quais ficam habilitados. O **Dashboard** mostra progresso e controles, e **Findings** reúne os achados com sinal, descrição, severidade e `validationStatus` (`suspected`, `validated`, `exploitable`). São **78 checks registrados** (23 passivos, 55 ativos), incluindo o motor de RCE desta versão.

> Execute checks ativos somente em alvos para os quais você tenha autorização. Um finding automático é um sinal para validação manual, não prova de exploração.

## Autoria

Autor: **Renato Borbolla** · `borbolla@simulacaoadversarial.com` · https://renatoborbolla.com. Quem editar deve preservar a autoria no `manifest.json` e nesta documentação; contribuições podem ser creditadas à parte, sem substituir o autor original.

## Instalação rápida

1. Baixe [`dist/offensia-scanner-v3.1.0.zip`](dist/offensia-scanner-v3.1.0.zip). A documentação também vai em ZIP ([`offensia-scanner-documentation-v3.1.0.zip`](dist/offensia-scanner-documentation-v3.1.0.zip)).
2. No Caido, abra **Plugins → Install Package** e selecione o ZIP.
3. Configure o **scope** do projeto antes de monitorar ou iniciar scans.
4. Clique com o botão direito em uma request salva (HTTP History ou editor) e inicie o scan; escolha o perfil na aba **Scan**. A aba **Checks** define quais checks ficam disponíveis.

Uma request em rascunho precisa ser enviada ou salva antes do scan; o plugin usa a versão registrada no Caido.

## Fluxo de uso

| Etapa | Ação | Resultado |
| :--- | :--- | :--- |
| Preparar | Definir o scope do projeto | Delimita requests elegíveis |
| Observar | Navegar pelo proxy em escopo | Executa checks passivos |
| Testar | Botão direito em uma request salva → iniciar scan | Roda os checks ativos e passivos habilitados |
| Ajustar | Aba **Scan** | Seis perfis, de Passivo a Bug Bounty, com tetos internos de requests |
| Revisar | Aba **Findings** | Achados com severidade e `validationStatus`; o painel do plugin guarda o detalhe |

**Pause**, **Resume** e **Stop** atuam entre etapas e requests; uma request já enviada pode terminar depois de Stop.

## Motor de RCE (3.1)

O motor de RCE separa a ação por **classe de vulnerabilidade**: CVEs de injeção recebem validação ativa **benigna**; CVEs de corrupção de memória recebem **somente detecção**, nunca disparo — porque o único trigger ativo dessas falhas é estourar memória e derrubar o serviço (DoS destrutivo).

| Check | CVE / classe | Ação |
| :--- | :--- | :--- |
| `log4shell` | CVE-2021-44228 | Callback OOB real de JNDI em parâmetros e headers (`validated`); assinatura in-band como candidato |
| `text4shell` | CVE-2022-42889 | Interpolação do Commons Text confirmada por callback OOB (`${url:...}`) |
| `spring4shell` | CVE-2022-22965 | Diferencial de status 400 na ligação `class.module.classLoader`, **sem escrever webshell** |
| `rce-recon` | OS command injection | Sobre eco in-band, roda só reconhecimento **read-only** (hostname, IP interno/externo, diretórios). Nenhuma escrita |
| `java4shell-detection` | CVE-2026-114938 | **Detecção-só**: fingerprint de stack JVM. Nunca explora (seria DoS) |
| `nginx2root-detection` | cluster CVE-2026-123007 | **Detecção-só**: faixa de versão do banner (1.9.5–1.31.8; corrigido em 1.31.9 ou no backport estável 1.30.x ≥ 1.30.7) |

Detalhes e fontes em [`docs/RCE-ENGINE-CVE-RESEARCH.md`](docs/RCE-ENGINE-CVE-RESEARCH.md).

## Runtime (sandbox QuickJS do Caido)

O backend roda no **sandbox QuickJS** do Caido, sem builtins do Node (`crypto`, `net`, `fs`, `child_process`, `zlib`…) nem `Buffer`/`process`. Consequências de projeto:

- Toda a rede passa pela SDK (`sdk.requests.send`). A confirmação cega usa o serviço **OOB/OAST**, que provisiona um token sob demanda e reutiliza a zona durante o scan.
- Não há socket cru nem navegador headless no backend. Checks que dependeriam disso degradam com elegância: detecções nativas via SDK (CORS, clickjacking, XSS refletido/armazenado, CSRF) quando o navegador está desligado; `http-smuggling` e o modo ativo de `websocket-security` permanecem inertes por impossibilidade no sandbox.
- Compressão (RichFaces/GZIP) usa `fflate/browser` puro em JavaScript.

### Cores no HTTP History

| Cor | Significado |
| :--- | :--- |
| Cinza | Possibilidade ou informação ainda sem confirmação |
| Azul | Vulnerabilidade confirmada de criticidade baixa |
| Amarelo | Vulnerabilidade confirmada de criticidade média |
| Vermelho | Vulnerabilidade confirmada de criticidade alta |
| Roxo | Vulnerabilidade confirmada de criticidade crítica |

Se uma request tiver mais de um achado, prevalece a maior criticidade confirmada. A cor é aplicada à **request original interceptada**, não às requests enviadas pelos checks. A confirmação manual de um achado passivo atualiza a cor; limpar o painel do plugin não remove destaques já gravados no projeto do Caido. Veja [operação](docs/INSTALL.md).

### Findings nativos por host

Após confirmação manual com prova ou prova automática reproduzida, o plugin publica a vulnerabilidade nos Findings do Caido com o reporter `OffensIA Scanner · host`. Nomes de host equivalentes, inclusive diferenças de maiúsculas e ponto final, entram no mesmo grupo; subdomínios distintos ficam em grupos separados. Possibilidades informativas continuam apenas no painel do plugin. Findings criados por versões anteriores mantêm o reporter que já foi salvo; a [API de backend de Findings](https://developer.caido.io/plugins/reference/sdks/backend/findings) não oferece atualização de achados existentes.

## O que o pacote contém

```text
manifest.json                      Metadados e entrypoints do Caido (3.1.0)
backend/index.js                   Backend compilado (registro de 78 checks)
frontend/index.js                  Interface compilada
dist/offensia-scanner-v3.1.0.zip   Pacote instalável desta versão
dist/offensia-scanner-v2.0.*.zip   Pacotes anteriores, preservados
docs/                              Guias deste repositório
```

Os bundles `backend/index.js` e `frontend/index.js` são **construídos no monorepo OffensIA** (pnpm workspaces) e commitados aqui como distribuição. Este repositório não contém o código-fonte TypeScript; ele empacota os artefatos prontos.

## Build e testes

```sh
npm install        # apenas a dependência de empacotamento (fflate)
npm test           # smoke test: o bundle carrega e registra os checks do motor
npm run build      # gera dist/offensia-scanner-v3.1.0.zip + ZIP de documentação
```

No monorepo-fonte: 175 testes, typecheck limpo e bundle sem builtins do Node.

## Segurança e limites

- O backend confere o **scope** antes de cada scan ativo e ao enviar requests dos checks. O discovery limita origem e volume por perfil.
- Os seis perfis vão de Passivo a Bug Bounty; os perfis ativos têm tetos internos de requests. Probes opcionais de SQLi em login POST começam desligados e podem provocar rate limit ou bloqueio de conta.
- Findings de dados sensíveis podem guardar **valores completos** no painel do plugin. Restrinja acesso e saneie o material antes de compartilhar.
- Uma API key de DNSHook é opcional no Environment para contas que exigem autenticação; ela não é exibida.

## Documentação

- [`CHANGELOG.md`](CHANGELOG.md) — histórico de versões.
- [`docs/RCE-ENGINE-CVE-RESEARCH.md`](docs/RCE-ENGINE-CVE-RESEARCH.md) — pesquisa das CVEs e desenho benigno.

> Outros guias em `docs/` vêm da linha 2.0.x e descrevem features desta substituídas na 3.1.0 (seleção de checks por scan, confirmação manual, aba de logs). Estão em alinhamento.
