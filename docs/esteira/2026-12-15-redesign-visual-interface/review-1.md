# Revisão 1: redesign visual da interface

Revisor: agente Reviewer da esteira, rodada 1 de 2.
Documentos revisados: `01-story.md`, `02-spec.md`, `03-plan.md`, `04-test-plan.md`.
Código conferido: `frontend/src/index.css`, `components/layout/AppShell.tsx`, `components/layout/ListaNav.tsx`, `components/ui/{button,badge,alert,dialog,sheet}.tsx`, `components/EstadoTabela.tsx`, `pages/Login.tsx`, `pages/Inicio.tsx`, `pages/Presenca.tsx`, os 14 arquivos `*.test.tsx`, `src/teste/setup.ts`, `vite.config.ts`, `package.json`, `components.json`, `.gitignore`, `CONTRIBUTING.md`.

As decisões do usuário (paleta índigo e ouro, símbolo próprio, gaveta lateral no celular, entrega única sem gate, Lexend + Source Sans 3) não foram questionadas. Esta revisão só olha se o plano é coerente com o código e se dá para executá-lo sem adivinhar.

## Resumo

A base do plano é boa. As telas quase só usam tokens semânticos, então trocar tokens em `index.css` e compor componentes novos é mesmo barato. Os testes existentes usam consultas semânticas e quase não dependem de classe. A F0 cria o teste do `AppShell` antes de mexer nele. O escopo fica restrito a `frontend/` e `docs/`, as fontes vêm empacotadas sem CDN, e a Presença offline aparece como fluxo crítico com teste manual sem rede. `pointer-fine:` existe no Tailwind 4.1+, e `backend/public/spa/` está no `.gitignore` da raiz, então o build padrão não suja o diff.

Como a execução é única e sem gate humano intermediário, uma ambiguidade vira palpite do desenvolvedor no meio da entrega. Encontrei 1 bloqueador e 4 problemas maiores que precisam de uma decisão escrita nos documentos antes da implementação.

---

## Bloqueadores

### B1. "Sair" está dentro do menu suspenso, e o teste do `AppShell` planejado na F0 não passa contra o código atual
- **Severidade:** blocker
- **Local:** `04-test-plan.md`, linha do `AppShell.test.tsx` ("'Sair' existe e fica fora da lista de navegação") e a observação "escrever o teste contra o comportamento atual, ver passar, depois redesenhar"; `01-story.md` CA13; `02-spec.md` §6 ("'Sair' separado por linha e cor própria"); `03-plan.md` 1.6.
- **Problema:** em `AppShell.tsx`, "Sair" é um `DropdownMenuItem variant="destructive"` dentro do `DropdownMenu` do `MenuUsuario`. O conteúdo do menu é um portal do Radix que só existe no DOM quando o menu está aberto. Na abertura da tela não há nenhum "Sair" no DOM, então a asserção "Sair existe" falha contra o comportamento atual, e a F0 manda justamente escrever o teste contra o comportamento atual e vê-lo passar. A spec também não diz se "Sair" sai do menu suspenso e vira um botão visível no rodapé (mudança de interação: um clique a menos) ou se continua no menu, só com separador e cor. O desenvolvedor teria de escolher sozinho, e as duas escolhas mudam o teste e o critério.
- **Correção sugerida:** decidir e escrever na spec §6 e no CA13 uma das duas opções.
  - (a) "Sair" continua no menu do usuário, com `DropdownMenuSeparator` e variante destrutiva. Nesse caso o teste abre o menu (`userEvent.click` no gatilho do usuário) e verifica que `menuitem` "Sair" existe e não está dentro do `nav` (`within(nav).queryByText('Sair')` nulo).
  - (b) "Sair" vira botão visível no rodapé do menu lateral, fora do `nav`. Nesse caso o teste da F0 cobre só o que existe hoje (Sair dentro do menu suspenso), e a asserção nova entra no passo 1.6, junto com a mudança, registrada como mudança de apresentação no `05-dev-notes.md`.

  Nas duas opções, separar no test-plan o que o teste da F0 verifica (comportamento atual) do que é acrescentado no 1.6.

