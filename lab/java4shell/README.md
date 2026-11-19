# Java4Shell — runner A/B local bounded

Lane local e offline de validação do Java4Shell (CVE-2026-114938): out-of-bounds
write no intrinsic de decode de Base64 do OpenJDK para x86-64 com AVX-512 VBMI,
corrigido nos builds 17.0.21.1, 21.0.13.1, 25.0.5.1 e 27.0.1.1 (as linhas 8 e 11
não são afetadas). Este lab prova, no máximo, uma propriedade bounded: **um
decode de Base64 malformed sobrescreve bytes além do output lógico esperado —
o oráculo exato de 62 bytes — dentro de um destination array de 4096 bytes que
o próprio probe aloca e controla**.

Nada aqui demonstra ou tenta RCE, execução de comando, shell, heap grooming,
memory disclosure ou qualquer interação com um alvo. O probe não tem
comportamento de rede, processo, escrita em arquivo, reflection ou carregamento
dinâmico, e não aceita payload nem alvo — apenas o label fixo de modo
(`normal` ou `mitigated`) escolhido pelo runner.

## Arquivos

- `Base64BoundedProbe.java` — probe single-file. Preenche um destination
  `new byte[4096]` com sentinel, faz warmup exclusivamente com Base64 válido
  (200.000 iterações, até o C2 selecionar o intrinsic), executa exatamente um
  decode malformed no shape documentado por major (`'A' * 64 + '='`; `'A' *
  128 + '='` no OpenJDK 17) e mede quais bytes do oráculo de 62 bytes mudaram.
  Emite uma linha JSONL com `schema`, `mode`, `runtime`, `arch`, `status`,
  `changed`, `first`, `last`, `limitations` e sai com `0` (reproduced),
  `2` (not reproduced) ou `3` (error).
- `run.sh` — runner A/B. Usa somente o `JAVA_BIN` fornecido pelo operador,
  compila num diretório privado de `mktemp -d` quando `javac` existe (caso
  contrário usa single-file source launch, JEP 330), executa o probe uma vez
  por modo em dois processos JVM separados sob `timeout`, valida o contrato
  JSONL/exit-code e sempre remove o próprio diretório temporário (cleanup via
  `trap`).
- `runner-contract.test.ts` — contrato estático de segurança (Vitest) sobre os
  fontes.

## Pré-requisitos

- JDK local já instalado (linhas afetadas: 17.0.6+, 21, 25, 26, 27 antes dos
  builds corrigidos). O runner **nunca faz download** de runtime.
- CPU x86-64 com AVX-512 VBMI para reprodução. Checagem local:

  ```sh
  grep -m1 '^flags' /proc/cpuinfo | tr ' ' '\n' | grep -E '^(avx512f|avx512bw|avx512vbmi|bmi2)$'
  ```

  A saída precisa incluir as quatro flags. Sem AVX-512 VBMI o resultado
  esperado é `inconclusive`.

## Uso

```sh
JAVA_BIN=/usr/bin/java bash lab/java4shell/run.sh
```

O runner não aceita argumentos: não existe parâmetro de URL, host ou payload.
Saída: as duas linhas JSONL do probe (normal e mitigated) seguidas de uma linha
JSONL de sumário do runner (`schema: java4shell-runner/1`).

## Exit codes do runner

- `0` — **reproduzido e controlado** (`vulnerable_behavior_reproduced` +
  `mitigation_control_passed`): o run normal observou exatamente o oráculo de
  62 bytes alterado E o controle mitigado (`-XX:-UseBASE64Intrinsics`)
  permaneceu limpo (`changed: 0`).
- `2` — **inconclusive**: o run normal não reproduziu (CPU sem AVX-512 VBMI,
  runtime corrigido, warmup insuficiente), ou um run sofreu timeout / saída
  inesperada. Não reproduzir **não prova que o runtime está seguro** —
  non-reproduction is not proof of safety. Reporte como inconclusive com as
  `limitations` do JSONL, nunca como "not vulnerable".
