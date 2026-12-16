# 06 - Relatório de testes: redesign estrutural v2

Data: 2026-12-16. Testador independente. Nenhum arquivo de produção, protegido ou de backend foi alterado; nada foi commitado; nenhum serviço foi reiniciado.

## 1. Testes escritos e comandos

Escrito por mim (única lacuna do plano que não tinha teste):
- `frontend/src/pages/AceitarConvite.test.tsx` (T26 parcial): 3 testes (um h1, rótulos, `autocomplete="new-password"`, axe sem violações; envio com corpo/params corretos e tela "Convite aceito"; erro `chefe_ja_definida`). Resultado: 3 passam.

Os demais testes do plano (T1-T25, T27, T28) já existiam (ListaNav, AppShell, PaletaComandos, contraste, 14 componentes de UI, Inicio, Login, MeuPerfil, axe nas telas), então não foram reescritos.

Comandos (em `frontend/`):
- `npm test` (completo, G1)
- `npx tsc -b`
- `npm run lint`
- `npx vitest run src/pages/AceitarConvite.test.tsx`
- `VITE_OUT_DIR=dist npm run build` (grava só em `frontend/dist`, ignorado pelo git)
- Medição de navegador: `ferramentas/capturar.mjs` (`--modo medir-menu`/`capturar`/`login`) e script próprio `teste-v2/verificar.mjs` (cópia do harness com blocos `desktop`, `mobile`, `probe`), usuário `coordenadora2@ebi.test` (papel único, evita 422 de multi-papel), SPA em `http://localhost:8000/spa/`.

## 2. Resultados

### Automatizados
| Item | Resultado |
|---|---|
| G1 `npm test` completo | 33 arquivos, 314 testes passam, 0 falhas, 0 ignorados (40 s). Antes do meu teste. Com o AceitarConvite: 34 arquivos, 317 testes. |
| `npx tsc -b` | exit 0, sem erros (também após o teste novo) |
| `npm run lint` | exit 0, só avisos (set-state-in-effect em algumas páginas; only-export-components em `ListaNav.tsx`). Sem erros. Não comparei a contagem de avisos com o baseline. |
| Build `VITE_OUT_DIR=dist` | exit 0; JS 721,10 kB (gzip 211,35 kB), CSS 77,81 kB (13,89 kB), aviso de chunk > 500 kB já registrado no backlog |
| `npm run build` (para `backend/public/spa`) | NÃO REEXECUTADO de propósito (reescreveria o que o servidor serve). O SPA servido (modificado 16/12 11:28) é mais novo que todos os arquivos-fonte, e o build equivalente em `dist` passou. |

### Não regressão e escopo
- G2: auditei o diff dos 9 testes existentes alterados. Trocas de `select` nativo por combobox Radix e "Aprovar" via menu de ações são ajustes de seletor; o resto só adicionou testes. Nenhuma asserção enfraquecida de forma relevante. Nota menor: em `Relatorios.test.tsx` a igualdade ordenada de `getAllByRole('term')` virou três `getByText`, então a ordem deixou de ser verificada.
- G3: `git diff -- frontend/src/lib/api.ts frontend/src/lib/offline*` vazio (sem diff).
- G8: HEAD continua 34e9c63, sem commit novo, sem branch nova.
- G9: única chave de storage nova é `ebi.nav` (localStorage, com try/catch testado); `ebi.token`, `ebi.escopo`, `ebi.tema` são as existentes.
- G10: `git diff --stat` de CHANGELOG, decisoes/README e wiki = 38 arquivos, 40 inserções, 11 remoções, igual à F0. Os arquivos de backend/openapi/RF-07/ADR-0035 modificados são da outra frente e não foram tocados por mim.
- V14 (cores brutas): `rg` em `frontend/src` (sem testes, sem `index.css`, sem `assets/`) retorna só `bg-black/50` em `ui/dialog.tsx:42` e `ui/sheet.tsx:38`. Os hex/rgb restantes estão só nos tokens de `index.css` e nos SVG de template (`assets/vite.svg`, `react.svg`, que já existiam).
- V13/G7: fontes locais somam 68.552 B (limite 150 KB). Nenhuma requisição externa durante a navegação (lista vazia), sem Google Fonts. `theme-color` presente em `index.html`.
- Classes geradas no CSS do build: `rolagem-discreta` (12 ocorrências), `animar-entrada` (1), `bg-primary-soft` (2), `text-tone-` (4).

