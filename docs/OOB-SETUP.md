# Setup de callbacks DNS

A aba **Setup** guarda as configurações usadas pelos checks ativos que precisam observar consultas DNS fora do alvo. Ela não altera o resolvedor DNS do servidor testado. O domínio configurado deve ser uma zona que você controla e para a qual o serviço OOB registra consultas; a URL HTTPS consulta esses registros.

## Configurar

1. No painel do OffensIA, abra **Setup**.
2. Informe o domínio de callback, por exemplo `probe.seu-dominio.example`.
3. Informe a URL HTTPS da API que devolve os eventos. Use `{zone}` onde a zona deve ser inserida. HTTP é aceito somente em `localhost` ou `127.0.0.1` para laboratório.
4. Se a API exigir a chave no header `Api-Key`, preencha **Chave da API**. O campo vazio preserva uma chave já salva; **Remover chave salva** apaga a anterior.
5. Salve. Em **Scan**, selecione explicitamente o módulo ativo para cada execução.

A chave é guardada em texto no banco SQLite local do plugin, dentro dos dados do Caido, e não é devolvida pela API de leitura do painel. Proteja o projeto, o perfil do usuário e os backups do Caido. Não coloque a chave no repositório nem em capturas de tela. A URL também pode conter parâmetros sensíveis; prefira o campo de chave quando o provedor aceitar `Api-Key`.

## Contrato da API de callbacks

A API deve responder HTTP 200 com JSON. O plugin aceita uma lista em `data` ou `events`; cada evento DNS deve ter `type: "dns"`, `hostname` e `created_at` em data ISO 8601. A consulta precisa devolver eventos recentes durante pelo menos 90 segundos após o probe JSF. Cada tentativa usa um subdomínio aleatório; o check só aceita o hostname exato e um evento posterior ao envio (com tolerância de cinco segundos para relógios). Para a prova de comando, o segundo callback deve conter o resultado DNS-safe como prefixo do **mesmo** hostname com nonce.

```json
{
  "events": [
    { "type": "dns", "hostname": "jsf-abc.probe.seu-dominio.example", "created_at": "2026-11-18T20:00:00Z" }
  ]
}
```

Se o provedor usar outro formato ou outro header de autenticação, será necessário adaptar o conector antes de usar esses checks. Salvar a URL não testa o serviço nem garante que os callbacks estejam funcionando.

## Fluxo JSF

- `java-deser-watch` apenas observa marcadores no tráfego. Seu resultado permanece informativo.
- `jsf-deser-active-triage` faz uma GET na página JSF da mesma origem e informa se o campo ainda aparece. Não envia gadget.
- `jsf-deser-dns-proof` altera **uma** POST salva com `jsf_tree_64`, insere um objeto URLDNS e consulta a API por um callback único. A confirmação é de processamento do objeto serializado e resolução DNS, não de execução de comando.
- `jsf-deser-rce-proof` só roda após uma prova DNS confirmada para a mesma request original. No fluxo dirigido, selecione a etapa RCE e marque o opt-in específico no diálogo. Ele tenta a cadeia CC6 com o comando fixo `whoami`; confirma apenas quando a API contém o marcador e uma resposta associada ao mesmo nonce. A ausência de callback não descarta a vulnerabilidade: a aplicação pode não ter a biblioteca exigida, não permitir saída DNS/HTTP ou usar outro formato de estado.
- `log4shell` usa a mesma zona OOB para probes JNDI/DNS limitados. Callback indica lookup e gera apenas possibilidade informativa; não é prova de RCE.

Esses checks só atuam sobre requests salvas em scope, após seleção manual no scan. Os payloads e respostas do alvo podem conter material sensível; os logs do plugin omitem corpos e query strings, enquanto o projeto do Caido pode conservar a request completa. Reproduza primeiro em um laboratório controlado. Consulte [operação](INSTALL.md), [cobertura](COVERAGE.md) e [segurança](SECURITY.md).

## Investigação a partir de Findings

Abra o achado **JSF serialized ViewState observed** e clique em **Investigar ativamente este achado**. Escolha uma request original em scope. A prova DNS exige uma POST salva com `jsf_tree_64`; requests sem esse campo mostram a etapa desabilitada. Configure a zona OOB antes de iniciar. Uma prova DNS confirmada habilita a etapa de comando apenas para aquela mesma request. Esta etapa exige novo opt-in e tenta `whoami` com saída associada ao nonce na zona DNS configurada. O resultado pode revelar o nome do usuário do processo ao serviço OOB. Cada execução envia somente o check escolhido, sem crawling ou descoberta por wordlist.
