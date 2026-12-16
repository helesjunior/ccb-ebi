# Revisão 2: redesign visual da interface

Revisor: agente Reviewer da esteira, rodada 2 de 2 (última).
Escopo desta rodada: verificar só se B1 e M1 a M4 do `review-1.md` foram corrigidos de forma consistente em `01-story.md`, `02-spec.md`, `03-plan.md` e `04-test-plan.md`, e apontar bloqueadores novos que as correções tenham criado. Decisões do usuário e sugestões menores não foram reabertas.
Código conferido nesta rodada: `frontend/src/components/layout/AppShell.tsx`, `components/layout/ListaNav.tsx` (o `nav` com `aria-label="Navegação principal"`), `components/ui/{alert,button,badge,dropdown-menu}.tsx`, `src/index.css`, `src/lib/tema.ts`, `index.html`, `pages/Presenca.tsx` (linhas 294 a 405) e os imports de `cn` em `frontend/src`.

## Verificação dos itens do review-1

### B1. "Sair" e teste do `AppShell` na F0: CORRIGIDO
- Decisão escrita e igual nos quatro documentos: "Sair" continua no `DropdownMenu` do `MenuUsuario` (opção (a)). Está no CA13 (story), na spec §6, nos passos 0.5 e 1.6 do plano e na linha do `AppShell.test.tsx` no test-plan.
- O teste da F0 (passo 0.5) agora abre o menu (clique no gatilho), procura o `menuitem` "Sair" e confere `within(nav).queryByText('Sair')` nulo. Isso bate com o código atual. Com a gaveta fechada, o jsdom só tem um `MenuUsuario`, o do `aside`, que fica no DOM porque o jsdom não aplica `hidden`. Então o gatilho é único. O `nav` tem nome acessível ("Navegação principal"), e o `DropdownMenuItem` repassa `data-variant`. O teste passa contra o código atual.
- O test-plan separa o que é verificado na F0 do que entra no 1.6 (gaveta e foco, separador e variante destrutiva, `within(navLateral)`/`within(dialogGaveta)`). Os polyfills do Radix ficaram previstos.

### M1. Breakpoint `md:` para `lg:`: CORRIGIDO
- O passo 1.6 lista os cinco `md:` que existem hoje no `AppShell.tsx`: `aside ... md:flex`, botão da gaveta `md:hidden`, cabeçalho `md:px-8`, `main` `md:p-8` e `h1` `md:text-xl`. São exatamente as ocorrências do arquivo.
- A faixa de 768 a 1023 px com gaveta está registrada no CA13, na spec §6 e no ADR-0036 (pelo 1.6). O checklist M18 verifica 768 px (gaveta) e 1024 px (barra lateral).

### M2. `role` do `Alert`: CORRIGIDO
- A regra é a mesma na spec §5.1 e no plano 1.4. As variantes `default`, `destructive` e `warning` ficam com `role="alert"`, e `success`/`info` passam a `role="status"`. Um `role` explícito sempre vence, o que confere com `alert.tsx`, onde `{...props}` vem depois. Ao migrar um alerta para uma variante nova, o desenvolvedor passa `role="alert"` explícito.
- O test-plan inclui `alert.test.tsx` cobrindo os três casos e exige que os `findByRole('alert')` existentes continuem verdes.
- Conferi a aplicação na Presença (F3, S3). O aviso de contingência já tem `role="status"` explícito (`Presenca.tsx:309`). Ao virar `Alert variant="warning"` "mantendo o role atual", esse `role` continua vencendo o padrão, e o anúncio não muda.

### M3. Tokens `-foreground`, `text-white` e pares de contraste: CORRIGIDO
- O mapeamento completo no `@theme inline` está na spec §3.2 e no plano 1.3. Hoje o `index.css` não tem `--color-destructive-foreground`, e a correção o inclui.
- O passo 1.4 manda trocar `text-white` por `text-destructive-foreground` e remover `dark:bg-destructive/60` em `button.tsx` e `badge.tsx`. As duas classes existem hoje nesses arquivos.
- A checagem das classes no CSS gerado está no 1.4 e na seção Comandos do test-plan.
- Os pares sólidos `X-foreground` sobre `X` (claro e escuro) estão na tabela §3.4 e no `contraste.test.ts`. Fiz uma conta rápida com os valores da spec, e todos passam com folga:
  - destrutivo: cerca de 6,5:1 no claro e 9,1:1 no escuro;
  - primário escuro: cerca de 8,2:1.

  O teste deve ficar verde sem precisar ajustar tom.