### Medições de navegador (Chrome real, SPA servido, coordenadora2@, tema claro)
Menu, pior caso real (12 itens), `scrollHeight` x `clientHeight`:
| Estado | 1366x768 | 1280x720 |
|---|---|---|
| V1/V2 inicial (grupos fechados, Início ativo) | 640 = 640, sem rolagem: OK | 592 = 592, OK |
| V1b/V2b rail | 611 = 611, OK | 563 = 563, OK |
| V3 todos abertos | 640 = 640, OK | 634 > 592, rolagem (barra visível). O plano permite o contingente `rolagem-discreta` a 1280x720: OK condicional |

Com a união sintética de 14 itens (`--papeis` injetado, escuro; caso que nenhum usuário real tem, pois seria necessário acumular 6 papéis): inicial cabe nos dois tamanhos; rail 631 > 611/563 (rola, último ícone fica cortado); todos abertos 718 > 640/592. Ou seja, V1b/V2b/V3 de 1366x768 só falham no caso sintético extremo. A estimativa do plano (≈690 rail / ≈760 aberto) não bate com o orçamento real (640/592 px), mas o resultado real cumpre os critérios.

Demais medições (1440x900 salvo indicação):
| Id | Resultado |
|---|---|
| V4 rail | largura 68 px (faixa 64-72): OK. Tooltip aparece em hover e em foco de teclado: OK. Clicar em "Expandir menu" volta a 264 px: OK. `ebi.nav` gravado e rail mantido após recarregar com o valor pré-setado: OK (o harness limpa `ebi.nav` ao abrir; testei a persistência pré-setando o valor) |
| V5 | exatamente 1 `aria-current="page"` na navegação: OK |
| V5b | FALHA PARCIAL, ver bugs B1 e B2 |
| V6 375x812 | `scrollWidth = innerWidth = 375` nas 12 telas medidas (Início, Sessões, Escalas, Minhas escalas, Equipes, Dependentes, Participantes, Cadastro assistido, Exceção, Mesclagem, Vínculos, Relatórios): OK. Gaveta abre; itens 44 px; Esc fecha e devolve foco ao botão "Abrir menu de navegação": OK |
| V7 | 1023x768 e 768x1024: aside oculto e botão de gaveta presente; 1024x768: barra de 264 px e sem botão de gaveta: OK |
| V8 cabeçalho | 1440x900, 1280x720, 1024x768: 1 h1, trilha e busca não se sobrepõem, avatar fora do cabeçalho no desktop, sem rolagem horizontal: OK |
| M1 | primeiro Tab = "Pular para o conteúdo" (`#conteudo`), com contorno de 2 px. 25 Tabs seguidos: todos os elementos focados têm indicador visível |
| M2 | com `prefers-reduced-motion: reduce` nenhuma transição/animação > 20 ms permanece em aside/main |
| M3 | Ctrl+K abre a paleta; digitar "Partic" + Enter navega para Participantes e fecha; Esc fecha. O foco após o Esc voltou para "Sessões e escalas" (um item da barra), não para o botão "Buscar"; ver observação O3 |
| V9-V12 | verificados só por captura visual (Início, Participantes, Sessões em 375, login). Sem medição numérica própria para tabelas/formulários |

### Inspeção visual (PNG lidos)
Parece mesmo um redesign estrutural: barra lateral índigo profundo com marca, grupos recolhíveis com rótulos, tile de ícone dourado no item ativo, rodapé de conta, cabeçalho com trilha, busca com atalho e seletor de contexto; Início com cartão de boas-vindas, KPIs com chips de ícone, "Próximos passos" e "Acesso rápido"; formulários em cartões com ícone no título; login em duas colunas (painel de marca + cartão), também em 375 px (marca no topo + cartão) e em tema escuro com bom contraste; gaveta no celular com a mesma hierarquia e seletor de contexto no rodapé. Tema escuro coerente (cartões, campos e rail legíveis).
Capturas em `teste-v2/`: `menu-real/`, `menu-uniao/`, `v-desktop/`, `v-mobile/`, `v-escuro/`, `v-login/`.