---

## Problemas maiores

### M1. A barra lateral aparece hoje a partir de 768 px (`md:`), e o plano não manda trocar para 1024 px
- **Severidade:** major
- **Local:** `01-story.md` CA13 ("a partir de 1024 px"); `02-spec.md` §6 (desktop >= 1024, celular < 1024); `03-plan.md` 1.6.
- **Problema:** em `AppShell.tsx`, o `aside` usa `hidden md:flex`, o botão da gaveta usa `md:hidden` e o cabeçalho usa `md:px-8`. Ou seja, hoje a barra lateral aparece a partir de 768 px. O passo 1.6 diz só "aplicar o desenho da seção 6" e não menciona a troca de `md:` por `lg:`. Um desenvolvedor que "não altere props nem lógica" pode manter `md:`, e aí o CA13 e o checklist manual em 768 px não batem. Na direção contrária, a faixa de 768 a 1023 px (tablets) passa a usar a gaveta, uma mudança de apresentação que deveria estar registrada.
- **Correção sugerida:** no 1.6, escrever explicitamente que `md:flex`, `md:hidden` e o `md:` do preenchimento do cabeçalho e da `main` viram `lg:` (ou que se cria um breakpoint próprio com o mesmo valor). Registrar no ADR-0036 que a faixa de 768 a 1023 px usa a gaveta, e no checklist manual verificar 768 px (gaveta) e 1024 px (barra lateral).

### M2. Mudar o `role` padrão do `Alert` muda o que o leitor de tela anuncia e quebra testes existentes
- **Severidade:** major
- **Local:** `02-spec.md` §5.1, linha `alert.tsx` ("`role="alert"` só em erro/aviso urgente, `role="status"` nos demais"); `03-plan.md` 1.4 ("só acrescentar props/variantes, retrocompatível").
- **Problema:** `alert.tsx` define `role="alert"` fixo, e `{...props}` vem depois, então um `role` explícito vence. Há pelo menos 12 usos de `<Alert>` sem `role`, que hoje são anunciados como alerta: `Escalas.tsx:730`, `Inicio.tsx:256`, `Presenca.tsx:296`, `DadosForm.tsx:105` e `112`, `SegurancaMfa.tsx:181` e `198`, `PedirVinculo.tsx:126` (`data-testid="pedido-enviado"`), `Dispositivos.tsx:84`, `EquipesEscala.tsx:155`, `Privacidade.tsx:273` e `SenhaForm.tsx:126`. Vários testes usam `findByRole('alert')`: `PedirVinculo.test` (linhas 80, 92 e 102), `Dependentes.test:37`, `Escalas.test` (510 e 639) e `Vinculos.test:159`. Duas leituras quebram algo:
  - Se o `role` da variante `default` mudar, é mudança de comportamento de acessibilidade, o que contraria "não alterar comportamento".
  - Se um alerta existente migrar para `success`/`info` com `role="status"`, o caso do `pedido-enviado`, por exemplo, os testes com `findByRole('alert')` quebram.

  A spec e o passo 1.4 se contradizem: um pede mudar o papel, o outro pede só acrescentar.
- **Correção sugerida:** fixar na spec que as variantes `default`, `destructive` e `warning` mantêm `role="alert"`; que as variantes novas `success` e `info` usam `role="status"` por padrão; e que, ao migrar um `<Alert>` existente para uma variante nova, o desenvolvedor passa `role="alert"` explícito para preservar o anúncio atual, salvo decisão registrada no `05-dev-notes.md`. Incluir no `04-test-plan.md` um teste de `alert.tsx`: o padrão continua `alert`, as novas variantes usam `status`, e um `role` explícito sempre vence.

