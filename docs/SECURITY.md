# Segurança e privacidade

## Autorização e tráfego

Use somente projetos e alvos autorizados. Defina o scope no Caido, revise o perfil e marque as ações de cada scan ativo no diálogo. Nada começa selecionado; crawling e wordlist são opt-ins independentes. O bundle verifica scope na entrada do scan e no envio de requests ativas, mas uma chamada em curso pode concluir após Stop. Perfis altos podem enviar milhares de requests. Teste primeiro em laboratório controlado quando avaliar mudança de comportamento.

Checks que enviam payloads podem afetar logs, controles de rate limit, sessão e respostas do alvo. Os probes de login POST usam credenciais sintéticas, mas podem acionar defesa automática; ficam desativados por padrão. Não habilite em produção sem escopo e orçamento adequados.

## Dados em findings

Findings de `sensitive-discoverer` e `secrets-disclosure` podem conter tokens, PII ou outros valores completos. Eles aparecem na interface e podem ser gravados no projeto do Caido. Antes de exportar projeto, relatório, log ou captura, remova dados de cliente e segredos. Restrinja acesso ao projeto e trate seus backups como material sensível.

O backend mantém sua configuração, fila, sessões e lista própria de findings em memória. Ele também chama `sdk.findings.create`; não presuma que limpar a lista do plugin remova findings já criados pelo Caido. A retenção efetiva do Caido deve ser verificada na instalação usada.

## Publicação do repositório

Este repositório privado contém apenas o pacote fornecido e documentação. Não adicione projetos Caido, HAR, PCAP, requests autenticadas, logs, bancos, `.env`, chaves ou evidências de clientes. Um repositório privado reduz exposição, mas não substitui sanitização ou controle de colaboradores.

## Reportar problemas

Para um defeito no plugin, abra uma issue privada com versão, comportamento e reprodução em alvo próprio, sem dados reais de cliente. Para um segredo detectado em aplicação de terceiros, use o canal de reporte autorizado do respectivo engagement; não cole o valor no GitHub.
