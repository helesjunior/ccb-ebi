# Ajustes pós-2.23 (aprovado pelo usuário em 2026-12-15)

Contexto: docs/esteira/2026-12-14-dividas-2-22/ (06-test-report.md, achados do super-testador).

1. `sessoes_sem_escala` (ConsultaPendenciasEscala): para a coordenadora, contar só sessões de equipes em que ela é vigente (vínculo vigente hoje). Chefe/adm inalterados. Atualizar teste (caso B correspondente) e docs (endpoints.md/openapi/wiki/RF-07 se descreverem o recorte).
2. `ofertas_a_escolher`: manter contagem por oferta (nenhuma mudança; apenas deixar explícito na doc/ADR-0035 se ainda não estiver).
3. Fuso unificado: todas as janelas de ConsultaPendenciasEscala (linhas ~58-59 e demais) devem usar o fuso do EBI, não America/Sao_Paulo fixo. Teste com EBI em fuso diferente e relógio congelado.
4. Corrida na cópia: em GerenciadorEscala (copiar), se um membro perder vigência entre o pré-filtro e a revalidação, ignorá-lo (vai para `ignorados`) em vez de falhar a cópia com 422. Teste.
5. Mojibake em GerenciadorEscala::sessaoEditavel (~linha 510): corrigir os textos corrompidos (UTF-8) e ajustar testes que dependam da mensagem.
6. CHANGELOG: registrar como ajustes da 2.23 (sem nova versão).

Regras: sem migração; não commitar; rodar só testes direcionados (Pest via docker compose, php -d memory_limit=-1; pint --format agent; phpstan). Escrever 05-dev-notes.md na pasta.