### M3. Destrutivo e variantes sólidas: o token `-foreground` não chega ao `@theme`, os primitivos continuam com `text-white` e o teste de contraste não cobre esses pares
- **Severidade:** major
- **Local:** `02-spec.md` §3.2 (define `--destructive-foreground` e `--success/warning/info-foreground`) e §3.4 (tabela de contraste); `03-plan.md` 1.3 e 1.4; `04-test-plan.md`, `contraste.test.ts`.
- **Problema:**
  1. `index.css` não tem `--destructive-foreground` nem `--color-destructive-foreground` no `@theme inline`. O 1.3 cita "`--color-success` etc.", mas não lista o mapeamento de `destructive-foreground`, `success-foreground`, `warning-foreground`, `info-foreground` e `*-soft`. Sem ele, classes como `text-destructive-foreground` ou `bg-success-soft` não são geradas, e o Tailwind não avisa.
  2. `button.tsx` (variante `destructive`) e `badge.tsx` (variante `destructive`) usam `text-white` com `dark:bg-destructive/60`. Com o novo destrutivo escuro `#FF9C94`, o resultado é texto branco sobre rosa a 60% do fundo, perto de 4,7:1, no limite. Isso ignora o `-foreground` escuro `#14131F` que a própria spec definiu. Também é cor bruta que o CA19 pretende eliminar.
  3. A tabela §3.4 e o `contraste.test.ts` não têm os pares `destructive-foreground` sobre `destructive`, `success-foreground` sobre `success`, `warning-foreground` sobre `warning` e `info-foreground` sobre `info`, nos modos claro e escuro. Esses pares são exatamente os das variantes sólidas de botão e selo. O CA8 exige "todo par texto/fundo dos tokens".
- **Correção sugerida:** no 1.3, listar o mapeamento completo no `@theme inline` (`--color-destructive-foreground`, `--color-success`, `--color-success-foreground`, `--color-success-soft`, e o mesmo para `warning`, `info`, `primary-soft` e `sidebar-*`). No 1.4, trocar `text-white` por `text-destructive-foreground` em `button.tsx` e `badge.tsx` e remover o `dark:bg-destructive/60`, porque o token escuro já é claro o bastante. Acrescentar os pares `X-foreground` sobre `X` (claro e escuro) à tabela §3.4 e ao `contraste.test.ts`.

### M4. Nomes de token customizados (`shadow-1/2/3`, tamanhos de fonte novos) não são reconhecidos pelo `cn` e sobreposições de classe ficam imprevisíveis
- **Severidade:** major (causa bug silencioso de estilo em toda sobreposição via `className`)
- **Local:** `02-spec.md` §3.5 (`--shadow-1`, `--shadow-2`, `--shadow-3`) e §5.1 (`card.tsx` com `shadow-1`, variante `interactive` com `shadow-2`); `03-plan.md` 1.2 e 1.3.
- **Problema:** os primitivos combinam classes com `cn` (pacote `cn` 0.5.2, com as mesmas regras do tailwind-merge v3; `button.tsx` usa `@/lib/utils`, com `twMerge`). O tailwind-merge só reconhece como grupo de sombra os tamanhos padrão (`shadow-xs/sm/md/lg/xl/2xl/none`). `shadow-1` é classificado como **cor de sombra**, então `cn('shadow-sm', 'shadow-1')` ou um `className="shadow-none"` passado a um `Card` com `shadow-1` não resolve o conflito: as duas classes ficam, e vence a que vier depois no CSS. O mesmo vale para tamanhos de fonte com nome próprio (por exemplo `text-lead`), que o merge trata como cor e que podem **apagar** uma classe `text-<cor>` legítima. Além disso, a afirmação do 1.2 está errada: são 13 primitivos que importam `cn` de "cn", e `button.tsx`, `ListaNav.tsx` e `Mesclagem.tsx` usam `@/lib/utils`.
- **Correção sugerida:** a mais simples é sobrescrever as chaves padrão do tema (`--shadow-xs`, `--shadow-sm`, `--shadow-md`, `--shadow-lg`, e para fonte `--text-sm`, `--text-base`, `--text-lg`, `--text-2xl` etc.) em vez de criar nomes novos. Assim as classes continuam `shadow-sm` e `text-lg`, e o merge funciona. A alternativa é usar nomes novos e configurar o merge (`extendTailwindMerge`/`createCn`) com os grupos `shadow` e `font-size`. Corrigir no 1.2 a descrição de quais arquivos usam qual `cn`.

