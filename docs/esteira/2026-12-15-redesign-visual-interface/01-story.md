# 01 — História: Redesign estrutural da interface do EBI (v2)

Origem: pedido do usuário em 15/12/2026 (skills `/ui-styling` e `/ui-ux-pro-max`) e **rejeição da v1** após ver o resultado parcial:

> "achei muito feio, mudou apenas cores. O Design system continua o mesmo. Menu com barra de rolagem ficou horroroso. Preciso de algo inovador, bonito e repaginado. Ícones, formulários, menus, estrutura e outros detalhes. Olha os modelos: AdminLTE v4, Gentelella, DashboardPack (Apex)."

## Regra de ouro (inalterada)

**Redesign visual e de usabilidade apenas em `frontend/`.** Não muda comportamento, regra de negócio, contrato da API, backend, permissões, textos de regra, fluxo offline/presença (ADR-0016) nem a navegação por estado do `App.tsx`. Muda como cada tela se **apresenta e se estrutura**: casca, menu, cabeçalho, painel, tabelas, formulários, login, ícones, vazios.

## O que mudou em relação à v1

A v1 trocou tokens e cores e deixou a estrutura e os componentes como estavam. A v2 muda a **estrutura** (barra lateral agrupada e recolhível sem barra de rolagem, cabeçalho com trilha/busca/contexto, painel de Início, tabelas, formulários em seções, login com painel de marca) e a **composição**, usando AdminLTE v4, Gentelella v4 e Apex apenas como referência de padrões (`referencias-visuais.md`; nada é copiado). Diagnóstico completo, e o que se mantém, refaz e descarta da v1: `02-spec.md`, seções 1 e 5.

## História de usuário

Como **pessoa que usa o EBI** (coordenadora, auxiliar, chefe, administradora de igreja ou responsável por uma criança, em geral pelo celular), quero uma interface **moderna, bonita e organizada**, em que eu enxergue o menu inteiro sem rolar, ache qualquer tela rápido (menu agrupado ou ⌘K), veja primeiro o que precisa de atenção, e preencha formulários e leia tabelas com conforto, para que o sistema pareça um produto profissional e confiável no cuidado dos dados das crianças.

## Objetivo

1. Entregar uma **identidade e uma estrutura novas**, reconhecíveis em qualquer tela, mantendo o índigo + ouro da marca EBI (sem marca registrada da CCB).
2. Menu lateral organizado em **seções recolhíveis, com modo ícone, sem barra de rolagem visível**.
3. Cabeçalho completo (trilha, busca/atalho, contexto de atuação, tema, conta), painel de Início com KPIs e próximos passos, tabelas e formulários redesenhados, login/convite com composição de marca, vazios ilustrados e esqueletos.
4. Manter ou melhorar acessibilidade (WCAG 2.2 AA), mobile-first, modo escuro e desempenho.
5. Entrega única, sem gate humano entre fases; **o desenvolvedor não faz commit, push nem cria branch** (decisão do orquestrador); o resultado fica na árvore de trabalho.

## Critérios de aceite

### Bloco G: guarda de comportamento (todas as fases)

1. Nenhum arquivo fora de `frontend/` e de `docs/` é alterado por esta frente (nada em `backend/`, `openapi.yaml`, rotas, migrations). Outras frentes presentes na árvore (backend de Escalas, `docs/esteira/2026-12-15-ajustes-2-23/`) não são tocadas. **Arquivos protegidos:** todo arquivo que já constar como modificado ou novo no `git status` salvo na F0 e que não seja desta frente (por exemplo `docs/CHANGELOG.md`, `docs/06-arquitetura/decisoes/README.md`, os `.md` de `docs/wiki/` e os PNG de `docs/wiki/images/` já modificados) **não é editado nem sobrescrito**; o texto proposto vai para `05-dev-notes.md` e as capturas novas da wiki para `docs/esteira/2026-12-15-redesign-visual-interface/wiki-v2/`. Só se criam/alteram diretamente arquivos que não constam nessa lista (por exemplo `ADR-0036-identidade-visual-e-design-system.md`, desta frente). Verificação: `git status` por fase comparado com a linha de base da F0.
2. `npm run lint`, `npm run build` e `npm test` (em `frontend/`) passam ao fim de cada fase; a contagem de testes não diminui em relação à linha de base da F0.
3. Nenhum teste é apagado ou enfraquecido. Ajuste de consulta só quando o markup mudou de forma necessária, com registro em `05-dev-notes.md` (arquivo, motivo, antes/depois).
4. Nenhuma chamada de API, payload, cabeçalho (`X-Acting-Scope`, `Idempotency-Key`), chave de `localStorage`/`sessionStorage` existente, regra de permissão (`itensVisiveis` e listas de papéis) é alterada. Única chave nova permitida: `ebi.nav` (estado de interface).
5. O build gera os dois destinos (`../backend/public/spa` com base `/spa/` e `dist` com base `/`); fontes e imagens carregam nos dois.
6. Nenhuma requisição a domínio externo; textos de regra de negócio intocados; presença offline (ADR-0016) inalterada.
7. O desenvolvedor não executa `git commit`, `git push`, `git checkout -b` nem cria PR.

