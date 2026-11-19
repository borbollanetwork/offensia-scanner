import type { Caido } from "@caido/sdk-frontend";
import { type CheckMetadata, type QueueTask, type ScanSession, type StoredFinding, type UserConfig } from "shared";
import { createDocsPanel } from "./docs";
import { backendFailureMessage, coverageSummary, findingPresentation, shouldStopPolling, VERSION } from "./motor-config";

type BackendEndpoints = {
  getChecks: () => CheckMetadata[];
  getUserConfig: () => UserConfig;
  updateUserConfig: (config: Partial<UserConfig>) => Promise<UserConfig>;
  startActiveScan: (requestIDs: string[]) => Promise<string>;
  getScanSessions: () => ScanSession[];
  getCoverage: () => import("shared").CoverageRecord[];
  pauseScanSession: (id: string) => void;
  resumeScanSession: (id: string) => void;
  cancelScanSession: (id: string) => Promise<void>;
  deleteScanSession: (id: string) => Promise<void>;
  getQueueTasks: () => QueueTask[];
  getFindings: () => StoredFinding[];
  clearFindings: () => void;
  getFindingInvestigation: (findingID: string) => Promise<FindingInvestigation>;
  startFindingInvestigation: (findingID: string, requestID: string, stage: string, consent: boolean) => Promise<string>;
  confirmFinding: (id: string, severity: string, evidence: string) => Promise<StoredFinding>;
  getHostRequests: (host: string) => Promise<string[]>;
};

type InvestigationOccurrence = { requestID: string; path: string; method: string; triageEligible: boolean; proofEligible: boolean; dnsConfirmed: boolean };
type FindingInvestigation = { findingID: string; kind: "jsf" | "spring4shell"; name: string; host: string; occurrences: InvestigationOccurrence[] };

type BackendEvents = {
  highlight: (payload: { requestID: string; checkID: string; title: string; validationStatus: string; color: string }) => void;
};

type FrontendSDK = Caido<BackendEndpoints, BackendEvents>;

const PAGE = "/offensia-scanner";
const SCAN_COMMAND = "offensia-scanner.scan-request";
const CAIDO_MARK = new URL("./assets/caido-mark.png", import.meta.url).href;

/* ---------------------------------------------------------------- palette */
const C = {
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
  blueText: "#60a5fa",
};

const SEV = {
  critical: "#f87171",
  high: "#fb923c",
  medium: "#fbbf24",
  low: "#60a5fa",
  info: "#94a3b8",
} as const;

const SEV_ORDER: Record<string, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
  info: 4,
};

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, unknown> = {},
  children: (Node | string)[] = [],
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "style") node.setAttribute("style", v as string);
    else if (k === "className") node.className = v as string;
    else (node as Record<string, unknown>)[k] = v;
  }
  for (const c of children)
    node.append(typeof c === "string" ? document.createTextNode(c) : c);
  return node;
}

function badge(severity: string): HTMLElement {
  const color = SEV[severity as keyof typeof SEV] ?? SEV.info;
  return el(
    "span",
    {
      style: `display:inline-block;padding:2px 9px;border-radius:999px;color:#0b0f17;font-size:10.5px;font-weight:700;letter-spacing:.03em;text-transform:uppercase;background:${color};`,
    },
    [severity],
  );
}

function sevCountChip(severity: string, n: number): HTMLElement {
  const color = SEV[severity as keyof typeof SEV] ?? SEV.info;
  return el(
    "span",
    {
      style: `display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:8px;background:${C.cardAlt};border:1px solid ${C.border};font-size:12px;color:${C.text};`,
    },
    [
      el("span", {
        style: `width:9px;height:9px;border-radius:50%;background:${color};display:inline-block;`,
      }),
      `${severity} `,
      el("strong", { style: `color:${color};` }, [String(n)]),
    ],
  );
}

