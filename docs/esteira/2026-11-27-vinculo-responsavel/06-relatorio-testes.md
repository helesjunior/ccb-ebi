# Relatório de testes

Intervalo testado: `f62375c..HEAD` (`722b0cf`), branch `feat/vinculo-responsavel`. Os casos `[COMPLEXO]` estão com o super-testador; abaixo eles aparecem só com o resultado da suíte automatizada, sem análise.

## Veredito: APROVADO COM RESSALVAS

Os testes, o lint, o build, o pint, o phpstan e o contrato passam. Todos os critérios de aceite verificáveis por API foram exercitados com a aplicação rodando (PostgreSQL e Redis do compose) e se comportaram como a história pede. As ressalvas são de higiene do commit `722b0cf`, não de comportamento:

1. **`backend/ebi` foi versionado.** É um banco SQLite de 12 KB (cabeçalho `SQLite format 3`), fora do escopo e sem regra no `.gitignore`. Precisa sair do branch antes do merge.
2. **Literal de um teste antigo alterado.** Em `VinculoResponsavelTest.php:73`, o motivo `'Pedido do responsÃ¡vel'` virou `'Pedido do responsÃƒÂ¡vel'` (bytes `C3 83 C2 A1` → `C3 83 C6 92 C3 82 C2 A1`). É dupla codificação no commit "pint". O teste continua passando e nenhuma asserção ficou mais fraca, mas a mudança é ruído fora do escopo.
3. **Frase imprecisa no wiki.** `Fluxo-do-responsavel.md` §1 diz "A resposta é sempre 'Pedido enviado'", mas a tela também mostra 409, 422 e 429 (descritos nas dúvidas frequentes). Ajuste de texto, para o humano decidir.

## Critérios de aceite

| CA | Situação | Evidência |
|---|---|---|
| CA1 | atendido | API ao vivo: `6hvj-p396f` com a data certa → `202 {"status":"enviado"}`; o pedido aparece em `GET /guardian-requests` com nome e matrícula e `GET /me/participants` devolve `{"data":[]}`. Testes B1, B2, F1 e F11 |
| CA2 | atendido | Ao vivo: data errada → 202 com o mesmo corpo; `7K2M9QXA0` → 422 `matricula_invalida` "Matrícula inválida. Confira os 9 caracteres."; `["x"]` → 422 `validation_failed`. A auditoria `vinculo.pedido_sem_correspondencia` foi gravada com `metadados_minimizados = []` e escopo nulo. Testes B3 a B6 e F2 |
| CA3 | atendido | Ao vivo: repetição → 409 `pedido_em_aberto`; depois de aprovado → 409 `vinculo_ja_aprovado`. Testes B7 a B9, B10a, B10b (mãe e pai pela coordenadora → 201 e 201) e F3 |
| CA4 | atendido | Ao vivo: a 11ª chamada da conta → 429; em seguida `POST /me/participants` → 429 com `Retry-After: 3555` e nada gravado ("Caio" com count 0). Testes B12 a B14, B29, B30 e F4 |
| CA5 | atendido | Ao vivo: `POST /me/participants` → 201, matrícula `R2FMC28ZN`, `igreja_referencia_id` igual à igreja do EBI e vínculo `pendente` com `solicitado_como = responsavel`; sem `tipo_relacao` → 422. Testes B15, B16, B27, B31, F5 e F6 |
| CA6 | atendido (automatizado) | B17, B18, B19, B33 e B34 passam (B17, B18, B33 e B34 são `[COMPLEXO]`). Não exercitei ao vivo: o seed tem um só EBI ativo |
| CA7 | atendido | `ListaNav.tsx`: `responsavel` saiu de `CADASTRO`. O teste F7 cobre os seis papéis |
| CA8 | atendido | Ao vivo: alvo = o próprio pedido → 422 `vinculo_assumido_invalido`; `assumir_vinculo_id` com `recusar` → 422 `validation_failed`; aprovar com V0 → 200. Depois: V0 com `fim=2026-11-30` e `validacao=aprovada`; log `revogacao/recusada` com o `usuario_id` da coordenadora; `vinculo.decidido` com `assumiu_vinculo_id`; a criança aparece em `/me/participants`. Testes B22 a B26, F8 a F10 e F13 |
| CA9 | atendido | Ao vivo: a coordenadora com `{}` → 403 `acesso_negado` (não 422). Testes B20, B21, B28 e F12 |
| CA10 | atendido | `Fluxo-do-responsavel.md` §1 descreve Vínculos → Pedir vínculo e referencia `images/29-pedir-vinculo.png`, que existe e mostra a aba com "Pedido enviado…". O Mapa das telas e Participantes não listam mais o responsável no Cadastro assistido. O aviso diz "não pode ser desfeita no sistema", sem prometer correção. O link para `Fluxo-do-responsavel` está sem `.md`. Ressalva 3 acima |
| CA11 | atendido | Ao vivo: o responsável com PDF válido → 403 `acesso_negado` e nenhum participante "Davi" gravado. Teste B35 também confere o `Storage` e o caminho da coordenadora (201) |