---

## Sugestões e problemas menores

### S1. Contagem de testes errada: são 14 arquivos, não 16
- **Severidade:** minor
- **Local:** `01-story.md` CA2; `02-spec.md` §10; `03-plan.md` 0.1; `04-test-plan.md` (convenções).
- **Problema:** existem 14 `*.test.tsx`: RelatoriosFluxos, Relatorios, EquipesEscala, HistoricoPresencas, PainelAgenda, Dependentes, Participantes, Presenca, PedirVinculo, ListaNav, Vinculos, MinhasEscalas, Escalas e Inicio. Não existe `Login.test` nem `AppShell.test`. A baseline da F0 mitiga, mas "esperado 16" pode fazer o desenvolvedor procurar arquivos sumidos.
- **Correção:** trocar por 14, ou por "a contagem medida na F0".

### S2. A varredura de cores brutas (5.1) não pega todos os casos, e o CA19 não define exceções
- **Severidade:** minor
- **Local:** `03-plan.md` 5.1; `01-story.md` CA19; `02-spec.md` ("2 casos conhecidos").
- **Problema:** o regex da 5.1 não pega `text-white` (`button.tsx:14` e `badge.tsx:15`), `bg-black/50` (overlay em `dialog.tsx:42` e `sheet.tsx:38`) nem o `text-white` de `Presenca.tsx:360`. Também não cobre outras cores (`slate`, `gray`, `zinc`, `emerald`, `yellow`, `rose`) que podem aparecer no redesign.
- **Correção:** usar um regex mais amplo, por exemplo `\b(bg|text|border|ring|fill|stroke)-(white|black|slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)(-\d{2,3})?\b`, e declarar exceções explícitas no CA19, como o overlay `bg-black/50` (ou trocá-lo por um token `--overlay`).

### S3. Presença: os dois casos de cor bruta precisam virar variantes sem perder texto e ícone
- **Severidade:** minor
- **Local:** `03-plan.md` F3 (Presença); `Presenca.tsx:309` (`border-amber-500`, aviso de contingência offline) e `Presenca.tsx:360` (Badge "Elegível" com `bg-green-700 text-white`).
- **Correção:** citar no passo da F3 que o aviso de contingência vira `Alert variant="warning"` (mantendo o texto e o `role` atual, ver M2) e que "Elegível" vira `Badge`/`StatusBadge` `success`, mantendo o texto. Com isso o critério "cor não é o único sinal" fica comprovado nos estados offline.

### S4. `ITENS` não é exportado de `ListaNav.tsx`
- **Severidade:** minor
- **Local:** `02-spec.md` §6 e linha do Início em §5.4 ("ícone vindo de `ITENS`"); `03-plan.md` 1.8.
- **Problema:** `ListaNav.tsx` exporta `IdTela`, `GrupoNav`, `ItemNav` e `itensVisiveis`, mas não `ITENS`. `Inicio.tsx` já usa `itensVisiveis(papeis)`, e o ícone vem de `item.icone`.
- **Correção:** trocar por "ícone de `itensVisiveis` (como hoje)" para que ninguém exporte `ITENS` sem necessidade.

### S5. Comando exato do build com base `/`
- **Severidade:** minor
- **Local:** `03-plan.md` 1.1 ("usar o comando que o CONTRIBUTING.md e o vite.config.ts indicarem").
- **Problema:** o `CONTRIBUTING.md` não indica o comando. Em `vite.config.ts`, a base é `/` quando `VITE_OUT_DIR` termina em `dist`.
- **Correção:** escrever o comando. No PowerShell: `$env:VITE_OUT_DIR='dist'; npm run build; Remove-Item Env:VITE_OUT_DIR`. No bash: `VITE_OUT_DIR=dist npm run build`. Avisar que `frontend/dist` precisa continuar fora do commit.

