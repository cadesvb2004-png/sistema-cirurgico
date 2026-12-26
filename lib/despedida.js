// Já escolheu a forma de pagamento e encerrou (lib/caro.js agradece e oferece a contraproposta; quem já negociou recebe só a despedida). Perto de 24 horas depois da última
// mensagem dele, pergunta uma vez se analisou o orçamento [Fazer contraproposta | Quero desistir | Falar com atendente] (Dr. Cádes, 25/12/2026).
// Só lógica, sem rede. Textos em /atendimento-madrugada.json (despedida, analisou, desistir). Brasília é sempre UTC-3.
const { soCortesia } = require('./volta.js');
const { noiteAssumida, noiteDespedida, emPartes } = require('./madrugada.js');
const { sumiuComNome } = require('./sumiu.js');
const H = 3600000, DIA = 24 * H, FUSO = 3 * H, FOLGA = 12 * 60000; // sai um pouco antes: passadas as 24 h, o WhatsApp não deixa mandar mensagem comum
const INI = 7, FIM = 22; // horário em que a mensagem pode sair
const ESCOLHEU = ['pgpix', 'pgcartao', 'pgboletook', 'pgavalista', 'pgposso'], AINDA = [...ESCOLHEU, 'proximos', 'proximostem', 'analisou'];
const VOLTA_24H = false; // a mensagem de 24 horas está parada: em 25/12, 23h15, o Dr. Cádes pediu para não mandar mais nada a quem encerrou
const NOSSAS = ['caroencerrar', 'atelogo', 'despedida'];
const ETAPAS = ['novo', 'sem_resposta', 'conversa', 'negociacao'];
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim();

// "Obrigada pela atenção", "ok", "boa noite", "vou pensar e te aviso", um emoji: não voltou a conversar. Todas as palavras são destas
const CORTES = new Set('ok okay ta bom certo beleza blz combinado entendi sim muito muita obrigado obrigada obg obgd brigada brigado valeu vlw agradeco agradecida agradecido grata grato gratidao pela pelo por a o e eu que te voce voces vc vcs atencao atendimento contato retorno informacao informacoes tudo de nada igualmente foi um prazer meu tchau ate mais logo boa bom noite tarde dia feliz natal ano novo amem deus abencoe vou pensar analisar ver aviso falo depois qualquer coisa chamo mando mensagem dr doutor querida querido amiga amigo pra para tambem nos'.split(' '));
const soAgradece = m => soCortesia(m) || m.tipo === 'text' && !m.botao && !/[?\d]/.test(m.texto || '') && (noiteDespedida(m.texto) || norm(m.texto).split(' ').every(p => CORTES.has(p)));
// Agradeceu a despedida: fica sem resposta. Depois da oferta da contraproposta, "sim" é resposta
function agradeceu(conv, msg) {
  const onde = (conv.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed').pop()?.noite;
  return NOSSAS.includes(onde) && soAgradece(msg) && !(onde === 'caroencerrar' && /^sim\b/.test(norm(msg.texto)));
}
const escolheuPagar = conv => (conv.noite?.vistos || []).some(x => ESCOLHEU.includes(x));
// Tocou em Encerrar (ou escreveu) já tendo escolhido como pagar: só a despedida, sem perguntar do preço
function despediu(conv, msg) {
  if (msg?.botao ? msg.botao !== 'n|fimja' : msg?.tipo !== 'text' || !/^(quero )?encerrar?( o)?( atendimento)?$/.test(norm(msg.texto))) return false;
  const ult = (conv.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed').pop();
  return escolheuPagar(conv) && (AINDA.includes(ult?.noite) || !conv.noite.caro && !conv.noite.motivo);
}
const despedidaPartes = (n, nome) => emPartes(n.mensagens.find(m => m.id === 'despedida').texto).map(t => ({ texto: sumiuComNome(t, nome) }));
// Até 24 horas depois da última mensagem dele; se cair de noite, no fim da noite anterior
function despedidaEm(ultima) {
  const em = ultima + DIA - FOLGA, l = em - FUSO, dia = Math.floor(l / DIA) * DIA, hora = (l - dia) / H;
  return hora >= INI && hora < FIM ? em : dia + FUSO + (hora < INI ? -DIA : 0) + FIM * H - FOLGA;
}
// O que fazer com a linha auto:desp:<numero> { pedido }: { fim }, { espera }, { tarde } ou { manda }
function despedidaDecidir(st, conv, l, agora) {
  if (!conv || !l || l.optout || l.pid || l.retorno || !ETAPAS.includes(l.etapa)) return { fim: true };
  const depois = (conv.msgs || []).filter(m => m.em > st.pedido && m.status !== 'failed');
  if (noiteAssumida(conv) || depois.some(m => m.de === 'clinica' && !(m.auto && NOSSAS.includes(m.noite)) || m.de === 'paciente' && (m.botao || !soAgradece(m)))) return { fim: true }; // voltou a conversar, ou uma pessoa assumiu
  const ultima = conv.ultimaRecebidaEm || st.pedido;
  if (agora > ultima + DIA - 60000) return VOLTA_24H ? { tarde: true } : { fim: true };
  if (!VOLTA_24H) return { espera: true };
  return agora < despedidaEm(ultima) ? { espera: true } : { manda: true };
}
module.exports = { despediu, agradeceu, escolheuPagar, despedidaPartes, despedidaEm, despedidaDecidir };
