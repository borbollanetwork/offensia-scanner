# Cobertura registrada

O array `checks` em `backend/index.js` registra **58 checks** na versão 2.0.10. A tabela agrupa IDs reais do bundle; estar registrado não significa ser aplicável a toda request, estar habilitado em toda configuração, ser escolhido para um scan ativo ou ter resultado confirmado. A PoC Spring4Shell e as provas JSF DNS/RCE podem confirmar automaticamente após a evidência esperada; os demais sinais sem prova continuam informativos.

| Grupo | Checks (IDs) |
| :--- | :--- |
| Configuração, headers e cookies | `clickjacking-header`, `cookie-httponly-flag`, `cookie-secure-flag`, `cookie-samesite`, `csp-evaluation`, `cors-advanced`, `csrf-missing`, `security-headers-missing`, `mixed-content`, `server-version-disclosure`, `outdated-server` |
| Exposição e descoberta | `backup-files`, `content-discovery`, `debug-panel-discovery`, `directory-listing`, `htaccess-disclosure`, `swagger-exposure`, `verbose-error-disclosure`, `excessive-data-exposure`, `secrets-disclosure`, `sensitive-discoverer`, `sensitive-data-in-url`, `subdomain-takeover-dns` |
| Serialização, frameworks e autenticação | `serialized-data-marker`, `java-deser-watch`, `jsf-deser-active-triage`, `jsf-deser-dns-proof`, `jsf-deser-rce-proof`, `java4shell-detection`, `spring4shell-passive`, `spring4shell-jsp-proof`, `jwt-weak-signing`, `unauth-api-access`, `idor-pattern` |
| Infraestrutura | `nginx2root-detection` |
| Injeção | `boolean-blind-sqli`, `mssql-error-based-sqli`, `oracle-error-based-sqli`, `postgres-error-based-sqli`, `sqlite-error-based-sqli`, `nosql-injection`, `ldap-injection`, `xpath-injection`, `ssti-advanced`, `ssi-injection`, `crlf-injection`, `email-header-injection`, `host-header-advanced`, `log4shell`, `prototype-pollution`, `reflected-xss-advanced` |
| Lógica, API e navegador | `cache-poisoning`, `file-upload-extension`, `form-link-attack`, `graphql-field-suggestion`, `http-param-pollution`, `jsonp-callback`, `open-redirect-advanced` |

## Como interpretar

- Checks passivos analisam dados que o Caido já recebeu; checks ativos podem enviar novas requests. O tipo de cada check está no `metadata.type` do bundle e é apresentado na aba **Checks**. No scan ativo, nenhum check é selecionado automaticamente.
- `sensitive-discoverer` busca padrões em corpos de resposta até 5 MB. `secrets-disclosure` também identifica candidatos a segredos. Ambos podem exibir valores completos. Uma regex pode produzir falso positivo; um formato comprimido ou cifrado pode passar sem detecção.
- `serialized-data-marker` e `java-deser-watch` identificam marcadores de serialização Java, inclusive representações codificadas. Permanecem informativos. Os checks ativos JSF são separados: triagem GET, prova URLDNS com callback e prova CC6 com comando fixo após DNS confirmado e opt-in adicional. Consulte [Setup OOB](OOB-SETUP.md).
- `log4shell` envia probes JNDI/DNS limitados à zona OOB configurada. Um callback comprova lookup, mas continua informativo até haver prova de impacto; erro ou demora HTTP isolados não são classificados como vulnerabilidade.
- `spring4shell-passive` observa nomes de parâmetros de data binding em query ou formulários, inclusive ponto URL encoded; JSON em `@RequestBody` não é tratado como prova. O achado permanece informativo. `spring4shell-jsp-proof` é ativo, separado e exige opt-in de gravação: só confirma CVE-2022-22965 quando o JSP de marcador retorna o nonce esperado. A PoC passou num laboratório local descartável com Spring WebMVC 5.3.17, Tomcat 8.5.77 e JDK 11; outros ambientes não foram validados.
- `java4shell-detection` exige um sinal de aplicação Java e uma entrada Base64 observada na mesma request. Não lê build do runtime, CPU nem confirma que a aplicação chama o decodificador vulnerável. `nginx2root-detection` usa apenas o banner nginx e a faixa upstream de CVE-2026-123007; não detecta backports nem verifica HTTP/2. Ambos geram somente possibilidades informativas e não enviam payload.
- Checks de injeção dependem de contexto e diferenças de resposta. Um erro, reflexão ou comparação booleana merece reprodução e controle independente.
- Descoberta de caminho, documentação API ou painel acessível identifica superfície exposta; a classificação de vulnerabilidade depende de autenticação, conteúdo e impacto.
- Os probes SQLi de login POST são opção separada, desligada por padrão. Consulte [operação](INSTALL.md).

A lista mede cobertura **implementada no registro**, não porcentagem de vulnerabilidades detectáveis. Não há testes de regressão ou resultados de precisão no ZIP para estimar sensibilidade e falsos positivos.
