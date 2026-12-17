# Escalas

A escala diz **quem trabalha em cada sessão** e em qual função. Ela sai de uma **equipe de
escala**: cada coordenação tem a sua equipe de auxiliares, e a escala de uma sessão é montada a
partir de uma dessas equipes.

## As duas telas

| Tela | Para quê |
|---|---|
| **Equipes de escala** | Manter a equipe de auxiliares de cada coordenação |
| **Escalas** | Montar a escala de cada sessão e acompanhar a cobertura |
| **Minhas escalas** | O que a auxiliar vê da própria agenda |

## Equipes de escala

Menu **Participantes → Equipes de escala**.

![Equipes de escala](images/05-equipes-chefe.png)

- Cada card mostra a coordenação dona da equipe e quantas pessoas ela tem.
- **Só a dona da equipe** inclui ou retira membros. Outra coordenação que tente mexer recebe a
  recusa `nao_e_dona_da_equipe`.
- Uma auxiliar pode estar em **mais de uma** equipe — ela trabalha com mais de uma coordenação.
- A pessoa sem vínculo ativo com o EBI aparece marcada como **sem vínculo**; ela pode ser escalada,
  mas é sinal para o administrador regularizar o vínculo.

## Escalas

Menu **Participantes → Escalas**. Escolha o EBI e o período.

![Escalas do período](images/04-escalas-chefe.png)

Cada linha é uma sessão, com a **situação da escala**:

| Situação | Significa |
|---|---|
| **Sem escala** | Ninguém escalado ainda — ação **Montar** |
| **Abaixo do mínimo** | Tem equipe, mas falta coordenação ou auxiliar |
| **Completa** | Atingiu o mínimo calculado |
| **Aprovada** | A coordenação chefe aprovou |

### Montar a escala

1. Na linha da sessão sem escala, toque em **Montar**.
2. Informe a **estimativa de participantes**.
3. Escolha a **equipe** de onde vêm as pessoas.
4. Inclua as pessoas da equipe com a função de cada uma.

O sistema calcula a **equipe mínima** a partir da estimativa: quantas coordenações e quantos
auxiliares são necessários. A quantidade de participantes por auxiliar é um parâmetro do EBI.

### Ajustar a escala

Abra **Detalhe** na linha da sessão.

![Detalhe da escala](images/04b-escalas-chefe-detalhe.png)

No detalhe você vê e faz:

- **Equipe mínima** e o quanto já foi preenchido (ex.: `0/1 coord. · 2/3 aux.`).
- **Estimativa** de participantes — altere e **Salvar estimativa**.
- **Aprovar** a escala (só a coordenação chefe).
- A **lista de pessoas** com função, situação, **conflitos** e o botão **Retirar**.
- **Incluir da equipe do EBI**: escolha a pessoa e toque em **Incluir**.
- **Vagas desta escala** e **Abrir vaga**.
- **Vagas do EBI** e **Trocas pendentes**.

### Conflito de horário

Se a mesma auxiliar estiver escalada em duas sessões que se sobrepõem, o sistema marca o
**conflito** na linha da pessoa. A coordenação resolve retirando uma das escalas ou pedindo troca.

### Copiar de outra sessão

Quando a sessão anterior já tinha a escala certa, não é preciso remontar: dá para repetir a escala
de outra sessão do mesmo EBI.

1. Na linha da sessão **Sem escala**, toque em **Montar**.
2. Toque em **Copiar de outra sessão**.
3. Em **Copiar de**, escolha a sessão de origem — aparecem as sessões com escala das últimas 8
   semanas e dos próximos 30 dias; a coordenação vê as da própria equipe.
4. Toque em **Copiar escala**.

Vêm as pessoas e as funções da escala anterior, com a mesma estimativa e a mesma equipe. A escala
nova nasce **prevista** e ainda precisa de aprovação. Confirmações, trocas, vagas e presença **não**
vêm: são da sessão anterior.

Quem já não está elegível para a data da sessão nova fica de fora, e o aviso diz quantas pessoas:
"Escala copiada. 2 pessoas não foram copiadas porque já não estão elegíveis." A lista de quem
entrou aparece na própria escala. Sem nenhuma sessão para copiar, o botão não aparece.

