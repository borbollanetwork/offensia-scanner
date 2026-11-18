# Histórico

## 2.0.2 — em teste

- Exige seleção explícita de checks antes de cada scan ativo; seleção vazia não inicia tráfego.
- Separa crawling e descoberta por wordlist em opções independentes, desligadas ao abrir o diálogo.
- Move o opt-in de probes SQLi em login POST para cada execução.
- Isola findings por troca de projeto, cancela checks passivos em andamento e ignora resultados tardios de scans do projeto anterior.
- Adiciona build reproduzível do frontend a partir do bundle recebido, com Anime.js e testes sintéticos sem tráfego de scanner.

## 2.0.1 — pacote recebido

- Findings de dados sensíveis exibem matches completos.
- Detecção passiva de marcadores de streams Java em bytes, Base64, hexadecimal e parâmetros URL encoded.
- Manifesto, backend e frontend compilados distribuídos no ZIP.

As entradas de 2.0.1 descrevem o pacote recebido e seu README original. Não há fontes, testes ou tags anteriores neste arquivo para validar todo o histórico de versões citado no material original. A versão 2.0.2 é uma candidata derivada do bundle recebido e ainda precisa de validação instalada no Caido.
