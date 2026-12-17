# Correcoes dos bugs menores do redesign v2 (pos-merge do PR #59)

Origem: secoes do testador e do super-testador em `06-test-report.md`. Escopo: SOMENTE visual/usabilidade (regra de ouro: sem mudar comportamento, API, backend). Nao commitar, nao dar push. Nao tocar nos arquivos da outra frente (backend/Escalas, docs/wiki, CHANGELOG, openapi, ADR-0035, docs/esteira/2026-12-15-ajustes-2-23).

## Itens (todos em frontend/)
- **S1** - Escolher uma tela na paleta (Enter) deixa o foco em "Buscar" em vez do h1. Causa: `onCloseAutoFocus` do `PaletaComandos` roda depois que o AppShell ja focou o h1. Correcao: `preventDefault()` no `onCloseAutoFocus` quando houve navegacao (Esc continua devolvendo o foco ao botao Buscar).
- **S3** - Halo de foco `ring/50` fica abaixo de 3:1 (claro ~2,5; escuro ~2,9). Correcao: anel solido (sem alfa) ou contorno solido de 2 px nos primitivos de foco, mantendo >= 3:1 contra o fundo em claro e escuro. Verificar button, input, select, textarea, tabs, ItemNav e demais usos de `ring/50`.
- **S5** - `StatusBadge.tsx` nao mapeia `sem_escala`, `abaixo_do_minimo`, `aguardando_aprovacao`; caem no neutro e "Abaixo do minimo" fica igual a "Sem escala". Correcao: mapear os tres estados com tons distintos (texto >= 4,5:1), com teste.
- **B1** - Itens do menu lateral com 40 px no desktop (plano 36) e 40 px na gaveta 768-1023 px (plano 44) por causa do `md:h-10` do `Button`. Correcao: `md:h-9` / `md:h-11` no `ItemNav` (ou equivalente) sem quebrar os testes de `ListaNav`/`AppShell`.
- **B2** - Buscar e "Atuando como" com 36 px no desktop (plano 40); no celular (375 px) menu/Buscar/avatar com 36 px (plano 44). Correcao: ajustar tamanhos no `Cabecalho` (e `size="sm"` dos botoes de linha onde fizer sentido) para atingir 40 px no desktop e 44 px no celular.

## Criterios de aceite
- `npx tsc -b`, `npx oxlint` com codigo 0; testes dos componentes afetados verdes (`npx vitest run src/components/layout src/components/StatusBadge.test.tsx` e os de ui/ afetados).
- Adicionar/ajustar testes para S1 (foco no h1 apos escolher na paleta), S5 (3 estados) e, quando viavel, S3 (contraste em `src/teste/contraste.test.ts`).
- Menu continua sem barra de rolagem no estado inicial (nao aumentar alturas alem do plano).
- Registrar o que foi feito em `05-dev-notes.md` (secao "Correcoes menores") e o resultado em `06-test-report.md`.