### M4. Nomes de sombra e de fonte compatíveis com o `cn`: CORRIGIDO
- A spec §3.5 e o plano 1.3 decidem sobrescrever as chaves padrão (`--shadow-sm/md/lg`, `--text-xs/sm/base/lg/2xl/3xl`, com as respectivas `--line-height`). Também proíbem explicitamente `shadow-1/2/3` e `text-lead`/`text-titulo`. A spec §5.1 (`card`, `dialog`, `sheet`) já usa `shadow-sm/md/lg`.
- A descrição dos `cn` no 1.2 confere com o código. São 13 primitivos com `"cn"` (alert, badge, card, dialog, dropdown-menu, input, label, select, separator, sheet, table, tabs, tooltip). `button.tsx`, `ListaNav.tsx` e `Mesclagem.tsx` usam `@/lib/utils`.

## Bloqueadores novos

Nenhum.

## Observações (não bloqueiam; resolver durante a implementação e registrar em `05-dev-notes.md`)

São inconsistências pequenas que as próprias correções criaram. Cada uma tem uma leitura óbvia, que deixo escrita para o desenvolvedor não precisar adivinhar.

1. **"Sair" precedido de separador (B1).** A spec §6 diz "mantendo o `DropdownMenuSeparator` antes dele ... como hoje". No código atual, porém, o separador fica entre o rótulo do usuário e "Editar perfil", e "Sair" vem logo depois de "Editar perfil", sem separador próprio. O CA13 e a asserção do 1.6 ("Sair precedido de separador") exigem um separador imediatamente antes de "Sair". Leitura correta: no passo 1.6, acrescentar um `DropdownMenuSeparator` entre "Editar perfil" e "Sair". No teste, verificar que o irmão anterior do `menuitem` "Sair" tem `role="separator"`. É mudança de apresentação e não altera a interação.
2. **`lib/tema.ts` e o caso G4 do test-plan (efeito colateral da S8).** O plano 1.3 permite uma alteração mínima em `lib/tema.ts` para atualizar `<meta name="theme-color">`. O G4 do test-plan, por sua vez, espera `git diff` sem alterações nesse arquivo ("ou só formatação justificada"). Leitura correta: vale o plano 1.3. O G4 fica satisfeito se a chave `ebi.tema` e a lógica de `lerTema`/`aplicarTema`/`alternarTema` não mudarem, e a única adição for a atualização do `content` do meta, registrada em `05-dev-notes.md`. Se isso não for possível sem mexer na lógica, usar a saída já prevista no 1.3 (só as tags por `media`).
3. **Sombras no modo escuro (M4).** Se `--shadow-sm/md/lg` forem declarados com valores literais dentro do `@theme inline`, o Tailwind embute o valor na classe, e um `.dark { --shadow-sm: ... }` não terá efeito. Para a sombra mais sutil no escuro que a spec §3.5 pede, há duas saídas: declarar as sombras em `@theme` (sem `inline`) e sobrescrevê-las em `.dark`, ou apontar para variáveis próprias (`--shadow-sm: var(--sombra-1)`, com `--sombra-1` definido em `:root` e em `.dark`). Os nomes das classes continuam `shadow-sm/md/lg`, então a correção do M4 não muda.
4. **Anel de foco do botão destrutivo (M3).** A spec §5.1 manda remover `dark:focus-visible:ring-destructive/40` "se depender da opacidade antiga", mas o plano 1.4 não diz nada sobre isso. Qualquer das duas escolhas é aceitável, desde que o anel continue com 3:1 (CA24). A verificação fica com o S4 do test-plan.

## Conclusão

B1, M1, M2, M3 e M4 foram corrigidos de forma consistente nos quatro documentos e conferem com o código atual de `frontend/`. As correções não criaram nenhum bloqueador. As quatro observações acima têm uma leitura óbvia, já indicada, e não exigem nova rodada. O plano pode seguir para a implementação.

VERDICT: APPROVED
