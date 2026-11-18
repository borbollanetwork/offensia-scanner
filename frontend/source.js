import { animate } from "animejs";

const xe = `# ◉ OffensIA Scanner

**Visibilidade contínua. Validação dirigida. Evidência antes de severidade.**

## Autoria e manutenção

O autor do OffensIA Scanner é **Renato Borbolla**. Quem editar, corrigir ou ampliar o plugin deve preservar os dados de autoria no \`caido.config.ts\`, no manifesto do pacote e nesta documentação:

- Nome: **Renato Borbolla**
- E-mail: \`borbolla@simulacaoadversarial.com\`
- Site: **https://renatoborbolla.com**

Contribuições podem ser creditadas separadamente. Não substitua o autor original por quem fez uma edição ou por uma ferramenta de IA.

Plugin web/API para Caido com análise passiva, checks ativos sob demanda e discovery limitado. O painel mostra progresso, controles de execução e detalhes dos achados.

| Ação | Onde | Resultado |
| --- | --- | --- |
| Monitorar respostas | Proxy em escopo | Checks passivos |
| Iniciar scan | Clique direito na linha do HTTP History ou dentro do editor da request | Checks ativos e passivos habilitados |
| Ajustar intensidade | Aba Scan | Seis perfis, de Passivo a Bug Bounty |
| Revisar evidência | Aba Findings | Sinal, descrição e motivo do check |

> O editor precisa de uma request salva no banco do Caido. Para um draft sem ID, envie ou salve a request primeiro. O scan usa a versão salva.

## Instalação e uso

1. Importe o ZIP em **Plugins → Install Package**.
2. Defina o scope no Caido e escolha um perfil em **OffensIA Scanner → Scan**.
3. Ajuste checks individuais na aba **Checks**.
4. Clique com o botão direito na request e escolha **Plugins → OffensIA Scanner → Scan with OffensIA**.
5. Acompanhe **Dashboard**; abra **Findings** para revisar os sinais.

Os probes de SQLi em login POST são opcionais na aba Scan e ficam desligados por padrão. Eles usam credenciais sintéticas, fazem até quatro requests por campo e podem acionar bloqueio por rate limit. O achado é potencial: o plugin não confirma identidade autenticada. Formulários com CSRF de uso único podem exigir uma request salva no HTTP History.

O scan ativo e o crawler respeitam o scope do Caido. A aba Scan mostra apenas o controle numérico de threads de checks (1 a 4). O perfil determina o orçamento interno de tráfego e de alvos descobertos: Leve 600/5, Médio 2.500/20, Agressivo 5.000/50, Try Harder 8.000/75 e Bug Bounty 10.000/100. O Dashboard mostra requests enviadas e threads ativas. Findings de sensitive-discoverer e secrets-disclosure mostram os matches completos. Esses valores ficam no projeto do Caido e podem constar de exports; restrinja acesso ao projeto e saneie relatórios antes de compartilhar. O crawler segue links da mesma origem, com limites de profundidade e volume por perfil. Pause, Resume e Stop atuam entre etapas e requests; uma request em andamento pode terminar antes da parada.

## Interpretação

O sensitive-discoverer analisa corpos de respostas em escopo, sem filtrar extensão ou Content-Type, até 5 MB por resposta. Isso cobre texto presente em HTML, JSON, JavaScript, XML, CSV, logs e arquivos servidos pelo alvo. Formatos comprimidos, cifrados ou com texto encapsulado exigem parser específico. O crawler continua limitado pelo perfil, scope e orçamento de requests; referências a subdomínios são apenas sinais e não ampliam o scope.

As regras foram selecionadas e adaptadas para JavaScript a partir de [Trendyol awesome-regex-list](https://github.com/Trendyol/awesome-regex-list), [Gitleaks](https://github.com/gitleaks/gitleaks) e dos conceitos de seção/refiner do [PortSwigger Sensitive Discoverer](https://github.com/PortSwigger/sensitive-discoverer). Magic bytes seguem a [Web Security Academy](https://portswigger.net/web-security/deserialization/exploiting). Um marcador de serialização não comprova deserialization insegura.

O pacote local \`JavaDeserializationTools-main.zip\` foi inspecionado estaticamente. Seus JARs são ponteiros Git LFS, sem binários executáveis no ZIP. O scanner usa assinaturas passivas de streams Java em bytes, Base64 e hex, inclusive em parâmetros URL-encoded. Não executa geradores de gadget nem testa RCE automaticamente.


**Sinal → hipótese → reprodução controlada → falsificação independente → impacto contextual.** Um match de regex, um banner ou um path acessível não confirma exploração. Checks automáticos não substituem validação manual de autorização e lógica de negócio.

## Histórico recente

- **2.0.1:** valores completos nos findings de dados sensíveis; detecção passiva de streams Java URL-encoded e hex; pacote Java revisado sem executar JARs.

- **1.7.0:** somente Threads como controle numérico; orçamento interno por perfil; status de validação separado da severidade; dedupe por path.

- **1.6.0:** URLs parametrizadas descobertas entram em fila limitada e passam por sete checks de injeção; amostras sensíveis mascaradas. Inventário e lacunas em \`SCANNER-ARCHITECTURE.md\` e \`COVERAGE.md\`.
- **1.5.5:** probe opcional e limitado de SQLi em login POST, com baseline e repetição.
- **1.5.4:** validação booleana numérica de SQLi com repetição dos pares de controle.
- **1.5.3:** crawler com query e JS, mais valores de parâmetros e teto padrão de 2.000 requests.
- **1.5.2:** 43 regras de dados sensíveis, dedupe por path/valor e detecção passiva de magic bytes de serialização.

- **1.5.1:** painel em toda a largura; limites e contadores de requests e threads; evidências completas no sensitive-discoverer.

- **1.5.0:** banner de segurança web com fluxo HTTP ilustrativo; site do autor destacado no README.
- **1.4.6:** orientação explícita para preservar a autoria e os dados do autor durante manutenção.
- **1.4.5:** mostra a causa de scans com status FAILED no Dashboard e no log do Caido.
- **1.4.4:** aba Logs com requests e resumo das respostas, aba Sobre com README/Changelog, Stop com estado de parada e botão Apagar.
- **1.4.3:** mantém sessões e scans em andamento quando o Caido seleciona novamente o mesmo projeto.
- **1.4.2:** menu de scan no editor da request, aviso para drafts sem ID e documentação atualizada.
- **1.4.1:** crawler recursivo limitado, sensitive discovery, perfis, Pause/Resume/Stop, progresso por check e ajuste de layout.

O histórico completo está em \`CHANGELOG.md\` no código-fonte.

---

Advanced passive and active vulnerability scanner plugin for [Caido](https://caido.io), built on the architecture of the [community scanner](https://github.com/caido-community/scanner) and expanded with detection logic derived from PayloadsAllTheThings, InternalAllTheThings, HackTricks, and field pentest knowledge.

## Architecture

Monorepo (pnpm workspaces):

\`\`\`
packages/
  shared/    shared types (Severity, Finding, CheckMetadata, config, session)
  engine/    step-based check execution engine (defineCheck, continueWith, done)
  backend/   check registry, passive/active scan orchestration, API, checks/
  frontend/  dashboard, findings, checks, perfis e menu de request
\`\`\`

### How a check works

Each check is a folder under \`packages/backend/src/checks/<id>/index.ts\` using the
step-based state machine from the engine:

\`\`\`ts
import { continueWith, defineCheck, done, Severity } from "engine";
import { extractParameters, hasParameters, keyStrategy } from "../../utils";
import { Tags } from "../tags";

export default defineCheck<State>(({ step }) => {
  step("findParameters", (state, context) => { /* ... */ });
  step("testPayloads", async (state, context) => {
    const { request, response } = await context.sdk.requests.send(spec);
    // inspect response, return done({ findings: [...] }) or continueWith(...)
  });
  return { metadata: { /* id, name, type, tags, severities, aggressivity */ },
           dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
           initState: () => ({ ... }),
           when: (target) => hasParameters(target) };
});
\`\`\`

- **Passive checks** run automatically on in-scope proxied responses.
- **Active checks** run on demand via the request context menu ("Scan with OffensIA").
- Payload volume scales with \`context.config.aggressivity\` (low / medium / high).

## Check coverage

Injection: SQLi (MySQL/PostgreSQL/MSSQL/Oracle/SQLite error-based + boolean blind),
NoSQL, LDAP, CRLF, SSTI (multi-engine), Log4Shell, prototype pollution and host
header injection.

Misconfig / disclosure: CORS (advanced), open redirect (advanced), missing security
headers, cookie SameSite, CSRF, server version, Swagger/OpenAPI exposure, backup files,
debug/admin panel discovery, .htaccess/web.config disclosure, JSONP callback.

Logic / API: IDOR pattern, HTTP parameter pollution, web cache poisoning,
GraphQL field suggestion analysis,
JWT weak signing, insecure deserialization, dangerous file upload extension, advanced
reflected XSS.

Checks that would read target files or cloud metadata, send mutation methods, or
perform rate/DoS probes are not registered for automatic scanning. Their source
remains for controlled redesign with test-owned canaries and explicit limits.

The Scan tab selects one of six profiles. The Checks tab enables individual
checks for new scans. Pause and Resume suspend new steps and requests; Stop
cancels after any request already in flight returns.

Content discovery reads \`robots.txt\` and \`sitemap.xml\`, follows same-origin HTML
links within depth/path caps, and scans fetched response bodies for sensitive
signals. A listed or reachable path alone is not a confirmed vulnerability.

## Build

\`\`\`bash
pnpm install
pnpm build        # produces plugin_package.zip
\`\`\`

Install the resulting \`dist/plugin_package.zip\` in Caido via Plugins → Install Package.

> Only run active checks against targets you are authorized to test.
`, he = `# Changelog

## 2.0.1 — 2026-11-16

- Alinha os testes e a documentação aos findings que mostram os matches completos de secrets e PII no Caido.
- Preserva valores literais em blocos Markdown mesmo quando contêm crases.
- Detecta streams Java em Base64 URL-encoded e hex, validando magic bytes e token inicial do stream.
- Revisa estaticamente \`JavaDeserializationTools-main.zip\`; seus JARs são ponteiros Git LFS. Nenhum gerador de gadget é executado ou empacotado.

## 1.7.0 — 2026-11-16

- Remove controles numéricos de requests e alvos descobertos da aba Scan; mantém apenas Threads.
- Define orçamentos internos por perfil para evitar tráfego ilimitado; documenta os limites.
- Adiciona \`validationStatus\` aos findings e renomeia o instante para \`detectedAt\`; severidade não implica validação.
- Evita dedupe indevido de achados ativos em paths diferentes.

## 1.6.0 — 2026-11-16

- Liga URLs parametrizadas descobertas por \`content-discovery\` a uma fila limitada de novos alvos.
- Executa sete checks de injeção nesses alvos, mantendo scope e limite global de requests.
- Expõe limite configurável de alvos descobertos (0–100; padrão 20) e atualiza a contagem de alvos/checks.
- Mascara amostras de secrets e PII em \`sensitive-discoverer\` e \`secrets-disclosure\`; preserva o ID da request para revisão no Caido.
- Adiciona inventário, lacunas e matriz de cobertura com estados parciais e ausentes.

## 1.5.5 — 2026-11-16

- Adiciona opção explícita para probes de SQLi em formulários POST de login. Desabilitada por padrão.
- Testa o payload \`' OR 1=1 --\` separadamente em username e password com credenciais sintéticas, baseline repetido e confirmação de sinal.
- Restringe os probes a formulários de login identificados e mantém campos ocultos, inclusive tokens presentes no HTML.
- Reporta apenas erro SQL diferencial ou redirect de autenticação reproduzível como achado potencial; identidade autenticada não é confirmada.

## 1.5.4 — 2026-11-16

- Prioriza payload booleano numérico quando o valor original é numérico.
- Repete baseline e pares TRUE/FALSE antes de registrar um diferencial de SQLi.
- Classifica o diferencial como potencial até confirmar controle da consulta e impacto.

## 1.5.3 — 2026-11-16

- Preserva até dois valores distintos por parâmetro encontrado em links; prioriza valores não zero.
- Compara erro SQL com a resposta base para evitar classificar mensagens preexistentes como SQLi.
- Amplia o crawler para URLs com query, scripts JavaScript e redirects no mesmo origin, com limites por perfil.
- Aumenta o teto padrão de requests para 2.000; o limite configurado continua obrigatório.
- Testa XSS refletido em todos os parâmetros e exige reprodução antes do finding; execução no navegador permanece pendente.

## 1.5.2 — 2026-11-16

- Amplia o sensitive-discoverer para 43 regras selecionadas, com filtros de contexto, entropia, CPF/CNPJ, Luhn, IPv4 e IBAN.
- Analisa corpos de resposta sem filtro por extensão ou Content-Type, até 5 MB por resposta; informa limites no README.
- Mantém achados distintos por path e valor, sem duplicar respostas idênticas.
- Adiciona sinais passivos de serialização Java, PHP, Python, Ruby e .NET em bytes, Base64 e texto.
- Retira do registro o check ativo de deserialization que alterava parâmetros e elevava magic bytes a vulnerabilidade.


## 1.5.1 — 2026-11-16

- Remove o limite de 1200px do painel para ocupar toda a área disponível no Caido.
- Adiciona limite configurável de requests por scan (1 a 10.000), threads de checks (1 a 4) e contadores no Dashboard.
- Aplica os limites no executor e encerra a sessão quando o teto de requests é atingido.
- Mostra os valores completos detectados por sensitive-discoverer e secrets-disclosure nos findings; os valores passam a ficar armazenados no projeto do Caido.

## 1.5.0 — 2026-11-16

- Destaca o site do autor em negrito na seção de autoria do README.
- Redesenha o banner com visual de segurança web, grid técnico e painel ilustrativo de request/response.
- Corrige \`FAILED 0/50\`: o SDK do Caido não aceita \`undefined\` como segundo argumento de \`inScope\`.
- Aplica a mesma correção ao filtro do scan passivo e adiciona teste de regressão.

## 1.4.6 — 2026-11-16

- Documenta a preservação do nome, e-mail e site do autor original nas futuras edições do plugin.

## 1.4.5 — 2026-11-16

- Exibe o erro de sessões \`FAILED\` no Dashboard e no log do backend do Caido.
- Mostra até três erros recentes de checks no cartão da sessão.
- Isola falhas de \`when()\` e \`dedupeKey()\` por check, sem derrubar a sessão inteira.
- Informa perda de conexão após três falhas consecutivas de polling.

## 1.4.4 — 2026-11-16

- Adiciona aba Logs com método, host, path, status, tamanho e duração das últimas 200 requests por sessão. Corpos e query strings não são armazenados no log.
- Adiciona aba Sobre com README e Changelog renderizados dos arquivos do projeto.
- Stop mostra estado \`stopping\` imediatamente, bloqueia novos envios e limita requests em curso a 30 segundos.
- Adiciona botão Apagar para remover uma sessão; scans ativos recebem cancelamento antes da remoção.

## 1.4.3 — 2026-11-16

- Evita limpar sessões e cancelar scans quando o Caido emite \`ProjectChange\` para o projeto já selecionado.
- Mantém a limpeza e o cancelamento quando o ID do projeto realmente muda.

## 1.4.2 — 2026-11-16

- Registra **Scan with OffensIA** no menu do editor de request, além do menu das linhas no HTTP History.
- Aceita o ID da request salva; mostra aviso quando um draft ainda não tem ID.
- Atualiza README com início rápido, perfis e interpretação dos achados.

## 1.4.1 — 2026-11-16

- Crawler recursivo limitado à mesma origem, com HTML, \`robots.txt\` e \`sitemap.xml\`.
- Busca de dados sensíveis nas respostas obtidas durante discovery.
- Controles Pause, Resume e Stop; progresso por check e etapa.
- Seis perfis de scan e controles individuais dos checks.
- Ajuste de altura e rolagem para evitar sobreposição ao rodapé do Caido.
- Retira do registro automático checks com leitura de arquivos, metadata cloud, mutação ou potencial de DoS.

## 1.3.1 — 2026-11-16

- Identidade visual OffensIA e dados do autor atualizados.
- Painel de detalhes dos findings.

## 1.2.0

- Ataque a insertion points descobertos em formulários e links.
- Detecção de versões obsoletas do servidor.
`, ee = "#e6e9ef", oe = "#aab4c3", U = "#30394a", be = "#171c26", pe = "#fb923c";
function T(s, p) {
  const u = document.createElement(s);
  return u.style.cssText = p, u;
}
function G(s, p) {
  const u = /(\*\*([^*]+)\*\*|`([^`]+)`|!?\[([^\]]+)\]\(([^)]+)\))/g;
  let l = 0;
  for (const r of p.matchAll(u)) {
    const y = r.index ?? 0;
    if (s.append(document.createTextNode(p.slice(l, y))), r[2]) {
      const I = T("strong", `color:${ee};font-weight:700`);
      I.textContent = r[2], s.append(I);
    } else if (r[3]) {
      const I = T("code", `color:${pe};background:#242b38;padding:1px 5px;border-radius:4px`);
      I.textContent = r[3], s.append(I);
    } else if (r[4] && r[5]) {
      const I = r[5];
      if (r[0].startsWith("!") && /^https:\/\/img\.shields\.io\/[^\s]+$/i.test(I)) {
        const P = T("img", "max-height:23px;max-width:100%;vertical-align:middle;margin-right:5px");
        P.src = I, P.alt = r[4], s.append(P);
      } else if (/^https:\/\/[^\s]+$/i.test(I)) {
        const P = T("a", "color:#93c5fd;text-decoration:none");
        P.href = I, P.target = "_blank", P.rel = "noopener noreferrer", P.textContent = r[4], s.append(P);
      } else
        s.append(document.createTextNode(r[4]));
    }
    l = y + r[0].length;
  }
  s.append(document.createTextNode(p.slice(l)));
}
function ve(s) {
  const p = T("article", `color:${oe};font-size:12.5px;line-height:1.65;overflow-wrap:anywhere`), u = s.replace(/\r\n/g, `
`).split(`
`);
  for (let l = 0; l < u.length; l++) {
    const r = u[l].trim();
    if (!r) continue;
    if (/^<\/?div\b[^>]*>$|^<img\b[^>]*>$/i.test(r)) continue;
    if (r.startsWith("```")) {
      const $ = T("pre", `white-space:pre-wrap;overflow-wrap:anywhere;background:#10151f;border:1px solid ${U};border-radius:9px;padding:12px;color:#cbd5e1;font-size:11.5px`), b = [];
      for (; ++l < u.length && !u[l].trim().startsWith("```"); ) b.push(u[l]);
      $.textContent = b.join(`
`), p.append($);
      continue;
    }
    if (r === "---") {
      p.append(T("hr", `border:0;border-top:1px solid ${U};margin:20px 0`));
      continue;
    }
    const y = /^(#{1,3})\s+(.+)$/.exec(r);
    if (y) {
      const $ = y[1].length, b = T(
        $ === 1 ? "h2" : $ === 2 ? "h3" : "h4",
        `color:${ee};font-size:${$ === 1 ? 22 : $ === 2 ? 16 : 13}px;margin:${$ === 1 ? 0 : 20}px 0 10px;line-height:1.3`
      );
      G(b, y[2]), p.append(b);
      continue;
    }
    if (r.startsWith("|")) {
      const $ = [];
      for (; l < u.length && u[l].trim().startsWith("|"); ) {
        const E = u[l].trim().slice(1, -1).split("|").map((L) => L.trim());
        E.every((L) => /^:?-{3,}:?$/.test(L)) || $.push(E), l++;
      }
      l--;
      const b = T("div", "overflow-x:auto;margin:14px 0"), q = T("table", `border-collapse:collapse;width:100%;min-width:500px;color:${oe}`);
      $.forEach((E, L) => {
        const z = document.createElement("tr");
        E.forEach((J) => {
          const H = T(L === 0 ? "th" : "td", `border-bottom:1px solid ${U};padding:9px;text-align:left;vertical-align:top;${L === 0 ? `color:${ee};background:#202838` : ""}`);
          G(H, J), z.append(H);
        }), q.append(z);
      }), b.append(q), p.append(b);
      continue;
    }
    const I = /^([-*]|\d+\.)\s+(.+)$/.exec(r);
    if (I) {
      const $ = /^\d/.test(I[1]), b = T($ ? "ol" : "ul", "margin:9px 0 14px;padding-left:22px");
      for (; l < u.length; ) {
        const q = /^([-*]|\d+\.)\s+(.+)$/.exec(u[l].trim());
        if (!q || /^\d/.test(q[1]) !== $) break;
        const E = T("li", "margin:4px 0");
        G(E, q[2]), b.append(E), l++;
      }
      l--, p.append(b);
      continue;
    }
    const P = r.startsWith(">"), A = T(P ? "blockquote" : "p", P ? `margin:14px 0;padding:10px 14px;background:#202838;border-left:3px solid ${pe};border-radius:6px` : "margin:0 0 12px");
    G(A, P ? r.slice(1).trim() : r), p.append(A);
  }
  return p;
}
function ye() {
  const s = T("section", `background:${be};border:1px solid ${U};border-radius:12px;padding:18px 20px;max-height:min(62vh,700px);overflow-y:auto`), p = T("div", "display:flex;gap:8px;margin-bottom:18px"), u = document.createElement("div"), l = (r) => {
    u.replaceChildren(ve(r === "README" ? xe : he));
    for (const y of Array.from(p.querySelectorAll("button")))
      y.style.background = y.textContent === r ? "#f97316" : "#202838", y.style.color = y.textContent === r ? "#111721" : oe;
  };
  for (const r of ["README", "Changelog"]) {
    const y = T("button", `border:1px solid ${U};border-radius:8px;padding:7px 14px;cursor:pointer;font-size:12px;font-weight:700`);
    y.type = "button", y.textContent = r, y.addEventListener("click", () => l(r)), p.append(y);
  }
  return s.append(p, u), l("README"), s;
}
const de = "/offensia-scanner", Z = "offensia-scanner.scan-request", e = {
  text: "#e6e9ef",
  muted: "#9aa4b2",
  faint: "#6b7483",
  bg: "#12161f",
  card: "#171c26",
  cardAlt: "#1c222e",
  border: "#2a3140",
  accent: "#f97316",
  accentSoft: "rgba(249,115,22,0.16)",
  green: "#22c55e",
  greenText: "#4ade80",
  blue: "#3b82f6",
  blueText: "#60a5fa"
}, k = {
  critical: "#a78bfa",
  high: "#f87171",
  medium: "#fbbf24",
  low: "#60a5fa",
  info: "#94a3b8"
}, W = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
  info: 4
};
function o(s, p = {}, u = []) {
  const l = document.createElement(s);
  for (const [r, y] of Object.entries(p))
    r === "style" ? l.setAttribute("style", y) : r === "className" ? l.className = y : l[r] = y;
  for (const r of u)
    l.append(typeof r == "string" ? document.createTextNode(r) : r);
  return l;
}
function ce(s) {
  const p = k[s] ?? k.info;
  const label = { critical: "Crítica", high: "Alta", medium: "Média", low: "Baixa", info: "Informativo" }[s] ?? s;
  return o(
    "span",
    {
      style: `display:inline-block;padding:2px 9px;border-radius:999px;color:#0b0f17;font-size:10.5px;font-weight:700;letter-spacing:.03em;text-transform:uppercase;background:${p};`
    },
    [label]
  );
}
function we(s, p) {
  const u = k[s] ?? k.info;
  return o(
    "span",
    {
      style: `display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:8px;background:${e.cardAlt};border:1px solid ${e.border};font-size:12px;color:${e.text};`
    },
    [
      o("span", {
        style: `width:9px;height:9px;border-radius:50%;background:${u};display:inline-block;`
      }),
      `${s} `,
      o("strong", { style: `color:${u};` }, [String(p)])
    ]
  );
}
function ke(s) {
  const p = o("div", {
    style: `height:100%;max-height:100%;min-height:0;box-sizing:border-box;overflow-y:auto;overscroll-behavior:contain;padding:24px clamp(16px,3vw,36px) 28px;font-family:system-ui,-apple-system,sans-serif;color:${e.text};width:100%;`
  });
  p.append(o("style", {}, [`
    .offensia-findings-host { container: offensia-findings / inline-size; }
    .offensia-findings-layout { display:grid;grid-template-columns:minmax(280px,min(38%,420px)) minmax(0,1fr);gap:14px;align-items:start; }
    @container offensia-findings (max-width: 800px) { .offensia-findings-layout { grid-template-columns:minmax(0,1fr); } }
    .offensia-severity-choice:has(input:checked) { border-color:#fb923c !important;background:rgba(249,115,22,.13) !important; }
    .offensia-severity-choice:focus-within { outline:2px solid #fdba74;outline-offset:2px; }
  `]));
  const u = o("header", {
    style: "position:relative;overflow:hidden;border:1px solid #465166;border-radius:18px;padding:clamp(22px,4vw,38px);margin-bottom:18px;background:radial-gradient(circle at 88% 12%,rgba(249,115,22,.21),transparent 28%),linear-gradient(rgba(96,165,250,.055) 1px,transparent 1px),linear-gradient(90deg,rgba(96,165,250,.055) 1px,transparent 1px),linear-gradient(125deg,#1c2637 0%,#161e2b 55%,#111720 100%);background-size:auto,26px 26px,26px 26px,auto;box-shadow:0 16px 42px rgba(0,0,0,.20);"
  }), l = o("div", {
    style: "position:absolute;right:-130px;top:-160px;width:390px;height:390px;border:1px solid rgba(249,115,22,.2);border-radius:50%;box-shadow:0 0 0 46px rgba(249,115,22,.035),0 0 0 92px rgba(249,115,22,.025);pointer-events:none;"
  }), r = o("span", {
    style: "display:inline-grid;place-items:center;width:42px;height:42px;border-radius:12px;background:linear-gradient(145deg,#fb923c,#ea580c);color:#111721;font-size:23px;font-weight:900;box-shadow:0 8px 22px rgba(249,115,22,.25);"
  }, ["O"]), y = o("div", {
    style: "display:flex;align-items:center;gap:12px;margin-bottom:17px;position:relative;"
  }, [
    r,
    o("span", { style: `font-size:11px;font-weight:800;letter-spacing:.16em;color:${e.accent};` }, ["OFFENSIA / SECURITY TOOLING"]),
    o("span", { style: `font-size:10px;color:${e.muted};border:1px solid #596273;border-radius:999px;padding:3px 9px;margin-left:auto;white-space:nowrap;` }, ["v2.0.12"])
  ]), I = o("div", { style: "min-width:0;flex:1 1 420px;" }, [
    o("div", { style: "display:inline-flex;align-items:center;gap:7px;margin-bottom:13px;color:#93c5fd;font:700 10px ui-monospace,monospace;letter-spacing:.13em;" }, [
      o("span", { style: `width:6px;height:6px;border-radius:50%;background:${e.green};box-shadow:0 0 9px ${e.green};` }),
      "WEB / API ATTACK SURFACE"
    ]),
    o("h1", { style: "position:relative;margin:0 0 8px;font-size:clamp(26px,3vw,38px);line-height:1.12;letter-spacing:-.04em;font-weight:800;color:#f4f6fa;" }, ["OffensIA Scanner"]),
    o("p", { style: "position:relative;max-width:570px;margin:0 0 18px;color:#b6c0ce;font-size:13px;line-height:1.6;" }, [
      "Mapeie a superfície web. Valide hipóteses com checks ativos e acompanhe evidências no tráfego."
    ]),
    o("div", { style: "position:relative;display:flex;flex-wrap:wrap;gap:8px;" }, [
      o("span", { style: "padding:6px 10px;border:1px solid rgba(96,165,250,.27);border-radius:7px;background:rgba(59,130,246,.10);color:#93c5fd;font-size:11px;font-weight:700;" }, ["PASSIVE MONITORING"]),
      o("span", { style: "padding:6px 10px;border:1px solid rgba(249,115,22,.28);border-radius:7px;background:rgba(249,115,22,.10);color:#fdba74;font-size:11px;font-weight:700;" }, ["ACTIVE VALIDATION"])
    ])
  ]), P = o("div", {
    style: "flex:0 1 310px;min-width:min(100%,260px);border:1px solid #435067;border-radius:12px;overflow:hidden;background:rgba(10,16,27,.82);box-shadow:0 18px 32px rgba(0,0,0,.24),inset 0 0 28px rgba(59,130,246,.035);font-family:ui-monospace,SFMono-Regular,monospace;"
  });
  P.append(o("div", {
    style: `display:flex;align-items:center;gap:6px;padding:10px 12px;border-bottom:1px solid ${e.border};background:rgba(255,255,255,.035);`
  }, [
    ...["#ef4444", "#fbbf24", "#22c55e"].map((t) => o("span", { style: `width:7px;height:7px;border-radius:50%;background:${t};` })),
    o("span", { style: `margin-left:auto;color:${e.faint};font-size:9px;letter-spacing:.1em;` }, ["EXEMPLO · HTTP FLOW"])
  ])), P.append(o("div", { style: "padding:14px 15px 15px;display:grid;gap:5px;font-size:11px;line-height:1.5;" }, [
    o("div", { style: "color:#fb923c;" }, ["> GET / HTTP/1.1"]),
    o("div", { style: "color:#93c5fd;" }, ["  Host: alvo-em-escopo"]),
    o("div", { style: `color:${e.faint};` }, ["  Accept: text/html, application/json"]),
    o("div", { style: `height:1px;background:${e.border};margin:5px 0;` }),
    o("div", { style: `color:${e.greenText};` }, ["< HTTP/1.1 200 OK"]),
    o("div", { style: `color:${e.muted};` }, ["  analyse → validate → evidence"])
  ])), u.append(l, y, o("div", {
    style: "position:relative;display:flex;align-items:center;gap:clamp(18px,4vw,42px);flex-wrap:wrap;"
  }, [I, P])), p.append(u);
  const intro = o("p", { style: `margin:0 0 14px;color:${e.muted};font-size:12px;` }, [
    "Checks passivos analisam o tráfego em escopo. Para iniciar checks ativos, clique com o botão direito em uma request e escolha 'Scan with OffensIA'."
  ]);
  p.append(intro);
  const A = o("div", {
    style: `display:flex;align-items:center;gap:10px;padding:11px 14px;border-radius:10px;margin-bottom:14px;background:${e.card};border:1px solid ${e.border};border-left:3px solid ${e.faint};`
  }), $ = o("span", {
    style: `width:10px;height:10px;border-radius:50%;background:${e.faint};display:inline-block;flex:none;`
  }), b = o("span", { style: `font-weight:700;font-size:13px;color:${e.muted};` }, ["Idle"]), q = o("span", { style: `color:${e.faint};margin-left:auto;font-size:11.5px;` }, [""]);
  A.append($, b, q), p.append(A);
  const E = ["Dashboard", "Findings", "Checks", "Scan", "Logs", "Setup", "Sobre"];
  let L = "Dashboard";
  const z = {
    Dashboard: o("div"),
    Findings: o("div"),
    Checks: o("div"),
    Scan: o("div"),
    Logs: o("div"),
    Setup: o("div"),
    Sobre: ye()
  };
  z.Findings.className = "offensia-findings-host";
  renderOobSetup(s, z.Setup);
  z.Checks.style.maxHeight = "min(62vh, 620px)", z.Checks.style.overflowY = "auto", z.Checks.style.paddingRight = "6px";
  const J = {}, H = (t) => `padding:7px 16px;border:none;cursor:pointer;font-size:12.5px;font-weight:600;border-radius:8px;background:${t ? e.accent : "transparent"};color:${t ? "#0b0f17" : e.muted};transition:all .15s;`, ae = o("div", {
    style: `display:flex;flex-wrap:wrap;gap:4px;margin-bottom:16px;background:${e.cardAlt};padding:4px;border-radius:10px;width:fit-content;max-width:100%;box-sizing:border-box;border:1px solid ${e.border};`
  }), te = (t) => {
    L = t;
    u.style.display = t === "Dashboard" ? "" : "none";
    intro.style.display = t === "Dashboard" ? "" : "none";
    for (const m of E)
      z[m].style.display = m === t ? "block" : "none", J[m].style.cssText = H(m === t);
    O();
  };
  for (const t of E) {
    const m = o("button", { style: H(t === L) }, [t]);
    m.addEventListener("click", () => te(t)), J[t] = m, ae.append(m);
  }
  p.append(ae);
  const ne = o("div");
  for (const t of E) ne.append(z[t]);
  p.append(ne);
  let chartSignature = "";
  let chartAnimations = [];
  let findingGroupAnimations = [];
  const chartMotionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
  chartMotionPreference.addEventListener("change", () => {
    if (!chartMotionPreference.matches) return;
    for (const { animation, bar, width } of chartAnimations) {
      animation.cancel();
      bar.style.width = width;
    }
    chartAnimations = [];
    for (const animation of findingGroupAnimations) animation.cancel();
    findingGroupAnimations = [];
  });
  const le = (t, m) => {
    const h = t.filter((f) => f.status === "running"), w = t.filter((f) => f.status === "paused"), a = t.filter((f) => f.status === "stopping"), v = (/* @__PURE__ */ new Date()).toLocaleTimeString(), c = (f, S) => {
      $.style.cssText = `width:10px;height:10px;border-radius:50%;background:${f};display:inline-block;flex:none;`;
    };
    if (h.length > 0) {
      c(e.green, !0);
      const f = h.reduce((d, i) => d + i.checksTotal, 0), S = h.reduce((d, i) => d + i.checksCompleted, 0);
      b.textContent = `SCAN EXECUTANDO — ${h.length} sessão(ões) ativa(s)`, b.style.color = e.greenText, A.style.borderLeftColor = e.green, A.style.background = "rgba(34,197,94,0.10)", q.textContent = `${S}/${f} checks · ${v}`;
    } else if (a.length > 0)
      c(e.accent, !0), b.textContent = `PARANDO — ${a.length} sessão(ões); aguardando request em curso`, b.style.color = e.accent, A.style.borderLeftColor = e.accent, A.style.background = e.card, q.textContent = v;
    else if (w.length > 0)
      c(e.accent, !1), b.textContent = `SCAN PAUSADO — ${w.length} sessão(ões)`, b.style.color = e.accent, A.style.borderLeftColor = e.accent, A.style.background = e.card, q.textContent = v;
    else {
      c(e.faint, !1);
      b.textContent = "Nenhum scan ativo em andamento", b.style.color = e.muted, A.style.borderLeftColor = e.faint, A.style.background = e.card, q.textContent = v;
    }
  }, M = (t) => o("h2", { style: `font-size:13px;font-weight:700;margin:0 0 10px;color:${e.text};text-transform:uppercase;letter-spacing:.04em;` }, [t]), N = (t) => o("div", { style: `color:${e.faint};font-size:13px;padding:18px;text-align:center;border:1px dashed ${e.border};border-radius:10px;` }, [t]), ue = (t, findings) => {
    const h = z.Dashboard;
    for (const { animation } of chartAnimations) animation.cancel();
    chartAnimations = [];
    const active = t.filter((session) => ["running", "paused", "stopping"].includes(session.status));
    h.replaceChildren(), h.append(M("Scans ativos em andamento")), active.length === 0 && h.append(N("Nenhum scan ativo em andamento."));
    for (const a of [...active].reverse()) {
      const n = a.checksTotal > 0 ? Math.round(a.checksCompleted / a.checksTotal * 100) : 0, v = a.status === "running" ? e.greenText : a.status === "paused" || a.status === "stopping" ? e.accent : a.status === "completed" ? e.green : a.status === "failed" ? k.high : e.muted, c = o("div", {
        style: `background:${e.card};border:1px solid ${e.border};border-radius:12px;padding:14px 16px;margin-bottom:12px;`
      });
      c.append(
        o("div", { style: "display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;" }, [
          o("strong", { style: `font-size:13px;color:${e.text};font-family:ui-monospace,monospace;` }, [a.id]),
          o("span", { style: `font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:${v};` }, [a.status])
        ]),
        o("div", { style: `font-size:12px;color:${e.muted};margin-bottom:9px;` }, [
          `${a.requestIDs.length + (a.discoveredTargets ?? 0)} alvo(s) · ${a.checksCompleted}/${a.checksTotal} checks · ${a.findings.length} achado(s) · perfil ${a.config.profile ?? "padrão"}`
        ]),
        o("div", { style: `font-size:11.5px;color:${e.muted};margin-bottom:9px;` }, [
          `${a.requestsTotal} requests · ${a.progress.filter((d) => d.status === "running").length} / ${a.config.concurrentChecks} threads ativas`
        ]),
        o("div", { style: `height:8px;background:${e.cardAlt};border-radius:999px;overflow:hidden;position:relative;` }, [
          o("div", { style: `height:100%;width:${n}%;background:linear-gradient(90deg,${e.accent},#fb923c);border-radius:999px;` })
        ])
      ), a.interruptReason === "RequestLimit" && c.append(o("div", { style: `margin-top:10px;color:${e.accent};font-size:12px;` }, ["Scan encerrado no limite de requests configurado."])), a.error && a.interruptReason !== "RequestLimit" && c.append(o("div", {
        style: `margin-top:10px;padding:10px 12px;border-radius:8px;background:rgba(248,113,113,.10);border:1px solid rgba(248,113,113,.35);color:${k.high};font-size:12px;overflow-wrap:anywhere;`
      }, [`Falha do scan: ${a.error}`]));
      const f = a.progress.filter((d) => d.status === "failed" && d.errorMessage);
      for (const d of f.slice(-3)) c.append(o("div", {
        style: `margin-top:6px;color:${k.high};font-size:11px;overflow-wrap:anywhere;`
      }, [`${d.checkID}: ${d.errorMessage}`]));
      const S = a.progress.filter((d) => d.status === "running");
      if (S.length > 0)
        for (const d of S.slice(0, 3)) {
          const i = j.find((C) => C.id === d.checkID), x = o("div", { style: `margin-top:11px;padding:10px 12px;border-radius:8px;background:${e.cardAlt};border:1px solid ${e.border};` });
          x.append(
            o("div", { style: `color:${e.greenText};font-size:12px;font-weight:700;` }, [(i == null ? void 0 : i.name) ?? d.checkID]),
            o("div", { style: `color:${e.muted};font-size:11.5px;line-height:1.5;margin-top:3px;` }, [(i == null ? void 0 : i.description) ?? "Executando validação no alvo selecionado."]),
            o("div", { style: `color:${e.faint};font-size:10.5px;margin-top:5px;font-family:ui-monospace,monospace;` }, [
              `Etapa: ${d.stepName ?? "iniciando"} · requests enviadas: ${d.requestsSent ?? 0}`
            ])
          ), c.append(x);
        }
      {
        const d = o("div", { style: "display:flex;gap:8px;margin-top:12px;" }), i = (x, C, B) => {
          const R = o("button", { type: "button", style: `padding:6px 12px;border:1px solid ${C};border-radius:7px;background:transparent;color:${C};cursor:pointer;font-size:11px;font-weight:700;` }, [x]);
          return R.addEventListener("click", B), R;
        };
        a.status === "running" && d.append(i("Pause", e.accent, () => {
          s.backend.pauseScanSession(a.id), O();
        })), a.status === "paused" && d.append(i("Resume", e.greenText, () => {
          s.backend.resumeScanSession(a.id), O();
        })), (a.status === "running" || a.status === "paused") && d.append(i("Stop", k.high, () => {
          s.backend.cancelScanSession(a.id).then(() => O());
        })), d.append(i("Apagar", e.muted, () => {
          s.backend.deleteScanSession(a.id).then(() => O());
        })), c.append(d);
      }
      h.append(c);
    }
    const confirmed = findings.filter((finding) => finding.validationStatus === "confirmed" && finding.severity !== "info");
    const potential = findings.filter((finding) => finding.validationStatus === "suspected");
    const informational = findings.filter((finding) => finding.validationStatus !== "confirmed" && finding.validationStatus !== "suspected");
    const summary = o("div", { style: "display:flex;flex-wrap:wrap;gap:12px;margin:18px 0 4px;" });
    for (const [label, count] of [["Possibilidades", potential.length], ["Informativos", informational.length]]) summary.append(o("div", { style: `flex:1 1 180px;padding:13px 16px;background:${e.card};border:1px solid ${e.border};border-radius:12px;color:${e.text};font-size:12px;` }, [o("strong", { style: "font-size:18px;display:block;" }, [String(count)]), label]));
    h.append(summary);
    const levels = ["critical", "high", "medium", "low"];
    const counts = Object.fromEntries(levels.map((severity) => [severity, confirmed.filter((finding) => finding.severity === severity).length]));
    const max = Math.max(1, ...Object.values(counts));
    const chart = o("div", { style: `background:${e.card};border:1px solid ${e.border};border-radius:12px;padding:16px;` });
    chart.setAttribute("role", "img");
    chart.setAttribute("aria-label", `Vulnerabilidades confirmadas por severidade: crítica ${counts.critical}, alta ${counts.high}, média ${counts.medium}, baixa ${counts.low}`);
    const bars = [];
    for (const severity of levels) {
      const width = `${counts[severity] / max * 100}%`;
      const bar = o("div", { style: `height:100%;width:${width};background:${k[severity]};` });
      bars.push({ bar, width });
      chart.append(o("div", { style: "display:grid;grid-template-columns:72px minmax(0,1fr) 34px;align-items:center;gap:10px;margin:9px 0;font-size:12px;" }, [
      o("span", { style: `color:${k[severity]};font-weight:700;text-transform:capitalize;` }, [severity === "critical" ? "Crítica" : severity === "high" ? "Alta" : severity === "medium" ? "Média" : "Baixa"]),
      o("div", { style: `height:16px;background:${e.cardAlt};border-radius:5px;overflow:hidden;` }, [bar]),
      o("strong", { style: `text-align:right;color:${e.text};` }, [String(counts[severity])])
      ]));
    }
    h.append(o("div", { style: "height:18px;" }), M(`Vulnerabilidades confirmadas (${confirmed.length})`), chart);
    const currentSignature = JSON.stringify(counts);
    if (currentSignature !== chartSignature && !chartMotionPreference.matches) {
      for (const { bar, width } of bars) if (width !== "0%") chartAnimations.push({ bar, width, animation: animate(bar, { width: ["0%", width], duration: 320, ease: "out(3)" }) });
    }
    chartSignature = currentSignature;
  };
  let Q;
  let findingView = "potential";
  const openFindingHosts = new Map();
  const findingHost = (finding) => String(finding.host ?? "").trim().toLowerCase().replace(/\.$/, "") || "Host desconhecido";
  const validationLabel = (status) => status === "confirmed" ? "confirmada" : status === "suspected" ? "possibilidade" : "informativo";
  const se = (t) => {
    const m = z.Findings;
    const focusedHost = m.contains(document.activeElement) && document.activeElement?.tagName === "SUMMARY" ? document.activeElement.parentElement?.dataset.host : void 0;
    for (const animation of findingGroupAnimations) animation.cancel();
    findingGroupAnimations = [];
    m.replaceChildren();
    const confirmed = t.filter((finding) => finding.validationStatus === "confirmed" && finding.severity !== "info");
    const potential = t.filter((finding) => finding.validationStatus === "suspected");
    const informational = t.filter((finding) => finding.validationStatus !== "confirmed" && finding.validationStatus !== "suspected");
    const shown = findingView === "confirmed" ? confirmed : findingView === "informational" ? informational : potential;
    const w = o("div", { style: "display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;gap:12px;flex-wrap:wrap;" });
    w.append(M("Achados do Scanner"));
    const a = o("button", {
      style: `padding:5px 12px;font-size:11.5px;font-weight:600;border:1px solid ${e.border};border-radius:8px;cursor:pointer;background:${e.cardAlt};color:${e.muted};`
    }, ["Limpar painel"]);
    if (a.addEventListener("click", () => void s.backend.clearFindings().then(() => O())), w.append(a), m.append(w), t.length === 0) {
      m.append(N("Nenhum achado registrado ainda."));
      return;
    }
    const tabs = o("div", { style: "display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;" });
    for (const [id, label, count] of [["potential", "Possibilidades", potential.length], ["informational", "Informativos", informational.length], ["confirmed", "Vulnerabilidades confirmadas", confirmed.length]]) {
      const button = o("button", { type: "button", style: `padding:8px 12px;border-radius:8px;border:1px solid ${findingView === id ? e.accent : e.border};background:${findingView === id ? e.cardAlt : e.card};color:${e.text};cursor:pointer;font-size:12px;font-weight:700;` }, [`${label} (${count})`]);
      button.setAttribute("aria-pressed", String(findingView === id));
      button.addEventListener("click", () => { findingView = id; Q = void 0; se(t); });
      tabs.append(button);
    }
    m.append(tabs);
    if (shown.length === 0) {
      m.append(N(findingView === "confirmed" ? "Nenhuma vulnerabilidade confirmada." : findingView === "informational" ? "Nenhum informativo." : "Nenhuma possibilidade."));
      return;
    }
    const grouped = new Map();
    for (const finding of [...shown].sort((i, x) => (W[i.severity] ?? 9) - (W[x.severity] ?? 9) || x.detectedAt - i.detectedAt)) {
      const key = `${findingHost(finding)}\u0000${finding.checkID}\u0000${finding.name}\u0000${finding.validationStatus}\u0000${finding.severity}`;
      if (!grouped.has(key)) grouped.set(key, { ...finding, groupMembers: [], occurrences: [], affectedCookies: [] });
      const group = grouped.get(key);
      group.groupMembers.push(finding);
      group.occurrences.push(...(finding.occurrences ?? [{ requestID: finding.historyRequestID ?? finding.requestID, path: finding.path, detectedAt: finding.detectedAt }]));
      group.affectedCookies.push(...(finding.affectedCookies ?? []));
    }
    const v = [...grouped.values()].map((group) => {
      group.occurrences = [...new Map(group.occurrences.filter((item) => item.requestID != null).map((item) => [`${item.requestID}:${item.path ?? ""}`, item])).values()];
      group.affectedCookies = [...new Map(group.affectedCookies.map((item) => [`${item.name}:${item.issue}:${item.requestID}`, item])).values()];
      return group;
    }), c = o("div", { className: "offensia-findings-layout" }), f = o("div", { style: "min-width:0;" }), S = o("aside", {
      style: `box-sizing:border-box;background:${e.card};border:1px solid ${e.border};border-radius:12px;padding:16px;min-height:130px;min-width:0;overflow-wrap:anywhere;`
    }), d = v.find((i) => i.id === Q);
    d ? S.append(
      o("h3", { style: "margin:0 0 10px;font-size:15px;" }, [d.name]),
      ce(d.severity),
      o("span", { style: `display:inline-block;margin-left:8px;color:${e.muted};font-size:11px;` }, [`Validação: ${validationLabel(d.validationStatus)}`]),
      o("p", { style: `color:${e.muted};font-size:12px;` }, [
        `${d.checkID} · ${d.host ?? ""}${d.path ?? ""}`
      ]),
      o("div", { style: `font-size:12.5px;line-height:1.55;color:${e.text};` }, [ve(d.description || "Sem detalhes fornecidos pelo check.")])
    ) : S.append(N("Selecione um achado para ver o que foi detectado e por quê."));
    if (d) {
      if (d.affectedCookies.length) {
        const cookies = o("div", { style: `margin-top:15px;padding-top:12px;border-top:1px solid ${e.border};font-size:12px;` }, [o("strong", {}, [`Cookies afetados (${new Set(d.affectedCookies.map((item) => item.name)).size})`])]);
        for (const cookie of d.affectedCookies) cookies.append(o("div", { style: `padding:5px 0;color:${e.muted};overflow-wrap:anywhere;` }, [`${cookie.name} · ${cookie.issue === "missing-samesite" ? "sem SameSite" : "SameSite=None sem Secure"} · #${cookie.requestID} ${cookie.path ?? ""}`]));
        S.append(cookies);
      }
      const calls = o("div", { style: `margin-top:15px;padding-top:12px;border-top:1px solid ${e.border};` });
      calls.append(o("strong", { style: "display:block;font-size:12px;margin-bottom:8px;" }, [`Chamadas com este achado (${d.occurrences.length})`]));
      const callList = o("div", { style: `max-height:220px;overflow-y:auto;min-width:0;padding-right:4px;` });
      for (const occurrence of d.occurrences) {
        const row = o("div", { style: `display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:10px;padding:6px 0;border-bottom:1px solid ${e.border};font-size:11px;min-width:0;` });
        const callLabel = `#${occurrence.requestID} · ${occurrence.path ?? d.path ?? "/"}`;
        row.append(o("span", { title: callLabel, style: `display:block;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:ui-monospace,monospace;color:${e.muted};` }, [callLabel]));
        const jump = o("button", { type: "button", style: `white-space:nowrap;border:1px solid ${e.border};background:${e.cardAlt};color:${e.text};border-radius:6px;padding:5px 8px;cursor:pointer;` }, ["Ver no History"]);
        jump.addEventListener("click", async () => {
          try {
            const id = Number(occurrence.requestID);
            if (!Number.isSafeInteger(id) || id < 1) throw new Error("ID de request inválido");
            await s.httpHistory.setQuery(`id.eq:${id}`);
            await s.navigation.goTo({ id: "HTTPHistory" });
            setTimeout(() => { try { s.httpHistory.scrollTo(id); } catch { /* A consulta já seleciona a request. */ } }, 250);
          } catch (error) { s.window.showToast(`Não foi possível abrir o History: ${error instanceof Error ? error.message : String(error)}`, { variant: "error" }); }
        });
        row.append(jump);
        callList.append(row);
      }
      calls.append(callList);
      S.append(calls);
      if (d.checkID === "java-deser-watch" && d.name === "JSF serialized ViewState observed" || ["jsf-deser-active-triage", "jsf-deser-dns-proof", "spring4shell-passive"].includes(d.checkID)) {
        const investigate = o("button", { type: "button", style: `margin-top:12px;padding:8px 11px;border:1px solid ${e.accent};border-radius:7px;background:${e.accentSoft};color:${e.text};font-weight:700;cursor:pointer;` }, [d.checkID === "jsf-deser-dns-proof" ? "Continuar para prova de execução" : "Investigar ativamente este achado"]);
        investigate.addEventListener("click", () => void openFindingInvestigationDialog(s, d.id));
        S.append(investigate);
      }
    }
    if (d?.publicationError) S.append(o("p", { style: `color:${k.high};font-size:11px;` }, [`Falha ao publicar prova automática no Caido: ${d.publicationError}`]));
    if (d && d.validationStatus === "suspected") {
      const form = o("form", { style: `margin-top:18px;padding-top:14px;border-top:1px solid ${e.border};display:grid;grid-template-columns:minmax(0,1fr);gap:14px;min-width:0;` });
      form.dataset.offensiaConfirm = "";
      const severity = o("fieldset", { style: `box-sizing:border-box;min-width:0;margin:0;padding:0;border:0;` });
      severity.append(o("legend", { style: `padding:0;margin-bottom:7px;color:${e.text};font-size:12px;font-weight:600;` }, ["Criticidade confirmada"]));
      const severityOptions = o("div", { style: "display:grid;grid-template-columns:repeat(auto-fit,minmax(105px,1fr));gap:7px;" });
      for (const [value, label] of [["low", "Baixa"], ["medium", "Média"], ["high", "Alta"], ["critical", "Crítica"]]) {
        const choice = o("label", { className: "offensia-severity-choice", style: `display:flex;align-items:center;gap:7px;min-width:0;padding:9px 10px;border:1px solid ${e.border};border-radius:8px;background:${e.cardAlt};color:${e.text};font-size:12px;cursor:pointer;` });
        choice.append(o("input", { type: "radio", name: "severity", value, required: true, style: `margin:0;accent-color:${k[value]};` }), label);
        severityOptions.append(choice);
      }
      severity.append(severityOptions);
      const evidence = o("textarea", { required: true, minLength: 15, rows: 4, placeholder: "Descreva a reprodução e a evidência de impacto (mínimo 15 caracteres)", style: `box-sizing:border-box;width:100%;padding:9px;background:${e.cardAlt};color:${e.text};border:1px solid ${e.border};border-radius:7px;font:inherit;resize:vertical;` });
      const message = o("p", { style: `margin:0;color:${k.high};font-size:11px;` });
      message.setAttribute("role", "status");
      const submit = o("button", { type: "submit", style: `box-sizing:border-box;width:100%;min-height:42px;padding:9px 12px;border:1px solid ${e.accent};border-radius:7px;background:${e.accent};color:#111721;font-weight:700;line-height:1.35;white-space:normal;cursor:pointer;` }, ["Confirmar vulnerabilidade e enviar ao Caido"]);
      form.append(o("strong", { style: "font-size:12px;" }, ["Confirmação manual"]), severity, o("label", { style: `display:grid;gap:7px;font-size:12px;font-weight:600;color:${e.text};` }, ["Prova reproduzida", evidence]), message, submit);
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        submit.disabled = true;
        message.textContent = "Publicando a vulnerabilidade confirmada…";
        try {
          await s.backend.confirmFinding(d.id, form.querySelector('input[name="severity"]:checked')?.value, evidence.value);
          Q = d.id; findingView = "confirmed";
          await O(true);
        } catch (error) {
          message.textContent = `Não foi possível confirmar: ${error instanceof Error ? error.message : String(error)}`;
          submit.disabled = false;
        }
      });
      S.append(form);
    }
    const groups = new Map();
    for (const finding of v) {
      const host = findingHost(finding);
      if (!groups.has(host)) groups.set(host, []);
      groups.get(host).push(finding);
    }
    for (const [index, host] of [...groups.keys()].sort((a, b) => a.localeCompare(b)).entries()) {
      const items = groups.get(host);
      const groupKey = `${findingView}:${host}`;
      const group = o("details", { style: `background:${e.cardAlt};border:1px solid ${e.border};border-radius:10px;margin-bottom:10px;overflow:hidden;` });
      group.dataset.host = host;
      group.open = openFindingHosts.get(groupKey) ?? (index === 0 || items.some((item) => item.id === Q));
      const summary = o("summary", { style: `cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;color:${e.text};font-size:12px;font-weight:700;list-style:none;` }, [
        o("span", { style: "overflow-wrap:anywhere;min-width:0;font-family:ui-monospace,monospace;" }, [host]),
        o("span", { style: `flex:none;color:${e.muted};font-size:11px;` }, [`${items.length} achado(s) ${group.open ? "▾" : "▸"}`])
      ]);
      group.addEventListener("toggle", () => {
        openFindingHosts.set(groupKey, group.open);
        summary.lastChild.textContent = `${items.length} achado(s) ${group.open ? "▾" : "▸"}`;
      });
      const cards = o("div", { style: "padding:0 8px 2px;" });
      const hostScan = o("button", { type: "button", style: `margin:2px 10px 10px;padding:7px 10px;border:1px solid ${e.accent};border-radius:7px;background:${e.accentSoft};color:${e.text};font-size:11px;font-weight:700;cursor:pointer;` }, ["Scan ativo neste host"]);
      hostScan.addEventListener("click", async () => {
        hostScan.disabled = true;
        try {
          const ids = await s.backend.getHostRequests(host);
          if (!ids.length) throw new Error("Nenhuma request em scope encontrada no HTTP History para este host");
          await openActiveScanDialog(s, ids, { mode: "host", host });
        } catch (error) {
          s.window.showToast(`Não foi possível preparar o scan do host: ${error instanceof Error ? error.message : String(error)}`, { variant: "error" });
        } finally { hostScan.disabled = false; }
      });
      summary.addEventListener("click", () => {
        if (group.open || chartMotionPreference.matches) return;
        requestAnimationFrame(() => {
          if (group.isConnected && group.open) findingGroupAnimations.push(animate(cards, { opacity: [0, 1], y: [-4, 0], duration: 180, ease: "out(3)" }));
        });
      });
      for (const i of items) {
      const x = k[i.severity] ?? k.info, C = o("button", {
        type: "button",
        style: `display:block;width:100%;text-align:left;cursor:pointer;background:${Q === i.id ? e.cardAlt : e.card};border:1px solid ${Q === i.id ? x : e.border};border-left:4px solid ${x};border-radius:10px;padding:11px 14px;margin-bottom:9px;`
      });
      C.addEventListener("click", () => {
        Q = i.id, openFindingHosts.set(groupKey, true), se(t);
      }), C.append(
        o("div", { style: "display:flex;flex-wrap:wrap;gap:7px;align-items:center;margin-bottom:5px;" }, [
          ce(i.severity),
          o("span", { style: `font-size:10px;color:${e.muted};` }, [validationLabel(i.validationStatus)])
        ]),
        o("div", { style: "display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;margin-bottom:4px;" }, [
          o("strong", { style: `flex:1 1 180px;min-width:0;font-size:13px;line-height:1.35;color:${e.text};overflow-wrap:anywhere;` }, [i.name]),
          o("span", { style: `flex:none;font-size:10px;color:${e.muted};white-space:nowrap;` }, [`${i.occurrences.length} chamada(s)`])
        ]),
        o("div", { style: `font-size:11px;line-height:1.4;color:${e.muted};font-family:ui-monospace,monospace;overflow-wrap:anywhere;` }, [
          `${i.checkID} · ${i.host ?? ""}${i.path ?? ""}`
        ])
      ), cards.append(C);
      }
      group.append(summary, hostScan, cards);
      f.append(group);
    }
    c.append(f, S), m.append(c);
    if (focusedHost) f.querySelectorAll("details").forEach((group) => {
      if (group.dataset.host === focusedHost) group.querySelector("summary")?.focus({ preventScroll: true });
    });
  };
  let j = [], g;
  const me = [
    { id: "passive", label: "Passivo", detail: "Analisa somente o tráfego capturado. O menu não inicia requests ativos." },
    { id: "light", label: "Leve", detail: "Orçamento baixo; crawling e diretórios só com opt-in no início do scan." },
    { id: "medium", label: "Médio", detail: "Orçamento intermediário; escolha os checks em cada execução." },
    { id: "aggressive", label: "Agressivo", detail: "Orçamento maior; crawling e diretórios continuam desligados por padrão." },
    { id: "try-harder", label: "Try Harder", detail: "Orçamento ampliado; ações de descoberta exigem escolha explícita." },
    { id: "bug-bounty", label: "Bug Bounty", detail: "Orçamento máximo; ações de descoberta exigem escolha explícita." }
  ], V = () => {
    const t = z.Scan;
    t.replaceChildren(), t.append(M("Perfil de scan"), o("p", { style: `color:${e.muted};font-size:12px;margin:0 0 14px;` }, [
      "Escolha o orçamento. Ao iniciar pelo menu da request, selecione os checks desta execução."
    ]));
    const m = o("div", { style: "display:flex;gap:14px;flex-wrap:wrap;margin:0 0 18px;" });
    ((n, v, c, f, S) => {
      const d = o("label", { style: `display:grid;gap:6px;min-width:170px;color:${e.muted};font-size:12px;` }, [n]), i = o("input", {
        type: "number",
        min: String(c),
        max: String(f),
        step: "1",
        value: String(S),
        style: `background:${e.card};color:${e.text};border:1px solid ${e.border};border-radius:8px;padding:9px 11px;`
      });
      i.addEventListener("change", () => {
        const x = Number(i.value);
        if (!Number.isInteger(x) || x < c || x > f || !g) {
          i.value = String(S);
          return;
        }
        s.backend.updateUserConfig({ defaults: { ...g.defaults, [v]: x } }).then((C) => {
          g = C, V();
        }).catch(() => {
          i.value = String(S);
        });
      }), d.append(i), m.append(d);
    })("Threads (checks simultâneos)", "concurrentChecks", 1, 4, (g == null ? void 0 : g.defaults.concurrentChecks) ?? 1), t.append(m), t.append(o("p", { style: `color:${e.muted};font-size:11.5px;margin:0 0 14px;` }, ["O perfil limita volume e profundidade quando você escolhe crawling; Threads controla apenas checks simultâneos."]));
    for (const n of me) {
      const v = (g == null ? void 0 : g.scanMode) === n.id, c = o("button", {
        type: "button",
        style: `display:block;width:100%;text-align:left;padding:13px 15px;margin-bottom:8px;border-radius:10px;cursor:pointer;background:${v ? e.accentSoft : e.card};border:1px solid ${v ? e.accent : e.border};color:${e.text};`
      });
      c.append(
        o("strong", { style: `display:block;font-size:13px;color:${v ? e.accent : e.text};` }, [n.label, v ? " · selecionado" : ""]),
        o("span", { style: `display:block;margin-top:4px;font-size:11.5px;color:${e.muted};` }, [n.detail])
      ), c.addEventListener("click", () => {
        s.backend.updateUserConfig({ scanMode: n.id }).then((f) => {
          g = f, V();
        });
      }), t.append(c);
    }
  };
  let F = "";
  const X = () => {
    const t = z.Checks;
    t.replaceChildren();
    const m = j.filter((c) => c.type === "active"), h = j.filter((c) => c.type === "passive"), w = o("div", { style: "display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px;flex-wrap:wrap;" });
    w.append(M(`Checks Registrados (${j.length})`));
    const a = o("input", {
      value: F,
      placeholder: "Filtrar checks…",
      style: `padding:6px 11px;font-size:12.5px;border:1px solid ${e.border};border-radius:8px;background:${e.bg};color:${e.text};min-width:200px;outline:none;`
    });
    a.addEventListener("input", () => {
      F = a.value.toLowerCase(), X(), a.focus();
    }), w.append(a), t.append(w);
    const n = o("div", { style: "display:flex;gap:8px;margin-bottom:14px;" }, [
      o("span", { style: `font-size:11.5px;color:${k.high};background:rgba(251,146,60,.12);border:1px solid rgba(251,146,60,.3);border-radius:7px;padding:3px 10px;` }, [`${m.length} ativos`]),
      o("span", { style: `font-size:11.5px;color:${e.blueText};background:rgba(59,130,246,.12);border:1px solid rgba(59,130,246,.3);border-radius:7px;padding:3px 10px;` }, [`${h.length} passivos`])
    ]);
    t.append(n), t.append(o("p", { style: `color:${e.muted};font-size:11.5px;margin:0 0 13px;` }, [
      "Checks desativados aqui não ficam disponíveis na escolha de cada scan. Crawling e diretórios exigem opt-in separado em cada execução."
    ]));
    const v = (c, f, S) => {
      const d = f.filter((x) => !F || x.name.toLowerCase().includes(F) || x.id.toLowerCase().includes(F) || x.tags.some((C) => C.includes(F))).sort((x, C) => x.name.localeCompare(C.name));
      if (d.length === 0) return;
      t.append(o("div", { style: `font-size:11px;font-weight:700;color:${S};text-transform:uppercase;letter-spacing:.05em;margin:4px 0 8px;` }, [`${c} (${d.length})`]));
      const i = o("div", { style: `background:${e.card};border:1px solid ${e.border};border-radius:12px;overflow:hidden;margin-bottom:16px;` });
      d.forEach((x, C) => {
        var re;
        const B = o("div", {
          style: `display:flex;align-items:center;gap:11px;padding:9px 14px;${C > 0 ? `border-top:1px solid ${e.border};` : ""}`
        });
        B.append(
          o("span", { style: `width:7px;height:7px;border-radius:50%;background:${S};flex:none;` }),
          o("span", { style: `font-size:12.5px;color:${e.text};flex:1;` }, [x.name]),
          ...[...x.severities].sort((D, Y) => (W[D] ?? 9) - (W[Y] ?? 9)).map((D) => o("span", {
            style: `width:9px;height:9px;border-radius:50%;background:${k[D] ?? k.info};flex:none;`,
            title: D
          }))
        );
        const R = x.type === "active" ? g == null ? void 0 : g.activeOverrides : g == null ? void 0 : g.passive.overrides, ie = ((re = R == null ? void 0 : R[x.id]) == null ? void 0 : re.enabled) !== !1, _ = o("input", {
          type: "checkbox",
          checked: ie,
          title: `${ie ? "Desativar" : "Ativar"} ${x.name}`,
          style: `margin-left:12px;accent-color:${e.accent};cursor:pointer;`
        });
        _.addEventListener("change", () => {
          if (!g) return;
          const D = { ...R, [x.id]: { enabled: _.checked } }, Y = x.type === "active" ? { activeOverrides: D } : { passive: { ...g.passive, overrides: D } };
          s.backend.updateUserConfig(Y).then((fe) => {
            g = fe, X();
          });
        }), B.append(_), i.append(B);
      }), t.append(i);
    };
    v("Ativos", m, k.high), v("Passivos", h, e.blueText);
  }, ge = (result) => {
    const m = z.Logs;
    const logs = result.entries;
    m.replaceChildren(), m.append(M("Tráfego do scan"), o("p", {
      style: `color:${e.muted};font-size:12px;margin:0 0 14px;`
    }, [`${result.total} chamadas de checks ativos e passivos neste projeto. Cada linha mostra método, host, path, status, duração e ID salvo no Caido; corpos e query strings não são duplicados neste log. Para ver a request no Caido, abra Search → Advanced → Source e marque Plugin. Requests do plugin não aparecem no HTTP History.`]));
    const h = [...logs].sort((a, n) => n.at - a.at || n.id - a.id);
    if (h.length === 0) {
      m.append(N("Nenhuma chamada do plugin registrada neste projeto."));
      return;
    }
    const w = o("div", { style: `background:${e.card};border:1px solid ${e.border};border-radius:12px;overflow:hidden;` });
    h.forEach((n, v) => {
      const c = n.status === "completed" ? e.greenText : n.status === "failed" ? k.high : e.accent, f = o("div", { style: `padding:10px 14px;${v ? `border-top:1px solid ${e.border};` : ""}` });
      f.append(
        o("div", { style: "display:flex;align-items:center;gap:9px;flex-wrap:wrap;" }, [
          o("strong", { style: `font-size:11px;color:${c};font-family:ui-monospace,monospace;` }, [n.method]),
          o("span", { style: `color:${e.text};font-size:12px;font-family:ui-monospace,monospace;overflow-wrap:anywhere;flex:1;` }, [`${n.host}${n.path}`]),
          o("span", { style: `color:${c};font-size:11px;font-weight:700;` }, [
            n.status === "pending" ? "AGUARDANDO" : n.status === "failed" ? n.error ?? "FALHOU" : `HTTP ${n.responseCode ?? "?"}`
          ])
        ]),
        o("div", { style: `color:${e.faint};font-size:10.5px;margin-top:4px;` }, [
          `${new Date(n.at).toLocaleTimeString()} · ${n.sessionID} · ${n.checkID}` + (n.requestID ? ` · Caido #${n.requestID}` : "") + (n.status === "completed" ? ` · ${n.responseBytes ?? 0} bytes · ${n.durationMs ?? 0} ms` : n.durationMs !== void 0 ? ` · ${n.durationMs} ms` : "")
        ])
      ), w.append(f);
    }), m.append(w);
    if (h.length < result.total) {
      const more = o("button", { type: "button", style: `display:block;margin:14px auto;padding:8px 14px;border:1px solid ${e.border};border-radius:8px;background:${e.cardAlt};color:${e.text};cursor:pointer;` }, [`Mostrar mais (${h.length}/${result.total})`]);
      more.addEventListener("click", () => { visibleLogs += 200; O(); });
      m.append(more);
    }
  };
  (async () => {
    try {
      [j, g] = await Promise.all([s.backend.getChecks(), s.backend.getUserConfig()]), X(), V();
    } catch {
      z.Checks.append(N("Não foi possível carregar os checks."));
    }
  })();
  let K = 0;
  let visibleLogs = 200;
  let findingsSignature = "";
  const O = async (force = false) => {
    try {
      const [t, m, h, logs] = await Promise.all([
        s.backend.getScanSessions(),
        s.backend.getQueueTasks(),
        s.backend.getFindings(),
        L === "Logs" ? s.backend.getRequestLogs(visibleLogs) : Promise.resolve({ total: 0, entries: [] })
      ]);
      le(t, m), K = 0, L === "Dashboard" && ue(t, h);
      if (L === "Findings") {
        const signature = JSON.stringify(h);
        if ((force || signature !== findingsSignature) && (force || !document.activeElement?.closest?.("[data-offensia-confirm]"))) {
          findingsSignature = signature;
          se(h);
        }
      }
      L === "Logs" && ge(logs);
    } catch {
      K += 1, K >= 3 && (b.textContent = "Sem conexão com o backend do OffensIA", b.style.color = k.high, A.style.borderLeftColor = k.high, q.textContent = "Aguardando reconexão");
    }
  };
  return O(), setInterval(() => void O(), 1500), te("Dashboard"), p;
}
function renderOobSetup(s, container) {
  const fieldStyle = `box-sizing:border-box;width:100%;padding:10px 12px;border:1px solid ${e.border};border-radius:8px;background:${e.card};color:${e.text};font-size:12px;`;
  const section = o("section", { style: `max-width:690px;padding:18px;border:1px solid ${e.border};border-radius:12px;background:${e.cardAlt};` });
  section.append(o("h2", { style: "margin:0 0 8px;font-size:17px;" }, ["Setup · callbacks DNS"]));
  section.append(o("p", { style: `margin:0 0 17px;color:${e.muted};font-size:12px;line-height:1.5;` }, [
    "Configure o domínio que receberá as consultas DNS geradas pelos checks ativos. A URL da API serve para consultar os callbacks recebidos; ela não altera o resolvedor DNS do alvo. Nenhuma prova DNS é enviada sem selecionar o módulo ativo no scan."
  ]));
  const makeField = (label, placeholder, type = "text") => {
    const input = o("input", { type, placeholder, style: fieldStyle });
    const wrapper = o("label", { style: `display:block;margin-bottom:14px;color:${e.text};font-size:12px;font-weight:600;` }, [label, input]);
    input.style.marginTop = "6px";
    section.append(wrapper);
    return input;
  };
  const zone = makeField("Domínio DNS de callback", "exemplo: zona.seu-servico-oob.com");
  const apiURL = makeField("URL HTTPS da API de callbacks", "https://api.exemplo.com/events?zone={zone}", "url");
  const apiKey = makeField("Chave da API (opcional)", "Deixe em branco para manter a chave salva", "password");
  apiKey.autocomplete = "new-password";
  const keyState = o("p", { style: `margin:-7px 0 12px;color:${e.muted};font-size:11px;` }, [""]);
  const clearKey = o("input", { type: "checkbox" });
  const clearLabel = o("label", { style: `display:flex;gap:7px;align-items:center;color:${e.muted};font-size:11px;` }, [clearKey, "Remover chave salva"]);
  const save = o("button", { type: "button", style: `margin-top:16px;padding:9px 15px;border:0;border-radius:8px;background:${e.accent};color:#111721;font-weight:700;cursor:pointer;` }, ["Salvar configuração"]);
  const status = o("p", { role: "status", style: `min-height:16px;color:${e.muted};font-size:11px;` }, [""]);
  section.append(keyState, clearLabel, save, status);
  container.append(section);
  void s.backend.getOobSettings().then((settings) => {
    zone.value = settings.zone;
    apiURL.value = settings.apiURL;
    keyState.textContent = settings.hasApiKey ? "Há uma chave salva no armazenamento local do plugin." : "Nenhuma chave salva.";
  }).catch((error) => { status.textContent = `Não foi possível carregar a configuração: ${error instanceof Error ? error.message : String(error)}`; });
  save.addEventListener("click", async () => {
    save.disabled = true;
    status.textContent = "Salvando…";
    try {
      const settings = await s.backend.saveOobSettings({ zone: zone.value, apiURL: apiURL.value, apiKey: apiKey.value, clearApiKey: clearKey.checked });
      zone.value = settings.zone;
      apiURL.value = settings.apiURL;
      apiKey.value = "";
      clearKey.checked = false;
      keyState.textContent = settings.hasApiKey ? "Há uma chave salva no armazenamento local do plugin." : "Nenhuma chave salva.";
      status.textContent = "Configuração OOB salva.";
    } catch (error) { status.textContent = `Erro: ${error instanceof Error ? error.message : String(error)}`; }
    finally { save.disabled = false; }
  });
}
let activeScanDialog;
async function openFindingInvestigationDialog(s, findingID) {
  if (activeScanDialog) { activeScanDialog.focus(); return; }
  let plan, settings, config;
  try {
    [plan, settings, config] = await Promise.all([
      s.backend.getFindingInvestigation(findingID),
      s.backend.getOobSettings(),
      s.backend.getUserConfig()
    ]);
  } catch (cause) {
    s.window.showToast(`Investigação indisponível: ${cause instanceof Error ? cause.message : String(cause)}`, { variant: "error" });
    return;
  }
  if (!plan.occurrences.length) {
    s.window.showToast("Nenhuma request original em scope está disponível para este achado.", { variant: "error" });
    return;
  }
  const dialog = o("dialog", { className: "offensia-scan-dialog", style: "border:0;padding:0;background:transparent;color:#e6e9ef;width:min(660px,calc(100vw - 24px));max-width:none;max-height:calc(100dvh - 24px);overflow:visible;" });
  const backdropStyle = o("style", {}, [".offensia-scan-dialog::backdrop{background:rgba(5,9,16,.78)}"]);
  const panel = o("div", { style: `box-sizing:border-box;max-height:calc(100dvh - 24px);overflow-y:auto;padding:clamp(16px,3vw,24px);background:${e.bg};border:1px solid ${e.border};border-radius:15px;box-shadow:0 24px 80px rgba(0,0,0,.5);` });
  const title = o("h2", { style: "margin:0 0 7px;font-size:18px;line-height:1.3;overflow-wrap:anywhere;" }, [`Investigar: ${plan.name}`]);
  title.id = "offensia-investigation-title";
  dialog.setAttribute("aria-labelledby", title.id);
  const intro = o("p", { style: `margin:0 0 15px;color:${e.muted};font-size:12px;line-height:1.5;` }, [
    plan.kind === "jsf" ? "Escolha uma request original e avance por etapas. A prova DNS confirma processamento do objeto; a prova de comando exige DNS confirmado na mesma request e novo opt-in." : "Esta validação tenta a prova JSP de Spring4Shell somente na request escolhida. Ela pode alterar o log do Tomcat e deixar um arquivo temporário."
  ]);
  const targetLabel = o("label", { style: `display:grid;gap:6px;margin-bottom:14px;color:${e.text};font-size:12px;font-weight:700;` }, ["Request original"]);
  const target = o("select", { style: `box-sizing:border-box;min-width:0;width:100%;padding:9px 10px;background:${e.card};color:${e.text};border:1px solid ${e.border};border-radius:8px;font-size:12px;` });
  for (const item of plan.occurrences) target.append(o("option", { value: String(item.requestID) }, [`#${item.requestID} · ${item.method} ${item.path}${plan.kind === "jsf" && !item.proofEligible ? " · sem POST jsf_tree_64" : ""}`]));
  target.value = String(plan.occurrences.find((item) => item.proofEligible && item.dnsConfirmed)?.requestID ?? plan.occurrences.find((item) => item.proofEligible)?.requestID ?? plan.occurrences[0].requestID);
  targetLabel.append(target);
  const stageArea = o("fieldset", { style: "border:0;padding:0;margin:0;min-width:0;" });
  stageArea.append(o("legend", { style: `padding:0;margin-bottom:7px;font-size:12px;font-weight:700;color:${e.text};` }, ["Etapa de validação"]));
  const stageDefinitions = plan.kind === "jsf" ? [
    ["triage", "Triagem do formulário", "GET da página JSF; confirma somente que o campo continua exposto."],
    ["dns", "Prova de desserialização por DNS", "Uma POST com objeto URLDNS; exige callback único na zona configurada."],
    ["rce", "Prova de execução de comando", "CC6 com whoami fixo; só após DNS confirmado para a mesma request."]
  ] : [["jsp", "Prova JSP de Spring4Shell", "Tenta gravação de JSP de marcador e restauração do log; requer opt-in."]];
  const stageInputs = new Map();
  for (const [id, label, detail] of stageDefinitions) {
    const input = o("input", { type: "radio", name: `investigation-stage-${findingID}`, value: id, style: `margin:2px 0 0;accent-color:${e.accent};flex:none;` });
    const row = o("label", { style: `display:flex;gap:9px;align-items:flex-start;padding:10px;margin-bottom:7px;background:${e.card};border:1px solid ${e.border};border-radius:8px;cursor:pointer;` }, [input, o("span", { style: "min-width:0;" }, [o("strong", { style: "display:block;font-size:12px;" }, [label]), o("small", { style: `display:block;margin-top:3px;color:${e.muted};font-size:11px;line-height:1.4;` }, [detail])])]);
    stageInputs.set(id, { input, row });
    stageArea.append(row);
  }
  const consent = o("input", { type: "checkbox", style: `margin:2px 0 0;accent-color:${e.accent};flex:none;` });
  const consentText = o("span", { style: "font-size:11px;line-height:1.45;" });
  const consentRow = o("label", { style: `display:none;gap:9px;align-items:flex-start;margin:12px 0;padding:11px;border:1px solid ${e.accent};border-radius:8px;background:${e.accentSoft};color:${e.text};cursor:pointer;` }, [consent, consentText]);
  const note = o("p", { style: `margin:12px 0;color:${e.muted};font-size:11px;line-height:1.5;` });
  const error = o("p", { role: "status", style: `min-height:16px;margin:10px 0;color:${k.high};font-size:11px;` });
  const cancel = o("button", { type: "button", style: `padding:9px 13px;border:1px solid ${e.border};border-radius:8px;background:${e.cardAlt};color:${e.text};cursor:pointer;` }, ["Cancelar"]);
  const start = o("button", { type: "button", style: `padding:9px 13px;border:1px solid ${e.accent};border-radius:8px;background:${e.accent};color:#111721;font-weight:700;cursor:pointer;` }, ["Iniciar esta etapa"]);
  const footer = o("div", { style: "display:flex;justify-content:flex-end;gap:9px;flex-wrap:wrap;" }, [cancel, start]);
  panel.append(title, intro, targetLabel, stageArea, consentRow, note, error, footer);
  dialog.append(panel);
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let openingAnimation, busy = false, closed = false;
  const stopMotion = () => { if (reducedMotion.matches) { openingAnimation?.cancel(); panel.style.opacity = "1"; panel.style.transform = "none"; } };
  const close = () => {
    if (closed || busy) return;
    closed = true;
    activeScanDialog = void 0;
    openingAnimation?.cancel();
    reducedMotion.removeEventListener("change", stopMotion);
    dialog.close(); dialog.remove(); backdropStyle.remove();
  };
  const refresh = () => {
    const item = plan.occurrences.find((occurrence) => String(occurrence.requestID) === target.value);
    for (const [id, entry] of stageInputs) {
      entry.input.disabled = id === "triage" ? !item?.triageEligible : id === "dns" ? !item?.proofEligible : id === "rce" ? !item?.proofEligible || !item?.dnsConfirmed : false;
      entry.row.style.opacity = entry.input.disabled ? ".5" : "1";
      entry.row.style.cursor = entry.input.disabled ? "not-allowed" : "pointer";
      if (entry.input.disabled) entry.input.checked = false;
    }
    if (![...stageInputs.values()].some((entry) => entry.input.checked)) {
      const preferred = item?.dnsConfirmed ? "rce" : item?.proofEligible ? "dns" : item?.triageEligible ? "triage" : "jsp";
      if (stageInputs.get(preferred) && !stageInputs.get(preferred).input.disabled) stageInputs.get(preferred).input.checked = true;
    }
    const stage = [...stageInputs].find(([, entry]) => entry.input.checked)?.[0];
    const risky = stage === "rce" || stage === "jsp";
    consentRow.style.display = risky ? "flex" : "none";
    if (!risky) consent.checked = false;
    consentText.textContent = stage === "rce" ? "Autorizo esta prova CC6 com whoami fixo. O resultado pode ser enviado como label DNS à zona OOB configurada." : "Autorizo a gravação temporária do JSP de marcador e a alteração do log do Tomcat nesta request.";
    const needsOob = stage === "dns" || stage === "rce";
    note.textContent = !item?.proofEligible && plan.kind === "jsf" ? "Esta request não é uma POST com jsf_tree_64. Escolha uma chamada original apta para a prova DNS/RCE." : needsOob && !settings?.zone ? "Configure a zona e a API de callbacks na aba Setup antes desta prova." : stage === "rce" ? "A etapa RCE só confirma se o callback trouxer marcador e saída vinculados à tentativa. Ausência de callback não prova segurança." : "Apenas a etapa escolhida será executada nesta request; não há crawling nem wordlist.";
    start.disabled = busy || !stage || config.scanMode === "passive" || needsOob && !settings?.zone || risky && !consent.checked;
    start.style.opacity = start.disabled ? ".5" : "1";
    start.textContent = busy ? "Iniciando…" : "Iniciar esta etapa";
    return stage;
  };
  target.addEventListener("change", () => { consent.checked = false; refresh(); });
  for (const { input } of stageInputs.values()) input.addEventListener("change", () => { consent.checked = false; refresh(); });
  consent.addEventListener("change", refresh);
  cancel.addEventListener("click", close);
  dialog.addEventListener("cancel", (event) => { event.preventDefault(); close(); });
  dialog.addEventListener("click", (event) => { if (event.target === dialog) close(); });
  start.addEventListener("click", async () => {
    if (start.disabled || busy) return;
    const stage = refresh();
    busy = true; error.textContent = ""; refresh();
    try {
      await s.backend.startFindingInvestigation(findingID, Number(target.value), stage, consent.checked);
      busy = false; close();
      s.window.showToast("Etapa de investigação ativa iniciada para a request escolhida.", { variant: "success" });
    } catch (cause) { error.textContent = `Etapa não iniciada: ${cause instanceof Error ? cause.message : String(cause)}`; }
    finally { busy = false; if (!closed) refresh(); }
  });
  refresh();
  document.head.append(backdropStyle);
  document.body.append(dialog);
  activeScanDialog = dialog;
  dialog.showModal();
  reducedMotion.addEventListener("change", stopMotion);
  if (!reducedMotion.matches) openingAnimation = animate(panel, { opacity: [0, 1], y: [8, 0], duration: 180, ease: "out(3)" });
}
async function openActiveScanDialog(s, requestIDs, context = {}) {
  if (activeScanDialog) {
    activeScanDialog.focus();
    return;
  }
  let checks;
  let config;
  try {
    [checks, config] = await Promise.all([s.backend.getChecks(), s.backend.getUserConfig()]);
  } catch {
    s.window.showToast("Não foi possível carregar os checks para este scan.", { variant: "error" });
    return;
  }

  const dialog = o("dialog", {
    className: "offensia-scan-dialog",
    style: "border:0;padding:0;background:transparent;color:#e6e9ef;width:min(760px,calc(100vw - 24px));max-width:none;max-height:calc(100dvh - 24px);overflow:visible;"
  });
  dialog.setAttribute("aria-labelledby", "offensia-scan-title");
  const backdropStyle = o("style", {}, [".offensia-scan-dialog::backdrop{background:rgba(5,9,16,.78)}"]);
  const panel = o("div", {
    style: `background:${e.bg};border:1px solid ${e.border};border-radius:16px;padding:clamp(16px,3vw,25px);box-shadow:0 24px 80px rgba(0,0,0,.5);max-height:calc(100dvh - 24px);overflow-y:auto;box-sizing:border-box;`
  });
  const title = o("h2", { style: "margin:0 0 7px;font-size:19px;line-height:1.25;" }, ["Escolher ações do scan ativo"]);
  title.id = "offensia-scan-title";
  let scanRequestIDs = requestIDs;
  let scanMode = context.mode ?? "request";
  const introduction = o("p", { style: `margin:0 0 15px;color:${e.muted};font-size:12px;line-height:1.5;` }, [
    `${scanRequestIDs.length} ${scanRequestIDs.length === 1 ? "request selecionada" : "requests selecionadas"}. Escolha os módulos para esta execução; crawling e descoberta por wordlist continuam desligados.`
  ]);
  const modeBox = o("div", { style: `display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;` });
  if (context.mode !== "host" && context.mode !== "finding" && requestIDs.length === 1) {
    const hostMode = o("button", { type: "button", style: `padding:8px 11px;border:1px solid ${e.border};border-radius:7px;background:${e.cardAlt};color:${e.text};cursor:pointer;font-size:11px;` }, ["Usar todas as chamadas do host"]);
    hostMode.addEventListener("click", async () => {
      if (scanMode === "host") {
        scanRequestIDs = requestIDs;
        scanMode = "request";
        introduction.textContent = "Uma request selecionada. Escolha os módulos para esta execução.";
        hostMode.textContent = "Usar todas as chamadas do host";
        return;
      }
      hostMode.disabled = true;
      try {
        const host = await s.backend.getRequestHost(requestIDs[0]);
        scanRequestIDs = await s.backend.getHostRequests(host);
        if (!scanRequestIDs.length) throw new Error("Nenhuma request em scope");
        scanMode = "host";
        introduction.textContent = `Host ${host}: ${scanRequestIDs.length} request(s) do HTTP History. Escolha os módulos para esta execução.`;
        hostMode.textContent = "Voltar à chamada selecionada";
      } catch (error) { s.window.showToast(`Host indisponível: ${error instanceof Error ? error.message : String(error)}`, { variant: "error" }); }
      finally { hostMode.disabled = false; }
    });
    modeBox.append(hostMode);
  }
  if (context.mode === "finding") introduction.textContent = `Achado ${context.finding.name} em ${context.finding.host}. Escolha os módulos ativos para investigar esta chamada; nenhuma prova é executada sem iniciar o scan.`;
  if (context.mode === "host") introduction.textContent = `Host ${context.host}: ${scanRequestIDs.length} request(s) em scope. Escolha os módulos ativos para investigar o host.`;
  const search = o("input", {
    type: "search",
    placeholder: "Filtrar checks por nome, ID ou tag…",
    style: `box-sizing:border-box;width:100%;padding:10px 12px;margin-bottom:10px;background:${e.card};color:${e.text};border:1px solid ${e.border};border-radius:8px;font-size:12px;`
  });
  search.setAttribute("aria-label", "Filtrar checks do scan");
  const list = o("div", { style: `max-height:min(38dvh,360px);overflow-y:auto;border:1px solid ${e.border};border-radius:10px;background:${e.card};` });
  const entries = [];
  const suggestedFromFinding = context.finding?.checkID === "spring4shell-passive" ? ["spring4shell-jsp-proof"] : context.finding?.checkID === "java-deser-watch" ? ["jsf-deser-active-triage", "jsf-deser-dns-proof"] : context.finding?.checkID === "jsf-deser-dns-proof" ? ["jsf-deser-rce-proof"] : [];
  const isAvailable = (check) => {
    const overrides = check.type === "active" ? config.activeOverrides : config.passive?.overrides;
    return overrides?.[check.id]?.enabled !== false;
  };
  for (const check of checks.filter((item) => item.id !== "content-discovery").sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name))) {
    const input = o("input", { type: "checkbox", style: `flex:none;accent-color:${e.accent};margin-top:2px;` });
    input.disabled = !isAvailable(check);
    input.setAttribute("aria-label", `${check.name} (${check.type === "active" ? "ativo" : "passivo"})`);
    const row = o("label", {
      style: `display:flex;gap:10px;align-items:flex-start;padding:9px 12px;border-bottom:1px solid ${e.border};cursor:${input.disabled ? "not-allowed" : "pointer"};opacity:${input.disabled ? ".55" : "1"};`
    }, [input, o("span", { style: "min-width:0;" }, [
      o("strong", { style: `display:block;font-size:12px;color:${e.text};` }, [check.name]),
      o("span", { style: `display:block;margin-top:2px;font-size:10.5px;color:${e.muted};line-height:1.4;` }, [
        `${check.type === "active" ? "Ativo" : "Passivo"} · ${check.description}${input.disabled ? " · desativado na aba Checks" : ""}`
      ])
    ])]);
    entries.push({ check, input, row });
    list.append(row);
  }
  for (const { check, input } of entries) if (suggestedFromFinding.includes(check.id) && !input.disabled) input.checked = true;
  const findingNote = context.finding ? o("p", { style: `margin:0 0 12px;color:${e.muted};font-size:11px;line-height:1.5;` }, [
    context.finding.checkID === "java-deser-watch"
      ? "A triagem JSF usa uma GET informativa. A prova DNS envia um POST alterado e só confirma quando a zona OOB recebe o callback. Configure a zona na aba Setup."
      : "O módulo sugerido foi selecionado; confira o opt-in específico e os limites antes de iniciar."
  ]) : null;
  const makeOption = (label, detail, disabled) => {
    const input = o("input", { type: "checkbox", style: `flex:none;accent-color:${e.accent};margin-top:2px;` });
    input.disabled = disabled;
    input.setAttribute("aria-label", label);
    const row = o("label", { style: `display:flex;gap:10px;align-items:flex-start;margin:8px 0;color:${e.text};opacity:${disabled ? ".55" : "1"};font-size:12px;` }, [
      input,
      o("span", {}, [o("strong", { style: "display:block;" }, [label]), o("small", { style: `display:block;color:${e.muted};line-height:1.45;margin-top:3px;` }, [detail])])
    ]);
    return { input, row };
  };
  const discoveryDisabled = config.activeOverrides?.["content-discovery"]?.enabled === false;
  const spring4ShellProofID = "spring4shell-jsp-proof";
  const crawl = makeOption("Crawling", "Segue links, robots.txt e sitemap.xml dentro do scope e dos limites do perfil.", discoveryDisabled);
  const directory = makeOption("Descoberta por wordlist", "Testa caminhos de diretórios e arquivos; pode gerar dezenas ou centenas de requests.", discoveryDisabled);
  const login = makeOption("SQLi em login POST", "Até quatro tentativas por campo com credenciais sintéticas; pode acionar rate limit. Requer Form Link Attack.", false);
  const spring4ShellWrite = makeOption("Permitir prova Spring4Shell com gravação de JSP", "Requer selecionar o check Spring4Shell JSP Proof. Altera o log do Tomcat e pode deixar um arquivo JSP; a restauração usa valores comuns, não a configuração original customizada.", false);
  const jsfRce = makeOption("Permitir prova JSF de execução de comando", "Requer prova DNS confirmada nesta rota, check JSF RCE selecionado e zona OOB configurada. Envia um gadget CC6 com o comando fixo whoami.", false);
  const options = o("section", { style: `margin-top:14px;padding:10px 13px;border:1px solid ${e.border};border-radius:10px;background:${e.cardAlt};` }, [
    o("h3", { style: "font-size:12px;margin:0 0 8px;" }, ["Ações adicionais, sempre desligadas ao abrir"]),
    crawl.row, directory.row, login.row, spring4ShellWrite.row, jsfRce.row
  ]);
  const count = o("span", { style: `color:${e.muted};font-size:11.5px;` });
  const error = o("p", { style: `min-height:16px;margin:9px 0 0;color:${k.high};font-size:11.5px;` });
  const buttonStyle = `padding:9px 14px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;`;
  const selectVisible = o("button", { type: "button", style: `${buttonStyle}border:1px solid ${e.border};background:${e.cardAlt};color:${e.text};` }, ["Marcar visíveis"]);
  const clear = o("button", { type: "button", style: `${buttonStyle}border:1px solid ${e.border};background:${e.cardAlt};color:${e.text};` }, ["Limpar"]);
  const cancel = o("button", { type: "button", style: `${buttonStyle}border:1px solid ${e.border};background:${e.cardAlt};color:${e.text};` }, ["Cancelar"]);
  const start = o("button", { type: "button", style: `${buttonStyle}border:1px solid ${e.accent};background:${e.accent};color:#111721;` }, ["Iniciar scan"]);
  const toolbar = o("div", { style: "display:flex;gap:8px;flex-wrap:wrap;margin:9px 0 0;" }, [selectVisible, clear]);
  const footer = o("div", { style: "display:flex;gap:9px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-top:12px;" }, [
    count,
    o("div", { style: "display:flex;gap:8px;flex-wrap:wrap;" }, [cancel, start])
  ]);
  panel.append(title, introduction, modeBox, ...(findingNote ? [findingNote] : []), search, list, toolbar, options, error, footer);
  dialog.append(panel);

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let openingAnimation;
  let closed = false;
  let busy = false;
  const onMotionChange = () => {
    if (reducedMotion.matches) {
      openingAnimation?.cancel();
      panel.style.opacity = "1";
      panel.style.transform = "none";
    }
  };
  const close = () => {
    if (closed || busy) return;
    closed = true;
    activeScanDialog = void 0;
    openingAnimation?.cancel();
    reducedMotion.removeEventListener("change", onMotionChange);
    dialog.close();
    dialog.remove();
    backdropStyle.remove();
  };
  const refresh = () => {
    const selected = entries.filter(({ input }) => input.checked && !input.disabled).map(({ check }) => check.id);
    const formLinkSelected = selected.includes("form-link-attack");
    login.input.disabled = !formLinkSelected;
    if (!formLinkSelected) login.input.checked = false;
    const spring4ShellSelected = selected.includes(spring4ShellProofID);
    spring4ShellWrite.input.disabled = !spring4ShellSelected;
    if (!spring4ShellSelected) spring4ShellWrite.input.checked = false;
    const jsfRceSelected = selected.includes("jsf-deser-rce-proof");
    jsfRce.input.disabled = !jsfRceSelected;
    if (!jsfRceSelected) jsfRce.input.checked = false;
    const total = selected.length + Number(crawl.input.checked) + Number(directory.input.checked);
    count.textContent = `${total} ${total === 1 ? "ação escolhida" : "ações escolhidas"} · perfil ${config.scanMode}${spring4ShellSelected && !spring4ShellWrite.input.checked ? " · habilite a gravação de JSP" : ""}${jsfRceSelected && !jsfRce.input.checked ? " · habilite a prova RCE JSF" : ""}`;
    start.disabled = busy || total === 0 || config.scanMode === "passive" || spring4ShellSelected && !spring4ShellWrite.input.checked || jsfRceSelected && !jsfRce.input.checked;
    start.style.opacity = start.disabled ? ".5" : "1";
    start.textContent = busy ? "Iniciando…" : "Iniciar scan";
    cancel.disabled = busy;
    return selected;
  };
  for (const { input } of entries) input.addEventListener("change", refresh);
  for (const option of [crawl, directory, login, spring4ShellWrite, jsfRce]) option.input.addEventListener("change", refresh);
  search.addEventListener("input", () => {
    const query = search.value.trim().toLowerCase();
    for (const { check, row } of entries) row.style.display = !query || `${check.name} ${check.id} ${check.description} ${check.tags.join(" ")}`.toLowerCase().includes(query) ? "flex" : "none";
  });
  selectVisible.addEventListener("click", () => {
    for (const { check, input, row } of entries) if (![spring4ShellProofID, "jsf-deser-rce-proof"].includes(check.id) && !input.disabled && row.style.display !== "none") input.checked = true;
    refresh();
  });
  clear.addEventListener("click", () => {
    for (const { input } of entries) input.checked = false;
    crawl.input.checked = directory.input.checked = login.input.checked = spring4ShellWrite.input.checked = jsfRce.input.checked = false;
    refresh();
  });
  cancel.addEventListener("click", close);
  dialog.addEventListener("cancel", (event) => { event.preventDefault(); close(); });
  dialog.addEventListener("click", (event) => { if (event.target === dialog) close(); });
  start.addEventListener("click", async () => {
    if (busy || start.disabled) return;
    const checkIDs = refresh();
    busy = true;
    error.textContent = "";
    refresh();
    try {
      await s.backend.startActiveScan(scanRequestIDs, {
        checkIDs,
        crawl: crawl.input.checked,
        directoryBruteforce: directory.input.checked,
        loginSqlProbes: login.input.checked,
        spring4ShellWriteProbe: spring4ShellWrite.input.checked,
        jsfRceProof: jsfRce.input.checked
      });
      busy = false;
      close();
      s.window.showToast("Scan ativo iniciado com as ações escolhidas.", { variant: "success" });
    } catch (cause) {
      error.textContent = `Scan não iniciado: ${cause instanceof Error ? cause.message : String(cause)}`;
    } finally {
      busy = false;
      if (!closed) refresh();
    }
  });
  refresh();
  document.head.append(backdropStyle);
  document.body.append(dialog);
  dialog.showModal();
  activeScanDialog = dialog;
  search.focus();
  reducedMotion.addEventListener("change", onMotionChange);
  if (!reducedMotion.matches) openingAnimation = animate(panel, { opacity: [0, 1], y: [12, 0], duration: 200, ease: "out(3)" });
}

function $e(s) {
  const p = ke(s);
  s.navigation.addPage(de, { body: p }), s.sidebar.registerItem("OffensIA Scanner", de, { icon: "fas fa-radiation" }), s.commands.register(Z, {
    name: "Scan with OffensIA",
    group: "OffensIA Scanner",
    run: (u) => {
      const l = u.type === "RequestRowContext" ? u.requests.map((r) => r.id) : u.type === "RequestContext" && "id" in u.request ? [u.request.id] : [];
      if (l.length === 0) {
        s.window.showToast("Envie ou salve a request antes de iniciar o scan.", { variant: "error" });
        return;
      }
      void openActiveScanDialog(s, l);
    }
  }), s.menu.registerItem({
    type: "RequestRow",
    commandId: Z,
    leadingIcon: "fas fa-radiation"
  }), s.menu.registerItem({
    type: "Request",
    commandId: Z,
    leadingIcon: "fas fa-radiation"
  });
}
export {
  $e as init
};
