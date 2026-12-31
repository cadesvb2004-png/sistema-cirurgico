// Escreveu, ou mandou áudio, em vez de tocar (Dr. Cádes, 31/12/2026). Seguidas, sem tocar em nada: na 1ª, "este é um atendimento automático, toque nos botões"
// [Continuar | Falar com o doutor | Encerrar]; na 2ª, a pergunta que ficou sem resposta, com os botões dela; na 3ª, o automático para e passa para o doutor (naocompreende).
// Continuar também traz de volta a pergunta. Só lógica, sem rede. conv.noite.toq = { n, em }: quantas seguidas e quando foi a última; qualquer toque apaga
const { soCortes, foraDoRoteiro, noiteQuanto, noiteMensagem, emPartes } = require('./madrugada.js');
const { perfilTravado, perfilRepetir, perfilResposta, faltaToque, perfilEmDia } = require('./perfil.js');
const { pendencia, pergunta } = require('./roteiro.js');
const { nascimentoDe } = require('./dados-paciente.js');

const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9? ]+/g, ' ').replace(/ +/g, ' ').trim();
const validas = conv => (conv?.msgs || []).filter(m => m.status !== 'failed' && m.tipo !== 'reaction');
const PEDACOS = 20000, RECOMECA = 6 * 3600000; // a mesma fala em pedaços conta uma vez só; horas depois, a conta recomeça
// O que só se responde escrevendo: nome e nascimento, valor da entrada, motivo, a condição que ficaria boa, a dúvida
const ESCREVE = /^(caro(valores|mais|entrada|parcela|foto|confirma|fim|semfoto|recebi)|falta|semplano|complano|pan|nasc|ent(valor|vezes|qual|repete|cartao)|motivo|contorno|pfdados|duvida|recado|outradata)/, CONVIDA = /(s[oó] escrever|\bescreva\b|me diga)/i;
const DECIDIU = /\b(vou (pensar|ver|falar|conversar)|pensando|depois|amanha|semana que vem|viaj\w+|nao (quero|tenho interesse|vou querer)|desist\w+|pesquisando|car[oa]|sem condic\w+)\b/;
// Escreveu (ou mandou áudio) quando era para tocar. Fora: agradeceu, falou de dor, vai pensar, desistiu, pediu uma pessoa, quer dar uma entrada (não há botão para isso) ou nós pedimos para escrever
function escreveuSemTocar(conv, msg) {
  if (msg?.tipo === 'audio') return true;
  if (msg?.tipo !== 'text' || msg.botao || !norm(msg.texto)) return false;
  const nossas = validas(conv).filter(m => m.de === 'clinica'), ult = nossas[nossas.length - 1];
  if (!ult || soCortes(conv, msg.texto) || nascimentoDe(msg.texto) || DECIDIU.test(norm(msg.texto)) || foraDoRoteiro(msg.texto)) return false;
  return !(ESCREVE.test(ult.noite || '') || CONVIDA.test(ult.texto || '') || /\bentrada\b/.test(norm(msg.texto)) && !faltaToque(conv));
}
// O que sai agora: 'sotoque', 'sotoque2', 'naocompreende' ou '' (o resto do que ele escrevia: já respondemos). Guarda a conta em conv.noite
function vezDoToque(conv, em) {
  const t = conv.noite.toq, segue = t && em - t.em < RECOMECA;
  if (segue && em - t.em < PEDACOS) return '';
  conv.noite.toq = { n: (segue ? t.n : 0) + 1, em };
  return ['sotoque', 'sotoque2'][conv.noite.toq.n - 1] || 'naocompreende';
}
// Tocou em Continuar, ou escreveu isso logo depois do aviso
const querContinuar = (conv, msg) => msg?.botao === 'n|seguiratend' || msg?.tipo === 'text' && !msg.botao && /^(sim )?(quero )?continuar( (o )?atendimento)?$/.test(norm(msg.texto)) && validas(conv).filter(m => m.de === 'clinica').pop()?.noite === 'sotoque';
// "Perfeito! ..." e, em seguida, a pergunta que ele deixou sem resposta: { id, partes }
const SO_AJUDA = ['n|duvida', 'n|fimja', 'n|seguiratend', 'n|encerraratend', 'n|pesqfim'], SEM_PASSO = ['sotoque', 'audio', 'ia', 'pessoa', 'naoentendi', 'naocompreende', 'voltou', 'maisajuda', 'atendente'];
function continuarAtendimento(n, conv, msg, dia, texto = 'seguiratend') {
  const { noite } = conv, antes = emPartes(n.mensagens.find(m => m.id === texto).texto).map(texto => ({ texto }));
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
module.exports = { escreveuSemTocar, vezDoToque, querContinuar, continuarAtendimento };
