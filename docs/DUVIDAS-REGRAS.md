# Dúvidas de regra para esclarecer com a empresa

Data: 23/12/2026. Estas dúvidas ficaram em aberto e o sistema ainda não decide por elas.
Cada uma diz o que o sistema faz hoje e o que precisa ser respondido.

## Decidido (não precisa perguntar)

- Enquadramento da conduta: **Art. 52** (como está no papel). O sistema já usa esse artigo na comunicação.
- Sindicância: **não pode haver mais de uma** para o mesmo caso.
- Conselho Disciplinar: **só depois da sindicância**.
  Situação do sistema: impedido no código (28/12/2026). O conselho exige sindicância **concluída**. O trâmite ocorre fora do sistema; aqui fica só o registro.

## A. Sindicância e conselho

1. A sindicância precisa estar **concluída** para o conselho ser instaurado, ou basta ter sido instaurada?
2. Se a sindicância concluir que **não há falta**, o caso encerra ali, sem conselho?
3. Uma sindicância **arquivada ou anulada** libera abrir outra no mesmo caso, ou o caso fica encerrado?
4. O conselho é aberto por **aluno** (como o sistema faz hoje) ou por **caso**, quando há vários alunos na mesma ocorrência?
   A sindicância hoje é por ocorrência. Isso é coerente com o regimento?
5. Quem pode **instaurar** a sindicância e o conselho (cargo)? Quem pode **presidir** o conselho e **conduzir** a sindicância?
6. Existem **prazos** para concluir a sindicância e o conselho? O sistema deve avisar quando vencerem?
7. Pode haver conselho **sem** sindicância em algum caso (por exemplo, falta gravíssima)? Se sim, quais?

## B. Afastamento cautelar (respondido pela empresa em 30/12/2026)

Implementado em 30/12/2026:

1. **Prazo:** 5 **dias letivos** (segunda a sexta, sem feriados nacionais, Sexta-feira Santa, 2 de julho nem dias não letivos cadastrados em Anos letivos). Uma única prorrogação, por mais 5 dias letivos.
2. **Quem decide:** Diretor PM (permissão `afastamentos.manage`, que só o Diretor PM e o administrador têm).
3. **Em que faltas:** só de **natureza eliminatória**: vale o motivo sugerido na comunicação ou algum enquadramento vigente do processo.
4. **Sem prejuízo pedagógico** ao aluno.
5. **Não é absolvição nem sanção:** não perde pontos e as faltas do período não são computadas. O sistema não tem ligação entre afastamento e faltas ou pontuação, e a portaria declara isso.
6. **Termina sozinho** ao fim do prazo (fechado ao abrir a ocorrência ou o painel, com auditoria). Pode-se acionar a prorrogação enquanto estiver em vigor.
7. **Pode ser aplicado sem sindicância** (depende de publicação; o afastamento é urgente).
8. **Responsáveis:** documento **impresso** (a portaria tem campo de ciência do responsável).

## C. Outras

1. Policial militar que é pai ou mãe de aluno: ele pode **atuar como militar** em ocorrência de outro aluno da mesma turma do filho?
   O sistema vai bloquear apenas no caso do **próprio filho**.
2. O **chefe de setor** deve ver quais telas e fazer quais ações? Quais setores existem e quem os chefia?
   O sistema deixa o administrador marcar as permissões de cada chefe, mas o ideal é partir de uma lista inicial.
3. A sessão cai após 30 minutos **sem uso** (decidido em 28/12/2026). Isso atrapalha o **registro de ocorrência em campo**? Há uso em tablet ou celular compartilhado?
4. O **brasão em alta resolução** (arquivo vetorial ou PNG grande). Hoje só temos 275x267.