function buildPage(sdk: FrontendSDK): HTMLElement {
  const root = el("div", {
    style: `height:100%;max-height:100%;min-height:0;box-sizing:border-box;overflow-y:auto;overscroll-behavior:contain;padding:24px clamp(16px,3vw,36px) 28px;font-family:system-ui,-apple-system,sans-serif;color:${C.text};width:100%;`,
  });

  // Brand banner. All text uses DOM text nodes; no remote assets or HTML injection.
  const hero = el("header", {
    style: `position:relative;overflow:hidden;border:1px solid #3b4c60;border-radius:18px;padding:clamp(22px,4vw,38px) clamp(22px,4vw,38px) 53px;margin-bottom:18px;background:radial-gradient(circle at 88% 38%,rgba(34,197,94,.13),transparent 29%),radial-gradient(circle at 0% 100%,rgba(249,115,22,.12),transparent 33%),linear-gradient(rgba(96,165,250,.045) 1px,transparent 1px),linear-gradient(90deg,rgba(96,165,250,.045) 1px,transparent 1px),linear-gradient(120deg,#192638 0%,#131e2b 58%,#111a24 100%);background-size:auto,auto,28px 28px,28px 28px,auto;box-shadow:0 18px 42px rgba(0,0,0,.22),inset 0 1px rgba(255,255,255,.04);`,
  });
  const heroGlow = el("div", {
    style: "position:absolute;right:-140px;top:-200px;width:480px;height:480px;border:1px solid rgba(34,197,94,.11);border-radius:50%;box-shadow:0 0 0 58px rgba(34,197,94,.025),0 0 0 118px rgba(96,165,250,.018);pointer-events:none;",
  });
  const heroRail = el("div", {
    style: "position:absolute;left:0;top:34px;bottom:34px;width:3px;background:linear-gradient(180deg,transparent,#fb923c 25%,#fb923c 55%,transparent);box-shadow:0 0 20px rgba(249,115,22,.5);pointer-events:none;",
  });
  const brandMark = el("span", {
    style: `display:inline-grid;place-items:center;width:42px;height:42px;border-radius:12px;background:linear-gradient(145deg,#fb923c,#ea580c);color:#111721;font-size:23px;font-weight:900;box-shadow:0 8px 22px rgba(249,115,22,.25);`,
  }, ["O"]);
  const eyebrow = el("div", {
    style: `display:flex;align-items:center;gap:12px;margin-bottom:17px;position:relative;`,
  }, [
    brandMark,
    el("span", { style: `font-size:11px;font-weight:800;letter-spacing:.16em;color:${C.accent};` }, ["OFFENSIA / SECURITY TOOLING"]),
    el("span", { style: `font-size:10px;color:${C.muted};border:1px solid #596273;border-radius:999px;padding:3px 9px;margin-left:auto;white-space:nowrap;` }, [`v${VERSION}`]),
  ]);
  const heroCopy = el("div", { style: "min-width:0;align-self:center;" }, [
    el("div", { style: `display:inline-flex;align-items:center;gap:7px;margin-bottom:13px;color:#93c5fd;font:700 10px ui-monospace,monospace;letter-spacing:.13em;` }, [
      el("span", { style: `width:6px;height:6px;border-radius:50%;background:${C.green};box-shadow:0 0 9px ${C.green};` }),
      "VISIBILIDADE DA SUPERFÍCIE WEB / API",
    ]),
    el("h1", { style: "position:relative;margin:0 0 8px;font-size:clamp(26px,3vw,38px);line-height:1.12;letter-spacing:-.04em;font-weight:800;color:#f4f6fa;" }, ["OffensIA Scanner"]),
    el("p", { style: `position:relative;max-width:570px;margin:0 0 18px;color:#b6c0ce;font-size:13px;line-height:1.6;` }, [
      "Descubra sinais. Valide vulnerabilidades. Acompanhe cada evidência no tráfego.",
    ]),
    el("div", { style: "position:relative;display:flex;flex-wrap:wrap;gap:8px;" }, [
      el("span", { style: `padding:6px 10px;border:1px solid rgba(96,165,250,.27);border-radius:7px;background:rgba(59,130,246,.10);color:#93c5fd;font-size:11px;font-weight:700;` }, ["PASSIVE MONITORING"]),
      el("span", { style: `padding:6px 10px;border:1px solid rgba(249,115,22,.28);border-radius:7px;background:rgba(249,115,22,.10);color:#fdba74;font-size:11px;font-weight:700;` }, ["ACTIVE VALIDATION"]),
    ]),
  ]);
  const ecosystemCard = el("div", {
    style: "position:relative;min-width:0;box-sizing:border-box;align-self:stretch;padding:20px 22px;border:1px solid rgba(96,165,250,.20);border-radius:13px;background:linear-gradient(145deg,rgba(15,29,43,.82),rgba(10,22,32,.45));box-shadow:inset 3px 0 rgba(96,165,250,.55),inset 0 1px rgba(255,255,255,.035);",
  }, [
    el("div", { style: "color:#60a5fa;font:700 10px ui-monospace,monospace;letter-spacing:.15em;margin-bottom:14px;" }, ["// OFFENSIA MCP · ECOSSISTEMA"]),
    el("h2", { style: "margin:0 0 10px;color:#f0f6fc;font-size:clamp(17px,1.6vw,22px);line-height:1.25;letter-spacing:-.025em;" }, ["Segurança ofensiva com contexto."]),
    el("p", { style: `margin:0 0 16px;max-width:470px;color:${C.muted};font-size:12.5px;line-height:1.6;` }, [
      "O OffensIA MCP orquestra pentests autorizados com controle de escopo, validação de hipóteses e evidências rastreáveis.",
    ]),
    el("div", { style: "display:flex;flex-wrap:wrap;gap:7px;margin-bottom:16px;" }, [
      ...["MCP NATIVE", "SCOPE CONTROL", "EVIDENCE FIRST"].map((label) => el("span", { style: "padding:5px 7px;border:1px solid rgba(96,165,250,.23);border-radius:5px;background:rgba(96,165,250,.06);color:#9dc8fa;font:700 9px ui-monospace,monospace;letter-spacing:.05em;" }, [label])),
    ]),
    el("a", {
      href: "https://github.com/borbollanetwork/OffensIA",
      target: "_blank",
      rel: "noopener noreferrer",
      style: "display:inline-flex;align-items:center;gap:8px;padding:8px 11px;border:1px solid rgba(249,115,22,.38);border-radius:7px;background:rgba(249,115,22,.10);color:#fdba74;text-decoration:none;font-size:11px;font-weight:700;",
    }, ["Conhecer o OffensIA MCP", "↗"]),
    el("div", { style: `margin-top:17px;padding-top:12px;border-top:1px solid rgba(96,165,250,.13);color:${C.faint};font:10px ui-monospace,monospace;letter-spacing:.08em;` }, ["DISCOVER  /  VALIDATE  /  DOCUMENT"]),
    el("div", { className: "offensia-hero-trace", style: "display:none;position:absolute;right:38px;top:42px;min-width:265px;padding:12px 16px;border:1px solid rgba(96,165,250,.17);border-radius:9px;background:rgba(5,17,26,.44);font:10px ui-monospace,monospace;line-height:2;color:#93c5fd;" }, [
      el("div", { style: "color:#6b7483;letter-spacing:.1em;" }, ["// FLUXO ILUSTRATIVO"]),
      el("div", {}, ["01  ├─  MAPEAR SUPERFÍCIE"]),
      el("div", { style: "color:#fdba74;" }, ["02  ├─  VALIDAR SINAIS"]),
      el("div", { style: "color:#86efac;" }, ["03  └─  REUNIR EVIDÊNCIAS"]),
    ]),
  ]);
  const radar = el("div", {
    style: "position:relative;flex:none;width:205px;height:205px;border:1px solid rgba(74,222,128,.28);border-radius:50%;overflow:hidden;background:radial-gradient(circle,rgba(34,197,94,.09) 0 2px,transparent 3px),repeating-radial-gradient(circle,transparent 0 37px,rgba(74,222,128,.16) 38px,transparent 39px),linear-gradient(transparent calc(50% - .5px),rgba(74,222,128,.16) 50%,transparent calc(50% + .5px)),linear-gradient(90deg,transparent calc(50% - .5px),rgba(74,222,128,.16) 50%,transparent calc(50% + .5px)),#0d1c22;box-shadow:inset 0 0 32px rgba(0,0,0,.48),0 0 28px rgba(34,197,94,.08);",
  }, [
    el("div", { className: "offensia-radar-sweep", style: "position:absolute;inset:0;border-radius:50%;background:conic-gradient(from 0deg,transparent 0deg 310deg,rgba(74,222,128,.02) 310deg,rgba(74,222,128,.30) 359deg,transparent 360deg);transform-origin:center;" }),
    el("span", { style: "position:absolute;left:62%;top:27%;width:7px;height:7px;border-radius:50%;background:#fb923c;box-shadow:0 0 0 5px rgba(249,115,22,.13),0 0 14px #fb923c;" }),
    el("span", { style: "position:absolute;left:29%;top:62%;width:6px;height:6px;border-radius:50%;background:#4ade80;box-shadow:0 0 0 4px rgba(74,222,128,.12),0 0 12px #4ade80;" }),
    el("span", { style: "position:absolute;left:75%;top:68%;width:5px;height:5px;border-radius:50%;background:#60a5fa;box-shadow:0 0 11px #60a5fa;" }),
    el("span", { style: "position:absolute;left:50%;top:50%;width:6px;height:6px;transform:translate(-50%,-50%);border:1px solid #86efac;border-radius:50%;background:#12342a;" }),
  ]);
  const radarPanel = el("div", {
    style: "position:relative;box-sizing:border-box;min-width:0;padding:14px 16px 15px;border:1px solid #3a5b55;border-radius:14px;background:linear-gradient(145deg,rgba(11,25,31,.94),rgba(11,18,28,.96));box-shadow:0 20px 38px rgba(0,0,0,.28),inset 0 1px rgba(255,255,255,.04);font-family:ui-monospace,SFMono-Regular,monospace;",
  }, [
    el("div", { style: "display:flex;align-items:center;gap:7px;margin-bottom:12px;color:#8ee5ad;font-size:10px;font-weight:700;letter-spacing:.14em;" }, [
      el("span", { style: "width:6px;height:6px;border-radius:50%;background:#4ade80;box-shadow:0 0 9px #4ade80;" }),
      "RADAR DE SUPERFÍCIE",
      el("span", { style: `margin-left:auto;color:${C.faint};font-size:9px;font-weight:500;letter-spacing:.08em;` }, ["VISUALIZAÇÃO"]),
    ]),
    el("div", { style: "display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:14px;" }, [
      radar,
      el("div", { style: "display:grid;gap:12px;min-width:116px;" }, [
        ...[["01", "DESCOBERTA", "#60a5fa"], ["02", "VALIDAÇÃO", "#fb923c"], ["03", "EVIDÊNCIA", "#4ade80"]].map(([number, label, color]) =>
          el("div", { style: `border-left:2px solid ${color};padding-left:9px;` }, [
            el("div", { style: `color:${color};font-size:9px;letter-spacing:.1em;` }, [number]),
            el("div", { style: `color:${C.text};font-size:10px;font-weight:700;letter-spacing:.07em;margin-top:3px;` }, [label]),
          ])),
      ]),
    ]),
  ]);
  radarPanel.setAttribute("aria-hidden", "true");
  ecosystemCard.querySelector(".offensia-hero-trace")?.setAttribute("aria-hidden", "true");
  hero.append(heroGlow, heroRail, eyebrow, el("div", {
    className: "offensia-hero-layout",
    style: "position:relative;display:grid;grid-template-columns:minmax(290px,1fr) minmax(280px,1.08fr) minmax(390px,420px);align-items:stretch;gap:clamp(16px,2.5vw,32px);",
  }, [heroCopy, ecosystemCard, radarPanel]), el("div", {
    style: "position:absolute;right:clamp(22px,4vw,38px);bottom:11px;display:flex;align-items:center;gap:7px;color:#9aa4b2;font:700 10px ui-monospace,monospace;letter-spacing:.08em;",
  }, [
    el("span", {}, ["PLUGIN COMUNITÁRIO PARA"]),
    el("img", { src: CAIDO_MARK, alt: "Logo Caido", style: "width:25px;height:25px;object-fit:contain;" }),
    el("span", { style: "color:#d99e4a;font-size:11px;letter-spacing:.12em;" }, ["Caido"]),
  ]));
  root.append(hero);
  root.append(el("p", { style: `margin:0 0 14px;color:${C.muted};font-size:12px;` }, [
    "Checks passivos analisam o tráfego em escopo. Para iniciar checks ativos, clique com o botão direito em uma request e escolha 'Scan with OffensIA'.",
  ]));

  // status banner
  const statusBar = el("div", {
    style: `display:flex;align-items:center;gap:10px;padding:11px 14px;border-radius:10px;margin-bottom:14px;background:${C.card};border:1px solid ${C.border};border-left:3px solid ${C.faint};`,
  });
  const statusDot = el("span", {
    style: `width:10px;height:10px;border-radius:50%;background:${C.faint};display:inline-block;flex:none;`,
  });
  const statusText = el("span", { style: `font-weight:700;font-size:13px;color:${C.muted};` }, ["Idle"]);
  const statusMeta = el("span", { style: `color:${C.faint};margin-left:auto;font-size:11.5px;` }, [""]);
  statusBar.append(statusDot, statusText, statusMeta);
  root.append(statusBar);

  // tabs
  const tabs = ["Dashboard", "Findings", "Checks", "Scan", "Cobertura", "Logs", "Sobre"] as const;
  type Tab = (typeof tabs)[number];
  let activeTab: Tab = "Dashboard";
  const panels: Record<Tab, HTMLElement> = {
    Dashboard: el("div"),
    Findings: el("div"),
    Checks: el("div"),
    Scan: el("div"),
    Cobertura: el("div"),
    Logs: el("div"),
    Sobre: createDocsPanel(),
  };
  panels.Checks.style.maxHeight = "min(62vh, 620px)";
  panels.Checks.style.overflowY = "auto";
  panels.Checks.style.paddingRight = "6px";
  const tabButtons: Record<string, HTMLButtonElement> = {};
  const tabStyle = (sel: boolean) =>
    `padding:7px 16px;border:none;cursor:pointer;font-size:12.5px;font-weight:600;border-radius:8px;background:${sel ? C.accent : "transparent"};color:${sel ? "#0b0f17" : C.muted};transition:all .15s;`;
  const tabBar = el("div", {
    style: `display:flex;gap:4px;margin-bottom:16px;background:${C.cardAlt};padding:4px;border-radius:10px;width:fit-content;border:1px solid ${C.border};`,
  });
  const selectTab = (t: Tab) => {
    activeTab = t;
    for (const name of tabs) {
      panels[name].style.display = name === t ? "block" : "none";
      tabButtons[name].style.cssText = tabStyle(name === t);
    }
    void poll();
    if (t === "Cobertura") void renderCoverage();
  };
  for (const t of tabs) {
    const b = el("button", { style: tabStyle(t === activeTab) }, [t]);
    b.addEventListener("click", () => selectTab(t));
    tabButtons[t] = b;
    tabBar.append(b);
  }
  root.append(tabBar);

  const content = el("div");
  for (const t of tabs) content.append(panels[t]);
  root.append(content);

  // pulse keyframes
  root.append(
    el("style", {}, ["@keyframes oai-pulse{0%{opacity:1;transform:scale(1)}50%{opacity:.4;transform:scale(.8)}100%{opacity:1;transform:scale(1)}}@keyframes oai-scan{0%{transform:translateX(-110%)}100%{transform:translateX(510%)}}@keyframes offensia-radar{to{transform:rotate(360deg)}}.offensia-radar-sweep{animation:offensia-radar 9s linear infinite}@media(max-width:1220px){.offensia-hero-layout{grid-template-columns:minmax(280px,1fr) minmax(390px,420px)!important}.offensia-hero-layout>div:nth-child(2){grid-column:1/-1;grid-row:2}.offensia-hero-layout>div:nth-child(3){grid-column:2;grid-row:1}}@media(max-width:760px){.offensia-hero-layout{grid-template-columns:minmax(0,1fr)!important}.offensia-hero-layout>div:nth-child(2),.offensia-hero-layout>div:nth-child(3){grid-column:1;grid-row:auto}}@media (prefers-reduced-motion:reduce){.offensia-radar-sweep{animation:none}}"]),
  );
  root.append(el("style", {}, ["@media (min-width:761px) and (max-width:1220px){.offensia-hero-trace{display:block!important}}"]));

  /* -------------------------------------------------------- status bar */
  const updateStatusBar = (sessions: ScanSession[], queue: QueueTask[]) => {
    const running = sessions.filter((s) => s.status === "running");
    const paused = sessions.filter((s) => s.status === "paused");
    const stopping = sessions.filter((s) => s.status === "stopping");
    const passiveRunning = queue.filter((t) => t.status === "running");
    const now = new Date().toLocaleTimeString();
    const setDot = (color: string, pulse: boolean) => {
      statusDot.style.cssText = `width:10px;height:10px;border-radius:50%;background:${color};display:inline-block;flex:none;${pulse ? "animation:oai-pulse 1s infinite;" : ""}`;
    };
    if (running.length > 0) {
      setDot(C.green, true);
      const total = running.reduce((a, s) => a + s.checksTotal, 0);
      const done = running.reduce((a, s) => a + s.checksCompleted, 0);
      statusText.textContent = passiveRunning.length > 0
        ? `ATIVO + PASSIVO — ${running.length} sessão(ões), ${passiveRunning.length} tarefa(s)`
        : `SCAN EXECUTANDO — ${running.length} sessão(ões) ativa(s)`;
      statusText.style.color = C.greenText;
      statusBar.style.borderLeftColor = C.green;
      statusBar.style.background = "rgba(34,197,94,0.10)";
      statusMeta.textContent = `${done}/${total} checks · ${now}`;
    } else if (stopping.length > 0) {
      setDot(C.accent, true);
      statusText.textContent = `PARANDO — ${stopping.length} sessão(ões); aguardando request em curso`;
      statusText.style.color = C.accent;
      statusBar.style.borderLeftColor = C.accent;
      statusBar.style.background = C.card;
      statusMeta.textContent = now;
    } else if (paused.length > 0) {
      setDot(C.accent, false);
      statusText.textContent = `SCAN PAUSADO — ${paused.length} sessão(ões)`;
      statusText.style.color = C.accent;
      statusBar.style.borderLeftColor = C.accent;
      statusBar.style.background = C.card;
      statusMeta.textContent = now;
    } else if (passiveRunning.length > 0) {
      setDot(C.blue, true);
      statusText.textContent = `PASSIVO EXECUTANDO — ${passiveRunning.length} tarefa(s)`;
      statusText.style.color = C.blueText;
      statusBar.style.borderLeftColor = C.blue;
      statusBar.style.background = "rgba(59,130,246,0.10)";
      statusMeta.textContent = now;
    } else {
      setDot(C.faint, false);
      const last = sessions.length > 0 ? sessions[sessions.length - 1] : undefined;
      statusText.textContent = last
        ? `SCAN PARADO — última sessão: ${last.status}`
        : "Idle — nenhum scan executado";
      statusText.style.color = C.muted;
      statusBar.style.borderLeftColor = C.faint;
      statusBar.style.background = C.card;
      statusMeta.textContent = now;
    }
  };

  const sectionTitle = (t: string) =>
    el("h2", { style: `font-size:13px;font-weight:700;margin:0 0 10px;color:${C.text};text-transform:uppercase;letter-spacing:.04em;` }, [t]);

  const emptyNote = (t: string) =>
    el("div", { style: `color:${C.faint};font-size:13px;padding:18px;text-align:center;border:1px dashed ${C.border};border-radius:10px;` }, [t]);

  /* --------------------------------------------------------- dashboard */
  const renderDashboard = (sessions: ScanSession[], queue: QueueTask[]) => {
    const p = panels.Dashboard;
    p.replaceChildren();
    p.append(sectionTitle("Sessões de Scan Ativo"));

    if (sessions.length === 0) p.append(emptyNote("Nenhuma sessão de scan ativo ainda."));

    for (const s of [...sessions].reverse()) {
      const pct = s.checksTotal > 0 ? Math.round((s.checksCompleted / s.checksTotal) * 100) : 0;
      const statusColor = s.status === "running" ? C.greenText : s.status === "paused" || s.status === "stopping" ? C.accent : s.status === "completed" ? C.green : s.status === "failed" ? SEV.high : C.muted;
      const card = el("div", {
        style: `background:${C.card};border:1px solid ${C.border};border-radius:12px;padding:14px 16px;margin-bottom:12px;`,
      });
      card.append(
        el("div", { style: "display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;" }, [
          el("strong", { style: `font-size:13px;color:${C.text};font-family:ui-monospace,monospace;` }, [s.id]),
          el("span", { style: `font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:${statusColor};` }, [s.status]),
        ]),
        el("div", { style: `font-size:12px;color:${C.muted};margin-bottom:9px;` }, [
          `${s.requestIDs.length + (s.discoveredTargets ?? 0)} alvo(s) · ${s.checksCompleted}/${s.checksTotal} checks · ${s.findings.length} achado(s) · perfil ${s.config.profile ?? "padrão"}`,
        ]),
        el("div", { style: `font-size:11.5px;color:${C.muted};margin-bottom:9px;` }, [
          `${s.requestsTotal} requests · ${s.progress.filter((entry) => entry.status === "running").length} / ${s.config.concurrentChecks} threads ativas`,
        ]),
        el("div", { style: `height:8px;background:${C.cardAlt};border-radius:999px;overflow:hidden;position:relative;` }, [
          el("div", { style: `height:100%;width:${pct}%;background:linear-gradient(90deg,${C.accent},#fb923c);transition:width .4s;border-radius:999px;` }),
          ...(s.status === "running" ? [el("div", { style: `position:absolute;top:0;left:0;width:18%;height:100%;background:linear-gradient(90deg,transparent,rgba(251,146,60,.75),transparent);animation:oai-scan 2.2s linear infinite;` })] : []),
        ]),
      );
      if (s.interruptReason === "RequestLimit") card.append(el("div", { style: `margin-top:10px;color:${C.accent};font-size:12px;` }, ["Scan encerrado no limite de requests configurado."]));
      if (s.error && s.interruptReason !== "RequestLimit") card.append(el("div", {
        style: `margin-top:10px;padding:10px 12px;border-radius:8px;background:rgba(248,113,113,.10);border:1px solid rgba(248,113,113,.35);color:${SEV.high};font-size:12px;overflow-wrap:anywhere;`,
      }, [`Falha do scan: ${s.error}`]));
      const failedChecks = s.progress.filter((entry) => entry.status === "failed" && entry.errorMessage);
      for (const entry of failedChecks.slice(-3)) card.append(el("div", {
        style: `margin-top:6px;color:${SEV.high};font-size:11px;overflow-wrap:anywhere;`,
      }, [`${entry.checkID}: ${entry.errorMessage}`]));
      const running = s.progress.filter((x) => x.status === "running");
      if (running.length > 0) {
        for (const r of running.slice(0, 3)) {
          const metadata = allChecks.find((check) => check.id === r.checkID);
          const detail = el("div", { style: `margin-top:11px;padding:10px 12px;border-radius:8px;background:${C.cardAlt};border:1px solid ${C.border};` });
          detail.append(
            el("div", { style: `color:${C.greenText};font-size:12px;font-weight:700;` }, [metadata?.name ?? r.checkID]),
            el("div", { style: `color:${C.muted};font-size:11.5px;line-height:1.5;margin-top:3px;` }, [metadata?.description ?? "Executando validação no alvo selecionado."]),
            el("div", { style: `color:${C.faint};font-size:10.5px;margin-top:5px;font-family:ui-monospace,monospace;` }, [
              `Etapa: ${r.stepName ?? "iniciando"} · requests enviadas: ${r.requestsSent ?? 0}`,
            ]),
          );
          card.append(detail);
        }
      }
      {
        const controls = el("div", { style: "display:flex;gap:8px;margin-top:12px;" });
        const control = (label: string, color: string, action: () => void) => {
          const button = el("button", { type: "button", style: `padding:6px 12px;border:1px solid ${color};border-radius:7px;background:transparent;color:${color};cursor:pointer;font-size:11px;font-weight:700;` }, [label]);
          button.addEventListener("click", action);
          return button;
        };
        if (s.status === "running") controls.append(control("Pause", C.accent, () => { void sdk.backend.pauseScanSession(s.id); void poll(); }));
        if (s.status === "paused") controls.append(control("Resume", C.greenText, () => { void sdk.backend.resumeScanSession(s.id); void poll(); }));
        if (s.status === "running" || s.status === "paused") controls.append(control("Stop", SEV.high, () => { void sdk.backend.cancelScanSession(s.id).then(() => poll()); }));
        controls.append(control("Apagar", C.muted, () => { void sdk.backend.deleteScanSession(s.id).then(() => poll()); }));
        card.append(controls);
      }
      p.append(card);
    }

    p.append(el("div", { style: "height:18px;" }), sectionTitle("Fila Passiva"));
    const recent = [...queue].reverse().slice(0, 15);
    if (recent.length === 0) {
      p.append(emptyNote("Nenhuma tarefa passiva ainda."));
    } else {
      const wrap = el("div", { style: `background:${C.card};border:1px solid ${C.border};border-radius:12px;overflow:hidden;` });
      recent.forEach((t, i) => {
        const dot = t.status === "running" ? C.blue : t.status === "completed" ? C.green : t.status === "failed" ? SEV.high : C.faint;
        wrap.append(el("div", {
          style: `display:flex;align-items:center;gap:10px;padding:9px 14px;${i > 0 ? `border-top:1px solid ${C.border};` : ""}font-size:12px;`,
        }, [
          el("span", { style: `width:8px;height:8px;border-radius:50%;background:${dot};flex:none;` }),
          el("span", { style: `color:${C.text};font-family:ui-monospace,monospace;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;` }, [`${t.request.method} ${t.request.host}${t.request.path}`]),
          el("span", { style: `color:${C.muted};` }, [`${t.executedChecks.length} checks`]),
          el("span", { style: `color:${dot};text-transform:uppercase;font-size:10px;font-weight:700;` }, [t.status]),
        ]));
      });
      p.append(wrap);
    }
  };

  /* ---------------------------------------------------------- findings */
  let selectedFindingID: string | undefined;
  const renderFindings = (findings: StoredFinding[]) => {
    const p = panels.Findings;
    p.replaceChildren();

    const counts: Record<string, number> = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
    for (const f of findings) counts[f.severity] = (counts[f.severity] ?? 0) + 1;

    const head = el("div", { style: "display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;gap:12px;flex-wrap:wrap;" });
    head.append(sectionTitle(`Achados do Scanner (${findings.length})`));
    const clearBtn = el("button", {
      style: `padding:5px 12px;font-size:11.5px;font-weight:600;border:1px solid ${C.border};border-radius:8px;cursor:pointer;background:${C.cardAlt};color:${C.muted};`,
    }, ["Limpar"]);
    clearBtn.addEventListener("click", () => void sdk.backend.clearFindings());
    head.append(clearBtn);
    p.append(head);

    if (findings.length === 0) {
      p.append(emptyNote("Nenhum achado registrado ainda."));
      return;
    }

    const chips = el("div", { style: "display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;" });
    for (const s of ["critical", "high", "medium", "low", "info"])
      if (counts[s] > 0) chips.append(sevCountChip(s, counts[s]));
    p.append(chips);

    const sorted = [...findings].sort(
      (a, b) => (SEV_ORDER[a.severity] ?? 9) - (SEV_ORDER[b.severity] ?? 9) || b.detectedAt - a.detectedAt,
    );
    const layout = el("div", {
      style: "display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px;align-items:start;",
    });
    const list = el("div");
    const detail = el("aside", {
      style: `background:${C.card};border:1px solid ${C.border};border-radius:12px;padding:16px;min-height:130px;white-space:pre-wrap;overflow-wrap:anywhere;`,
    });
    const selected = sorted.find((f) => f.id === selectedFindingID);
    if (selected) {
      detail.append(
        el("h3", { style: "margin:0 0 10px;font-size:15px;" }, [selected.name]),
        badge(selected.severity),
        el("span", { style: `display:inline-block;margin-left:8px;color:${C.muted};font-size:11px;` }, [`Validação: ${selected.validationStatus}`]),
        el("p", { style: `color:${C.muted};font-size:12px;` }, [
          `${selected.checkID} · ${selected.host ?? ""}${selected.path ?? ""}`,
        ]),
        el("div", { style: `font-size:12.5px;line-height:1.55;color:${C.text};` }, [
          selected.description || "Sem detalhes fornecidos pelo check.",
        ]),
      );
      const occurrenceCount = selected.occurrences?.length ?? 1;
      const metaBits: string[] = [];
      if (selected.suggestedSeverity && selected.suggestedSeverity !== selected.severity) metaBits.push(`Severidade sugerida: ${selected.suggestedSeverity}`);
      if (occurrenceCount > 1) metaBits.push(`${occurrenceCount} requests afetadas`);
      if (metaBits.length > 0) detail.append(el("p", { style: `color:${C.muted};font-size:11px;margin:6px 0 0;` }, [metaBits.join(" · ")]));

      const confirmed = selected.validationStatus === "validated" || selected.validationStatus === "exploitable";
      if (!confirmed) {
        const confirmStatus = el("div", { style: `font-size:11.5px;color:${C.muted};margin-top:8px;` });
        const target = selected;
        const confirmBtn = el("button", { type: "button", style: `margin-top:10px;padding:5px 12px;font-size:11px;font-weight:600;border:1px solid ${C.border};border-radius:8px;cursor:pointer;background:${C.cardAlt};color:${C.text};` }, ["Confirmar como vulnerabilidade"]);
        confirmBtn.addEventListener("click", () => {
          const severity = target.suggestedSeverity && target.suggestedSeverity !== "info" ? target.suggestedSeverity : "medium";
          const evidence = prompt(`Descreva a verificação manual (mín. 15 caracteres) para confirmar como ${severity}:`);
          if (evidence === null) return;
          confirmStatus.replaceChildren("Confirmando…");
          void sdk.backend
            .confirmFinding(target.id, severity, evidence)
            .then(() => { confirmStatus.replaceChildren("Confirmado e publicado nos Findings nativos do Caido."); void poll(); })
            .catch((error) => confirmStatus.replaceChildren(backendFailureMessage(error)));
        });
        detail.append(confirmBtn, confirmStatus);
      }
      const kind: "jsf" | "spring4shell" | undefined =
        selected.checkID === "spring4shell-passive"
          ? "spring4shell"
          : (selected.checkID === "java-deser-watch" && selected.name === "JSF serialized ViewState observed") ||
              selected.checkID === "jsf-deser-active-triage" ||
              selected.checkID === "jsf-deser-dns-proof"
            ? "jsf"
            : undefined;
      if (kind && selected.requestID) {
        const target = selected;
        const invBox = el("div", { style: `margin-top:14px;padding-top:12px;border-top:1px solid ${C.border};` });
        invBox.append(el("div", { style: `font-size:11px;font-weight:700;color:${C.muted};margin-bottom:8px;` }, ["Investigação profunda"]));
        const status = el("div", { style: `font-size:11.5px;color:${C.muted};margin-top:8px;` });
        const run = (stage: string, consent: boolean): void => {
          status.replaceChildren("Iniciando…");
          void sdk.backend
            .startFindingInvestigation(target.id, target.requestID, stage, consent)
            .then((id) => {
              status.replaceChildren(`Scan de investigação iniciado (${stage}): ${id}. Acompanhe no Dashboard.`);
              void poll();
            })
            .catch((error) => status.replaceChildren(backendFailureMessage(error)));
        };
        const stageBtn = (label: string, onClick: () => void): HTMLElement => {
          const b = el("button", { type: "button", style: `padding:5px 11px;font-size:11px;font-weight:600;border:1px solid ${C.border};border-radius:8px;cursor:pointer;background:${C.cardAlt};color:${C.text};margin-right:8px;margin-bottom:6px;` }, [label]);
          b.addEventListener("click", onClick);
          return b;
        };
        const row = el("div", { style: "display:flex;flex-wrap:wrap;" });
        if (kind === "jsf") {
          row.append(stageBtn("Prova DNS (benigna)", () => run("dns", false)));
          row.append(stageBtn("Prova RCE (opt-in · executa comando)", () => {
            if (confirm("A prova de RCE executa um comando no alvo (whoami via gadget CC6) e exige DNS já confirmado na mesma request. Continuar?")) run("rce", true);
          }));
        } else {
          row.append(stageBtn("Prova JSP (opt-in · grava arquivo no alvo)", () => {
            if (confirm("A prova JSP grava um arquivo .jsp marcador no alvo via AccessLogValve do Tomcat. Continuar?")) run("jsp", true);
          }));
        }
        invBox.append(row, status);
        detail.append(invBox);
      }
    } else {
      detail.append(emptyNote("Selecione um achado para ver o que foi detectado e por quê."));
    }
    for (const f of sorted) {
      const color = SEV[f.severity as keyof typeof SEV] ?? SEV.info;
      const item = el("button", {
        type: "button",
        style: `display:block;width:100%;text-align:left;cursor:pointer;background:${selectedFindingID === f.id ? C.cardAlt : C.card};border:1px solid ${selectedFindingID === f.id ? color : C.border};border-left:4px solid ${color};border-radius:10px;padding:11px 14px;margin-bottom:9px;`,
      });
      item.addEventListener("click", () => {
        selectedFindingID = f.id;
        renderFindings(findings);
      });
      item.append(
        el("div", { style: "display:flex;gap:9px;align-items:center;margin-bottom:5px;" }, [
          badge(f.severity),
          el("span", { style: `font-size:10px;color:${C.muted};` }, [f.validationStatus]),
          ...(findingPresentation(f).isHighlight ? [el("span", { style: `font-size:9px;font-weight:700;color:${C.accent};` }, ["HIGHLIGHT"])] : []),
          el("strong", { style: `font-size:13px;color:${C.text};` }, [f.name]),
        ]),
        el("div", { style: `font-size:11.5px;color:${C.muted};font-family:ui-monospace,monospace;` }, [
          `${f.checkID} · ${f.host ?? ""}${f.path ?? ""}`,
        ]),
      );
      list.append(item);
    }
    layout.append(list, detail);
    p.append(layout);
  };

  const renderCoverage = async () => {
    const panel = panels.Cobertura;
    panel.replaceChildren();
    panel.append(sectionTitle("Cobertura por superfície"));
    const records = await sdk.backend.getCoverage();
    const summary = coverageSummary(records);
    for (const [status, count] of Object.entries(summary)) {
      panel.append(el("div", { style: `padding:8px 10px;border-bottom:1px solid ${C.border};font-size:12px;color:${C.muted};` }, [`${status}: ${count}`]));
    }
    const table = el("div", { style: `display:grid;gap:6px;margin-top:12px;` });
    for (const record of records) {
      table.append(el("div", { style: `display:flex;justify-content:space-between;gap:12px;padding:8px 10px;border:1px solid ${C.border};border-radius:7px;font-size:11.5px;color:${C.muted};` }, [
        el("span", {}, [record.surface]),
        el("strong", {}, [record.status]),
      ]));
    }
    panel.append(table);
  };

  /* ------------------------------------------------------------ checks */
  let allChecks: CheckMetadata[] = [];
  let userConfig: UserConfig | undefined;
  const profiles: { id: UserConfig["scanMode"]; label: string; detail: string }[] = [
    { id: "passive", label: "Passivo", detail: "Analisa somente o tráfego capturado. O menu não inicia requests ativos." },
    { id: "light", label: "Leve", detail: "Poucos payloads, crawl de um nível e baixo volume de requests." },
    { id: "medium", label: "Médio", detail: "Cobertura equilibrada; crawl de dois níveis e wordlist limitada." },
    { id: "aggressive", label: "Agressivo", detail: "Corpus completo atual; crawl de três níveis com limites definidos." },
    { id: "try-harder", label: "Try Harder", detail: "Amplia o crawl para quatro níveis, 80 links e 120 pontos de teste." },
    { id: "bug-bounty", label: "Bug Bounty", detail: "Amplia o crawl para cinco níveis, 120 links e 200 pontos de teste." },
  ];
  const renderScanProfiles = () => {
    const p = panels.Scan;
    p.replaceChildren();
    p.append(sectionTitle("Perfil de scan"), el("p", { style: `color:${C.muted};font-size:12px;margin:0 0 14px;` }, [
      "Escolha o volume antes de iniciar o scan pelo menu da request. Os limites valem para novos scans.",
    ]));
    const limits = el("div", { style: `display:flex;gap:14px;flex-wrap:wrap;margin:0 0 18px;` });
    const addLimit = (label: string, key: "concurrentChecks", min: number, max: number, value: number) => {
      const wrap = el("label", { style: `display:grid;gap:6px;min-width:170px;color:${C.muted};font-size:12px;` }, [label]);
      const input = el("input", {
        type: "number", min: String(min), max: String(max), step: "1", value: String(value),
        style: `background:${C.card};color:${C.text};border:1px solid ${C.border};border-radius:8px;padding:9px 11px;`,
      });
      input.addEventListener("change", () => {
        const parsed = Number(input.value);
        if (!Number.isInteger(parsed) || parsed < min || parsed > max || !userConfig) {
          input.value = String(value);
          return;
        }
        void sdk.backend.updateUserConfig({ defaults: { ...userConfig.defaults, [key]: parsed } }).then((updated) => {
          userConfig = updated;
          renderScanProfiles();
        }).catch(() => { input.value = String(value); });
      });
      wrap.append(input);
      limits.append(wrap);
    };
    addLimit("Threads (checks simultâneos)", "concurrentChecks", 1, 4, userConfig?.defaults.concurrentChecks ?? 1);
    p.append(limits);
    p.append(el("p", { style: `color:${C.muted};font-size:11.5px;margin:0 0 14px;` }, ["O perfil escolhido define o volume e a profundidade; Threads controla apenas checks simultâneos."]));
    const loginOption = el("label", { style: `display:flex;align-items:flex-start;gap:9px;margin:0 0 18px;color:${C.text};font-size:12px;` });
    const loginCheckbox = el("input", { type: "checkbox" });
    loginCheckbox.checked = userConfig?.defaults.allowLoginSqlProbes ?? false;
    loginCheckbox.addEventListener("change", () => {
      if (!userConfig) return;
      void sdk.backend.updateUserConfig({ defaults: { ...userConfig.defaults, allowLoginSqlProbes: loginCheckbox.checked } }).then((updated) => {
        userConfig = updated;
        renderScanProfiles();
      }).catch(() => { loginCheckbox.checked = userConfig?.defaults.allowLoginSqlProbes ?? false; });
    });
    loginOption.append(loginCheckbox, el("span", {}, ["Testar SQLi em formulários de login POST (até 4 tentativas por campo; usa credenciais sintéticas). Pode acionar bloqueio por rate limit."]));
    p.append(loginOption);
    for (const profile of profiles) {
      const selected = userConfig?.scanMode === profile.id;
      const button = el("button", {
        type: "button",
        style: `display:block;width:100%;text-align:left;padding:13px 15px;margin-bottom:8px;border-radius:10px;cursor:pointer;background:${selected ? C.accentSoft : C.card};border:1px solid ${selected ? C.accent : C.border};color:${C.text};`,
      });
      button.append(
        el("strong", { style: `display:block;font-size:13px;color:${selected ? C.accent : C.text};` }, [profile.label, selected ? " · selecionado" : ""]),
        el("span", { style: `display:block;margin-top:4px;font-size:11.5px;color:${C.muted};` }, [profile.detail]),
      );
      button.addEventListener("click", () => {
        void sdk.backend.updateUserConfig({ scanMode: profile.id }).then((updated) => {
          userConfig = updated;
          renderScanProfiles();
        });
      });
      p.append(button);
    }
  };
  let checkFilter = "";
  const renderChecks = () => {
    const p = panels.Checks;
    p.replaceChildren();

    const active = allChecks.filter((c) => c.type === "active");
    const passive = allChecks.filter((c) => c.type === "passive");

    const head = el("div", { style: "display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px;flex-wrap:wrap;" });
    head.append(sectionTitle(`Checks Registrados (${allChecks.length})`));
    const search = el("input", {
      value: checkFilter,
      placeholder: "Filtrar checks…",
      style: `padding:6px 11px;font-size:12.5px;border:1px solid ${C.border};border-radius:8px;background:${C.bg};color:${C.text};min-width:200px;outline:none;`,
    }) as HTMLInputElement;
    search.addEventListener("input", () => {
      checkFilter = search.value.toLowerCase();
      renderChecks();
      search.focus();
    });
    head.append(search);
    p.append(head);

    const summary = el("div", { style: "display:flex;gap:8px;margin-bottom:14px;" }, [
      el("span", { style: `font-size:11.5px;color:${SEV.high};background:rgba(251,146,60,.12);border:1px solid rgba(251,146,60,.3);border-radius:7px;padding:3px 10px;` }, [`${active.length} ativos`]),
      el("span", { style: `font-size:11.5px;color:${C.blueText};background:rgba(59,130,246,.12);border:1px solid rgba(59,130,246,.3);border-radius:7px;padding:3px 10px;` }, [`${passive.length} passivos`]),
    ]);
    p.append(summary);
    p.append(el("p", { style: `color:${C.muted};font-size:11.5px;margin:0 0 13px;` }, [
      "Use a caixa à direita para habilitar cada check. Alterações valem para novos scans.",
    ]));

    const group = (title: string, list: CheckMetadata[], accent: string) => {
      const filtered = list
        .filter((c) => !checkFilter || c.name.toLowerCase().includes(checkFilter) || c.id.toLowerCase().includes(checkFilter) || c.tags.some((t) => t.includes(checkFilter)))
        .sort((a, b) => a.name.localeCompare(b.name));
      if (filtered.length === 0) return;
      p.append(el("div", { style: `font-size:11px;font-weight:700;color:${accent};text-transform:uppercase;letter-spacing:.05em;margin:4px 0 8px;` }, [`${title} (${filtered.length})`]));
      const wrap = el("div", { style: `background:${C.card};border:1px solid ${C.border};border-radius:12px;overflow:hidden;margin-bottom:16px;` });
      filtered.forEach((c, i) => {
        const row = el("div", {
          style: `display:flex;align-items:center;gap:11px;padding:9px 14px;${i > 0 ? `border-top:1px solid ${C.border};` : ""}`,
        });
        row.append(
          el("span", { style: `width:7px;height:7px;border-radius:50%;background:${accent};flex:none;` }),
          el("span", { style: `font-size:12.5px;color:${C.text};flex:1;` }, [c.name]),
          ...[...c.severities]
            .sort((a, b) => (SEV_ORDER[a] ?? 9) - (SEV_ORDER[b] ?? 9))
            .map((s) => el("span", {
              style: `width:9px;height:9px;border-radius:50%;background:${SEV[s as keyof typeof SEV] ?? SEV.info};flex:none;`,
              title: s,
            })),
        );
        const overrides = c.type === "active" ? userConfig?.activeOverrides : userConfig?.passive.overrides;
        const enabled = overrides?.[c.id]?.enabled !== false;
        const toggle = el("input", {
          type: "checkbox",
          checked: enabled,
          title: `${enabled ? "Desativar" : "Ativar"} ${c.name}`,
          style: `margin-left:12px;accent-color:${C.accent};cursor:pointer;`,
        }) as HTMLInputElement;
        toggle.addEventListener("change", () => {
          if (!userConfig) return;
          const changed = { ...overrides, [c.id]: { enabled: toggle.checked } };
          const update: Partial<UserConfig> = c.type === "active"
            ? { activeOverrides: changed }
            : { passive: { ...userConfig.passive, overrides: changed } };
          void sdk.backend.updateUserConfig(update).then((saved) => {
            userConfig = saved;
            renderChecks();
          });
        });
        row.append(toggle);
        wrap.append(row);
      });
      p.append(wrap);
    };

    group("Ativos", active, SEV.high);
    group("Passivos", passive, C.blueText);
  };

  const renderLogs = (sessions: ScanSession[]) => {
    const panel = panels.Logs;
    panel.replaceChildren();
    panel.append(sectionTitle("Tráfego do scan"), el("p", {
      style: `color:${C.muted};font-size:12px;margin:0 0 14px;`,
    }, ["Últimas 200 requests por sessão. A lista mostra método, host, path, status, tamanho e duração; não armazena corpos nem query strings."]));
    const entries = sessions.flatMap((session) => (session.requestLogs ?? []).map((log) => ({ session, log })))
      .sort((a, b) => b.log.at - a.log.at || b.log.id - a.log.id)
      .slice(0, 200);
    if (entries.length === 0) {
      panel.append(emptyNote("Nenhuma request ativa registrada. Inicie um scan e acompanhe os probes aqui."));
      return;
    }
    const wrap = el("div", { style: `background:${C.card};border:1px solid ${C.border};border-radius:12px;overflow:hidden;` });
    entries.forEach(({ session, log }, index) => {
      const color = log.status === "completed" ? C.greenText : log.status === "failed" ? SEV.high : C.accent;
      const row = el("div", { style: `padding:10px 14px;${index ? `border-top:1px solid ${C.border};` : ""}` });
      row.append(
        el("div", { style: "display:flex;align-items:center;gap:9px;flex-wrap:wrap;" }, [
          el("strong", { style: `font-size:11px;color:${color};font-family:ui-monospace,monospace;` }, [log.method]),
          el("span", { style: `color:${C.text};font-size:12px;font-family:ui-monospace,monospace;overflow-wrap:anywhere;flex:1;` }, [`${log.host}${log.path}`]),
          el("span", { style: `color:${color};font-size:11px;font-weight:700;` }, [
            log.status === "pending" ? "AGUARDANDO" : log.status === "failed" ? log.error ?? "FALHOU" : `HTTP ${log.responseCode ?? "?"}`,
          ]),
        ]),
        el("div", { style: `color:${C.faint};font-size:10.5px;margin-top:4px;` }, [
          `${new Date(log.at).toLocaleTimeString()} · ${session.id} · ${log.checkID}` +
          (log.status === "completed" ? ` · ${log.responseBytes ?? 0} bytes · ${log.durationMs ?? 0} ms` :
            log.durationMs !== undefined ? ` · ${log.durationMs} ms` : ""),
        ]),
      );
      wrap.append(row);
    });
    panel.append(wrap);
  };

  void (async () => {
    try {
      [allChecks, userConfig] = await Promise.all([sdk.backend.getChecks(), sdk.backend.getUserConfig()]);
      renderChecks();
      renderScanProfiles();
    } catch (error) {
      panels.Checks.append(emptyNote(`Falha ao carregar checks pelo backend: ${backendFailureMessage(error)}`));
    }
  })();

  /* ------------------------------------------------------------- poll */
  let pollFailures = 0;
  let backendStopped = false;
  let pollTimer: ReturnType<typeof setInterval> | undefined;
  const poll = async () => {
    if (backendStopped) return;
    try {
      const [sessions, queue, findings] = await Promise.all([
        sdk.backend.getScanSessions(),
        sdk.backend.getQueueTasks(),
        sdk.backend.getFindings(),
      ]);
      updateStatusBar(sessions, queue);
      pollFailures = 0;
      if (activeTab === "Dashboard") renderDashboard(sessions, queue);
      if (activeTab === "Findings") renderFindings(findings);
      if (activeTab === "Logs") renderLogs(sessions);
    } catch (error) {
      pollFailures += 1;
      if (shouldStopPolling(pollFailures)) {
        backendStopped = true;
        if (pollTimer !== undefined) clearInterval(pollTimer);
        statusText.textContent = `Backend indisponível: ${backendFailureMessage(error)}`;
        statusText.style.color = SEV.high;
        statusBar.style.borderLeftColor = SEV.high;
        statusMeta.textContent = "Polling interrompido. Revise os logs do Caido e reinstale o plugin.";
      }
    }
  };
  void poll();
  pollTimer = setInterval(() => void poll(), 1500);

  selectTab("Dashboard");
  return root;
}

