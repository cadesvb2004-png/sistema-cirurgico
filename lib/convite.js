// Convite para um dia certo de atendimento, com "consigo" e "não consigo". Só lógica, sem rede.
// A conversa guarda conv.noite.convite = { d: dia oferecido, outro: segundo dia, se não puder no primeiro, em }.
// Botões chegam como "convite|sim" e "convite|nao".
const { panDia } = require('./panoramica.js');
const PRAZO = 2; // o exame precisa chegar até 2 dias antes, como em lib/panoramica.js
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9?/ ]+/g, ' ').replace(/\s+/g, ' ').trim();
const antes = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') - n * 86400000).toISOString().slice(0, 10);
const primeiro = nome => { const x = String(nome || '').trim().split(/\s+/)[0]; return x ? x[0].toUpperCase() + x.slice(1).toLowerCase() : ''; };
const conviteBotoes = d => [{ id: 'convite|sim', t: `Consigo dia ${Number(d.slice(8))}` }, { id: 'convite|nao', t: 'Não consigo' }];

// 'sim', 'nao', 'denovo' ou null (perguntou ou disse outra coisa: segue o atendimento normal)
function conviteResposta(conv, msg) {
  const c = conv.noite?.convite;
  if (!c) return null;
  const b = /^convite\|(sim|nao)$/.exec(msg?.botao || '')?.[1];
  if (b) return b;
  if (msg?.botao === 'n|comecar') return 'denovo'; // "Quero agendar" com o convite em aberto
  const ult = (conv.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed').pop(), t = norm(msg?.texto);
  if (msg?.tipo !== 'text' || !t || t.length > 80 || /\?|interesse|quero mais|desist|\bmas\b/.test(t)) return null;
  const dia = /\bdia (\d{1,2})\b/.exec(t)?.[1] || /^(\d{1,2})(\/\d{1,2})?$/.exec(t)?.[1];
  if (ult?.passo !== 'convite') return dia && Number(dia) === Number(c.d.slice(8)) && !/\b(nao|nem|depois)\b/.test(t) ? 'sim' : null; // já falamos de outra coisa: só vale se disser o dia
  if (/\b(nao|nem|depois|outr[oa]|impossivel)\b/.test(t)) return 'nao';
  if (dia) return Number(dia) === Number(c.d.slice(8)) ? 'sim' : 'nao';
  return /^(sim|consigo|posso|pode|da sim|da certo|claro|ok|certo|combinado|vou sim|perfeito|otimo|com certeza|esta bem|ta bom)\b/.test(t) ? 'sim' : null;
}
// O que responder: { reserva, partes } (vem), { d, partes } (segundo dia) ou { fim, partes } (o doutor decide outra data)
function conviteSeguir(c, resposta, nome) {
  const n = primeiro(nome), v = n ? ', ' + n : '';
  if (resposta === 'sim') return { reserva: { d: c.d, p: 'manha', prazo: antes(c.d, PRAZO) },
    partes: [`Combinado${v}! Anotei aqui: ${panDia(c.d)}, pela manhã`, 'Para confirmar o seu horário, o doutor só precisa ver a sua panorâmica antes'], pergunta: 'Que dia você pretende ir até a Fenelon fazer esse exame?' };
  if (resposta === 'denovo') return { d: c.d, outro: c.outro, partes: [], pergunta: `Você conseguiria vir na ${panDia(c.d)}, pela manhã?` };
  if (c.outro) return { d: c.outro, partes: ['Sem problema' + v + '!'], pergunta: `E na ${panDia(c.outro)}, também pela manhã, você conseguiria?` };
  return { fim: true, partes: [`Tudo bem${v}! Vou ver outra data com o doutor e te aviso por aqui`] };
}
module.exports = { conviteBotoes, conviteResposta, conviteSeguir, primeiro };