## 3. Bugs e desvios encontrados (nenhum corrigido)

B1 (baixa). Itens da barra e da gaveta com altura errada entre 768 e 1023/1024+ px. `ItemNav.tsx:39` usa `h-9` (desktop) e `h-11` (gaveta), mas o `Button` padrão traz `h-11 ... md:h-10` (`ui/button.tsx:26`) e o `twMerge` não remove `md:h-10` ao receber `h-9`. Medido: itens da barra desktop = 40 px (plano e notas: 36); itens da gaveta a 768 e 1023 px = 40 px (plano: 44). Em 375 px a gaveta tem 44 px. Reprodução: `node teste-v2/verificar.mjs --email coordenadora2@ebi.test --saida teste-v2/v-desktop --bloco desktop` (linhas "DETALHE-itens" e "V5/V5b") e `--bloco mobile` ("V5b gaveta 1023/768"). Correção provável: `md:h-9` na barra e `md:h-11` na gaveta. Impacto: nenhum funcional; os alvos ficam maiores, não menores, mas o orçamento de altura do menu (medido com 40 px) e o texto das notas (36 px) divergem; se corrigir para 36, a altura do menu diminui (só melhora o V3).

B2 (baixa). Alvos do cabeçalho e de botões `sm` abaixo do plano. Cabeçalho: "Buscar", seletor "Atuando como" = 36 px no desktop (plano: 40), e em 375 px "Abrir menu de navegação", "Buscar", "Menu da conta" = 36 px (plano: 44). Botões de linha ("Abrir", "Cancelar", "Montar", "Encerrar", "Retirar") = 36 px em 375 px. Todos atendem a WCAG 2.5.8 (mínimo de 24 px), mas não o V5b do plano (44 px no celular). Reprodução: `--bloco probe`.

## 4. Observações (não são falhas)
- O1: trilha "Participantes > Participantes" (já conhecida). O seletor de contexto trunca o fragmento do ULID ("(kbr...") e o nome da conta no rodapé trunca ("Coordenadora ..."); o nome do usuário real do seeder é longo.
- O2: no cartão de "Início" em 1024x768, os dois KPIs ocupam a linha com um vazio ao lado (grid de 2 colunas sem terceiro cartão); estético.
- O3: após fechar a paleta com Esc o foco foi para um item da barra e não para o gatilho "Buscar". Com Ctrl+K o gatilho não é quem abriu, então pode ser intencional; o plano (M3) pede "foco volta ao ponto anterior"; vale conferir com o usuário real.
- O4: não existia `AceitarConvite.test.tsx` antes (nem no HEAD); criado.

## 5. Pendente (não medido) e COMPLEX para o super-testador
Pendente (não aprovado):
- Build `npm run build` para `backend/public/spa` (não reexecutado; ver acima). Passo manual do usuário só se quiser reconstruir o SPA servido.
- V9-V12 com medição numérica detalhada (apenas visual); captura em tema escuro de todas as telas (só Participantes, Relatórios, login e Início foram conferidos).
- Multi-papel (chefe@, auxiliar@, auxiliar2@ precisam de X-Acting-Scope) e perfil super_admin/setor/regional: só a união sintética de itens foi medida.

COMPLEX (super-testador):
- C1/M11: offline e presença com rede desligada (o desenvolvedor afirma que não há service worker/IndexedDB; `api.ts` e offline sem diff, mas o comportamento sem rede não foi exercitado).
- C3: acessibilidade profunda, Tab real por grupos fechados (`inert`) e leitor de tela.
- C4: contraste composto sobre fundos reais (os 13 pares do teste unitário passam; composições não medidas).
- C5, C6, C7: fluxos Vínculos/Mesclagem, escopo/permissões por papel e matriz papel x resolução (multi-papel).
- C9: privacidade das 30 imagens de `wiki-v2/` (dados pessoais nas capturas) e C10: comparação visual com `referencias-visuais.md`.

COMPLEX: itens acima (C1/M11, C3, C4, C5-C7, C9, C10)