export function init(sdk: FrontendSDK): void {
  sdk.backend.onEvent("highlight", (payload) => {
    void sdk.graphql.updateRequestMetadata({
      id: payload.requestID,
      input: { color: payload.color },
    }).catch(() => undefined);
  });

  const page = buildPage(sdk);
  sdk.navigation.addPage(PAGE, { body: page });
  sdk.sidebar.registerItem("OffensIA Scanner", PAGE, { icon: "fas fa-radiation" });

  sdk.commands.register(SCAN_COMMAND, {
    name: "Scan with OffensIA",
    group: "OffensIA Scanner",
    run: (context) => {
      const ids = context.type === "RequestRowContext"
        ? context.requests.map((r) => r.id)
        : context.type === "RequestContext" && "id" in context.request
          ? [context.request.id]
          : [];
      if (ids.length === 0) {
        sdk.window.showToast("Envie ou salve a request antes de iniciar o scan.", { variant: "error" });
        return;
      }
      void sdk.backend.startActiveScan(ids).then(
        () => sdk.window.showToast("OffensIA active scan started", { variant: "success" }),
        (error: unknown) => sdk.window.showToast(
          `OffensIA scan blocked: ${error instanceof Error ? error.message : String(error)}`,
          { variant: "error" },
        ),
      );
    },
  });

  sdk.menu.registerItem({
    type: "RequestRow",
    commandId: SCAN_COMMAND,
    leadingIcon: "fas fa-radiation",
  });
  sdk.menu.registerItem({
    type: "Request",
    commandId: SCAN_COMMAND,
    leadingIcon: "fas fa-radiation",
  });
}
