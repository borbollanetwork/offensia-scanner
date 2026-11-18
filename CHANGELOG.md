# Histórico

## 3.1.0 — em teste

- Motor de RCE alta/crítica com política por classe de vulnerabilidade: CVEs de injeção recebem validação ativa benigna; CVEs de corrupção de memória recebem somente detecção (sem trigger, para não causar DoS destrutivo).
- Detecção-só: `java4shell-detection` (CVE-2026-114938, heap overflow do decoder Base64 AVX-512 do OpenJDK) e `nginx2root-detection` (cluster CVE-2026-123007, pesquisa Xint), ambos por fingerprint de versão/stack, sem explorar.
- Validação benigna: `text4shell` (CVE-2022-42889, callback OOB `${url:...}`), `spring4shell` (CVE-2022-22965, diferencial de status 400 na ligação `class.module.classLoader`, sem escrever webshell), `rce-recon` (injeção de comando com eco in-band → reconhecimento read-only: hostname, IP interno/externo, diretórios).
- `log4shell` reescrito de `ldap://127.0.0.1` para callback OOB real de JNDI em parâmetros e headers (CRITICAL/validated), com assinatura in-band como candidato HIGH/suspected.
- Consolida a estabilização do runtime QuickJS do Caido (linha 3.0.x, antes não publicada aqui): backend sem builtins Node, sockets crus e navegador headless neutralizados, utilitários puro-JS de bytes/criptografia.
- Pesquisa das CVEs e do desenho benigno em `docs/RCE-ENGINE-CVE-RESEARCH.md`. Backend rebuildado a partir do monorepo-fonte; 168 testes no fonte, bundle sem builtins Node.

## 2.0.3 — em teste

- Dashboard mostra apenas sessões ativas em andamento e um gráfico de vulnerabilidades confirmadas por severidade.
- Findings separa possibilidades informativas de vulnerabilidades confirmadas. Confirmação manual exige criticidade e descrição da reprodução; somente confirmadas são publicadas nos Findings nativos do Caido.
- Logs registra chamadas dos checks ativos e passivos, com paginação e ID da request; o envio solicita persistência no banco do Caido.
- Teste isolado no Caido 0.59.1: a request gerada pelo check apareceu em **Search** ao habilitar a origem **Plugin**, mas não em **HTTP History**. A interface de Logs agora indica esse caminho.
- Checks podem marcar uma prova automática com `validationStatus: "confirmed"`; o bundle recebido não possui tal marcação, portanto seus achados começam informativos até validação manual.

## 2.0.2 — pré-release

- Exige seleção explícita de checks antes de cada scan ativo; seleção vazia não inicia tráfego.
- Separa crawling e descoberta por wordlist em opções independentes, desligadas ao abrir o diálogo.
- Move o opt-in de probes SQLi em login POST para cada execução.
- Isola findings por troca de projeto, cancela checks passivos em andamento e ignora resultados tardios de scans do projeto anterior.
- Adiciona build reproduzível do frontend a partir do bundle recebido, com Anime.js e testes sintéticos sem tráfego de scanner.

## 2.0.1 — pacote recebido

- Findings de dados sensíveis exibem matches completos.
- Detecção passiva de marcadores de streams Java em bytes, Base64, hexadecimal e parâmetros URL encoded.
- Manifesto, backend e frontend compilados distribuídos no ZIP.

As entradas de 2.0.1 descrevem o pacote recebido e seu README original. Não há fontes, testes ou tags anteriores neste arquivo para validar todo o histórico de versões citado no material original. As versões 2.0.2 a 2.0.5 são derivadas do bundle recebido. A validação instalada de 2.0.3 foi limitada a um projeto temporário local, um check ativo e uma request gerada pelo plugin; não valida os demais checks nem o comportamento em alvos reais.
