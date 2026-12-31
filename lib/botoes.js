// Ignora os botões e fica escrevendo, ou insiste no áudio (Dr. Cádes, 31/12/2026): "este é um atendimento automático, toque nos botões" [Falar com o doutor | Continuar].
// Continuar traz de volta a pergunta que ele deixou sem resposta. Se ainda assim só escrever, passa para o doutor (naocompreende). Só lógica, sem rede.
// conv.noite.toq = { em, n, ok }: quando o aviso saiu, quantas vezes, e se depois dele tocou em algum botão
const { soCortes, noiteEntender, foraDoRoteiro, noiteQuanto, noiteMensagem, emPartes } = require('./madrugada.js');
const { perfilTravado, perfilRepetir, perfilResposta, faltaToque, perfilEmDia } = require('./perfil.js');
const { pendencia, pergunta } = require('./roteiro.js');
const { nascimentoDe } = require('./dados-paciente.js');

const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9? ]+/g, ' ').replace(/ +/g, ' ').trim();
const validas = conv => (conv?.msgs || []).filter(m => m.status !== 'failed' && m.tipo !== 'reaction');
const PEDACOS = 20000; // o que ele escreve em pedaços, ou enquanto o aviso sai, conta uma vez só
// Perguntas que se respondem escrevendo, ou em que uma resposta curta e escrita já vale
const ESCREVE = /^(caro|falta|semplano|complano|pan|nasc|ent|motivo|contorno|qual|dados|pfdados|analisou|desistir|duvida|recado|comecar|outradata|convite)/;
const CURTA = /^(pfsimulacao|pg|parcel|restricao|comrestricao|semavalista|semcartao|avalista|total|boleto|valor|agenda|proximos|continuar|confirmatrat|naotenho|pedir|depois|maisajuda|naoexame|fotoboca|precoestranho|enxerto)/;
const DECIDIU = /\b(vou (pensar|ver|falar|conversar)|pensando|depois|amanha|semana que vem|viaj\w+|nao (quero|tenho interesse|vou querer)|desist\w+|pesquisando|car[oa]|sem condic\w+)\b/;
const OI = /^((oi+e?|ola|bom dia|boa tarde|boa noite|tudo bem|tudo bom) ?)+\??$/;
const ehPergunta = t => /\?/.test(t) || /^(e )?(onde|como|quanto|quais|qual|quando|(em |a )?que (dia|hora)s?|tem|aceita\w*|fazem?|pode|posso|atende\w*|da (para|pra)|precisa)\b/.test(norm(t));
// Escreveu demais: é a 3ª vez seguida sem tocar em nada, ou a 4ª se a última é uma pergunta (respondida até ali). O que veio antes da nossa primeira mensagem não conta
function escreveDemais(conv) {
  const msgs = validas(conv), ult = msgs[msgs.length - 1];
  if (ult?.de !== 'paciente' || ult.tipo !== 'text' || ult.botao) return false;
  const desde = Math.max(msgs.map(m => m.de === 'paciente' && !!m.botao).lastIndexOf(true) + 1, msgs.findIndex(m => m.de === 'clinica'));
  let vezes = 0, antes = null, conta = 0;
  for (const m of msgs.slice(desde)) {
    if (m.de === 'clinica') { if (conta) vezes++; conta = 0; antes = m; continue; }
    const t = norm(m.texto), id = antes?.noite || '';
    if (m.tipo !== 'text' || !t || soCortes(conv, m.texto) || OI.test(t) || nascimentoDe(m.texto) || ESCREVE.test(id) || CURTA.test(id) && (t.length <= 18 || t.length <= 40 && !!noiteEntender(m.texto)) && !/\?/.test(m.texto)) continue;
    if (conta && m.em - conta > 45000) vezes++; // não respondemos e ele voltou a escrever
    conta = m.em;
  }
  if (!conta || DECIDIU.test(norm(ult.texto)) || foraDoRoteiro(ult.texto)) return false; // desistiu, vai pensar, pediu uma pessoa, falou de dor: isso tem resposta própria
  return vezes + 1 >= (ehPergunta(ult.texto) ? 4 : 3);
}
// No lugar de "não estamos conseguindo compreender": 'sotoque' (o aviso), 'naocompreende' (já avisamos e ele continuou só escrevendo) ou '' (ainda é o resto do que ele escrevia)
function avisoToque(conv, em = Date.now()) {
  const t = conv?.noite?.toq;
  if (!t || t.ok && t.n < 2) return 'sotoque';
  return !t.ok && em - t.em < PEDACOS ? '' : 'naocompreende';
}
const avisouToque = (noite, em = Date.now()) => { noite.toq = { em, n: (noite.toq?.n || 0) + 1 }; };
// Tocou em Continuar, ou escreveu isso logo depois do aviso
const querContinuar = (conv, msg) => msg?.botao === 'n|seguiratend' || msg?.tipo === 'text' && !msg.botao && /^(sim )?(quero )?continuar( (o )?atendimento)?$/.test(norm(msg.texto)) && validas(conv).filter(m => m.de === 'clinica').pop()?.noite === 'sotoque';
// "Perfeito! ..." e, em seguida, a pergunta que ele deixou sem resposta: { id, partes }
const SO_AJUDA = ['n|duvida', 'n|fimja', 'n|seguiratend', 'n|pesqfim'], SEM_PASSO = ['sotoque', 'audio', 'ia', 'pessoa', 'naoentendi', 'naocompreende', 'voltou', 'maisajuda', 'atendente'];
function continuarAtendimento(n, conv, msg, dia) {
  const { noite } = conv, antes = emPartes(n.mensagens.find(m => m.id === 'seguiratend').texto).map(texto => ({ texto }));
  delete noite.rep;
  if (noite.perfil) { noite.perfil.t = 0; delete noite.perfil.nc; delete noite.perfil.rq; }
  perfilEmDia(conv);
  if (perfilTravado(conv)) return { id: noite.perfil.q, partes: [...antes, ...perfilRepetir(n, conv)] };
  const x = pendencia(conv, msg);
  if (x) { const p = pergunta(n, conv, x); return { id: p.id, partes: [...antes, p.parte] }; }
  const falta = n.perfil && faltaToque(conv) ? perfilResposta(n, conv, 'total', [{ texto: '' }], dia) : null; // sem pergunta aberta e sem orçamento: abre a que falta
  if (falta) return { id: falta.id, partes: [...antes, ...falta.partes.filter(y => y.interativo)] };
  const comBotoes = validas(conv).filter(m => m.de === 'clinica' && m.botoes?.length && m.ids?.length === m.botoes.length && !m.lista && m.texto && m.ids.some(id => !SO_AJUDA.includes(id)) && /^n\|/.test(m.ids[0]));
  const m = comBotoes.filter(y => !y.lembrete && !SEM_PASSO.includes(y.noite)).pop() || comBotoes.pop();
  if (m) return { id: m.noite || 'continuar', partes: [...antes, { interativo: { texto: m.texto, botoes: m.ids.map((id, i) => ({ id, t: m.botoes[i] })) } }] };
  return { id: 'continuar', partes: [...antes, ...noiteMensagem(n, 'continuar', noite.vistos || [], dia, noiteQuanto(conv))] };
}
module.exports = { escreveDemais, avisoToque, avisouToque, querContinuar, continuarAtendimento };