### Bloco V: critérios visuais objetivos (verificados por captura e por script)

8. **Menu lateral sem barra de rolagem visível**: em 1366x768 e em 1280x720, no estado inicial (só o grupo da tela ativa aberto), para o **pior caso real**, a navegação não tem rolagem (`scrollHeight <= clientHeight`) e nenhuma barra aparece em repouso. Pior caso = o usuário do seeder com mais itens na barra ou, se nenhum alcançar o máximo, a união de papéis injetada no `/me` pelo harness (F0.3); o valor medido e o papel usado são registrados. O **rail** (todos os itens visíveis) também não rola em 1366x768 e 1280x720. Com todos os grupos abertos (ação deliberada do usuário): sem rolagem em 1366x768; em 1280x720, se houver rolagem (conta estimada ≈ 760 px), a barra é fina e **só aparece com o mouse/foco sobre a navegação** (transparente em repouso).
9. A barra lateral tem grupos rotulados (12 px, maiúsculas) e **recolhíveis** com animação ≤ 200 ms, exibe no máximo 14 itens (a conta vai para o menu do usuário), e cada item tem ícone **distinto** dentro de um tile. O grupo da tela ativa sempre fica aberto (ao montar e a cada troca de tela, mesmo que o `ebi.nav` o marque fechado), de modo que o item ativo nunca fica escondido; os demais grupos seguem o `ebi.nav`.
10. Item ativo tem **um único** indicador (tile dourado + fundo), mais `aria-current="page"`; não há barra lateral extra.
11. Modo ícone (rail) de 64–72 px em ≥ 1024 px, com tooltip por hover **e** por foco de teclado, expansão só por clique/teclado, estado persistido em `ebi.nav` (falha de `localStorage` não quebra).
12. Cabeçalho com botão de menu (< 1024 px), **trilha** `Grupo › Tela`, botão de busca com atalho visível, seletor de contexto "Atuando como" (quando existe hoje), tema e menu da conta ("Sair" separado e destrutivo). Há **um único** gatilho do menu da conta e **um único** seletor de contexto montados por vez: em >= 1024 px o menu da conta fica só no rodapé da barra (no rail, só o avatar) e o seletor no cabeçalho; abaixo de 1024 px o menu da conta fica no avatar do cabeçalho e o seletor dentro da gaveta. A paleta ⌘K/Ctrl+K lista só os itens que o papel pode ver, ignora o atalho quando já há diálogo modal aberto e não lista `presenca`.
13. **Início** é um painel: faixa de abertura com saudação e papéis, grade de KPI (tile tingido, valor tabular, esqueleto de mesma forma, "—" sem dado), bloco "Próximos passos" com as pendências existentes e atalhos agrupados por seção. `data-testid` `usuario-nome`, `aniversarios-12` e `pendencias-escala` preservados. Sparkline/variação só com série real (nunca inventada).
14. **Tabelas**: cabeçalho 12 px, linhas de ~52 px com hover, coluna de pessoa com avatar de iniciais + identificador, estado com ponto de 6 px + texto, ações em menu de linha quando houver 3 ou mais (1–2 ficam visíveis), cartões no celular sem perder ação.
15. **Formulários** organizados em cartões de seção com título e ícone, grade de 2 colunas em ≥ 768 px, ícone dentro do campo onde ajuda, rótulo visível, ajuda e erro (`aria-describedby`), rodapé de ações separado (fixo só em formulário com 2+ seções, sem cobrir o campo focado).
16. **Login e Aceitar convite**: painel de marca (gradiente, símbolo, ilustração SVG, frase curta) + formulário, em ≥ 1024 px; faixa de marca compacta no celular; mostrar/ocultar senha; ids, rótulos, `autoComplete`, `inputMode`, `autoFocus` e o botão "Validar" intactos.
17. **Estados vazios ilustrados** (5 SVGs inline, sem imagens de crianças) com título, texto e ação; **esqueletos** com a forma do conteúdo; sem spinner de página inteira.
18. Hierarquia consistente: títulos de página/seção na escala definida, números tabulares, raios 6/8/12 em sistema, sombras de duas camadas, gradientes só em barra lateral, faixa do Início, painel de login e botão primário (sutil).
19. Nenhuma tela usa cor bruta do Tailwind (`bg-green-700`, `text-white`, etc.); exceção declarada: overlay `bg-black/50` de `dialog`/`sheet`. Valores hex só em `index.css` e no SVG da `Marca`/ilustrações.
20. As 18 telas + Login + Aceitar convite usam os componentes novos (`PageHeader`, `SectionCard`, `StatCard`, `StatusBadge` com ponto, `EmptyState` ilustrado, `FormField` com ícone, `TabelaResponsiva` com avatar/menu); nenhuma é "só recolorida". Verificação: checklist por tela em `05-dev-notes.md` + capturas "depois".