## Casos de teste

| ID | Resultado | Comando / evidência |
|---|---|---|
| B1, B2, B4–B9 | passou | `pest --filter='PedidoVinculoMatricula\|CadastroDependente\|VinculoResponsavel\|ListarVinculos\|CadastroAssistido'` → `88 passed (400 assertions)` |
| B10a, B10b | passou | idem (`VinculoResponsavelTest`) |
| B15, B16, B21, B27, B31 | passou | idem. B16 cobre as 7 variações mais o EBI inativo, incluindo `tipo_relacao` ausente |
| B19, B22, B24, B25 | passou | idem |
| B3, B12, B13, B14, B17, B18, B20, B23, B26, B28–B30, B32–B35 `[COMPLEXO]` | passou na suíte (sem análise minha) | com o super-testador |
| F1–F6 | passou | `npx vitest run` → `Test Files 14 passed (14)`, `Tests 88 passed (88)` (`PedirVinculo.test.tsx`) |
| F7 | passou | `ListaNav.test.tsx`, "Cadastro assistido nao aparece para o responsavel" |
| F8–F13 | passou | `Vinculos.test.tsx`. F9 usa uma lista com um vínculo **com** conta em vez de uma lista vazia. É mais forte que o plano: falharia se a tela abrisse o diálogo sem filtrar `usuario_id === null` |
| D1 | conferido | leitura dos três arquivos do wiki e da captura (ver CA10) |
| C1 | passou | `python scripts/check-endpoints.py` → `OK: 119 operações alinhadas.` `EXIT=0` |
| Suíte backend completa | passou | `php -d memory_limit=1G vendor/bin/pest` → `848 passed (3046 assertions)` em 611,87 s |
| Lint frontend | passou | `npm run lint`: código de saída 0, só avisos antigos (`set-state-in-effect`, `only-export-components`) |
| Build frontend | passou | `npm run build`: `✓ built in 1.73s` (o aviso de chunk acima de 500 kB já existia) |
| pint / phpstan | passou | `vendor/bin/pint --test`: `PASS 570 files`; `phpstan analyse`: `[OK] No errors` |
| Migração | passou | `migrate:fresh --seed` em PostgreSQL 17 (banco descartável `ebi_tst_vinculo`) sem erro; a coluna `solicitado_como` foi usada ao vivo |

**Teste antigo:** nenhum foi removido. A única linha alterada num teste existente é a da ressalva 2.

**Código fora do escopo no diff:** `backend/ebi` (ressalva 1). O resto do diff corresponde às tarefas T1 a T13.

## Entregue e quebrado

Nada quebrado. Saídas reais do smoke test ao vivo (PHP embutido e PostgreSQL, responsável `responsavel@ebi.test` com escopo `ebi` e coordenadora do mesmo EBI):

