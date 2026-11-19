# OffensIA para Burp Suite

## Versões e compatibilidade

| Produto | Versão publicada | Fonte | Pacote instalável |
| :--- | :--- | :--- | :--- |
| Plugin Caido mantido na `main` | 2.0.12, em teste | `main` | [offensia-scanner-v2.0.12.zip](https://github.com/eep0x10/offensia-scanner/releases/download/v2.0.12/offensia-scanner-v2.0.12.zip) |
| Extensão Burp Suite | 0.5.0 | tag `burp-v0.5.0` na linha `release/3.x` | [offensia-burp-0.5.0.jar](https://github.com/eep0x10/offensia-scanner/releases/download/burp-v0.5.0/offensia-burp-0.5.0.jar) |

Os números de versão são independentes. A extensão Burp reimplementa checks em Java usando a Montoya API; ela não executa o código do plugin Caido. O JAR é instalável no Burp, enquanto o ZIP Caido é instalável no Caido. Não há paridade completa de checks, telas, agrupamento de Findings ou fluxo JSF/Spring entre os produtos. O Caido 3.1.3 é uma tag da branch paralela: o [PR #8](PR8-REVIEW.md) não foi mesclado à `main`.

## Download e instalação

1. Abra a [release Burp v0.5.0](https://github.com/eep0x10/offensia-scanner/releases/tag/burp-v0.5.0) e baixe `offensia-burp-0.5.0.jar` em **Assets**. O [código fonte dessa versão](https://github.com/eep0x10/offensia-scanner/releases/download/burp-v0.5.0/offensia-burp-src-v0.5.0.zip) está no mesmo lugar.
   Os mesmos dois arquivos Burp também aparecem nos [Assets da release Caido v3.1.3](https://github.com/eep0x10/offensia-scanner/releases/tag/v3.1.3) para facilitar a escolha na página mostrada pelo GitHub; continuam identificados como **Burp 0.5.0**.
2. No Burp Suite, abra **Extensions → Installed → Add**, selecione **Java** e escolha o JAR.
3. Confira a saída da extensão para verificar o carregamento. As rotinas passivas acompanham o tráfego analisado; os checks ativos integram o Scanner do Burp e devem ser executados somente em alvos autorizados.

A release Burp inclui os checks passivos e ativos enumerados em sua descrição. Os checks ativos OOB dependem de Burp Collaborator. Os proofs de gravação JSP Spring4Shell e de desserialização JSF DNS/RCE do plugin Caido 2.0.12 não fazem parte do JAR Burp 0.5.0. Consulte o `burp/README.md` no ZIP de fontes para build e lista detalhada de limitações.

## Verificação do artefato

Em 19/11/2026, os dois assets da release foram baixados e passaram na verificação estrutural ZIP/JAR; o JAR contém `OffensiaExtension.class`. Os SHA-256 conferiram com os digests publicados pelo GitHub:

| Arquivo | SHA-256 |
| :--- | :--- |
| `offensia-burp-0.5.0.jar` | `73b33883fe0583af20af49b0141a2e1632e490dfb499615adacb79546d5dfb76` |
| `offensia-burp-src-v0.5.0.zip` | `dd79b550246c6b9d11016e14acc4c4428ef5ac225ee3f7c60217bfc98f60a033` |

Esse exame confirma integridade de download e presença das classes, não o funcionamento dentro de uma instalação do Burp. O JAR foi publicado na branch do colaborador; o [PR #8](PR8-REVIEW.md) registra por que a reescrita Caido 3.x dessa mesma branch não foi integrada à `main`.