NEEDS_SUPER_TESTADOR: yes

---

## Super-testador (2026-12-16)

Escopo: casos COMPLEX C1/M11, C3, C4, C5-C7, C9, C10 e reconferência de B1/B2 e O1-O4. Nenhum código de produção alterado, nenhum serviço reiniciado, nenhum commit. Não rodei a suíte do backend nem a suíte completa do frontend.

### Harness
`teste-v2/super/super.mjs` (puppeteer-core + Chrome real, login com TOTP, injeção de sessão e `X-Acting-Scope`). Ele mede o SPA servido em `http://localhost:8000/spa/`, roda uma execução por vez (limite de 60 req/min) e não envia nenhuma escrita à API. Blocos: `matriz`, `teclado`, `gaveta`, `contraste`, `anel`, `offline`, `c5`. Saídas: `teste-v2/super/resultado-<bloco>-<rotulo>.json` e PNGs na mesma pasta.
Exemplos (rodar a partir de `docs/esteira/2026-12-15-redesign-visual-interface/`, com `NODE_PATH` apontando para o puppeteer-core em `%LOCALAPPDATA%/Temp/ebi-captura/node_modules`):
- `node teste-v2/super/super.mjs --bloco teclado --email coordenadora2@ebi.test --rotulo coordenadora2`
- `node teste-v2/super/super.mjs --bloco matriz --email auxiliar2@ebi.test --atuando "papel=auxiliar;escopo=ebi:01m87428304e9fmf2d8xkbrabe" --rotulo auxiliar2`
- `node teste-v2/super/super.mjs --bloco offline --email chefe@ebi.test --atuando "papel=coordenadora_chefe;escopo=ebi:01m87428304e9fmf2d8xkbrabe" --rotulo chefe`

### C3: teclado e foco (coordenadora2, 1440x900 e 375x812)
| Verificação | Resultado |
|---|---|
| Tab real pela página inteira (45 paradas): nenhuma dentro de `inert` ou `aria-hidden`. Grupos fechados são pulados; Enter e Espaço abrem e fecham | OK |
| Ordem: Pular, Início, 3 gatilhos de grupo, conta, Recolher, Buscar, Atuando como, Tema, banner, 11 cartões, BODY, volta ao início | OK, segue a leitura visual |
| Paleta (Ctrl+K e clique): o foco vai ao campo, a armadilha de foco se mantém e Esc devolve o foco a "Buscar" | OK (O3 está correto neste build) |
| Item da barra ativado com Enter leva o foco ao h1 (`sr-only`, `tabIndex=-1`) | OK |
| Menu da conta: Esc devolve o foco ao gatilho. O link de pular funciona. Itens do trilho têm nome acessível | OK |
| Paleta: escolher uma tela com Enter leva o foco ao h1 | FALHA, ver S1 |
| Gaveta 375: foco inicial em "Início" (44 px), armadilha com 40 Tab e 10 Shift+Tab, Esc devolve o foco a "Abrir menu de navegação", seletor de contexto presente, Esc na paleta devolve o foco a "Buscar" | OK |
| Gaveta 375: escolher um item pelo teclado leva o foco ao h1 | FALHA, ver S2 |
| Fechar com clique um grupo que contém o foco | O foco cai em BODY. Observação, sem severidade |

Leitor de tela real (NVDA/VoiceOver): pendente, passo manual.

### C4: contraste composto sobre fundos reais (claro e escuro)
Medido no navegador com a cor efetiva (alfa composto sobre o fundo real de cada ancestral).
| Item | Claro | Escuro | Critério |
|---|---|---|---|
| Texto: Início (48 elementos), Sessões (122), Participantes (47), Vínculos (45), paleta (35), gaveta (19) | todos ≥ 4.5 | todos ≥ 4.5 | OK |
| Bordas de campo | 3.54 | 3.39 | OK (3:1) |
| Placeholder | 6.88 | 5.12 | OK |
| Anel de foco do menu lateral | 3.31 | 4.17 | OK |
| Link de pular | 8.35 | 8.32 | OK |
| Halo de foco `ring/50` (3 px) sobre o cabeçalho e sobre os cartões | 2.52 / 2.58 | 2.95 / 2.90 | FALHA, ver S3 |
| Borda do gatilho "Atuando como" em repouso: cabeçalho e gaveta | 1.19 e 1.96 | 1.39 e 2.07 | Aviso, ver S4 |

