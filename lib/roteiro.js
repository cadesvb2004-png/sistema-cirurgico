// O roteiro não pula perguntas (Dr. Cádes, 29/12/2026). Depois do orçamento, estas perguntas ficam abertas até uma resposta clara, tocada ou escrita:
// restrição no nome, avalista, Pix ou cartão de terceiros e, em lib/tratamento.js, de qual tratamento ele precisa. Se escrever outra coisa, a pergunta volta com os botões;
// se perguntar algo que sabemos responder, sai a resposta e a pergunta em seguida. Na terceira vez sem resposta clara, passa para o atendente. Só lógica, sem rede.
// As perguntas de antes do orçamento seguem a mesma regra em lib/perfil.js. conv.noite.rep = { id, n, em }: quantas vezes já repetiu esta pergunta
const { noiteSimNao, noitePasso, noiteMensagem, noiteEntender, noiteQuanto, soCortes, foraDoRoteiro, FALA_DE_PRECO } = require('./madrugada.js');
const { ITENS } = require('./restricao.js');
const { perfilTravado, perfilRepetir } = require('./perfil.js');
const { tratConferir, tratLer, tratResponder, tratPergunta } = require('./tratamento.js');

const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9$?]+/g, ' ').trim();
const DE_QUE = { restricao: 'restricao', semcartao: 'restricao', pgboleto: 'restricao', entboletonome: 'restricao', comrestricao: 'avalista', semavalista: 'pix', confirmatrat: 'tratamento' };
// Respostas no meio do caminho: não encerram a pergunta que estava aberta
const NO_MEIO = ['ia', 'pessoa', 'naoentendi', 'local', 'regiao', 'agenda', 'agendaoutro', 'especialidade', 'proximos', 'raiovalor', 'fenelonplano', 'enxerto', 'enxertoprecisa', 'precoestranho', 'prazoboleto', 'prazoimediata', 'prazoprotese', 'jurosboleto', 'juroscartao', 'jurosambos', 'anuncio', 'duvida', 'maisajuda', 'atendente', 'audio', 'sotoque', 'arquivo', 'continuar', 'voltou'];
const DE_VALOR = ['valor', 'valorunitario', 'total', 'parcelar', 'parcelado', 'boleto', 'pagamento', 'jurosboleto', 'juroscartao', 'jurosambos', 'entradamaior', 'entradamenor', 'entcartao', 'enttotal', 'entvalor', 'entvezes', 'entqual', 'comecar', 'iavalor'];
const TOQUES = { restricao: ['comrestricao', 'semrestricao'], avalista: ['avalista', 'semavalista', 'pgavalista'], pix: ['possopagar', 'encerrar', 'pgposso', 'naoposso'] };
const FAMILIA = /^((sim|e|tem|tenho|pode ser|seria|acho que|o|a|no nome d[ao]|com) )*(meu|minha) (filh[oa]|espos[oa]|marido|mulher|irma|irmao|mae|pai|sogr[oa]|net[oa]|sobrinh[oa]|prim[oa]|ti[oa]|genro|nora|namorad[oa]|cunhad[oa]|amig[oa])( (pode( ser)?|tem|faz|aceita|serve))?( sim)?$/;
// A resposta escrita à pergunta em aberto, ou ''. Vale só o que é claro
function respostaClara(que, de, texto) {
  if (/^((no momento|por enquanto|agora|ainda) nao|nao( no momento| por enquanto| agora)?)( (muito )?(obrigad[oa]|obg))?$/.test(norm(texto).replace(/ +/g, ' ').trim())) texto = 'não'; // "Não, obrigado" para "Você tem restrição?"
  const t = norm(texto).replace(/\?/g, ' ').replace(/ +/g, ' ').trim(), a = ITENS.avalista, r = ITENS.restricao;
  if (/\?/.test(texto) && !/\b(tenho|estou|to|sou)\b/.test(t)) return '';
  if (que === 'pix') return noiteSimNao({ msgs: [{ de: 'clinica', noite: de }] }, texto) || '';
  const aval = a.nega.test(t) || /\b(ninguem|nenhum)\b/.test(t) && que === 'avalista' ? 'semavalista' : a.tem.test(t) || que === 'avalista' && (FAMILIA.test(t) || /^(avalista|com avalista)$/.test(t)) ? 'avalista' : '';
  if (aval && (que === 'avalista' || r.tem.test(t) && !r.nega.test(t))) return aval;
  if (r.nega.test(t) || que === 'restricao' && /^(o )?(nome |cpf )?(ta |esta )?limpo$/.test(t)) return 'semrestricao';
  if (que === 'restricao' && r.tem.test(t)) return 'comrestricao';
  return noiteSimNao({ msgs: [{ de: 'clinica', noite: de }] }, texto) || '';
}
// A pergunta que ficou aberta, sem contar msg: { que, de }, ou null
function pendencia(conv, msg) {
  const msgs = (conv.msgs || []).filter(m => m.status !== 'failed' && m.tipo !== 'reaction' && m.id !== msg?.id);
  for (let i = msgs.length - 1; i >= 0; i--) {
    const m = msgs[i];
    if (m.de !== 'clinica' || !m.noite || NO_MEIO.includes(m.noite)) continue;
    const que = DE_QUE[m.noite], trat = conv.noite?.trat;
    if (que === 'tratamento') return trat && ['', 'explicar'].includes(trat.r) ? { que, de: m.noite } : null;
    if (!que) return null;
    const depois = msgs.slice(i + 1).filter(x => x.de === 'paciente');
    return depois.some(x => x.botao ? TOQUES[que].includes(String(x.botao).slice(2)) : x.tipo === 'text' && respostaClara(que, m.noite, x.texto)) ? null : { que, de: m.noite };
  }
  return null;
}
const emPartes = t => String(t || '').split(/\n\s*\n/).map(x => x.trim()).filter(Boolean);
const falar = (n, id) => emPartes(n.mensagens.find(m => m.id === id).texto).map(texto => ({ texto }));
function pergunta(n, conv, x) {
  if (x.que === 'tratamento') return { id: 'confirmatrat', parte: tratPergunta(n, conv.noite.trat, false) };
  const id = x.que === 'restricao' ? (['pgboleto', 'entboletonome'].includes(x.de) ? 'pgboleto' : 'restricao') : x.que === 'avalista' ? 'comrestricao' : 'semavalista';
  return { id, parte: noiteMensagem(n, id, [], true, noiteQuanto(conv)).pop() };
}
// Repete a pergunta. Escreveu em pedaços: conta uma vez só. Na terceira, passa para o atendente
function repetir(n, conv, x, em, antes) {
  const { id, parte } = pergunta(n, conv, x), r = conv.noite?.rep, igual = r?.id === id, rep = { id, n: igual ? r.n + (em - r.em > 20000 ? 1 : 0) : 1, em };
  return rep.n > 2 ? { passo: 'naocompreende', muda: { rep }, insiste: x.que !== 'tratamento' } : { id, insiste: x.que !== 'tratamento', partes: [...falar(n, antes), parte], muda: { rep } };
}
// Mensagem do lead. { passo } = responder com esse texto do atendimento; { id, partes, muda, noite, grava, hist, atendente } = pronto para mandar; { muda } = só guarda; null = segue o atendimento normal
function roteiroReceber(n, conv, msg) {
  const toque = /^n\|trat(manter|trocar|dois|explicar)$/.exec(msg?.botao || '')?.[1];
  if (toque) return conv.noite?.trat ? tratResponder(n, conv, toque, msg.em) : { id: 'confirmatrat', partes: [], muda: {} };
  if (msg?.tipo !== 'text' || msg.botao || !msg.texto) return null;
  const x = pendencia(conv, msg), t = norm(msg.texto), ult = (conv.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed').pop();
  if (perfilTravado(conv) && x?.que !== 'tratamento') return null; // nas perguntas de antes do orçamento, quem lê é o lib/perfil.js
  if (!x) return /^caro/.test(ult?.noite || '') ? null : tratConferir(n, conv, msg); // no meio da negociação do preço, quem lê é o lib/caro.js
  if (x.que === 'tratamento') {
    const lido = tratLer(conv.noite.trat, msg.texto);
    if (lido) return tratResponder(n, conv, lido, msg.em);
    if (msg.em - conv.noite.trat.em < 15000) return { id: 'confirmatrat', partes: [], muda: { disse: msg.em } }; // o resto da frase dele, escrito enquanto a pergunta saía
  } else {
    const id = respostaClara(x.que, x.de, msg.texto);
    if (id) return { passo: noitePasso(id, conv.noite?.vistos || []) };
    if (/\b(prefiro|quero|vou|pago|pagar|faco|pode ser)\b.*\b(pix|cartao|dinheiro|a vista)\b/.test(t) && !/\?|\bnao\b|entrada/i.test(msg.texto)) return { passo: /\bcartao\b/.test(t) ? 'pgcartao' : 'pgpix' }; // mudou a forma de pagamento
  }
  const muda = x.que === 'tratamento' ? { disse: msg.em } : {}; // o que ele escreve enquanto não responde não muda o tratamento
  if (soCortes(conv, msg.texto) || foraDoRoteiro(msg.texto)) return { muda };
  const preco = FALA_DE_PRECO.test(t), sabemos = /\?/.test(msg.texto) || !!noiteEntender(msg.texto);
  if (!preco && sabemos) return { muda }; // a resposta sai com a pergunta em seguida (roteiroComPergunta)
  if (ult?.noite === 'atendente' || x.que === 'tratamento' && conv.noite.trat.r === 'explicar' && !preco) return { passo: 'falaratendente', muda };
  const r = repetir(n, conv, x, msg.em, preco ? 'pfantes' : 'pfdenovo');
  return { ...r, muda: { ...muda, ...r.muda } };
}
// A resposta que vai sair, com a pergunta que ainda está aberta no fim: { id, partes, vistos } ou null se não muda nada
function roteiroComPergunta(n, conv, id, partes) {
  const ult = (conv.msgs || []).filter(m => m.de === 'paciente' && m.tipo !== 'reaction').pop();
  if (!ult || ult.botao || ult.tipo !== 'text') return null;
  const travado = perfilTravado(conv), x = travado ? null : pendencia(conv, ult);
  if (travado) return ['pessoa', 'naoentendi'].includes(id) ? { id: conv.noite.perfil.q, vistos: [id], partes: [...(partes || []), ...perfilRepetir(n, conv)] } : null; // os outros assuntos, em perfilResposta
  if (!x || !(NO_MEIO.includes(id) || DE_VALOR.includes(id)) || ['duvida', 'maisajuda', 'atendente', 'enxerto', 'enxertoprecisa'].includes(id)) return null;
  const p = pergunta(n, conv, x), textos = DE_VALOR.includes(id) ? [] : (partes || []).filter(y => y.texto && !/^n[aã]o (compreendi|entendi)|^quer saber mais/i.test(y.texto));
  return { id: p.id, vistos: [id], partes: [...(textos.length ? textos : falar(n, 'pfantes')), p.parte] };
}
module.exports = { roteiroReceber, roteiroComPergunta, pendencia, respostaClara, pergunta };
