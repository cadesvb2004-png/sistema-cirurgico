// Tarefas pontuais pedidas pelo doutor: cada uma roda uma vez só, pelo agendador, e guarda o resultado em pontual:<id>.
// Aqui não entra nome nem telefone: o lead é achado pelo horário exato de um fato da conversa e só vale se for um só.
const m = s => Date.parse(s), minuto = (t, s) => t >= m(s) && t < m(s) + 60000;
const PONTUAIS = [
  { id: '2412-convite', desde: m('2026-12-24T19:00:00Z'), ate: m('2026-12-24T20:56:00Z'), etapas: ['pan_solicitada'], pessoaAte: m('2026-12-23T21:05:00Z'),
    lead: l => l.pan?.enviadoEm === '2026-12-23T21:01:27.768Z',
    texto: 'Oi, {nome}! Você me disse que só consegue vir depois do dia 17. Será que você conseguiria vir na sexta-feira, dia 15/1, pela manhã?', convite: { d: '2027-01-15', outro: '2027-01-22' } },
  { id: '2412-valor', desde: m('2026-12-24T20:30:00Z'), ate: m('2026-12-24T20:56:00Z'), etapas: ['conversa'], pessoaAte: m('2026-12-23T21:00:00Z'),
    lead: l => minuto(l.ultimaMsgEm, '2026-12-23T20:57:00Z'), ultima: x => x.tipo === 'text' && /^t[aá] bom/i.test(x.texto || ''),
    texto: 'Oi, {nome}! Desculpe, faltou responder sua pergunta. O nosso implante completo de 1 dente, já com a coroa e o provisório, fica em R$ 1.799,00 à vista no Pix. Para a coroa de porcelana, eu te confirmo o valor depois que o doutor analisar o seu caso. Consegue me mandar uma foto nítida da sua panorâmica por aqui?' },
  { id: '2412-perdido', desde: m('2026-12-24T19:00:00Z'), ate: m('2026-12-26T03:00:00Z'), etapas: ['novo', 'sem_resposta', 'conversa'], pessoaAte: Infinity,
    lead: l => minuto(l.ultimaMsgEm, '2026-12-24T10:37:00Z'), ultima: x => x.tipo === 'audio',
    perder: 'Outro · ENVIOU AUDIO POR ENGANO' },
];
module.exports = { PONTUAIS };
