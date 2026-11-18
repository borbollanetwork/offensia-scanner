# Revisão e integração seletiva do PR #3

O [PR #3](https://github.com/eep0x10/offensia-scanner/pull/3), enviado por Renato Borbolla, propôs um motor de RCE 3.1 e uma troca completa dos bundles compilados. A revisão foi feita contra o estado atual deste repositório. A contribuição original permanece no histórico Git; o merge de reconciliação preserva a árvore da versão 2.0.x e porta apenas os checks abaixo.

## Incorporado nesta versão

| Origem do PR | Adaptação | Resultado |
| :--- | :--- | :--- |
| `java4shell-detection` | Exige sinal de aplicação Java **e** entrada Base64 observada na request; não copia credenciais ou valores | Possibilidade informativa no painel; destaque cinza da request original; sem tráfego novo |
| `nginx2root-detection` | Usa banner upstream de `CVE-2026-123007`, exclui 1.30.7+ e 1.31.9+ | Possibilidade informativa no painel; destaque cinza; sem payload de corrupção de memória |

O [boletim da Red Hat para Java4Shell](https://access.redhat.com/security/vulnerabilities/RHSB-2026-018) descreve a combinação de build do OpenJDK, CPU AVX-512 VBMI e decodificação de entrada controlada. A presença de um servidor Java e de Base64 em HTTP **não** comprova esses requisitos. O [advisory upstream do nginx](https://nginx.org/en/security_advisories.html) lista a faixa de CVE-2026-123007 e os ramos corrigidos; banners podem continuar iguais após backport da distribuição.

## Mudanças não incorporadas

- O bundle 3.1 substituía `frontend/source.js` por um frontend compilado sem fonte editável neste repositório e apagava testes de seleção, isolamento e Findings. Seus dois testes locais só verificavam presença de IDs e versão; não exercitavam os checks novos nem as integrações do Caido.
- O scan ativo do PR passava a executar todos os checks habilitados, sem a seleção obrigatória por execução. O crawler e checks de RCE podiam entrar por configuração global. O comportamento vigente exige escolha explícita por scan e mantém crawling e wordlist separados.
- O PR publicava todo achado passivo/ativo nos Findings nativos, inclusive `suspected`, com reporter genérico. Isso contrariava o contrato vigente: suspeitas ficam como **Informativo** no painel; vulnerabilidades confirmadas, por prova automática reproduzida ou confirmação manual documentada, entram no Caido agrupadas por host.
- O PR removia o crédito de Eric Evideira Paulo do README e manifesto. Ambos os autores permanecem identificados nesta versão.
- `rce-recon` executava comandos no alvo e consultava um serviço externo para IP público. `log4shell`/`text4shell` dependiam do serviço OOB do monorepo não incluído aqui. Esses checks exigem revisão e testes próprios antes de qualquer portabilidade. O diferencial HTTP 400 de Spring4Shell reproduzia a request original três vezes e não provava execução; a PoC JSP opt-in desta versão é separada e exige marcador exclusivo.

## Verificação e limite

Os testes sintéticos exercitam os dois checks passivos, opt-in da PoC de Spring4Shell e regras de publicação de Findings. Na versão 2.0.8, uma prova adicional em laboratório local descartável confirmou o marcador JSP em Spring WebMVC 5.3.17/Tomcat 8.5.77/JDK 11. Ela não atesta taxa de falsos positivos ou compatibilidade com todos os servidores. O pacote continua em teste até validação numa instância Caido. As fontes TypeScript do monorepo referidas pelo PR não foram entregues neste repositório; o backend continua um bundle derivado.
