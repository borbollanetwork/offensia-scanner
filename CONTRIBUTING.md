# Contribuir

Este repositório parte de um pacote Caido compilado. Antes de propor uma mudança funcional, registre o comportamento observado, a versão do Caido, o perfil e um caso de teste sem dados reais de cliente. Consulte [desenvolvimento](docs/DEVELOPMENT.md).

1. Descreva objetivo, resultado esperado e risco de tráfego em uma issue privada.
2. Mantenha checks dentro do scope e dos orçamentos; testes ativos exigem alvo próprio ou autorização específica.
3. Inclua casos positivo e negativo e passos de reprodução. Remova tokens, requests autenticadas e valores pessoais das evidências.
4. Atualize o guia pertinente e o histórico quando o comportamento mudar.
5. Preserve no manifesto a autoria original de Renato Borbolla; identifique contribuições separadamente.

Não há pipeline de build ou testes do projeto original neste pacote. Uma futura importação das fontes deve trazer lockfile, comandos reproduzíveis, testes e conferência do ZIP gerado. Não publique uma nova versão apenas por editar o bundle sem testar instalação e comportamento controlado no Caido.
