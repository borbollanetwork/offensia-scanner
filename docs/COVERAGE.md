# Cobertura registrada

O array `checks` em `backend/index.js` registra **51 checks** na versão 2.0.4. A tabela agrupa IDs reais do bundle; estar registrado não significa ser aplicável a toda request, estar habilitado em toda configuração, ser escolhido para um scan ativo ou ter resultado confirmado. Nenhum check do bundle atual marca prova automática com `validationStatus: "confirmed"`; seus sinais permanecem informativos até confirmação manual documentada.

| Grupo | Checks (IDs) |
| :--- | :--- |
| Configuração, headers e cookies | `clickjacking-header`, `cookie-httponly-flag`, `cookie-secure-flag`, `cookie-samesite`, `csp-evaluation`, `cors-advanced`, `csrf-missing`, `security-headers-missing`, `mixed-content`, `server-version-disclosure`, `outdated-server` |
| Exposição e descoberta | `backup-files`, `content-discovery`, `debug-panel-discovery`, `directory-listing`, `htaccess-disclosure`, `swagger-exposure`, `verbose-error-disclosure`, `excessive-data-exposure`, `secrets-disclosure`, `sensitive-discoverer`, `sensitive-data-in-url`, `subdomain-takeover-dns` |
| Serialização e autenticação | `serialized-data-marker`, `java-deser-watch`, `jwt-weak-signing`, `unauth-api-access`, `idor-pattern` |
| Injeção | `boolean-blind-sqli`, `mssql-error-based-sqli`, `oracle-error-based-sqli`, `postgres-error-based-sqli`, `sqlite-error-based-sqli`, `nosql-injection`, `ldap-injection`, `xpath-injection`, `ssti-advanced`, `ssi-injection`, `crlf-injection`, `email-header-injection`, `host-header-advanced`, `log4shell`, `prototype-pollution`, `reflected-xss-advanced` |
| Lógica, API e navegador | `cache-poisoning`, `file-upload-extension`, `form-link-attack`, `graphql-field-suggestion`, `http-param-pollution`, `jsonp-callback`, `open-redirect-advanced` |

## Como interpretar

- Checks passivos analisam dados que o Caido já recebeu; checks ativos podem enviar novas requests. O tipo de cada check está no `metadata.type` do bundle e é apresentado na aba **Checks**. No scan ativo, nenhum check é selecionado automaticamente.
- `sensitive-discoverer` busca padrões em corpos de resposta até 5 MB. `secrets-disclosure` também identifica candidatos a segredos. Ambos podem exibir valores completos. Uma regex pode produzir falso positivo; um formato comprimido ou cifrado pode passar sem detecção.
- `serialized-data-marker` e `java-deser-watch` identificam marcadores de serialização Java, inclusive representações codificadas. Não executam gadget chains nem provam desserialização insegura ou RCE.
- Checks de injeção dependem de contexto e diferenças de resposta. Um erro, reflexão ou comparação booleana merece reprodução e controle independente.
- Descoberta de caminho, documentação API ou painel acessível identifica superfície exposta; a classificação de vulnerabilidade depende de autenticação, conteúdo e impacto.
- Os probes SQLi de login POST são opção separada, desligada por padrão. Consulte [operação](INSTALL.md).

A lista mede cobertura **implementada no registro**, não porcentagem de vulnerabilidades detectáveis. Não há testes de regressão ou resultados de precisão no ZIP para estimar sensibilidade e falsos positivos.
