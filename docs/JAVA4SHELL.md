# Java4Shell (CVE-2026-114938) — avaliação segura

Guia operacional do suporte a Java4Shell no OffensIA Scanner 3.1.1: o que o
plugin observa passivamente, como confirmar a propriedade bounded localmente com
o lab offline, quais mitigações aplicar e quais limitações permanecem.

Java4Shell é um heap overflow (out-of-bounds write) no intrinsic de decode de
Base64 do OpenJDK para x86-64 com AVX-512 VBMI, introduzido pelo JDK-8268276 e
corrigido pelo JDK-8393212. Linhas afetadas: 17.0.6+ (antes de 17.0.21.1), 21
(antes de 21.0.13.1), 25 (antes de 25.0.5.1), 26 e 27 (antes de 27.0.1.1). As
linhas 8 e 11 não são afetadas.

## O que o plugin faz (e o que nunca faz)

O check `java4shell-exposure` é **passivo e de zero requests**
(`aggressivity: {minRequests: 0, maxRequests: 0}`). Ele analisa somente a
request/response já observada pelo proxy e nunca envia tráfego ao alvo:

- Mapeia superfícies de entrada Base64-like — header `Authorization: Basic`,
  cookies, parâmetros de query, campos de formulário, valores JSON e campos
  `SAMLRequest`/`SAMLResponse` — sempre **redigidas**: o finding carrega apenas
  o tipo da superfície e o nome do campo, nunca o valor.
- Correlaciona evidência Java: banners de servidor (Coyote/Tomcat, Jetty,
  WildFly/JBoss/Undertow, Java EE, Grizzly, Servlet/JSP), sinais de corpo
  (Servlet API, internals do Tomcat, `java.lang.*Exception`, stack frames) e,
  quando divulgado, o runtime exato (`java[.runtime].version`).
- Aplica caps defensivos: corpos truncados em 1 MiB e no máximo 100 parâmetros
  por localização.

O único trigger ativo documentado para este heap overflow é uma cauda Base64
malformed que corrompe memória da JVM ou derruba o processo — um DoS destrutivo.
O plugin **nunca** o envia.

### Estados passivos seguros

| Estado | Quando | Significado |
| --- | --- | --- |
| `not-applicable` | Sem evidência Java + sem superfície, runtime corrigido/linha não afetada, ou sem superfície Base64 | Nada a reportar |
| `inconclusive` | Evidência Java + superfície, sem runtime exato (ou runtime fora do mapa de builds rastreados) | Sinal plausível, sem dados para a escada de risco |
| `suspected` | Runtime exato afetado + pelo menos uma superfície Base64 | `Applicable, exploitation unconfirmed` — teto máximo do check |

O check **nunca** emite `validated` ou `exploitable`: as pré-condições
decisivas (build exato do JDK, CPU com AVX-512 VBMI, estado de
JIT/intrinsics, sink de decode alcançável) não são observáveis remotamente de
forma segura.

## Confirmação local bounded (lab offline)

O lab em `lab/java4shell/` valida localmente, com o JDK do próprio operador, uma
propriedade bounded: um decode de Base64 malformed sobrescreve exatamente os 62
bytes do oráculo além do output lógico esperado, dentro de um destination array
de 4096 bytes que o próprio probe aloca e controla. O run mitigado
(`-XX:-UseBASE64Intrinsics`) deve permanecer limpo.

```sh
JAVA_BIN=/usr/bin/java bash lab/java4shell/run.sh
```

- O runner não aceita argumentos, URL, host ou payload; não faz download de
  runtime; não toca a rede.
- Exit codes: `0` reproduzido + controle limpo; `2` inconclusive (CPU sem
  AVX-512 VBMI, runtime corrigido, warmup insuficiente ou timeout); `3` erro de
  ambiente/uso; `4` control failure (JSONL divergente, oráculo parcial,
  contaminação de prefixo, controle mitigado sujo ou invertido).
- Non-reproduction is not proof of safety: exit `2` é inconclusive, nunca
  "seguro".
- O lab não faz parte do pacote do plugin: nenhum `.java`, `.class` ou `.jar`
  entra no ZIP distribuído.

Detalhes do contrato do probe/runner, trigger shapes por major e janelas exatas
do oráculo estão em `lab/java4shell/README.md`.

## Detecção e mitigação

- **Patch:** atualizar para os builds corrigidos 17.0.21.1, 21.0.13.1, 25.0.5.1
  ou 27.0.1.1 (conforme a linha). As linhas 8 e 11 não são afetadas.
- **Mitigação sem patch:** iniciar a JVM com `-XX:-UseBASE64Intrinsics`
  (Red Hat RHSB-2026-018), que desabilita o intrinsic vulnerável e roteia o
  decode ao caminho escalar.
- **Confirmação de versão:** `java -version` no host, comparado aos builds
  corrigidos; banners de aplicação não provam a versão do JDK.
- **Redução de superfície:** revisar sinks que decodam Base64 de entrada
  controlada por atacante (Authorization, cookies, SAML, corpos JSON/form).

## Limitações explícitas

- O plugin não executa nem executa trigger: sem CPU/JIT/intrinsics observáveis
  remotamente, `suspected` é o teto e a confirmação final é sempre local.
- O lab prova apenas a propriedade bounded no processo do próprio probe; não
  demonstra nem implica RCE, shell, execução de comando, heap grooming, memory
  disclosure ou reachability em qualquer sistema real. Nem o plugin nem o
  runner produziram RCE em nenhum ambiente.
- Sem CPU x86-64 com AVX-512 VBMI o lab retorna `inconclusive`; a reprodução
  positiva exige hardware e runtime específicos.
- Um runtime fora do mapa de builds rastreados (linhas EOL/não-LTS) é tratado
  como `inconclusive`, não como afetado.
- O fingerprint de runtime depende de divulgação pelo próprio alvo
  (`java.runtime.version` no corpo); a maioria dos alvos não a divulga.

## Fontes primárias

- Calif.io — Quang Luong, "Java4Shell: Write once, RCE everywhere" / "The Tail
  of Base64" (writeup primário do descobridor) — https://calif.io/java4shell
- PoC de referência do mecanismo (trigger shapes por major e medição do oráculo
  de 62 bytes) — https://github.com/ikow/java4shell-poc
- JDK-8268276 — "Base64 Decoding optimization for x86 using AVX-512" (intrinsic
  introduzido no jdk21 e backported ao 17.0.6) —
  https://bugs.openjdk.org/browse/JDK-8268276
- JDK-8393212 — fix upstream ("Base64 optimization improvements", guard
  `length < 4` que roteia tails curtos ao decoder escalar).
- OpenJDK Vulnerability Advisory 2026-11-17 (`hotspot/compiler`) e Oracle
  Critical Patch Update de novembro de 2026 (builds corrigidos).
- Red Hat RHSB-2026-018 (mitigação `-XX:-UseBASE64Intrinsics`).
