# Segurança e privacidade

## Autorização e tráfego

Use somente projetos e alvos autorizados. Defina o scope no Caido, revise o perfil e marque as ações de cada scan ativo no diálogo. Nada começa selecionado; crawling e wordlist são opt-ins independentes. O bundle verifica scope na entrada do scan e no envio de requests ativas, mas uma chamada em curso pode concluir após Stop. Perfis altos podem enviar milhares de requests. Teste primeiro em laboratório controlado quando avaliar mudança de comportamento.

Checks que enviam payloads podem afetar logs, controles de rate limit, sessão e respostas do alvo. Os probes de login POST usam credenciais sintéticas, mas podem acionar defesa automática; ficam desativados por padrão. Não habilite em produção sem escopo e orçamento adequados.

O detector passivo Spring4Shell não envia requests. A PoC ativa Spring4Shell exige selecionar o check e habilitar a gravação de JSP para cada scan. Ela reconfigura o AccessLogValve do Tomcat para escrever um JSP de marcador, consulta o arquivo e tenta restaurar valores comuns de log e apagar o JSP ao executá-lo. Esses valores **não são necessariamente a configuração anterior do alvo**. Falhas, parada do scan ou peculiaridades do container podem deixar o arquivo ou a configuração alterada. Antes de usar, combine com o responsável pelo servidor como inspecionar e restaurar logs e remover o artefato. Não execute em aplicações sem permissão explícita para escrita no servidor.

As provas ativas JSF inserem objetos Java serializados em uma POST selecionada. A prova DNS faz consulta indireta à zona OOB configurada; a prova RCE tenta executar o comando fixo `whoami` e exige opt-in adicional. O callback DNS não prova RCE. O serviço OOB recebe nomes de host derivados do teste e o resultado reduzido do comando, se houver. A chave da API OOB é armazenada em texto no SQLite local do plugin; proteja os dados e backups do Caido. Consulte [Setup OOB](OOB-SETUP.md) antes de configurar o serviço.

Os checks `java4shell-detection` e `nginx2root-detection` inspecionam apenas o tráfego já capturado. O primeiro não envia Base64 malformado ao decodificador do OpenJDK; o segundo não dispara a falha de memória do nginx. Ambos são possibilidades informativas, pois as condições decisivas dependem de runtime, CPU, configuração ou correções locais não demonstradas por HTTP.

## Dados em findings

Findings de `sensitive-discoverer` e `secrets-disclosure` podem conter tokens, PII ou outros valores completos. Possibilidades ficam como **Informativo** no painel do plugin; somente vulnerabilidades confirmadas são criadas nos Findings nativos do Caido. Uma confirmação manual exige prova textual e pode copiar valores sensíveis para o projeto do Caido. Antes de exportar projeto, relatório, log ou captura, remova dados de cliente e segredos. Restrinja acesso ao projeto e trate seus backups como material sensível.

O backend mantém sua configuração, fila, sessões, logs de metadados de chamadas e lista própria de findings em memória. Ele chama `sdk.findings.create` apenas para achados confirmados; não presuma que **Limpar painel** remova findings já criados pelo Caido. A retenção efetiva do Caido deve ser verificada na instalação usada. Findings nativos de versões anteriores, quando criados a partir de sinais potenciais, não são apagados automaticamente pela atualização.

## Publicação do repositório

Este repositório privado contém apenas o pacote fornecido e documentação. Não adicione projetos Caido, HAR, PCAP, requests autenticadas, logs, bancos, `.env`, chaves ou evidências de clientes. Um repositório privado reduz exposição, mas não substitui sanitização ou controle de colaboradores.

## Reportar problemas

Para um defeito no plugin, abra uma issue privada com versão, comportamento e reprodução em alvo próprio, sem dados reais de cliente. Para um segredo detectado em aplicação de terceiros, use o canal de reporte autorizado do respectivo engagement; não cole o valor no GitHub.