```
== 1 matricula certa (minusc+hifen)   HTTP/1.1 202 Accepted  {"status":"enviado"}
== 2 repetido                         HTTP/1.1 409 Conflict  ... "code":"pedido_em_aberto"
== 3 data errada                      HTTP/1.1 202 Accepted  {"status":"enviado"}
== 4 matricula invalida               HTTP/1.1 422 ... "detail":"Matr\u00edcula inv\u00e1lida. Confira os 9 caracteres.","code":"matricula_invalida"
== 5 matricula array                  HTTP/1.1 422 ... "code":"validation_failed"
== 6 coord corpo vazio                HTTP/1.1 403 Forbidden ... "code":"acesso_negado"
== 9 me/participants ok               HTTP/1.1 201 Created ... "matricula":"R2FMC28ZN" ... "validacao":"pendente","solicitado_como":"responsavel"
== 10b assisted resp pdf valido       HTTP/1.1 403 Forbidden ... "code":"acesso_negado"
== 14 assumir alvo invalido (o proprio) HTTP/1.1 422 ... "code":"vinculo_assumido_invalido"
== 15 assumir com recusar             HTTP/1.1 422 ... "code":"validation_failed"
== 16 aprovar assumindo V0            HTTP/1.1 200 OK ... "validacao":"aprovada"
== 18 me/participants resp            HTTP/1.1 200 OK {"data":[{"id":"01m8p8ds4gsx36w1ssp946wbh6","matricula":"6HVJP396F",...}]}
== 19 repetir apos aprovado           HTTP/1.1 409 Conflict ... "code":"vinculo_ja_aprovado"
laço (chamadas 9 a 18):               202 202 429 429 429 429 429 429 429 429
== 20 cadastro apos limite            HTTP/1.1 429 Too Many Requests  Retry-After: 3555
V0 fim=2026-11-30 validacao=aprovada
[{"tipo":"revogacao","status":"recusada","usuario_id":"01m8p89y8k1wy1gzcftg2a5j36","motivo":"Assumido pelo v\u00ednculo 01m8p8fz803d4x18f2at6qqd2g"}]
vinculo.pedido_sem_correspondencia [] escopo=
vinculo.decidido {...,"decisao":"aprovar","assumiu_vinculo_id":"01m8p8ds6vkyy85t39e87htt13"} escopo=ebi:01m8p89ypyw1fwnfncv4krxm6k
Davi: 0 Caio: 0
```

A primeira chamada sem correspondência (item 10, PDF com conteúdo JSON) recebeu 422 `validation_failed` de tipo de arquivo antes do 403. O 403 do CA11 fica no controller, depois da validação da request. Com evidência válida, o resultado é o 403 esperado (10b). O CA11 não pede 403 para corpo inválido.

## Não verificado

- **A tela no navegador.** Não abri o SPA: a aba Pedir vínculo, o diálogo de aprovação, o menu sem Cadastro assistido e a troca de contexto (F12) estão cobertos só pelo vitest e pela captura 29. Vale um clique humano com `responsavel@ebi.test` / `senha123` e com a coordenação.
- **CA6 ao vivo:** o seed tem um só EBI ativo. O caso fica coberto só pela suíte (B17 a B19, B33 e B34).
- **`/me/ebis` com vários EBIs ao vivo:** pelo mesmo motivo, ao vivo só apareceu um EBI. B27 cobre o caso de dois ativos e um inativo.
- **O texto do wiki** (ressalva 3) e a leitura humana das mensagens.
- **Efeito colateral no ambiente de dev:** na primeira tentativa, o `artisan serve` ignorou as variáveis do contêiner e respondeu pelo banco de dev `ebi`. Lá houve um login de `responsavel@ebi.test` (token 231) seguido de logout (204). Isso deixou eventos de sessão e auditoria no banco de dev; nenhum dado de vínculo ou participante foi gravado nele. O banco descartável `ebi_tst_vinculo` foi apagado e os índices 9 e 10 do Redis ficaram com as chaves do limitador, que expiram em 1 hora.

## Escalar ao super-testador

- Os casos `[COMPLEXO]`, já com ele: B3, B12, B13, B14, B17, B18, B20, B23, B26, B28, B29, B30, B32, B33, B34 e B35. Todos passaram na suíte, sem análise minha.
- Não houve falha intermitente nem resultado sem explicação.