### Desfazer a escala

Escala montada na sessão errada, ou com a equipe errada, pode ser desfeita inteira em vez de
corrigida pessoa a pessoa.

1. Abra **Detalhe** na sessão da escala (só sessão **prevista** ou **aberta**).
2. Toque em **Desfazer escala**.
3. A confirmação mostra o que sai: "Isto remove 4 pessoas, 1 troca pendente e 2 vagas abertas desta
   escala. Não dá para desfazer."
4. Confirme em **Desfazer escala**.

A sessão volta a **Sem escala** e pode receber outra escala. A escala **aprovada** também pode ser
desfeita — a aprovação não impede a correção. A sessão já **encerrada** (ou cancelada) não: a
equipe já trabalhou, e a presença não pode ser apagada por aqui.

O que sai não deixa linha na escala: a auditoria do EBI guarda o evento **Escala desfeita**, com
quem desfez, quando, e quantas pessoas, trocas, vagas e ofertas saíram.

### Pendências no Início

O **Início** traz o cartão **Pendências de escalas**, com o que espera por você nos próximos 30
dias (contados no fuso do seu EBI, não no horário de Brasília):

| Item | Para onde leva |
|---|---|
| "N escalas esperam sua aprovação" | **Escalas** |
| "N pedidos de troca para decidir" | **Escalas** |
| "N vagas com oferta para você escolher" | **Escalas** |
| "N sessões sem escala nos próximos 30 dias" | **Escalas** |
| "N escalas esperam sua confirmação" | **Minhas escalas** |
| "N vagas abertas em que você pode se oferecer" | **Minhas escalas** |

Só aparece o que é maior que zero; sem nada, o cartão diz "Nada pendente nas escalas". Cada número
conta o que você consegue resolver: "sessões sem escala", para a coordenação, só as equipes em que
ela é a responsável vigente hoje; e uma escala com várias vagas a escolher conta uma vez. Os itens
de gestão seguem o **contexto de atuação** escolhido: no contexto da igreja ou do EBI você vê as
pendências daquele território; como Super Admin, só as suas. O cartão não avisa o que é *novo*
desde a última visita — para isso é preciso abrir a tela.

## Quem aprova

| Ação | Quem |
|---|---|
| Montar, alterar e retirar pessoas da escala | Coordenação dona da escala, Admin da igreja |
| **Copiar** a escala de outra sessão | A mesma regra, na escala de origem |
| **Desfazer** a escala | A mesma regra, enquanto a sessão não aconteceu |
| **Aprovar** a escala | Coordenação chefe; sem chefe vigente, o Admin da igreja decide no lugar |
| Decidir troca | Coordenação chefe |
| Ver a escala do EBI | Administradores, coordenação, ministério local |

Copiar e desfazer exigem a mesma permissão de montar, e a coordenação que não é dona da escala
recebe a recusa `nao_e_dona_da_escala` — inclusive para copiar: ninguém lê os membros da equipe de
outra coordenação por esse caminho.

A regra de aprovação existe para o EBI não ficar sem adulto suficiente em uma sessão. Aprovar é
dizer "esta equipe é a que vai trabalhar".

## Vagas abertas

Quando falta gente, a coordenação pode **Abrir vaga** na escala, com observação e,
opcionalmente, a pessoa que a vaga substitui. A vaga aparece no painel **Vagas do EBI** e na tela
**Minhas escalas** dos auxiliares, que podem se oferecer.

Quem se ofereceu aparece **só para a coordenação dona da escala** — no painel do EBI vê-se apenas
a contagem. É uma proteção: ninguém fica exposto por ter se candidatado.

## Trocas

Depois de aprovada, a escala pode mudar por **troca**: a auxiliar pede troca em **Minhas escalas**,
indicando o motivo; a pessoa substituta aceita; a coordenação chefe **decide**. O histórico da
troca aparece em **Trocas pendentes** enquanto não for decidida.

Enquanto a troca está pendente, quem pediu pode desistir em **Minhas escalas**; veja
[Fluxo do auxiliar](Fluxo-do-auxiliar).

## Próximo passo

Auxiliares acompanham a própria agenda em [Fluxo do auxiliar](Fluxo-do-auxiliar).