"Atuando como" e Tema ganham borda de 1 px na cor do anel quando focados, por isso passam no tema claro mesmo com o halo fraco.

### C1/M11: offline (chefe como coordenadora_chefe)
| Verificação | Resultado |
|---|---|
| Abrir a tela de presença de uma sessão e cortar a rede (`setOfflineMode`) | Sem tela em branco, sem erro não tratado, sem `alert`; o shell segue navegável |
| Voltar a rede | A tela volta a carregar (4 respostas recebidas) |
| Recarregar a página sem rede | Não há service worker (registro = -1). O portal não funciona offline e o desenvolvedor já tinha declarado isso. Informativo |
| Marcar presença com a rede desligada e sincronizar depois | NÃO APLICÁVEL ao portal: no ADR-0016, a presença offline com sincronização é do aplicativo da fase 3 (E13); a contingência do portal é o papel (RNF-03). `api.ts` sem diff |
| Registrar presença offline numa sessão aberta | PENDENTE: a sessão disponível estava "Encerrada" e eu não abro sessões, porque isso seria uma escrita |

### C5: Vínculos e Mesclagem (chefe)
- Vínculos: a aba Pedidos lista 1 linha e o botão Solicitar abre. O menu da linha mostra Aprovar, Recusar, Pedir documento e Revogar, o mesmo conjunto do HEAD, e Esc devolve o foco ao gatilho da linha.
- Mesclagem: 1 linha; o diálogo Mesclar não abre sem seleção.
- Nenhuma ação foi confirmada, então nenhuma escrita chegou à API.
- Resultado: OK.

### C6/C7: matriz multi-papel
Em todas as 9 execuções, todas as telas do menu abriram sem falha e sem nenhum 429. A lista de telas da paleta é exatamente igual à do menu, e "Atuando como" oferece "Todos os vínculos" mais só os escopos do próprio usuário.
| Usuário (atuando como) | `papeis` de `/me` | Itens do menu |
|---|---|---|
| coordenadora2 | coordenadora | 12 (Início, Sessões, Escalas, Minhas escalas, Equipes de escala, Meus dependentes, Participantes, Cadastro, Exceção, Mesclagem, Vínculos, Relatórios) |
| chefe (coordenadora_chefe). `/me` sem cabeçalho = 422 | coordenadora_chefe, coordenadora | os mesmos 12 |
| auxiliar (auxiliar) | coordenadora, auxiliar | 12 |
| auxiliar2 (auxiliar) | coordenadora, auxiliar | 12 |
| igreja | adm_igreja | Início, Sessões, Escalas, Equipes de escala, Meus dependentes, Participantes, Cadastro, Exceção, Equipe, Vínculos, Relatórios |
| setor / regional | adm_setor / adm_regional | Início, Sessões, Escalas, Meus dependentes, Participantes, Exceção, Equipe, Vínculos, Relatórios, Auditoria |
| super | super_admin | Início, Sessões, Escalas, Meus dependentes, Participantes, Cadastro, Exceção, Mesclagem, Equipe, Vínculos, Relatórios, Auditoria |
| responsavel | responsavel | Início, Meus dependentes, Vínculos |

Cada menu bate com a tabela de papéis de `ListaNav.tsx`, que não mudou em relação ao HEAD. Nenhum item aparece para quem não tem o papel: não há vazamento.
Observação pré-existente (não é regressão): o menu é filtrado pela união dos papéis (`usuario.papeis`), igual ao HEAD. Por isso auxiliar@ e auxiliar2@ atuando como Auxiliar ainda veem Escalas, Equipes de escala, Mesclagem e Relatórios, que vêm do papel coordenadora deles. Abrir essas telas nesse contexto retorna 403 da API (`/schedule-vacancies`, `/ebis/{id}/schedules`, `/ebis/{id}/equipes`, `/reports/attendance`), ou seja, o backend aplica o escopo e nenhum dado é exposto. A imagem `wiki-v2/12` mostra esse menu.