### Bloco A: acessibilidade, desempenho e escuro

21. WCAG 2.2 AA: contraste 4,5:1 (texto) e 3:1 (bordas de campo, anel, indicador, gráfico) em claro **e** escuro, comprovado por `contraste.test.ts`, incluindo os tokens novos (gradiente da barra, ouro, `--chart-*`, `--tone-*`).
22. Teclado completo: Tab em ordem lógica; grupos do menu (`aria-expanded`), rail com tooltip no foco, paleta ⌘K, gaveta com foco preso e retorno; link "Pular para o conteúdo", foco no `h1` ao trocar de tela e `document.title` por tela preservados; alvos de **controles** (botões, campos, linhas de ação) ≥ 44 px no celular e ≥ 40 px no desktop; os **itens de navegação da barra lateral no desktop** usam 36 px (acima do mínimo de 24 px da WCAG 2.2, critério 2.5.8) e 44 px na gaveta; foco visível não coberto por barra fixa.
23. `prefers-reduced-motion` desliga animações (entrada, colapso, hover animado); animações usam `transform`/`opacity`/grid-rows, 150–200 ms.
24. Modo escuro revisado em todas as telas; sem flash ao recarregar; alternância claro/escuro/sistema preservada.
25. Mobile-first: sem rolagem horizontal em 375 px; 768–1023 px usa a gaveta; 1024+ usa a barra lateral.
26. Peso: fontes ≤ 150 KB; única dependência nova de **runtime** `cmdk` (sem `recharts`); única nova de **desenvolvimento** `jest-axe` (+ `@types/jest-axe`); ambas declaradas e justificadas na spec seção 6; bundle medido antes/depois e registrado.
27. axe (jest-axe, devDependency, registrado em `src/teste/setup.ts`) sem violações sérias/críticas nas telas da casca e em 2 telas por módulo.

### Bloco D: documentação e processo

28. ADR-0036 reescrita para o redesign estrutural (alternativas: só tokens, trocar de biblioteca, portar tema pronto, estrutural própria). O arquivo é desta frente e pode ser editado; a linha do índice em `docs/06-arquitetura/decisoes/README.md` (arquivo da outra frente) vai como texto proposto em `05-dev-notes.md`.
29. Texto proposto de `docs/CHANGELOG.md` e das páginas da wiki afetadas (`Mapa-das-telas`, `Primeiros-passos` etc., conforme `docs/wiki/Manutencao-do-wiki.md`) escrito em `05-dev-notes.md`, **sem editar** esses arquivos enquanto constarem como modificados pela outra frente; o usuário/orquestrador aplica depois do commit dela.
30. Fase final: imagens recapturadas com dados de demonstração (nunca dados reais), mesmos nomes e numeração, gravadas em `docs/esteira/2026-12-15-redesign-visual-interface/wiki-v2/`; **nenhum PNG de `docs/wiki/images` é sobrescrito** (a troca fica para depois do commit da outra frente).
31. `05-dev-notes.md` por fase: comandos e resultados, ajustes de teste, desvios, capturas conferidas, o que foi mantido/refeito/descartado da v1.

## Fora de escopo

- Qualquer mudança em `backend/`, API, banco, permissões, regras, presença/offline.
- Roteamento por URL; reorganizar a navegação por estado do `App.tsx` (a trilha é derivada).
- Trocar de biblioteca de UI ou portar código dos temas (AdminLTE, Gentelella, Apex).
- Sino de notificações, contadores no menu e qualquer dado novo (não há fonte no backend); gráficos com `recharts`; assistente em etapas (stepper).
- Novas funcionalidades, campos, telas ou textos de regra de negócio.
- Logotipo/brasão da CCB (símbolo próprio em `Marca.tsx`, ponto de troca); fotos ou ilustrações de crianças.
- Barra de navegação inferior no celular (gaveta lateral, decisão do usuário).
- CSP/infra; internacionalização; ferramenta de teste visual automatizado.
- Reescrever lógica interna das telas grandes (`Escalas.tsx` 946 linhas, `Vinculos.tsx` 595): só apresentação.
- Commit, push, branch e PR (feitos depois pelo orquestrador/usuário).
