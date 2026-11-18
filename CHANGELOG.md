# Histórico

## 2.0.12 — em teste

- **Investigar ativamente este achado** abre uma investigação dirigida ao check, em vez da seleção genérica de módulos. Mostra as requests originais do grupo que continuam em scope e informa quais são aptas para cada etapa.
- JSF: triagem GET opcional, prova URLDNS por POST com `jsf_tree_64` e prova de comando CC6 somente após DNS confirmado na mesma request, com opt-in separado. Cada clique inicia apenas a etapa escolhida; crawling e wordlist ficam desligados.
- Spring4Shell: a ação dirige à prova JSP já existente e exige consentimento explícito para a escrita. Outros sinais sem módulo profundo não mostram esse botão.
- Testes sintéticos cobrem a seleção por achado, request e etapa, bem como os bloqueios de RCE e JSP. Nenhum alvo real foi testado nesta revisão.


## 2.0.11 — em teste

- Corrige o espaçamento da aba Findings com colunas proporcionais e passagem para coluna única quando a área do plugin fica estreita.
- Mantém cada chamada e o botão **Ver no History** na mesma linha. Paths longos são abreviados visualmente, preservados no tooltip e na navegação; a lista de chamadas tem rolagem própria.
- Organiza os cartões de achado em linhas de status, título/contagem e localização; melhora a quebra em larguras pequenas.
- Substitui o menu nativo de criticidade por quatro opções de rádio acessíveis, sem sobrepor a prova e o botão de confirmação.
- Validado no harness com descrição longa e quatro chamadas, em desktop e 390px. O pacote ainda requer validação instalado no Caido.


## 2.0.10 — em teste

- Separa possibilidades, observações informativas e vulnerabilidades confirmadas no painel e no Dashboard; elimina a contagem duplicada de possibilidades como informativos.
- Agrupa todos os cookies SameSite de um host em um único achado, preserva cada cookie e request afetada sem expor o valor. Descrições Markdown são renderizadas no detalhe.
- Corrige **Ver no History** com a rota nativa `HTTPHistory` e filtro pelo ID original. Evita redesenhar Findings sem mudanças, compacta o cabeçalho fora do Dashboard e melhora a quebra de cartões.
- Reclassifica CORS, clickjacking, CSP e headers de segurança como sinais condicionados à prova de impacto; não trata telefonemas ou comentários de código como vulnerabilidades. Uma origem CORS refletida sem credenciais permanece informativa; wildcard com credenciais não comprova leitura no navegador.
- Testes locais verificam agrupamento SameSite e preservação dos IDs do History. A revisão visual foi feita no harness; instalação deste ZIP no Caido permanece pendente.


## 2.0.9 — em teste

- Analisa cada request passiva em scope para aplicar destaque cinza ou pela maior severidade confirmada no HTTP History; registra todas as ocorrências de achados repetidos.
- Agrupa os achados do plugin por host e assinatura. A descrição lista as requests afetadas e oferece investigação ativa por achado ou por host; o Dashboard conta informativos.
- Adiciona Setup para domínio DNS OOB, URL de consulta e chave opcional no SQLite local do plugin. Log4Shell e as provas JSF usam essa configuração; um erro ou demora HTTP não confirma Log4Shell.
- Separa JSF em triagem GET informativa, prova DNS URLDNS e prova RCE CC6 opcional após DNS confirmado. O comando de prova é fixo (`whoami`), e a confirmação requer callbacks vinculados ao nonce.
- Renderiza o README na aba Sobre sem exibir tags HTML literais do cabeçalho.
- Testes sintéticos cobrem ocorrências e cores, enumeração de host, configuração OOB, streams Java compactados e correlação de callbacks. A integração dos novos checks com uma instância Caido e um serviço OOB real ainda está pendente.

## 2.0.8 — em teste

- A prova JSP de Spring4Shell preserva GET em endpoints que só aceitam GET. O fluxo aguarda a rotação do access log do Tomcat antes de gravar o marcador e espera a disponibilização do JSP antes de concluir que a prova falhou.
- A PoC passou em um laboratório local descartável com Spring WebMVC 5.3.17, Tomcat 8.5.77 e JDK 11. O JSP retornou o marcador exclusivo e apagou seu arquivo. Outros ambientes não foram validados.

## 2.0.7 — em teste

- O PR #3 foi integrado seletivamente: `java4shell-detection` e `nginx2root-detection` foram adaptados como triagem passiva informativa. Nenhum payload de corrupção de memória é enviado. A troca integral do motor, os checks ativos OOB sem dependências presentes e o reconhecimento de comandos ficaram fora desta versão; veja `docs/PR3-REVIEW.md`.
- Java4Shell (CVE-2026-114938) e Spring4Shell (CVE-2022-22965) são problemas distintos. A gravação de JSP valida somente Spring4Shell.
- `spring4shell-passive` identifica parâmetros de data binding de CVE-2022-22965 em query e formulários sem enviar requests. O resultado é sempre possibilidade informativa, mesmo quando observa a cadeia do AccessLogValve.
- `spring4shell-jsp-proof` é um check ativo separado: exige escolha manual do check e opt-in adicional de gravação de JSP em cada execução. Usa marcador fixo sem comandos, tenta restaurar configurações comuns do log e só confirma quando o JSP retorna o marcador exclusivo. Pode alterar configuração customizada ou deixar arquivo no alvo; usar somente com autorização e plano de limpeza.
- O diálogo de scan não inclui a PoC no botão **Marcar visíveis**. Testes sintéticos cobrem detecção, bloqueio do opt-in e correlação do marcador; a PoC ainda não foi executada contra uma aplicação Spring vulnerável real.

## 2.0.6 — em teste

- A aba Findings do plugin agrupa possibilidades informativas e vulnerabilidades confirmadas por host em seções expansíveis com contagem, preservando seleção, detalhes e confirmação manual.
- O indicador de versão exibido no painel foi atualizado.

## 2.0.5 — em teste

- Findings nativos confirmados usam um reporter por host exato da request, normalizado para minúsculas e sem ponto final. Confirmações manuais e provas automáticas compartilham o mesmo agrupamento; subdomínios permanecem separados.
- Findings gravados antes desta versão mantêm o reporter original; o SDK de backend do Caido não oferece atualização desses registros.

## 2.0.4 — em teste

- O passivo destaca no HTTP History a request original que produziu um achado: cinza para possibilidade informativa; azul, amarelo, vermelho e roxo para vulnerabilidades confirmadas de criticidade baixa, média, alta e crítica.
- A confirmação manual de um achado passivo eleva o destaque da request. Achados concorrentes não reduzem uma cor de maior criticidade.
- Sem seleção explícita de scope no plugin, o passivo considera os presets definidos no projeto. Sem preset, não analisa requests.
- Prova local no Caido 0.59.1: resposta interceptada gerou três achados informativos e linha cinza; confirmação manual de baixa criticidade mudou a mesma linha para azul e criou um Finding nativo. A prova usou o backend derivado carregado no laboratório, não uma instalação do ZIP 2.0.4.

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

As entradas de 2.0.1 descrevem o pacote recebido e seu README original. Não há fontes, testes ou tags anteriores neste arquivo para validar todo o histórico de versões citado no material original. As versões 2.0.2 a 2.0.9 são derivadas do bundle recebido. A validação instalada de 2.0.3 foi limitada a um projeto temporário local, um check ativo e uma request gerada pelo plugin; não valida os demais checks nem o comportamento em alvos reais.