- `3` — **environment/usage error**: `JAVA_BIN` ausente ou não executável,
  argumentos inesperados, fonte do probe ausente, falha de compilação, ou erro
  reportado pelo próprio probe (exit 3).
- `4` — **control_failed**: a saída do probe divergiu do contrato
  JSONL/exit-code, o probe observou um write shape inesperado (overrun além da
  janela de 64 bytes, oráculo parcial, contaminação do prefixo — status
  `unexpected`, label `unexpected-write-shape`), o controle mitigado não
  permaneceu limpo apesar de reprodução no run normal, ou o caso invertido
  (somente o run mitigado reproduziu). Suspeite do harness, não do alvo.

## Disciplina de interpretação

- Um exit `0` sustenta exatamente uma afirmação: bounded out-of-bounds write
  além do oráculo de 62 bytes dentro do array de 4096 bytes do próprio probe,
  suprimido ao desabilitar os intrinsics de Base64. Não implica nada sobre
  reachability ou impacto em qualquer sistema real.
- Um exit `2` é inconclusive: pré-condição ausente (CPU, runtime, JIT) ou um
  run que não completou. Nunca promova inconclusive para "seguro".
- Um write shape inesperado (overrun além da janela de 64 bytes, oráculo
  parcial ou contaminação do prefixo) **não** é `not_reproduced`: o probe o
  reporta como status `unexpected` com `limitations` explícitas e o runner o
  promove a `control_failed` (exit `4`).
- O JSONL contém somente medições bounded e metadados do runtime: sem host,
  sem comando, sem bytes vazados e sem claim de RCE/shell.

## Cleanup

O runner cria um diretório temporário privado novo (`mktemp -d`, `umask 077`)
e o remove integralmente ao sair (`trap` + `rm -rf` somente do próprio
diretório). Nenhum `.class`, `.jar` ou artefato permanece na árvore de fontes;
no modo source-launch nenhum `.class` é sequer materializado.

## Fontes primárias

- Calif.io — Quang Luong, "Java4Shell: Write once, RCE everywhere" / "The Tail
  of Base64" (writeup primário do descobridor: mecanismo, pré-condições e
  trigger local bounded) — https://calif.io/java4shell
- PoC de referência do mecanismo, incluindo os trigger shapes por major e a
  medição `changed=62 first=50 last=111` do shape de 64 chars —
  https://github.com/ikow/java4shell-poc
- JDK-8268276 — "Base64 Decoding optimization for x86 using AVX-512"
  (intrinsic introduzido no jdk21 e backported ao 17.0.6) —
  https://bugs.openjdk.org/browse/JDK-8268276
- JDK-8393212 — fix upstream ("Base64 optimization improvements", guard
  `length < 4` que roteia tails curtos ao decoder escalar).
- OpenJDK Vulnerability Advisory 2026-11-17 (`hotspot/compiler`) e Oracle
  Critical Patch Update de novembro de 2026 (builds corrigidos 17.0.21.1,
  21.0.13.1, 25.0.5.1, 27.0.1.1).
- Red Hat RHSB-2026-018 (mitigação `-XX:-UseBASE64Intrinsics`).

### Trigger shapes e janelas exatas do oráculo de 62 bytes

| Linha Java | Input malformed | Prefixo válido | Store com bug cobre | Oráculo exato (62 bytes) |
|---|---|---|---|---|
| 21, 25, 27 | `'A' * 64 + '='` (65 chars) | 48 bytes em `[0, 48)` | `[48, 111]` | `[50, 111]` |
| 17 (17.0.6+) | `'A' * 128 + '='` (129 chars) | 96 bytes em `[0, 96)` | `[96, 159]` | `[98, 159]` |

Os dois bytes de borda no início do store (`expectedOutput` e
`expectedOutput + 1`) são escritas parciais in-band e ficam fora do oráculo. O
prefixo `[0, expectedOutput)` precisa decodificar intacto (bytes zero, pois
`'A'` é o índice 0 do alfabeto Base64) para que uma reprodução seja válida;
contaminação do prefixo torna o resultado `unexpected`, nunca `reproduced`.
