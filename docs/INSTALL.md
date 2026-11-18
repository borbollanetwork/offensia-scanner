# Instalação e operação

## Requisitos e instalação

É necessário ter o Caido com suporte a instalação de pacotes de plugin e um projeto com scope definido. Este pacote não exige Node.js ou pnpm para ser instalado. A versão mínima compatível do Caido não consta do artefato e não foi testada nesta preparação.

1. Baixe [`offensia-scanner-v2.0.12.zip`](../dist/offensia-scanner-v2.0.12.zip) sem descompactar. A [versão original 2.0.1](https://github.com/eep0x10/offensia-scanner/releases/tag/v2.0.1) continua disponível.
2. No Caido, abra **Plugins → Install Package** e selecione o arquivo.
3. Confirme que **OffensIA Scanner** aparece na navegação. Abra **Scan** e revise o perfil antes de qualquer check ativo. Para provas DNS, configure a aba **Setup** conforme [o guia OOB](OOB-SETUP.md).
4. Configure o scope no projeto do Caido. Mantenha fora dele hosts e rotas sem autorização.

O pacote 2.0.12 contém `manifest.json`, `backend/index.js`, `frontend/index.js`, `THIRD-PARTY-NOTICES.md` e o README atual. O ZIP 2.0.1 em `dist/` permanece byte a byte igual ao arquivo recebido.

## Perfis

| Perfil | Requests ativas máximas por scan | Alvos descobertos máximos |
| :--- | ---: | ---: |
| Passivo | 0 | 0 |
| Leve | 600 | 5 |
| Médio | 2.500 | 20 |
| Agressivo | 5.000 | 50 |
| Try Harder | 8.000 | 75 |
| Bug Bounty | 10.000 | 100 |

Esses são tetos internos do backend 2.0.12, não previsão do tráfego efetivo. O perfil seleciona agressividade e orçamento; **Threads** controla de 1 a 4 checks simultâneos. Cada check pode enviar múltiplas requests. O backend também define timeout de scan ativo de 30 minutos, de check de 5 minutos e timeout de request configurável. O contador no Dashboard e os Logs ajudam a acompanhar o volume real.

## Executar

### Passivo

Com o plugin habilitado, respostas interceptadas em scope passam pelos checks passivos habilitados. Sem seleção explícita de scope no estado do plugin, o passivo considera todos os presets definidos no projeto; sem preset, ele não analisa requests. Revise a aba **Checks** e use **Findings** para examinar sinais. A seleção de projeto limpa a fila e o estado de sessões em memória quando o projeto muda.

Quando o passivo encontra um sinal, a **request original** recebe uma cor no HTTP History: **cinza** para possibilidade informativa; **azul**, **amarelo**, **vermelho** e **roxo** para vulnerabilidade confirmada de severidade baixa, média, alta e crítica. Um mesmo registro mantém a maior severidade confirmada. Ao confirmar manualmente um achado passivo em **Findings**, a cor é promovida. O destaque é metadado nativo do Caido: limpar a lista de achados do plugin não apaga a cor. Para remover uma cor, clique com o botão direito na request no HTTP History e escolha **Highlight → No color**. Essa integração foi desenvolvida para o Caido 0.59.1 e depende da mutação GraphQL `updateRequestMetadata`.

### Ativo

1. Selecione uma request **salva** no HTTP History ou no editor após enviá-la/salvá-la.
2. Clique com o botão direito e escolha **Plugins → OffensIA Scanner → Scan with OffensIA**. Isso abre o diálogo; ainda não envia requests.
3. Marque os checks desta execução. Nenhum começa marcado. **Crawling** e **Descoberta por wordlist** são opções separadas, ambas desligadas ao abrir. O botão **Marcar visíveis** não as ativa.
4. Se necessário, marque **Form Link Attack** e então a opção independente **SQLi em login POST**. Ela também começa desligada.
5. Clique **Iniciar scan**. Acompanhe **Dashboard** e **Logs**. Use **Pause/Resume** para suspender novas etapas ou **Stop** para cancelar. Requests em voo podem terminar.
6. Revise **Possibilidades** no contexto da request original. Se reproduzir uma vulnerabilidade, selecione **Baixa**, **Média**, **Alta** ou **Crítica**, descreva a prova e confirme no painel. Somente então o plugin cria um Finding nativo no Caido. A aba **Vulnerabilidades confirmadas** e o gráfico do Dashboard refletem essa promoção.

Na aba **Findings** do plugin, abra o grupo do host para ver suas possibilidades ou vulnerabilidades confirmadas. Achados equivalentes no mesmo host aparecem em um cartão; abra a descrição para ver todas as requests afetadas. Quando existe um módulo profundo para aquele sinal, **Investigar ativamente este achado** abre as etapas específicas e permite escolher a request original apta. Essa ação não abre a lista genérica nem inclui crawling ou wordlist. O primeiro grupo aparece aberto; os demais ficam recolhidos até você abri-los. A seleção de um achado mantém o grupo aberto e mostra detalhes, prova e opção de confirmação quando aplicável.

Nos Findings nativos, filtre os reporters `OffensIA Scanner · <host>` para ver as vulnerabilidades confirmadas separadas por host. Subdomínios são grupos próprios. Findings criados antes da versão 2.0.5 continuam no reporter antigo; uma atualização do plugin não altera registros já salvos pelo Caido.

Para testar um host inteiro, abra a ação no cabeçalho do grupo em **Findings**; o diálogo enumera até 2.000 requests em scope do host e exige seleção de módulos. A ação de uma request permite alternar entre a chamada e o host inteiro. Consulte [Setup OOB](OOB-SETUP.md) para as provas JSF.

O perfil **Passivo** impede o início do scan ativo. O scan ativo inclui apenas checks ativos e passivos selecionados no diálogo. Crawling e wordlist só entram quando marcados explicitamente para aquela execução. O crawler de conteúdo respeita mesma origem, profundidade, scope e orçamento. Os probes opcionais de SQLi em login POST geram até quatro requests por campo com credenciais sintéticas; podem disparar rate limit ou bloqueio.

### Triar Java4Shell e nginx2root

Com o passivo habilitado, `java4shell-detection` mostra uma possibilidade informativa quando observa uma aplicação Java e uma entrada Base64, como autenticação Basic ou SAML. Consulte no servidor o build do runtime, a CPU e as medidas aplicadas; o tráfego HTTP não confirma esses requisitos. `nginx2root-detection` mostra uma possibilidade por banner de nginx em faixa upstream afetada; confirme versão real, backport e HTTP/2 no host. Nenhum check de triagem envia payload.

### Validar Spring4Shell

O check passivo `spring4shell-passive` procura nomes de parâmetros `class.module.classLoader` em query ou formulários de requests já interceptadas. O sinal aparece como **Possibilidade · Informativo**, com destaque cinza no HTTP History. Ele não prova versão, WAR, JDK, binding efetivo ou execução. O [aviso do Spring](https://spring.io/security/cve-2022-22965/) descreve as condições conhecidas; JSON em `@RequestBody` não é um sinal positivo para essa rota.

Para tentar uma prova ativa, escolha uma request salva do endpoint de formulário autorizado e abra **Scan with OffensIA**. Marque **Spring4Shell JSP Proof** e, separadamente, **Permitir prova Spring4Shell com gravação de JSP**. A opção começa desligada a cada abertura e **Marcar visíveis** não seleciona a PoC. O plugin tenta gravar `/offensia-s4s-<nonce>.jsp` em `webapps/ROOT`, consultá-lo e confirmar somente se a resposta contiver o marcador exclusivo. O JSP imprime o marcador e tenta apagar o próprio arquivo; não oferece execução de comandos recebidos por HTTP.

**Prepare a restauração antes do teste.** A PoC muda as propriedades de AccessLogValve e tenta repor valores comuns (`pattern=common`, `directory=logs`, `prefix=localhost_access_log`, `suffix=.txt`, data diária). Esses valores podem diferir do ambiente real. Verifique o log do Tomcat, restaure a configuração original e remova qualquer JSP residual. Falha da PoC não descarta a vulnerabilidade: outras topologias, caminhos de WAR e controles de escrita podem impedir este método específico.

Os Logs exibem chamadas feitas pelos checks ativos e passivos, incluindo o ID da request salva pelo Caido. A lista carrega 200 itens por vez com **Mostrar mais** até alcançar todo o registro em memória do projeto. Para abrir o tráfego na interface nativa, vá a **Search → Advanced → Source** e marque **Plugin**, que vem desmarcado por padrão. Use o ID exibido em Logs para filtrar a request. No Caido 0.59.1, o teste isolado confirmou que a request do plugin aparece em Search com essa opção e **não** em HTTP History; essa aba mostra tráfego passado pelo proxy. O SDK do Caido não expõe uma opção para publicar requests geradas pelo plugin em HTTP History.

## Diagnóstico

| Sintoma | Verifique |
| :--- | :--- |
| Menu indisponível ou request rejeitada | Salve a request, confira o ID e o scope no Caido. |
| Scan não começa | Confira se o perfil não é Passivo, se há uma request selecionada e se o plugin está carregado. |
| Scan termina cedo | Veja orçamento atingido, timeout e erro em Dashboard/Logs. |
| Finding ausente | Confira check habilitado, condição de aplicabilidade, resposta recebida e deduplicação. Ausência não prova segurança. |
| Configuração/sessões somem após reinício | O backend deste pacote mantém config e sessões em memória; não há persistência própria implementada. Findings criados pela API do Caido podem seguir a retenção do projeto. |

Não execute um scan em um alvo real somente para diagnosticar a instalação. Use ambiente de laboratório sob seu controle e registre a versão do Caido antes de concluir compatibilidade.