### C9: privacidade das capturas (`wiki-v2/`, 30 PNG)
Li 23 imagens: 02, 03, 04, 04b, 05, 07, 08, 11, 12, 13, 15, 16, 17, 18, 21, 22, 23, 24, 25, 26, 27, 28, 29. Os dados que aparecem são todos de seed:
- nomes com "(teste)" ou "(fictícia)" e e-mails `@ebi.test`;
- crianças "Patota …" (`ParticipanteSeeder.php`);
- "EBI Núcleo Bandeirante" e "Igreja do Núcleo Bandeirante" (`OrganizacaoSeeder.php`);
- códigos fictícios (GS6EQYPFV, PAF2JGFRX).
Fora isso: a imagem 27 (dispositivos) lista sessões do agente "node" do harness, sem IP; a imagem 18 (auditoria) não mostra nomes de pessoas; a imagem 26 mostra o termo-rascunho placeholder. Resultado: OK para as imagens lidas.
Não li 01, 01b, 09, 10, 14, 19 e 20 (login, MFA e telas de Início de outros papéis, geradas pelo mesmo harness com usuários de seed). O risco é baixo, mas ficam PENDENTE.

### C10: comparação com `referencias-visuais.md` (seção 9, critérios de aceite)
É uma avaliação qualitativa sobre as capturas, sem comparação de pixels, porque as referências não estão no repositório. Resultado: PARCIAL.
- Atendidos:
  - grupos rotulados na barra lateral;
  - trilho recolhível com tooltip em hover e em foco;
  - sem barra de rolagem visível em repouso na resolução 1366;
  - cabeçalho com trilha, busca com Ctrl+K e contexto;
  - KPIs com ícone em tile tingido;
  - tabelas com status de ponto e ações;
  - formulários em cartões com ícone, label e descrição;
  - empty state ("Tudo em dia") e `ui/skeleton.tsx` presentes;
  - paleta índigo com detalhe dourado;
  - contraste AA de texto (C4);
  - `prefers-reduced-motion` (M2 do testador).
- Sem dependência pesada nova: entram `cmdk`, duas fontes `@fontsource-variable` e `jest-axe` (só em dev).
- Nenhum trecho dos temas copiado: grep por `small-box`, `app-sidebar`, `nav-treeview`, `sidebar-mini`, `page-pretitle`, `adminlte`, `gentelella` e `apex` em `frontend/src` não achou nada.
- Desvios (estéticos ou decisões do plano, sem severidade):
  - o menu da conta fica no rodapé da barra, não no cabeçalho, como o plano decidiu;
  - o item ativo tem dois sinais (fundo e tile dourado), no limite do anti-padrão "múltiplos indicadores";
  - os KPIs não têm variação nem sparkline (opcional, "quando fizer sentido");
  - o h1 é `sr-only` e a trilha faz o papel de título visual;
  - ver também S5.

### Reconferência do relatório do testador
- B1: confirmado no código. `ui/button.tsx:26` (`default: "h-11 … md:h-10"`) e `ItemNav.tsx:39` (`h-9`/`h-11`) fazem o `md:h-10` sobreviver ao `twMerge`. O teste `AppShell.test.tsx:332` só verifica a classe `h-11` e por isso não pega o problema. Severidade minor.
- B2: confirmado. `Cabecalho.tsx:82,164,191` usa `size="sm"` / `"icon-sm"` (36 px). Atende ao WCAG 2.5.8, mas não ao V5b do plano. Severidade minor.
- O1: confirmado pela imagem 07 ("Participantes > Participantes").
- O2: não remedido (estético).
- O3: neste build o Esc da paleta volta para "Buscar", tanto com clique quanto com Ctrl+K. Comportamento correto.
- O4: confirmado. `AceitarConvite.test.tsx` não está rastreado (`??`) e é novo.

### Bugs encontrados (nenhum corrigido)
S1 (minor, código novo). Escolher uma tela na paleta não leva o foco ao h1.
- Reprodução (1440x900, coordenadora2):
  1. Focar "Buscar" e pressionar Enter.
  2. Digitar "Particip" e pressionar Enter.
  3. Conferir `document.activeElement`: é o botão "Buscar", mas deveria ser o h1 "Participantes".