### S6. Testes com Radix em jsdom
- **Severidade:** minor
- **Local:** `04-test-plan.md` (`AppShell.test.tsx` e testes de telas que trocarem `<select>` por `Select` do Radix).
- **Problema:** `src/teste/setup.ts` só carrega o jest-dom. Para abrir o `Select` do Radix (`SeletorEscopo`) em jsdom costuma ser preciso simular `hasPointerCapture`, `releasePointerCapture`, `scrollIntoView` e `ResizeObserver`. Como o jsdom não aplica CSS, a barra lateral fica sempre no DOM (`hidden lg:flex` não esconde nada), e a gaveta aberta acrescenta um segundo `nav` com os mesmos itens.
- **Correção:** no test-plan, prever esses polyfills em `setup.ts` (só se necessário, registrando no `05-dev-notes.md`) e o uso de `within(navLateral)` ou `within(dialogGaveta)` nas asserções sobre itens e foco.

### S7. Contradição na ordem das fases
- **Severidade:** minor
- **Local:** `03-plan.md`, linha 62 (F3 "pode correr em paralelo à F2") e linha 99 ("rodam em série; ordem recomendada F3 antes de F2 não é necessária").
- **Correção:** deixar uma frase só: "F2, F3 e F4 rodam em série nesta ordem; não dependem umas das outras."

### S8. Meta `theme-color` sem passo
- **Severidade:** minor
- **Local:** `02-spec.md` §10 (impacto cita `index.html` com `theme-color` por tema); `03-plan.md` não tem passo.
- **Correção:** acrescentar ao 1.3 ou 1.6: `<meta name="theme-color">` com `media="(prefers-color-scheme: ...)"`, atualizado pelo script anti-flash e pelo `TemaToggle` se o tema for escolhido manualmente. Ou retirar da spec.

### S9. Erro do Login "ligado ao campo"
- **Severidade:** minor
- **Local:** `04-test-plan.md` (testes do Login/`FormField`).
- **Problema:** o erro de credencial do `Login.tsx` (`ErroAlert`) é geral, não de um campo. Ligá-lo por `aria-describedby` a um campo específico seria inventar semântica.
- **Correção:** dizer que o erro geral continua um `Alert` anunciado (role atual preservado) e que `aria-describedby` só se aplica a erros de validação de campo (se houver).

### S10. Símbolo da marca e favicon
- **Severidade:** minor
- **Local:** `02-spec.md` §5.2 (`Marca`); `index.html` usa `/favicon.svg`.
- **Correção:** dizer se o favicon passa a usar o novo símbolo (opcional) para manter a identidade coerente na aba do navegador.

---

## Cobertura dos critérios de aceite

- G (gerais), F (fundação), N (navegação), M (módulos), A (acessibilidade), D (documentação): todos têm passo e verificação no plano.
- CA13 depende de B1 e M1.
- CA8 depende de M3.
- CA19 depende de S2.
- Os critérios de acessibilidade com teclado e leitor de tela ficam corretamente no checklist manual e no super-testador (S3 do test-plan), porque o jsdom não mede layout nem contraste.
- Offline/Presença: coberto por teste manual com a rede desligada e pela regra de não tocar na fila nem na sincronização. Basta acrescentar S3 desta revisão.

## Para a rodada 2

Na rodada 2 vou verificar só:
- B1: decisão sobre "Sair" e teste da F0 compatível com o código atual.
- M1: breakpoint `lg:` explícito no 1.6.
- M2: regra do `role` do `Alert`.
- M3: tokens `-foreground` no `@theme`, troca de `text-white` e pares no teste de contraste.
- M4: estratégia de nomes de sombra e fonte compatível com o `cn`.

VERDICT: CHANGES_REQUESTED
