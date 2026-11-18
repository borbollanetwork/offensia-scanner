# Matriz de cobertura — OffensIA Scanner 3.1.1

Estado do código em 2026-11-17. `Integrado` significa que a família está registrada com baseline, controles e oráculos próprios. `Parcial` significa que a família está registrada, mas a profundidade depende de tecnologia, fixtures, browser, identidades ou OOB. `Lab` significa que a execução ativa exige ambiente controlado e opt-in. A matriz não representa resultados de um alvo nem promete que toda variante será explorável automaticamente.

| ID | Estado | Evidência no motor / limite |
| --- | --- | --- |
| `ssrf-detection` | Parcial | OOB DNS/HTTP com health check e hostname exato; metadata cloud sem captura de credenciais |
| `xxe-detection` | Parcial | Expansão de entidade inerte antes de entidades externas; sem billion laughs ou exfiltração de arquivos reais |
| `time-based-multi-sqli` | Parcial | Baseline temporal e dose-resposta; sem conclusão por timeout isolado |
| `command-injection-advanced` | Lab | OOB para prova mínima de execução; sem shells, persistência ou comandos destrutivos |
| `ssti-advanced` | Parcial | Avaliação aritmética e distinção por engine; math eval não é RCE automático |
| `insecure-deserialization` | Parcial | Marker/parser como candidato; desserialização e RCE separadas |
| `http-smuggling` | Lab | Raw HTTP com CL.TE/TE.CL e variantes em conexão própria; sem response queue poisoning |
| `cache-poisoning` | Parcial | Cache buster, MISS/HIT e decepção somente com objetos da conta de teste |
| `crlf-injection` | Parcial | Novo header raw na resposta, não apenas reflexão |
| `prototype-pollution` | Parcial | Propriedade fantasma/gadget seguro, sem alterar roles reais |
| `graphql-depth-limit` | Parcial | Introspection informativa; authz em nodes/edges/mutations e custo com N pequeno |
| `jwt-weak-signing` | Parcial | Assinatura, algoritmo, claims, expiração e revogação por resposta autenticada |
| `nosql-injection` | Parcial | Operadores e type confusion com controle falso; sem JavaScript timing em produção |
| `ldap-injection` | Parcial | Diferencial lógico em vez de erro de parser |
| `xpath-injection` | Parcial | Diferencial lógico em vez de erro de parser |
| `ssi-injection` | Parcial | Marcador avaliado pelo engine, sem reflexão crua |
| `open-redirect-advanced` | Parcial | `Location` externo sem seguir redirect; chaining OAuth somente com contas de teste |
| `host-header-advanced` | Parcial | Reset/routing alterado, forwarding/duplicates/absolute-form |
| `mass-assignment` | Parcial | Persistência da propriedade protegida confirmada por leitura independente |
| `bfla-verb-access` | Parcial | Efeito privilegiado por role inferior, sem DELETE em dados reais |
| `idor-pattern` | Parcial | Duas contas e objetos sintéticos; sem acesso a terceiros |
| `api-rate-limiting` | Parcial | Amostra mínima; `429` não é prova de exploração |
| `file-upload-extension` | Lab | Artefato inerte com nome único, sem overwrite ou execução fora de laboratório |
| `cors-advanced` | Parcial | Leitura cross-origin de dado test-owned no browser |
| `clickjacking-header` | Parcial | Ação sensível com UI redress; página pública estática é informativa |
| `outdated-server` | Parcial | Versão/build/config/backport e advisory; banner isolado não confirma exploit |
| `eol-components` | Parcial | EOL como risco de manutenção, não exploit automático; RichFaces correlacionado por versão |
| `reflected-xss-advanced` | Parcial | Execução inerte no browser, não apenas reflexão |
| `stored-xss-detection` | Parcial | Stored/blind XSS com segunda conta, sem usuários reais |
| `path-traversal-advanced` | Lab | Canário sintético fora do diretório em lab, sem leitura de arquivos reais |
| `csrf-missing` | Parcial | Efeito real em objeto sintético; CORS não é defesa CSRF |
| `oauth-oidc` | Parcial | Redirect, state, nonce, PKCE, replay e audiência em contas próprias; SAML em lab |
| `session-lifecycle` | Parcial | Rotação, logout, expiração e distinção replay-antes-de-exp vs. expirado |
| `websocket-security` | Parcial | Handshake e autorização por mensagem, expiração após logout e postMessage |
| `business-logic` | Parcial | Invariantes, replay, idempotência e race com N=2–5 em objeto sintético |
| `api-inventory` | Parcial | Shadow/zombie, schema, content-type, HPP e BOPLA por role/tenant |
| `webhook-security` | Parcial | Assinatura raw-body, replay, ordem e efeito idempotente |
| `backup-files` | Parcial | Backup/config sensível sem usar credenciais encontradas |
| `debug-panel-discovery` | Parcial | Debug/management por conteúdo sensível, não apenas HTTP 200 |
| `verbose-error-disclosure` | Parcial | Stack trace, SQL e internals comprovando exposição |
| `source-map-disclosure` | Parcial | Rotas são informativas; secrets sensíveis são findings |
| `fail-open` | Parcial | Parser differential e consequência de authz/estado parcial; `5xx` isolado não é RCE |
| `richfaces-deserialization` | Lab | `/DATA/`, `do`, JSF, URL64, URLDNS canônico, padding e CC6 separado |
| `java4shell-exposure` | Parcial | Passivo, zero requests; superfícies Base64 redigidas + evidência Java; no máximo `suspected` (nunca validated/exploitable); caps de 1 MiB por body e 100 parâmetros por localização; confirmação local bounded via lab offline em `lab/java4shell/`, documentada em `docs/JAVA4SHELL.md` |
| `ssrf-cloud-metadata` | Ausente do registro | Código legado não usado como check ativo; metadata cloud é coberta por `ssrf-detection` com canário |
| `sqli-boolean-blind` | Parcial | Baseline e pares booleanos, dependente de resposta estável |
| `sqli-mssql-error`, `sqli-oracle-error`, `sqli-postgres-error`, `sqli-sqlite-error` | Parcial | Assinatura por DBMS é sinal; exige diferencial para finding |
| `form-link-attack` | Parcial | Formulários e links com CSRF novo preservado |
| `content-discovery` | Parcial | Crawl/HTML/JS/robots/sitemap com scope e orçamento; browser SPA continua limitado |
| `security-headers-missing`, `cookie-secure-flag`, `cookie-httponly-flag`, `cookie-samesite`, `csp-evaluation`, `mixed-content` | Parcial | Configuração e hardening, não exploração confirmada |
| `secrets-disclosure`, `sensitive-discoverer`, `sensitive-data-in-url` | Parcial | Dados completos no projeto do Caido; export exige revisão explícita |
| `serialized-data-marker`, `java-deser-watch` | Parcial | Magic bytes indicam superfície, não sink nem RCE |
| `swagger-exposure`, `excessive-data-exposure`, `unauth-api-access` | Parcial | Inventário e exposição de dados por role; authz real exige diferencial |
| `subdomain-takeover-dns` | Parcial | CNAME órfão e prova passiva de propriedade do provedor |
| `directory-listing`, `htaccess-disclosure`, `server-version-disclosure` | Parcial | Exposição/configuração por conteúdo e contexto |
| `email-header-injection`, `http-param-pollution`, `http-verb-tampering`, `jsonp-callback`, `log4shell`, `rest-method-override` | Parcial | Famílias complementares com baseline e controle; JNDI exige callback, não apenas timing |
| `ssrf-detection`, `insecure-deserialization`, `richfaces-deserialization` | Nota | IDs diferentes para SSRF genérico, desserialização genérica e módulo RichFaces específico |

## Validação desta versão

- 233 testes automatizados de unidade/integração com SDK simulado, fixtures locais, browser CDP real e contrato estático do lab Java4Shell.
- Typecheck dos quatro pacotes e lint com flat config TypeScript.
- Aba Motor com exemplos fictícios, dicas persistentes e guia rápido para operadores menos técnicos.
- Payload Forge validado para gerar mais de 1.000 variantes únicas sem executar esse volume; variantes são anexadas aos payloads canônicos dentro dos caps por família.
- Browser CDP bloqueia navegação, redirects e subrecursos fora da allowlist; XSS é confirmado por execução real em fixture local.
- Nenhum alvo público foi usado para validar eficácia desta mudança.

## Limitações restantes

- BOLA/BFLA/BOPLA, MFA, reset, race e alguns fluxos OAuth exigem contas e objetos sintéticos fornecidos pelo operador.
- Desync, CC6, upload executável e alguns testes de parser continuam `lab` e nunca são habilitados por padrão.
- Não há garantia de cobertura de todos os parsers/versões; células negativas exigem versão, configuração, role, oráculo e `revisit_when`.
