<div align="center">

<img src="docs/assets/banner.svg" alt="OffensIA Scanner: requisições analisadas até gerar evidências" width="100%">

# OffensIA Scanner

### Scanner web e API para Caido com escopo, limites e evidências

![Versão](https://img.shields.io/badge/vers%C3%A3o-2.0.12%20em%20teste-EA6B24?style=flat-square) ![Caido](https://img.shields.io/badge/plataforma-Caido-26364A?style=flat-square) ![Distribuição](https://img.shields.io/badge/distribui%C3%A7%C3%A3o-pacote%20compilado-26364A?style=flat-square)

[Instalar no Caido](#instalação-rápida) · [Versão Burp](#versão-para-burp-suite) · [Usar](#fluxo-de-uso) · [Checks](docs/COVERAGE.md) · [Documentação](#documentação)

</div>

O **OffensIA Scanner 2.0.12** analisa respostas interceptadas por checks passivos e executa checks ativos sob demanda a partir de requests salvas no Caido. O passivo destaca no HTTP History a request original que produziu um achado. Antes de cada scan ativo, você escolhe os checks; crawling e descoberta por wordlist começam desligados. Java4Shell e Spring4Shell têm detecções passivas separadas; a prova de JSP pertence somente a Spring4Shell e exige opt-in próprio. O Dashboard mostra scans ativos em andamento, contagem de informativos e vulnerabilidades confirmadas por severidade. Findings separa possibilidades, observações informativas e vulnerabilidades confirmadas, agrupa achados repetidos por host e lista as chamadas afetadas. O botão de investigação abre etapas próprias do achado: para JSF, prova DNS na POST original e, após callback confirmado na mesma request, prova de comando com opt-in; para Spring4Shell, prova JSP com opt-in; os Findings nativos confirmados também são agrupados por host no reporter. Logs relaciona as chamadas feitas pelos checks. A aba Setup configura a zona OOB usada pelos módulos ativos com callback DNS. Esta versão é derivada do ZIP 2.0.1 recebido. Consulte [o conteúdo disponível para manutenção](docs/DEVELOPMENT.md).

> Execute checks ativos somente em alvos para os quais você tenha autorização. Achados sem prova reproduzida são possibilidades informativas; a prova JSP confirmada exige revisão do impacto e limpeza no servidor.

## Instalação rápida

1. Baixe [`dist/offensia-scanner-v2.0.12.zip`](dist/offensia-scanner-v2.0.12.zip). A [documentação completa também está disponível em ZIP](dist/offensia-scanner-documentation-v2.0.12.zip). A [release 2.0.1](https://github.com/eep0x10/offensia-scanner/releases/tag/v2.0.1) preserva o pacote original.
2. No Caido, abra **Plugins → Install Package** e selecione o ZIP.
3. Configure o scope no projeto do Caido antes de monitorar ou iniciar scans.
4. Abra **OffensIA Scanner → Scan** e escolha o perfil. No menu da request, selecione as ações desta execução antes de iniciar. A aba **Checks** controla quais ficam disponíveis.

O [guia de instalação](docs/INSTALL.md) detalha perfis, controles e solução de problemas. A compatibilidade com uma versão específica do Caido ainda precisa de validação em instalação real.

## Versão para Burp Suite

| Plataforma | Versão | Download | Relação entre as versões |
| :--- | :--- | :--- | :--- |
| Caido | **2.0.12** — linha mantida na `main`, em teste | [ZIP do plugin Caido](https://github.com/eep0x10/offensia-scanner/releases/tag/v2.0.12) | Implementação JavaScript do plugin descrito neste README |
| Burp Suite | **0.5.0** — linha Burp, publicada a partir de `release/3.x` | [JAR e fonte na release Burp](https://github.com/eep0x10/offensia-scanner/releases/tag/burp-v0.5.0) | Reimplementação Java com Montoya API; numeração e cobertura independentes da linha Caido |

A tag **Caido 3.1.3** pertence à branch paralela `release/3.x`; o [PR #8](docs/PR8-REVIEW.md) dessa branch foi encerrado sem substituir a versão 2.0.12 da `main`. Burp 0.5.0 foi desenvolvido nessa branch, mas **não equivale** a Caido 2.0.12 nem a Caido 3.1.3 em recursos ou formato de pacote. Veja [instalação e diferenças da extensão Burp](docs/BURP.md).

## Fluxo de uso

| Etapa | Ação | Resultado |
| :--- | :--- | :--- |
| Preparar | Definir o scope do projeto | Delimita requests elegíveis |
| Observar | Navegar pelo proxy em escopo | Executa checks passivos quando habilitados e destaca requests com achados no HTTP History |
| Testar | Clicar com o botão direito em uma request salva e escolher **Plugins → OffensIA Scanner → Scan with OffensIA** | Abre a seleção de checks; nada é marcado automaticamente |
| Acompanhar | Abrir **Dashboard** e **Logs** | Mostra scans em andamento, gráfico de vulnerabilidades confirmadas e chamadas ativas/passivas |
| Revisar | Abrir **Findings** | Separa possibilidades, informativos e vulnerabilidades confirmadas; agrupa cookies SameSite por host e permite confirmar suspeitas com prova |

Uma request em rascunho precisa ser enviada ou salva antes do scan; o plugin usa a versão registrada no Caido. **Pause**, **Resume** e **Stop** atuam entre etapas e requests: uma request já enviada pode terminar depois de Stop.

### Critérios de classificação

**Informativo** registra um fato sem evidência de falha explorável, como número de telefone ou comentário no código fonte. **Possibilidade** registra uma condição que merece validação, mas ainda não demonstra impacto. Esses dois grupos mantêm severidade `info` no Caido. **Vulnerabilidade confirmada** requer prova automática reproduzida pelo check ou confirmação manual com evidência de impacto; somente então recebe severidade baixa, média, alta ou crítica e vai aos Findings nativos.

CORS com origem refletida e credenciais é uma possibilidade de severidade sugerida média: é preciso demonstrar leitura de resposta sensível com sessão autenticada no navegador. `Access-Control-Allow-Origin: *` com credenciais não prova vazamento, pois o navegador bloqueia a leitura credenciada. Falta de proteção contra clickjacking é possibilidade baixa somente em HTML; uma ação sensível em frame precisa ser reproduzida. Headers de segurança ausentes são sinais de endurecimento, não prova de exploração. O check de SameSite apresenta uma única possibilidade por host, com nomes dos cookies e todas as chamadas afetadas; ausência do atributo pode receber `Lax` por padrão em navegadores modernos. Uma falha CSRF requer prova independente. Valores de cookies não são exibidos nesse agrupamento.

**Ver no History** filtra a request original por ID no HTTP History. Requests geradas pelo plugin continuam disponíveis em Search com a origem Plugin habilitada.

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

Após confirmação manual com prova ou prova automática reproduzida, o plugin publica a vulnerabilidade nos Findings do Caido com o reporter `OffensIA Scanner · host`. Nomes de host equivalentes, inclusive diferenças de maiúsculas e ponto final, entram no mesmo grupo; subdomínios distintos ficam em grupos separados. Possibilidades informativas continuam apenas no painel do plugin. Findings criados antes da versão 2.0.5 mantêm o reporter que já foi salvo; a [API de backend de Findings](https://developer.caido.io/plugins/reference/sdks/backend/findings) não oferece atualização de achados existentes.

Na aba **Findings** do plugin, cada categoria mostra os hosts em grupos expansíveis com a quantidade de achados. A lista de chamadas do detalhe tem rolagem própria e mantém o caminho completo no tooltip; a confirmação manual usa opções de criticidade sempre visíveis. O primeiro grupo abre inicialmente; os demais podem ser abertos sob demanda. Selecionar um achado mantém seu grupo aberto e mostra a prova no painel de detalhes.

### Java4Shell e nginx2root: triagem passiva

Do [PR #3](https://github.com/eep0x10/offensia-scanner/pull/3), foram adaptados dois checks sem tráfego adicional. `java4shell-detection` (CVE-2026-114938) correlaciona um sinal de aplicação Java com uma entrada Base64 observada, como autenticação Basic ou parâmetro SAML. O resultado é **informativo**, pois HTTP não revela a versão exata do OpenJDK, CPU nem o caminho de decodificação. `nginx2root-detection` (CVE-2026-123007) compara o banner `Server` com faixas upstream afetadas; backports e configuração HTTP/2 também não são verificáveis por esse banner. Nenhum envia payload de corrupção de memória. Veja [a revisão do PR](docs/PR3-REVIEW.md) e [cobertura](docs/COVERAGE.md).

### Spring4Shell (CVE-2022-22965)

O check **Spring4Shell Passive Watch** observa parâmetros `class.module.classLoader` em query e formulários. Uma correspondência aparece em **Possibilidades** e colore a request original de cinza. Um nome de parâmetro, erro ou versão exposta não comprova exploração; o [aviso oficial do Spring](https://spring.io/security/cve-2022-22965/) descreve as condições de JDK, container, WAR e versão afetada.

Para uma prova autorizada, selecione **Spring4Shell JSP Proof** no diálogo do scan e marque separadamente **Permitir prova Spring4Shell com gravação de JSP**. O botão **Marcar visíveis** não escolhe esse check. A PoC tenta escrever um JSP que imprime apenas um marcador exclusivo e se remove; não aceita comandos. Só um retorno HTTP 200 com o marcador esperado produz vulnerabilidade confirmada. A técnica altera temporariamente o AccessLogValve e a restauração usa valores comuns do Tomcat, que podem sobrescrever configuração customizada. Verifique e restaure os logs e remova o JSP se permanecer. Consulte [operação](docs/INSTALL.md) e [privacidade/segurança](docs/SECURITY.md).

## O que o pacote contém

```text
manifest.json                   Metadados e entrypoints do Caido
backend/index.js                Backend compilado e registro de 58 checks
frontend/index.js               Interface compilada e texto de Ajuda embutido
THIRD-PARTY-NOTICES.md          Licença da dependência incluída no frontend
dist/offensia-scanner-v2.0.1.zip Baseline original, preservado
dist/offensia-scanner-v2.0.12.zip Pacote candidato gerado pelo build
docs/                           Guias deste repositório
```

O ZIP original **não inclui** o monorepo TypeScript, testes ou lockfile citados em seu README antigo. Para esta versão, o frontend foi reconstruído a partir do bundle 2.0.1, com Anime.js, e um build verificável foi adicionado ao repositório. O backend ainda é editado no bundle derivado. Execute `npm ci`, `npm test` e `npm run build` para produzir o pacote 2.0.12. Veja [limitações e proveniência](docs/DEVELOPMENT.md).

## Segurança e limites

- O backend confere o scope antes do scan ativo e ao enviar requests dos checks. O crawler limita a origem e o volume por perfil. Veja [arquitetura](docs/ARCHITECTURE.md).
- Os seis perfis são Passivo, Leve, Médio, Agressivo, Try Harder e Bug Bounty. Os cinco perfis ativos têm tetos internos de 600 a 10.000 requests. Nenhum check ativo roda sem escolha por execução. Crawling e wordlist são opções independentes e desligadas ao abrir. Veja [operação](docs/INSTALL.md).
- Probes opcionais de SQLi em login POST começam desligados e podem provocar rate limit ou bloqueio de conta.
- Todo sinal sem confirmação, inclusive paths ocultos, arquivos, senhas, secrets, `jsf_tree` e parâmetros Spring4Shell, aparece como **Informativo** apenas no painel do plugin. O envio ao Findings nativo do Caido requer confirmação manual documentada ou prova automática reproduzida. A PoC Spring4Shell e as provas JSF DNS/RCE podem marcar prova automática após opt-in e callback verificado; confira [limites](docs/ARCHITECTURE.md).
- Findings de dados sensíveis podem guardar **valores completos** no painel do plugin e, quando confirmados, no projeto do Caido e em exports. Restrinja acesso e saneie material antes de compartilhar. Veja [privacidade](docs/SECURITY.md).
- Marcadores de serialização, tokens, paths e respostas diferentes são hipóteses; valide e contextualize o impacto.
- Requests geradas pelo plugin ficam em **Search → Advanced → Source → Plugin**; essa origem vem desmarcada por padrão. No teste isolado com Caido 0.59.1, elas não apareceram no **HTTP History**. Veja [operação](docs/INSTALL.md).
- As cores do HTTP History usam o metadado nativo da request via GraphQL do Caido 0.59.1. Alterações futuras nessa API podem interromper os destaques sem impedir a detecção dos achados.

## Documentação

| Guia | Conteúdo |
| :--- | :--- |
| [Instalação e operação](docs/INSTALL.md) | Instalação, perfis, fluxo e erros comuns |
| [Cobertura](docs/COVERAGE.md) | 58 checks registrados e interpretação |
| [Setup OOB](docs/OOB-SETUP.md) | Domínio DNS, API de callbacks e provas JSF |
| [Revisão do PR #3](docs/PR3-REVIEW.md) | Integração seletiva e limites dos checks recebidos |
| [Arquitetura](docs/ARCHITECTURE.md) | Componentes, APIs internas, estado e dados |
| [Segurança e privacidade](docs/SECURITY.md) | Autorização, tráfego, retenção e publicação |
| [Desenvolvimento](docs/DEVELOPMENT.md) | Artefato, validação e fonte editável |
| [Mudanças](CHANGELOG.md) | Histórico verificável do pacote recebido |
| [Contribuição](CONTRIBUTING.md) | Propostas, testes e autoria |

## Autoria

- **Renato Borbolla** — autor identificado no manifesto do pacote 2.0.1 recebido; [site](https://renatoborbolla.com) · [e-mail](mailto:borbolla@simulacaoadversarial.com).
- **Eric Evideira Paulo** — coautor da evolução e manutenção deste repositório privado.

O manifesto do Caido tem um único campo `author.name`; ele apresenta os dois nomes. O pacote original não traz uma licença de reutilização; consulte os autores antes de redistribuir ou relicenciar fora do uso autorizado.
