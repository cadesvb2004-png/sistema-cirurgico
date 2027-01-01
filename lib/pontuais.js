// Tarefas pontuais pedidas pelo doutor: cada uma roda uma vez só, pelo agendador, e guarda o resultado em pontual:<id>.
// Aqui não entra nome nem telefone: o lead é achado pelo horário exato de um fato da conversa e só vale se for um só.
const m = s => Date.parse(s), minuto = (t, s) => t >= m(s) && t < m(s) + 60000;
const { noiteMensagem, perguntouEnxerto } = require('./madrugada.js');
const PERG = x => x.de === 'paciente' && /plano aceita/i.test(x.texto || '') && x.em >= m('2026-12-28T01:20:00Z') && x.em < m('2026-12-28T01:30:00Z');
const PLANO = { lead: l => l.ultimaMsgEm >= m('2026-12-28T01:20:00Z') && l.ultimaMsgEm < m('2026-12-28T04:00:00Z'), ultima: PERG };
const depoisDoPlano = c => { const p = c.msgs.find(PERG); return c.msgs.filter(x => x.de === 'clinica' && x.status !== 'failed' && p && x.em > p.em); };
const { dadosDaConversa } = require('./dados-paciente.js'), { createHash } = require('crypto');
const nomeEh = (l, h) => [l.nome, l.dadosLidos?.nome].some(x => createHash('sha256').update(String(x || '').trim().split(/\s+/)[0].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()).digest('hex').startsWith(h));
// Qualquer palavra do nome, pelo resumo: o nome não aparece aqui
const palavraEh = (...hs) => ({ test: t => String(t || '').toLowerCase().split(/[^a-z]+/).some(x => x && hs.includes(createHash('sha256').update(x).digest('hex').slice(0, 12))) });
const DATA = { desde: m('2026-12-28T01:30:00Z'), ate: m('2026-12-28T04:00:00Z'), pessoaAte: Infinity, lead: l => nomeEh(l, 'e6253cf99419') && l.ultimaMsgEm > m('2026-12-27T03:00:00Z') };
const PRECISA = x => x.de === 'paciente' && x.tipo === 'text' && x.em > m('2026-12-28T03:00:00Z') && perguntouEnxerto({}, x.texto) === 'enxertoprecisa';
const MERCADO_PAGO = { 1: 3.25, 2: 7.18, 3: 8.56, 4: 9.44, 5: 10.52, 6: 11.17, 7: 12.08, 8: 12.14, 9: 12.19, 10: 12.23, 11: 12.29, 12: 12.35, 13: 13.57, 14: 14.22, 15: 14.87, 16: 15.52, 17: 16.18, 18: 16.5 };
const PONTUAIS = [
  { id: '2412-convite', desde: m('2026-12-24T19:00:00Z'), ate: m('2026-12-24T20:56:00Z'), etapas: ['pan_solicitada'], pessoaAte: m('2026-12-23T21:05:00Z'),
    lead: l => l.pan?.enviadoEm === '2026-12-23T21:01:27.768Z',
    texto: 'Oi, {nome}! Você me disse que só consegue vir depois do dia 17. Será que você conseguiria vir na sexta-feira, dia 15/1, pela manhã?', convite: { d: '2027-01-15', outro: '2027-01-22' } },
  { id: '2412-valor', desde: m('2026-12-24T19:00:00Z'), ate: m('2026-12-24T20:56:00Z'), etapas: ['conversa'], pessoaAte: m('2026-12-23T21:00:00Z'),
    lead: l => minuto(l.ultimaMsgEm, '2026-12-23T20:57:00Z'), ultima: x => x.tipo === 'text' && /^t[aá] bom/i.test(x.texto || ''),
    texto: 'Oi, {nome}! Desculpe, faltou responder sua pergunta. O implante completo de 1 dente, já com a coroa definitiva de porcelana e o provisório, fica em R$ 1.799,00 à vista no Pix. Consegue me mandar uma foto nítida da sua panorâmica por aqui? O doutor analisa o seu caso e a gente segue com o agendamento.' },
  { id: '2412-perdido', desde: m('2026-12-24T19:00:00Z'), ate: m('2026-12-26T03:00:00Z'), etapas: ['novo', 'sem_resposta', 'conversa'], pessoaAte: Infinity,
    lead: l => minuto(l.ultimaMsgEm, '2026-12-24T10:37:00Z'), ultima: x => x.tipo === 'audio',
    perder: 'Outro · ENVIOU AUDIO POR ENGANO' },
  { id: '2412-caro', desde: m('2026-12-24T21:30:00Z'), ate: m('2026-12-25T01:00:00Z'), etapas: ['conversa'], pessoaAte: m('2026-12-24T21:23:00Z'),
    lead: l => minuto(l.ultimaMsgEm, '2026-12-24T21:23:00Z'), ultima: x => x.tipo === 'text' && /nesse valor/i.test(x.texto || ''), caro: true },
  { id: '2412-raiox', desde: m('2026-12-24T21:30:00Z'), ate: m('2026-12-25T01:00:00Z'), etapas: ['conversa'], pessoaAte: m('2026-12-24T21:39:00Z'),
    lead: l => minuto(l.ultimaMsgEm, '2026-12-24T21:39:00Z'), ultima: x => x.tipo === 'text' && /raio/i.test(x.texto || ''),
    // escreveu que está sem raio-X: a conversa volta para o pedido da panorâmica
    noite: c => ({ vistos: [...new Set([...(c.vistos || []).filter(x => x !== 'arquivo'), 'comecar', 'naotenho'])], ...(c.perfil ? { perfil: { ...c.perfil, exame: 'sem' } } : {}) }), perfil: { exame: 'sem' }, vez: 'naotenho',
    partes: ['Desculpe, {nome}, eu não tinha compreendido bem', { texto: 'Você quer que eu te envie, por aqui, um pedido para fazer o raio-X panorâmico na clínica Fenelon? Nossos pacientes têm 30% de desconto lá', botoes: [{ id: 'n|pedir', t: 'Sim, quero o pedido' }, { id: 'n|tenho', t: 'Já tenho o raio-X' }, { id: 'n|depois', t: 'Agora não' }] }] },
  // confere, com as últimas imagens recebidas, se a IA separa exame de outra coisa: só grava o tipo e o gasto, não manda nada a ninguém
  { id: '2412-imagens', desde: m('2026-12-24T21:50:00Z'), ate: m('2026-12-25T01:00:00Z'), imagens: 8 },
  { id: '2412-anuncio', desde: m('2026-12-24T23:10:00Z'), ate: m('2026-12-25T02:00:00Z'), etapas: ['conversa'], pessoaAte: m('2026-12-24T20:14:00Z'),
    lead: l => minuto(l.ultimaMsgEm, '2026-12-24T20:14:00Z'), ultima: x => x.tipo === 'text' && /^obrigad/i.test(x.texto || ''),
    texto: 'Oi, {nome}! O valor do anúncio é só do pino. Os R$ 1.799,00 no Pix já são o implante completo, com a coroa e o provisório. Ficou alguma dúvida?' },
  // recebeu o pedido minutos antes de o fechamento existir
  { id: '2412-fecho', desde: m('2026-12-24T23:20:00Z'), ate: m('2026-12-25T02:00:00Z'), etapas: ['pan_solicitada'], pessoaAte: m('2026-12-24T23:16:00Z'),
    lead: l => l.pan?.auto && minuto(m(l.pan.enviadoEm), '2026-12-24T23:17:00Z'), fecho: true },
  { id: '2412-setecentos', desde: m('2026-12-24T23:38:00Z'), ate: m('2026-12-25T02:00:00Z'), etapas: ['novo', 'conversa', 'sem_resposta'], pessoaAte: m('2026-12-24T23:34:00Z'),
    lead: l => minuto(l.criadoEmMs, '2026-12-24T23:34:00Z') || minuto(l.ultimaMsgEm, '2026-12-24T23:37:00Z'),
    texto: 'Oi, {nome}! Desculpe a confusão. O valor de R$ 700,00 do anúncio é só da cirurgia do implante, sem o provisório e sem a coroa. O valor de R$ 1.799,00 no Pix já é o implante completo, com a coroa e o provisório. Ficou alguma dúvida?' },
  // 24/12, 21h58: ligar o automático em todas as conversas que estão na etapa "Em conversa"
  { id: '2412-automatico', desde: m('2026-12-25T00:58:00Z'), ate: m('2026-12-25T06:00:00Z'), automatico: 'conversa' },
  // 25/12, 0h29: em que pergunta os leads param de responder (só contagens; o resultado deixa de aparecer depois de ate)
  { id: '2512-onde-param', desde: m('2026-12-25T03:30:00Z'), ate: m('2026-12-25T05:30:00Z'), levantar: true },
  // 25/12, 0h40: o que os leads fazem depois de receber o preço
  { id: '2512-depois-do-preco', desde: m('2026-12-25T03:40:00Z'), ate: m('2026-12-25T06:00:00Z'), levantar: 'preco' },
  // 25/12, 11h33: escolheu o Pix antes de existirem os próximos passos; manda a pergunta nova
  { id: '2512-proximos', desde: m('2026-12-25T14:33:00Z'), ate: m('2026-12-25T16:30:00Z'), etapas: ['novo', 'sem_resposta', 'conversa'], pessoaAte: m('2026-12-25T14:19:00Z'),
    lead: l => minuto(l.ultimaMsgEm, '2026-12-25T14:19:00Z'), ultima: x => /vista no pix/i.test(x.texto || ''), noite: () => ({}), vez: 'pgpix',
    partes: [{ texto: 'Quer saber quais são os próximos passos para você realizar o seu tratamento conosco?', botoes: [{ id: 'n|proximos', t: 'Sim' }, { id: 'n|fimja', t: 'Encerrar atendimento' }] }] },
  // 25/12, 11h38: só pode em fevereiro e ouviu que não tinha outro dia; manda a oferta de nova data
  { id: '2512-novadata', desde: m('2026-12-25T14:38:00Z'), ate: m('2026-12-25T17:30:00Z'), etapas: ['novo', 'sem_resposta', 'conversa'], pessoaAte: m('2026-12-25T14:38:00Z'),
    lead: l => minuto(l.ultimaMsgEm, '2026-12-25T14:35:00Z'), ultima: x => /fevereiro/i.test(x.texto || ''),
    noite: c => ({ vistos: [...new Set([...(c.vistos || []), 'agendaoutro'])], ...(c.perfil ? { perfil: { ...c.perfil, q: 'fim' } } : {}) }), vez: 'agendaoutro',
    partes: [{ texto: 'Sobre fevereiro: o próximo atendimento do doutor é no dia 8/1. Se essa data não servir, a gente pode procurar uma nova data. Gostaria de ver uma nova data?', botoes: [{ id: 'n|diaok', t: 'Dia 8/1' }, { id: 'n|outradata', t: 'Ver nova data' }] }] },
  // 25/12, 13h53: perguntou o preço da prótese de parafuso; manda a pergunta nova (qualprotese)
  { id: '2512-qualprotese', desde: m('2026-12-25T16:53:00Z'), ate: m('2026-12-25T21:00:00Z'), etapas: ['novo', 'sem_resposta', 'conversa'], pessoaAte: m('2026-12-25T16:53:00Z'),
    lead: l => minuto(l.ultimaMsgEm, '2026-12-25T16:49:00Z'), ultima: x => /pr[oó]tese de parafuso/i.test(x.texto || ''),
    noite: c => ({ vistos: [...new Set([...(c.vistos || []), 'qualprotese'])] }), vez: 'qualprotese',
    partes: ['Não entendi bem a sua dúvida', { texto: 'Você precisa fazer o implante completo, com o pino e a prótese, ou já tem os pinos (os implantes) e precisa só da prótese?', botoes: [{ id: 'n|completo', t: 'Implante completo' }, { id: 'n|soprotese', t: 'Só a prótese' }] }] },
  // 25/12, 14h20: leva para "Em negociação" quem já tinha recebido um orçamento da clínica; não manda nada a ninguém
  { id: '2512-negociacao', desde: m('2026-12-25T17:20:00Z'), ate: m('2026-12-26T03:00:00Z'), negociacao: true },
  // 25/12, 15h42: leva para "Conversa manual" quem o doutor já atendia pessoalmente; não manda nada a ninguém
  { id: '2512-manual', desde: m('2026-12-25T18:42:00Z'), ate: m('2026-12-26T03:00:00Z'), manual: true },
  // 25/12, 17h47: já recebeu a despedida de quem tem restrição e não tem avalista: leva para Perdido; não manda nada a ninguém
  { id: '2512-fora', desde: m('2026-12-25T20:47:00Z'), ate: m('2026-12-26T03:00:00Z'), fora: true },
  // 25/12, 18h12: já tinha dito a entrada e a parcela e parou em "quer que o doutor veja?": vai para Proposta e o celular avisa; não manda nada a ninguém
  { id: '2512-condicao', desde: m('2026-12-25T21:12:00Z'), ate: m('2026-12-26T03:00:00Z'), condicao: true },
  // 25/12, 19h59: quem está em PAN solicitada e já recebeu orçamento da clínica aparece também em "Em negociação"; não manda nada a ninguém
  { id: '2512-negpan', desde: m('2026-12-25T22:59:00Z'), ate: m('2026-12-27T03:00:00Z'), negociaPan: true },
  // 25/12, 19h15: tinha escolhido o boleto e recebeu a simulação de 2 implantes no Pix; corrige, espera o retorno e deixa a tarefa para dois dias depois
  { id: '2512-boletodois', desde: m('2026-12-25T22:15:00Z'), ate: m('2026-12-26T02:00:00Z'), etapas: ['novo', 'sem_resposta', 'conversa', 'contatar', 'negociacao'], pessoaAte: m('2026-12-25T22:15:00Z'),
    lead: l => l.ultimaMsgEm >= m('2026-12-25T22:12:00Z'), ultima: x => /^ok\b/i.test(x.texto || '') && minuto(x.em, '2026-12-25T22:13:00Z'),
    conversa: c => c.msgs.some(x => x.de === 'paciente' && minuto(x.em, '2026-12-25T22:12:00Z') && /simula.*2 implantes/i.test(x.texto || '')),
    noite: c => ({ vistos: [...new Set([...(c.vistos || []), 'boleto'])], q: 2, k: 0, e: 0, b: 0 }), vez: 'voltadepois',
    partes: n => ['Desculpe, {nome}, eu me enganei: mandei a simulação no Pix, e você tinha escolhido o boleto', n.textoPreco('boleto', 2, 0, 0, '').split(/\n\s*\n/).find(t => /^No boleto/.test(t)), 'Vou aguardar o seu contato depois que você falar com o avalista'],
    tarefa: { em: m('2026-12-27T13:00:00Z'), texto: 'Você conseguiu falar com o avalista?' } },
  // 25/12, 21h44: escolheu a forma de pagamento e encerrou antes de existir a despedida; agenda a mensagem de 24 horas
  { id: '2512-despedida', desde: m('2026-12-26T00:44:00Z'), ate: m('2026-12-26T20:00:00Z'), despedida: m('2026-12-26T00:30:00Z') },
  // 26/12, 14h58: mandou o nome completo e o nascimento; o doutor pediu para gerar e enviar o pedido da panorâmica
  { id: '2612-pedidopan4', desde: m('2026-12-26T17:58:00Z'), ate: m('2026-12-26T21:00:00Z'), pedidoPan: { de: m('2026-12-26T17:15:00Z'), ate: m('2026-12-26T17:59:00Z'), nome: /^j\w+( \w+)* m\w+/i } },
  // 27/12, 10h06: perguntou se dá para fazer o protocolo em 24 vezes; o doutor pediu para negociar uma entrada maior
  { id: '2712-24vezes', desde: m('2026-12-27T13:06:00Z'), ate: m('2026-12-27T16:00:00Z'), etapas: ['novo', 'sem_resposta', 'conversa', 'manual', 'atendente', 'contatar', 'negociacao', 'proposta', 'pan_solicitada'], pessoaAte: m('2026-12-27T13:07:00Z'),
    lead: l => /^f/i.test(l.nome || '') && l.ultimaMsgEm >= m('2026-12-26T14:00:00Z'), conversa: c => c.msgs.some(x => x.de === 'paciente' && x.em >= m('2026-12-26T14:00:00Z') && /\b24 ?(x|vezes|parcelas|boletos)|vinte e quatro/i.test(x.texto || '')), maisVezes: 24 },
  // 27/12, 10h16: não pode dar mais de R$ 2.500 de entrada e acha puxado: só agradece e fica à disposição (o doutor pediu uma mensagem só)
  { id: '2712-24vezesnao', desde: m('2026-12-27T13:18:00Z'), ate: m('2026-12-27T16:00:00Z'), etapas: ['novo', 'sem_resposta', 'conversa', 'manual', 'atendente', 'contatar', 'negociacao', 'proposta', 'pan_solicitada'], pessoaAte: m('2026-12-27T13:17:00Z'),
    lead: l => /^f/i.test(l.nome || '') && l.ultimaMsgEm >= m('2026-12-27T00:00:00Z'), conversa: c => c.msgs.some(x => x.noite === 'caromaisvezes') && !c.msgs.some(x => x.noite === 'caromaisvezesate'), maisVezes: 24, agradecer: true },
  // 27/12, 11h31: tocou em Agora não no pedido da panorâmica antes de existir a mensagem agendada; o doutor pediu para deixar agendado
  { id: '2712-pandepois', desde: m('2026-12-27T14:31:00Z'), ate: m('2026-12-27T20:00:00Z'), panDepois: m('2026-12-27T14:00:00Z') },
  // 27/12, 12h40: o doutor pediu para enviar o pedido de tomografia da arcada superior a quem está na conversa
  { id: '2712-tomo', desde: m('2026-12-27T15:41:00Z'), ate: m('2026-12-27T19:00:00Z'), pedidoTomo: { de: m('2026-12-27T14:40:00Z'), nome: /\bt\w{2,5}[sz]inha\b/i,
    texto: 'Olá, {nome}! Segue o seu pedido de tomografia da arcada superior.\n\nTemos convênio com a clínica Fenelon: nossos pacientes têm 30% de desconto, com unidades em todo o Distrito Federal.\n\nNão precisa imprimir, é só mostrar o pedido no celular. Para saber os horários de atendimento, recomendamos entrar em contato com a clínica: o telefone está no pedido.' } },
  // 27/12, 12h45: as mensagens de depois do pedido, iguais às da panorâmica, para quem recebeu o de tomografia
  { id: '2712-tomoseguir', desde: m('2026-12-27T15:46:00Z'), ate: m('2026-12-27T19:00:00Z'), seguirTomo: '2712-tomo' },
  // 27/12, 12h55: etiqueta em todos que já disseram ter o nome sujo e não ter avalista
  { id: '2712-nomesujo', desde: m('2026-12-27T15:56:00Z'), ate: m('2026-12-27T20:00:00Z'), nomeSujo: true },
  // 27/12, 17h53: quem encerrou às 17h17 precisa estar com a mensagem de 24 horas agendada
  { id: '2712-encerrou', desde: m('2026-12-27T20:50:00Z'), ate: m('2026-12-28T00:00:00Z'), encerrou: [m('2026-12-27T20:16:00Z'), m('2026-12-27T20:19:00Z')] },
  // 27/12, 22h26: perguntou qual plano a Fenelon aceita; se ficou sem resposta, vai a que o doutor ditou. As outras duas só contam se o sistema já tinha respondido
  { id: '2712-plano', desde: m('2026-12-28T01:30:00Z'), ate: m('2026-12-28T04:00:00Z'), etapas: ['novo', 'sem_resposta', 'conversa'], pessoaAte: m('2026-12-28T01:26:00Z'),
    ...PLANO, conversa: c => !depoisDoPlano(c).some(x => !['pessoa', 'naoentendi'].includes(x.noite)), noite: c => ({ vistos: [...new Set([...(c.vistos || []), 'fenelonplano'])] }), vez: 'fenelonplano',
    partes: n => noiteMensagem(n, 'fenelonplano', ['naotenho'], true).map(x => x.interativo || x) },
  { id: '2712-planoia', desde: m('2026-12-28T01:30:00Z'), ate: m('2026-12-28T04:00:00Z'), etapas: [], pessoaAte: Infinity, ...PLANO, conversa: c => depoisDoPlano(c).some(x => x.noite === 'ia') },
  { id: '2712-planooutra', desde: m('2026-12-28T01:30:00Z'), ate: m('2026-12-28T04:00:00Z'), etapas: [], pessoaAte: Infinity, ...PLANO, conversa: c => depoisDoPlano(c).some(x => !['ia', 'pessoa', 'naoentendi'].includes(x.noite)) },
  // 27/12, 22h32: escreveu a data de nascimento de um jeito que não dá para ler. A segunda linha só confere se a data certa já tinha vindo
  { id: '2712-data', ...DATA, etapas: ['novo', 'sem_resposta', 'conversa', 'manual', 'atendente', 'contatar', 'negociacao', 'proposta', 'qualificado', 'pan_solicitada'], conversa: c => !dadosDaConversa(c.msgs)?.nascimento,
    texto: 'Não consegui compreender a sua data de nascimento. Escreva dessa forma, com dia, mês e ano:\n\n27/12/2026' },
  { id: '2712-dataja', ...DATA, etapas: [], conversa: c => !!dadosDaConversa(c.msgs)?.nascimento },
  // Por que o pedido não andou sozinho: letras viram "a" e números viram "9"
  ...[['2712-olhar3', 'e6253cf99419']].map(([id, h]) => ({ id, ...DATA, ate: m('2026-12-28T06:00:00Z'), lead: l => !nomeEh(l, h) && l.ultimaMsgEm > m('2026-12-27T21:00:00Z'), conversa: c => c.msgs.some(x => x.de === 'paciente' && x.em > m('2026-12-28T00:00:00Z') && /\b\d\d\.\d\d\.\d{4}\b/.test(x.texto || '')), olhar: (c, l) => ({ etapa: l.etapa, plano: c.noite?.plano || '', manual: !!c.noite?.manual, nasceu: !!l.nascimento, pan: !!l.pan?.enviadoEm,
    falas: c.msgs.slice(-14).map(x => `${new Date(x.em).toISOString().slice(11, 19)} ${x.de[0]}${x.auto ? '*' : ''} ${x.tipo} ${x.noite || x.passo || ''} ${x.de === 'paciente' ? String(x.texto || '').slice(0, 50).replace(/\p{L}/gu, 'a').replace(/\d/g, '9') : ''}`) }) })),
  { id: '2812-temexame', desde: m('2026-12-28T03:00:00Z'), ate: m('2026-12-28T12:00:00Z'), temExame: true },
  // Pedido enviado depois da meia-noite: confere, sem mandar nada, se os próximos passos saíram
  { id: '2812-passospan', desde: m('2026-12-28T03:16:00Z'), ate: m('2026-12-28T12:00:00Z'), etapas: [], pessoaAte: Infinity, lead: l => Date.parse(l.pan?.enviadoEm || '') > m('2026-12-28T02:40:00Z'), conversa: () => true, olhar: (c, l) => ({ etapa: l.etapa, pan: l.pan.enviadoEm, plano: c.noite?.plano || '', magno: nomeEh(l, '3dbe0bee56a5'),
    falas: c.msgs.slice(-10).map(x => `${new Date(x.em).toISOString().slice(11, 19)} ${x.de[0]}${x.auto ? '*' : ''} ${x.tipo} ${x.noite || x.passo || ''} ${x.status || ''}`) }) },
  // 28/12, 1h51: proposta de tratamento programado às 8h. Antes, só confere se a conversa é uma só e se a proposta combina com ela
  { id: '2812-proposta-ver', desde: m('2026-12-28T04:50:00Z'), ate: m('2026-12-28T10:30:00Z'), propostaVer: m('2026-12-28T11:00:00Z') },
  // A proposta em si, às 8h. Se ela ou a clínica escreverem antes, não sai: o celular da clínica avisa
  { id: '2812-proposta', desde: m('2026-12-28T11:00:00Z'), ate: m('2026-12-28T11:45:00Z'), proposta: m('2026-12-28T04:54:00Z') },
  // 28/12, 6h37: marca quem já tem exame, solicitou exame ou agendou, nas conversas que já existem
  { id: '2812-sinais', desde: m('2026-12-28T09:30:00Z'), ate: m('2026-12-28T23:00:00Z'), sinais: true },
  // 28/12, 8h41: tira Chamar primeiro e Entrar em contato de quem tem nome sujo, não tem avalista e não pode pagar no Pix ou no cartão
  { id: '2812-sempagar', desde: m('2026-12-28T11:40:00Z'), ate: m('2026-12-28T23:00:00Z'), sinais: true },
  // 28/12, 8h53: tira de Entrar em contato quem o sistema pôs lá sem exame, sem prazo curto e sem pedido de raio-X
  { id: '2812-contatar', desde: m('2026-12-28T11:50:00Z'), ate: m('2026-12-28T23:00:00Z'), sinais: true },
  // 28/12, 12h28: número de não lidas no ícone do sistema; conta as que já estavam sem ler
  { id: '2812-naolidas', desde: m('2026-12-28T15:00:00Z'), ate: m('2026-12-29T03:00:00Z'), naoLidas: m('2026-12-25T03:00:00Z') },
  // 28/12, 14h05: conversas de hoje que ficaram emboladas; só tempos, tipos e assuntos, sem o que foi escrito
  { id: '2812-ritmo', desde: m('2026-12-28T17:00:00Z'), ate: m('2026-12-28T19:30:00Z'), levantar: 'ritmo', de: m('2026-12-28T03:00:00Z') },
  // 28/12: confere quais textos foram mudados na tela da Régua (só os nomes), porque eles valem no lugar dos do arquivo
  { id: '2812-textos', desde: m('2026-12-28T17:00:00Z'), ate: m('2026-12-28T23:00:00Z'), levantar: 'textos' },
  // 28/12, 19h30: o mesmo levantamento do ritmo, depois da espera de 15 segundos
  { id: '2812-ritmo2', desde: m('2026-12-28T22:30:00Z'), ate: m('2026-12-29T02:00:00Z'), levantar: 'ritmo', de: m('2026-12-28T17:00:00Z') },
  // 28/12, 15h28: perguntou se é necessário fazer enxerto e ouviu que fazemos; o doutor ditou a resposta certa. Só sai se ela não escreveu mais nada depois
  { id: '2812-enxerto', desde: m('2026-12-28T18:30:00Z'), ate: m('2026-12-28T23:00:00Z'), etapas: ['novo', 'sem_resposta', 'conversa', 'contatar', 'negociacao'], pessoaAte: m('2026-12-28T17:30:00Z'),
    lead: l => l.ultimaMsgEm > m('2026-12-28T17:30:00Z'), ultima: PRECISA, conversa: c => !c.msgs.some(x => x.noite === 'enxertoprecisa'), noite: c => ({ vistos: [...new Set([...(c.vistos || []), 'enxertoprecisa'])] }), vez: 'enxertoprecisa',
    partes: n => ['Desculpe, {nome}, agora entendi a sua pergunta', ...noiteMensagem(n, 'enxertoprecisa', n.exame ? ['tenho'] : [], true).map(x => x.interativo || x.texto)] },
  ...[0, 1, 2].map(i => ({ id: '2812-enxertover' + i, desde: m('2026-12-28T18:30:00Z'), ate: m('2026-12-28T23:00:00Z'), lead: l => l.ultimaMsgEm > m('2026-12-28T03:00:00Z') && (l.ultimaMsgEm > m('2026-12-28T18:00:00Z') ? 2 : l.ultimaMsgEm > m('2026-12-28T16:00:00Z') ? 1 : 0) === i, conversa: c => c.msgs.some(PRECISA),
    olhar: (c, l) => ({ etapa: l.etapa, manual: !!c.noite?.manual, falas: c.msgs.slice(-12).map(x => `${new Date(x.em - 3 * 3600000).toISOString().slice(11, 16)} ${x.de[0]}${x.auto ? '*' : ''} ${x.botao || x.noite || x.tipo}${PRECISA(x) ? ' PERGUNTA' : ''}`) }) })),
  // 28/12, 16h56: marcada na agenda antes de existir a confirmação automática; o doutor pediu para enviar a dela agora
  { id: '2812-confirmacao', desde: m('2026-12-28T19:56:00Z'), ate: m('2026-12-29T15:00:00Z'), etapas: ['agendado'], pessoaAte: Infinity, lead: l => minuto(l.etapaEm, '2026-12-28T19:54:00Z'), confirmar: true },
  // 28/12: follow-up por etapa: só conta quem receberia o quê, agora e na manhã seguinte, sem mandar nada
  { id: '2812-seguirver', desde: m('2026-12-28T20:20:00Z'), ate: m('2026-12-29T10:00:00Z'), seguirVer: [m('2026-12-28T20:20:00Z'), m('2026-12-29T12:00:00Z')] },
  // 28/12, 17h48: o doutor pediu para enviar o pedido de tomografia das duas arcadas a quem está na conversa
  { id: '2812-tomo2', desde: m('2026-12-28T20:50:00Z'), ate: m('2026-12-29T02:00:00Z'), pedidoTomo: { de: m('2026-12-25T03:00:00Z'), arcadas: true, nome: palavraEh('58ea4d453afc', 'e60894401f46', 'f850d59299f7', '35a093e38266'),
    texto: 'Olá, {nome}! Segue o seu pedido de tomografia das arcadas superior e inferior.\n\nTemos convênio com a clínica Fenelon: nossos pacientes têm 30% de desconto, com unidades em todo o Distrito Federal.\n\nNão precisa imprimir, é só mostrar o pedido no celular. Para saber os horários de atendimento, recomendamos entrar em contato com a clínica: o telefone está no pedido.' } },
  // Nenhum com o nome escrito assim: aceita as outras grafias. A segunda linha só procura, sem mandar nada: onde o nome aparece e o que falta
  { id: '2812-tomo3', desde: m('2026-12-28T20:50:00Z'), ate: m('2026-12-29T02:00:00Z'), pedidoTomo: { de: m('2026-12-20T03:00:00Z'), arcadas: true, nome: palavraEh('58ea4d453afc', 'e60894401f46', 'f850d59299f7', '35a093e38266', '3f1d1b6fe88b', '22c3c48bae51', '0fe48f455b7f', 'b9f04738e094', '5c97b89159ff', '4b2e71688773', 'b2c715b02a7d', '39e8d5cd81d6', '65969506b1e2', 'e668033c43e8', 'a1279abe03a3', '2ad6c3cb7260', 'f896f57bd01a'),
    texto: 'Olá, {nome}! Segue o seu pedido de tomografia das arcadas superior e inferior.\n\nTemos convênio com a clínica Fenelon: nossos pacientes têm 30% de desconto, com unidades em todo o Distrito Federal.\n\nNão precisa imprimir, é só mostrar o pedido no celular. Para saber os horários de atendimento, recomendamos entrar em contato com a clínica: o telefone está no pedido.' } },
  { id: '2812-tomover', desde: m('2026-12-28T20:50:00Z'), ate: m('2026-12-29T02:00:00Z'), procurar: palavraEh('58ea4d453afc', 'e60894401f46', 'f850d59299f7', '35a093e38266', '3f1d1b6fe88b', '22c3c48bae51', '0fe48f455b7f', 'b9f04738e094', '5c97b89159ff', '4b2e71688773', 'b2c715b02a7d', '39e8d5cd81d6', '65969506b1e2', 'e668033c43e8', 'a1279abe03a3', '2ad6c3cb7260', 'f896f57bd01a', 'a8c0808d025d', 'e24dd2210803', '211fbf30adcb', 'd6bfd93c45ee', 'de824f89741b', 'c2019a34914f', 'eaa994f95996', 'ef0bc16077ac', '8ca54a938093', 'e9e326d5f3b4', 'bb37067afeb4') },
  // 28/12, 17h52: ele tem plano, então o pedido vai assinado: o botão Assinar e enviar aparece na conversa
  { id: '2812-tomoassinar', desde: m('2026-12-28T20:55:00Z'), ate: m('2026-12-29T03:00:00Z'), assinarTomo: '2812-tomo3' },
  // 29/12: as 4 réguas com os leads de verdade: só lê e simula, sem mandar nada
  { id: '3012-reguaver8', desde: m('2026-12-30T14:00:00Z'), ate: m('2026-12-31T03:00:00Z'), reguaVer: true },
  { id: '3012-reguaver7', desde: m('2026-12-30T00:44:00Z'), ate: m('2026-12-31T12:00:00Z'), reguaVer: true },
  // 30/12, 0h17: o que falta para avisar a Meta (lib/meta-evento.js); só lê
  { id: '3012-metaevento', desde: m('2026-12-30T03:00:00Z'), ate: m('2026-12-31T12:00:00Z'), metaEvento: true },
  // 0h26: chave nova na Vercel; confere e cria o conjunto de dados da conta do WhatsApp (autorizado pelo Dr. Cádes)
  { id: '3012-metaconjunto', desde: m('2026-12-30T03:00:00Z'), ate: m('2026-12-31T12:00:00Z'), metaEvento: true, criar: true },
  { id: '3012-chavenova1', desde: m('2026-12-30T03:32:00Z'), ate: m('2026-12-31T12:00:00Z'), chaveNova: m('2026-12-30T03:27:00Z') },
  { id: '3012-chavenova2', desde: m('2026-12-30T04:30:00Z'), ate: m('2026-12-31T12:00:00Z'), chaveNova: m('2026-12-30T03:27:00Z') },
  { id: '3012-chavenova3', desde: m('2026-12-30T11:00:00Z'), ate: m('2026-12-31T12:00:00Z'), chaveNova: m('2026-12-30T03:27:00Z') },
  // 30/12, 7h41: orçamento mandado à mão às 5h55 e nenhum lembrete; só lê
  { id: '3012-maover', desde: m('2026-12-30T10:00:00Z'), ate: m('2026-12-31T12:00:00Z'), maoVer: m('2026-12-30T06:00:00Z') },
  { id: '3012-maover-p', desde: m('2026-12-30T10:00:00Z'), ate: m('2026-12-31T12:00:00Z'), maoVer: m('2026-12-28T03:00:00Z'), nome: palavraEh('ccf54874c87e') },
  { id: '3012-seguirhoje', desde: m('2026-12-30T12:35:00Z'), ate: m('2026-12-31T03:00:00Z'), seguirHoje: m('2026-12-30T03:00:00Z') },
  { id: '3012-seguirhoje2', desde: m('2026-12-30T22:25:00Z'), ate: m('2026-12-31T03:00:00Z'), seguirHoje: m('2026-12-30T03:00:00Z') },
  { id: '3012-maover2', desde: m('2026-12-30T10:50:00Z'), ate: m('2026-12-31T12:00:00Z'), maoVer: m('2026-12-30T06:00:00Z') },
  // 30/12, 9h: acabou a promoção da maquininha; taxas do app da PagBank no botão Taxas e na Tabela de valores
  { id: '3012-taxas', desde: m('2026-12-30T12:00:00Z'), ate: m('2026-12-31T12:00:00Z'), taxas: { de12: 7.98, debito: 2.39, credito: { 1: 4.99, 2: 9.9, 3: 11.28, 4: 12.64, 5: 13.97, 6: 15.27, 7: 16.55, 8: 17.81, 9: 19.04, 10: 20.24, 11: 21.43, 12: 22.59, 13: 23.73, 14: 24.85, 15: 25.95, 16: 27.02, 17: 28.08, 18: 29.12 } } },
  // O cartão da tabela (R$ 800) rendia menos que o Pix (R$ 700) em 12x: 12 x R$ 76, a mesma parcela do atendimento
  { id: '3012-tabela', desde: m('2026-12-30T12:00:00Z'), ate: m('2026-12-31T12:00:00Z'), preco: { key: 'preco_implante_unitario_cartao', de: 800, para: 912 } },
  // Preço único para todas as bandeiras: 12 x R$ 77
  { id: '3012-tabela2', desde: m('2026-12-30T12:00:00Z'), ate: m('2026-12-31T12:00:00Z'), preco: { key: 'preco_implante_unitario_cartao', de: 912, para: 924 } },
  // 30/12, 17h: taxas do Mercado Pago (R$ 6 mil a R$ 10 mil por mês), iguais para todas as bandeiras, no lugar das da PagBank
  { id: '3012-mercadopago', desde: m('2026-12-30T19:50:00Z'), ate: m('2026-12-31T19:50:00Z'), taxas: { de12: 23.78, debito: 1.32, credito: MERCADO_PAGO, outras: MERCADO_PAGO } },
  // O preço do paciente não era para mudar: entre 17h e a volta, algum lead ouviu parcela da tabela nova? Só conta, sem dizer quem
  { id: '3012-precover', desde: m('2026-12-30T20:04:00Z'), ate: m('2026-12-31T19:50:00Z'), precoVer: m('2026-12-30T19:59:00Z') },
  // 30/12, 12h17: orçamento mandado a quem não respondeu a pergunta do prazo; só conta, por período
  { id: '3012-prazover1', desde: m('2026-12-30T15:00:00Z'), ate: m('2026-12-31T12:00:00Z'), prazoVer: m('2026-12-28T10:00:00Z') },
  { id: '3012-prazover2', desde: m('2026-12-30T15:00:00Z'), ate: m('2026-12-31T12:00:00Z'), prazoVer: m('2026-12-30T03:00:00Z') },
  // 30/12, 14h24: quem escreve em vez de tocar; só conta
  { id: '3012-escrevever1', desde: m('2026-12-30T17:00:00Z'), ate: m('2026-12-31T12:00:00Z'), escreveVer: m('2026-12-28T10:00:00Z') },
  // 30/12, 21h56: quem tocou em Encerrar ou Desistir vai para Perdido e não recebe mais nada. Os que tinham tocado antes da regra
  { id: '3012-sairam', desde: m('2026-12-31T00:00:00Z'), ate: m('2027-01-01T03:00:00Z'), sairam: ['4q4kn', '6mff4', 'mjehc', '9i0mo', 'g7z7y', 'zlr2q'] },
  // 31/12, 11h36: tocou em Encerrar, a etapa não mudou e o automático respondeu ao "Feliz Ano Novo"; só conta
  { id: '3112-fecharamver', desde: m('2026-12-31T14:40:00Z'), ate: m('2027-01-01T12:00:00Z'), fecharamVer: m('2026-12-28T03:00:00Z') },
  { id: '3112-fecharam', desde: m('2026-12-31T14:40:00Z'), ate: m('2027-01-01T12:00:00Z'), fecharam: m('2026-12-28T03:00:00Z') },
  { id: '3112-fecharamver2', desde: m('2026-12-31T14:40:00Z'), ate: m('2027-01-01T12:00:00Z'), fecharamVer: m('2026-12-28T03:00:00Z') },
  // 31/12, 18h14: quais Perdidos não estavam arquivados e se algum recebeu lembrete depois; só conta
  { id: '3112-perdidosver', desde: m('2026-12-31T21:14:00Z'), ate: m('2027-01-02T03:00:00Z'), perdidosVer: true },
  // 01/01, 8h30: dois toques ao mesmo tempo e o "6 implantes" ficou sem resposta; o doutor mandou retomar com a pergunta do exame. Só sai se nada mudou na conversa
  { id: '0101-doistoques', desde: m('2027-01-01T11:40:00Z'), ate: m('2027-01-01T23:00:00Z'), etapas: ['novo', 'sem_resposta', 'conversa'], pessoaAte: m('2027-01-01T07:43:00Z'),
    lead: l => minuto(l.ultimaMsgEm, '2027-01-01T07:43:00Z'), ultima: x => x.botao === 'p|q6', conversa: c => !c.noite?.manual && c.msgs.filter(x => x.status !== 'failed' && x.tipo !== 'reaction').pop()?.botao === 'p|q6',
    noite: c => ({ q: 6, vistos: [...new Set([...(c.vistos || []), 'pfexame'])], perfil: { ...c.perfil, implante: 'mais', quantos: '6', q: 'pfexame', viu: 'pfexame', t: 0 } }), perfil: { implante: 'mais', quantos: '6' }, vez: 'pfexame',
    partes: [{ texto: 'Você já tem raio-X da boca toda ou tomografia?', botoes: [{ id: 'p|pan', t: 'Tenho raio-X' }, { id: 'p|tomo', t: 'Tenho tomografia' }, { id: 'p|sem', t: 'Não tenho exame' }] }] },
  // Outros que tocaram em um botão das perguntas e ficaram sem resposta; só conta, sem mandar nada
  { id: '0101-presos', desde: m('2027-01-01T11:40:00Z'), ate: m('2027-01-02T03:00:00Z'), presosVer: m('2026-12-25T03:00:00Z') },
];
module.exports = { PONTUAIS };
