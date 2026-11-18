<div align="center">

<img src="docs/assets/banner.svg" alt="OffensIA Scanner: requisições analisadas até gerar evidências" width="100%">

# OffensIA Scanner

### Scanner web e API para Caido com escopo, limites e evidências

![Versão](https://img.shields.io/badge/vers%C3%A3o-2.0.3%20em%20teste-EA6B24?style=flat-square) ![Caido](https://img.shields.io/badge/plataforma-Caido-26364A?style=flat-square) ![Distribuição](https://img.shields.io/badge/distribui%C3%A7%C3%A3o-pacote%20compilado-26364A?style=flat-square)

[Instalar](#instalação-rápida) · [Usar](#fluxo-de-uso) · [Checks](docs/COVERAGE.md) · [Documentação](#documentação)

</div>

O **OffensIA Scanner 2.0.3** analisa respostas interceptadas por checks passivos e executa checks ativos sob demanda a partir de requests salvas no Caido. Antes de cada scan ativo, você escolhe os checks; crawling e descoberta por wordlist começam desligados. O Dashboard mostra scans ativos em andamento e vulnerabilidades confirmadas por severidade. Findings separa possibilidades informativas de vulnerabilidades confirmadas, e Logs relaciona as chamadas feitas pelos checks. Esta versão é uma candidata construída sobre o ZIP 2.0.1 recebido. Consulte [o conteúdo disponível para manutenção](docs/DEVELOPMENT.md).

> Execute checks ativos somente em alvos para os quais você tenha autorização. Um finding automático é um sinal para validação manual, não prova de exploração.

## Instalação rápida

1. Baixe [`dist/offensia-scanner-v2.0.3.zip`](dist/offensia-scanner-v2.0.3.zip). A [documentação completa também está disponível em ZIP](dist/offensia-scanner-documentation-v2.0.3.zip). A [release 2.0.1](https://github.com/eep0x10/offensia-scanner/releases/tag/v2.0.1) preserva o pacote original.
2. No Caido, abra **Plugins → Install Package** e selecione o ZIP.
3. Configure o scope no projeto do Caido antes de monitorar ou iniciar scans.
4. Abra **OffensIA Scanner → Scan** e escolha o perfil. No menu da request, selecione as ações desta execução antes de iniciar. A aba **Checks** controla quais ficam disponíveis.

O [guia de instalação](docs/INSTALL.md) detalha perfis, controles e solução de problemas. A compatibilidade com uma versão específica do Caido ainda precisa de validação em instalação real.

## Fluxo de uso

| Etapa | Ação | Resultado |
| :--- | :--- | :--- |
| Preparar | Definir o scope do projeto | Delimita requests elegíveis |
| Observar | Navegar pelo proxy em escopo | Executa checks passivos quando habilitados |
| Testar | Clicar com o botão direito em uma request salva e escolher **Plugins → OffensIA Scanner → Scan with OffensIA** | Abre a seleção de checks; nada é marcado automaticamente |
| Acompanhar | Abrir **Dashboard** e **Logs** | Mostra scans em andamento, gráfico de vulnerabilidades confirmadas e chamadas ativas/passivas |
| Revisar | Abrir **Findings** | Separa possibilidades informativas de vulnerabilidades confirmadas; permite confirmar manualmente com criticidade e prova |

Uma request em rascunho precisa ser enviada ou salva antes do scan; o plugin usa a versão registrada no Caido. **Pause**, **Resume** e **Stop** atuam entre etapas e requests: uma request já enviada pode terminar depois de Stop.

## O que o pacote contém

```text
manifest.json                   Metadados e entrypoints do Caido
backend/index.js                Backend compilado e registro de 51 checks
frontend/index.js               Interface compilada e texto de Ajuda embutido
THIRD-PARTY-NOTICES.md          Licença da dependência incluída no frontend
dist/offensia-scanner-v2.0.1.zip Baseline original, preservado
dist/offensia-scanner-v2.0.3.zip Pacote candidato gerado pelo build
docs/                           Guias deste repositório
```

O ZIP original **não inclui** o monorepo TypeScript, testes ou lockfile citados em seu README antigo. Para esta versão, o frontend foi reconstruído a partir do bundle 2.0.1, com Anime.js, e um build verificável foi adicionado ao repositório. O backend ainda é editado no bundle derivado. Execute `npm ci`, `npm test` e `npm run build` para produzir o pacote 2.0.3. Veja [limitações e proveniência](docs/DEVELOPMENT.md).

## Segurança e limites

- O backend confere o scope antes do scan ativo e ao enviar requests dos checks. O crawler limita a origem e o volume por perfil. Veja [arquitetura](docs/ARCHITECTURE.md).
- Os seis perfis são Passivo, Leve, Médio, Agressivo, Try Harder e Bug Bounty. Os cinco perfis ativos têm tetos internos de 600 a 10.000 requests. Nenhum check ativo roda sem escolha por execução. Crawling e wordlist são opções independentes e desligadas ao abrir. Veja [operação](docs/INSTALL.md).
- Probes opcionais de SQLi em login POST começam desligados e podem provocar rate limit ou bloqueio de conta.
- Todo sinal sem confirmação, inclusive paths ocultos, arquivos, senhas, secrets e `jsf_tree`, aparece como **Informativo** apenas no painel do plugin. O envio ao Findings nativo do Caido requer confirmação manual documentada ou prova automática marcada pelo check. O bundle atual não marca provas automáticas; confira [limites](docs/ARCHITECTURE.md).
- Findings de dados sensíveis podem guardar **valores completos** no painel do plugin e, quando confirmados, no projeto do Caido e em exports. Restrinja acesso e saneie material antes de compartilhar. Veja [privacidade](docs/SECURITY.md).
- Marcadores de serialização, tokens, paths e respostas diferentes são hipóteses; valide e contextualize o impacto.
- Requests geradas pelo plugin ficam em **Search → Advanced → Source → Plugin**; essa origem vem desmarcada por padrão. No teste isolado com Caido 0.59.1, elas não apareceram no **HTTP History**. Veja [operação](docs/INSTALL.md).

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