- Causa: o `onCloseAutoFocus` do `PaletaComandos` devolve o foco ao gatilho depois que o `useEffect([tela])` do AppShell já focou o h1.
- Correção sugerida: quando houver navegação, chamar `preventDefault()` no `onCloseAutoFocus`.
- Arquivo de saída: `teste-v2/super/resultado-teclado-coordenadora2.json`.

S2 (minor, pré-existente no HEAD). Na gaveta (375 px), escolher um item pelo teclado devolve o foco ao botão "Abrir menu de navegação", não ao h1.
- Causa: o `onCloseAutoFocus` padrão do Radix Sheet roda depois do foco no h1.
- Arquivo de saída: `resultado-gaveta-coordenadora2.json`.

S3 (minor, padrão pré-existente). O halo de foco `ring/50` dos controles shadcn (botões, cartões de atalho, campos) fica abaixo de 3:1.
- Valores medidos: claro 2.52 a 2.58; escuro 2.90 a 2.95 (WCAG 1.4.11 / 2.4.13).
- O HEAD tinha o mesmo padrão com #9333ea/50, cerca de 2:1. Portanto houve melhora, mas o valor ainda não atinge o critério.
- Arquivo de saída: `resultado-anel-coordenadora2.json`.
- Correção sugerida: `ring` sem alfa, ou `outline` sólido de 2 px.

S4 (minor/aviso). O gatilho "Atuando como" em repouso tem borda de 1.19:1 (claro) e 1.39:1 (escuro) no cabeçalho.
- A WCAG 1.4.11 só exige 3:1 quando a borda é o único indicador do controle. Aqui o texto e o chevron identificam o controle, então é aviso, não reprovação.
- Arquivo de saída: `resultado-contraste-coordenadora2.json`.

S5 (minor, código novo). O `StatusBadge.tsx` (novo) não mapeia as situações de escala `sem_escala`, `abaixo_do_minimo` e `aguardando_aprovacao`.
- Elas caem no fallback `outline`, com ponto neutro.
- Na tela Escalas (imagem `wiki-v2/04`), "Abaixo do mínimo" aparece igual a "Sem escala", sem o tom de alerta.
- O texto continua legível e a cor nunca é o único sinal, então não há falha de acessibilidade. Só a semântica visual fica abaixo do pedido pela spec (variantes por estado).
- Reprodução: abrir Escalas como chefe@ no período 16/12/2026 a 15/01/2027, sessão de 18/12.

### Pendente (não aprovado)
- C1: registro de presença offline numa sessão aberta. A sincronização offline não se aplica ao portal (ADR-0016, fase 3).
- C3: leitor de tela real.
- C9: imagens 01, 01b, 09, 10, 14, 19 e 20 não foram lidas.
- C10: comparação lado a lado com as referências (só fiz a avaliação qualitativa).
- O2: não foi remedido.

### Passos manuais para o usuário
- Teste com o hardware sem rede (Wi-Fi desligado) na tela de presença de uma sessão aberta. O resultado esperado é uma mensagem de erro clara e nenhuma tela em branco.
- Teste de navegação com NVDA ou VoiceOver: anúncio do h1 após navegar, grupos recolhíveis, paleta.
- Rebuild do SPA servido (`npm run build`) e restart do serviço, apenas se quiser validar um build novo. Não fiz nenhum dos dois.

### Comandos sugeridos (não executados por mim)
- `cd frontend && npx vitest run src/components/layout src/components/StatusBadge.test.tsx` (testes diretamente afetados)
- `cd frontend && npm test` (suíte completa do frontend)
- `cd backend && php artisan test` (suíte do backend; o redesign não toca no backend)

### Veredito
READY. Não há blocker nem major. Os critérios de escopo e permissão (C5 a C7) passam, sem vazamento de menu, de contexto ou de dados. O contraste de texto passa nos dois temas, e o teclado e a armadilha de foco funcionam. Recomendo corrigir S1 e S3 antes do release, por serem baratos e de acessibilidade; S2, S4, S5, B1 e B2 podem ficar para depois. Os itens da lista "Pendente" seguem sem aprovação.
