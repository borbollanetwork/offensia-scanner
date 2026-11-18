<div align="center">

<img src="docs/assets/banner.svg" alt="OffensIA Scanner: requisições analisadas até gerar evidências" width="100%">

# OffensIA Scanner

### Scanner web e API para Caido com escopo, limites e evidências

![Versão](https://img.shields.io/badge/vers%C3%A3o-2.0.1-EA6B24?style=flat-square) ![Caido](https://img.shields.io/badge/plataforma-Caido-26364A?style=flat-square) ![Distribuição](https://img.shields.io/badge/distribui%C3%A7%C3%A3o-pacote%20compilado-26364A?style=flat-square)

[Instalar](#instalação-rápida) · [Usar](#fluxo-de-uso) · [Checks](docs/COVERAGE.md) · [Documentação](#documentação)

</div>

O **OffensIA Scanner 2.0.1** analisa respostas interceptadas por checks passivos e executa checks ativos sob demanda a partir de requests salvas no Caido. Seu painel reúne Dashboard, Scan, Checks, Findings, Logs e Sobre. Este repositório documenta o ZIP recebido, sem alterar o plugin. Consulte [o conteúdo disponível para manutenção](docs/DEVELOPMENT.md).

> Execute checks ativos somente em alvos para os quais você tenha autorização. Um finding automático é um sinal para validação manual, não prova de exploração.

## Instalação rápida

1. Baixe [`dist/offensia-scanner-v2.0.1.zip`](dist/offensia-scanner-v2.0.1.zip). A [documentação completa também está disponível em ZIP](dist/offensia-scanner-documentation-v2.0.1.zip).
2. No Caido, abra **Plugins → Install Package** e selecione o ZIP.
3. Configure o scope no projeto do Caido antes de monitorar ou iniciar scans.
4. Abra **OffensIA Scanner → Scan** e escolha o perfil. Ajuste checks específicos em **Checks**.

O [guia de instalação](docs/INSTALL.md) detalha perfis, controles e solução de problemas. A compatibilidade com uma versão específica do Caido ainda precisa de validação em instalação real.

## Fluxo de uso

| Etapa | Ação | Resultado |
| :--- | :--- | :--- |
| Preparar | Definir o scope do projeto | Delimita requests elegíveis |
| Observar | Navegar pelo proxy em escopo | Executa checks passivos quando habilitados |
| Testar | Clicar com o botão direito em uma request salva e escolher **Plugins → OffensIA Scanner → Scan with OffensIA** | Inicia checks ativos do perfil escolhido |
| Acompanhar | Abrir **Dashboard** e **Logs** | Mostra progresso, requests enviadas e erros |
| Revisar | Abrir **Findings** | Examina sinal, evidência e motivo do check |

Uma request em rascunho precisa ser enviada ou salva antes do scan; o plugin usa a versão registrada no Caido. **Pause**, **Resume** e **Stop** atuam entre etapas e requests: uma request já enviada pode terminar depois de Stop.

## O que o pacote contém

```text
manifest.json                   Metadados e entrypoints do Caido
backend/index.js                Backend compilado e registro de 51 checks
frontend/index.js               Interface compilada e texto de Ajuda embutido
dist/offensia-scanner-v2.0.1.zip Pacote original para instalação
docs/                           Guias deste repositório
```

O ZIP original **não inclui** o monorepo TypeScript, `package.json`, testes, lockfile ou configuração de build citados em seu README antigo. Este repositório não promete `pnpm build` nem reconstrução reproduzível a partir das fontes originais. Os bundles compilados podem ser inspecionados, mas sua manutenção tem [limitações](docs/DEVELOPMENT.md).

## Segurança e limites

- O backend confere o scope antes do scan ativo e ao enviar requests dos checks. O crawler limita a origem e o volume por perfil. Veja [arquitetura](docs/ARCHITECTURE.md).
- Os seis perfis são Passivo, Leve, Médio, Agressivo, Try Harder e Bug Bounty. Os cinco perfis ativos têm tetos internos de 600 a 10.000 requests. Veja [operação](docs/INSTALL.md).
- Probes opcionais de SQLi em login POST começam desligados e podem provocar rate limit ou bloqueio de conta.
- Findings de dados sensíveis podem guardar **valores completos** no projeto do Caido e aparecer em exports. Restrinja acesso e saneie material antes de compartilhar. Veja [privacidade](docs/SECURITY.md).
- Marcadores de serialização, tokens, paths e respostas diferentes são hipóteses; valide e contextualize o impacto.

## Documentação

| Guia | Conteúdo |
| :--- | :--- |
| [Instalação e operação](docs/INSTALL.md) | Instalação, perfis, fluxo e erros comuns |
| [Cobertura](docs/COVERAGE.md) | 51 checks registrados e interpretação |
| [Arquitetura](docs/ARCHITECTURE.md) | Componentes, APIs internas, estado e dados |
| [Segurança e privacidade](docs/SECURITY.md) | Autorização, tráfego, retenção e publicação |
| [Desenvolvimento](docs/DEVELOPMENT.md) | Artefato, validação e fonte editável |
| [Mudanças](CHANGELOG.md) | Histórico verificável do pacote recebido |
| [Contribuição](CONTRIBUTING.md) | Propostas, testes e autoria |

## Autoria

Autor identificado no manifesto original: **Renato Borbolla** — [site](https://renatoborbolla.com) · [e-mail](mailto:borbolla@simulacaoadversarial.com). Contribuições futuras devem ser creditadas separadamente. O pacote não traz uma licença de reutilização; consulte o autor antes de redistribuir ou relicenciar fora do uso autorizado.
