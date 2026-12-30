// Um tratamento por vez (Dr. Cádes, 29/12/2026): quem escolheu o protocolo superior e depois escreve "tenho 2 implantes lá atrás" recebia também o orçamento
// de 2 implantes. Agora o automático diz o que tinha entendido, pergunta do que ele precisa e só muda de tratamento com a resposta. Só lógica, sem rede.
// conv.noite.trat = { em, de, para, r }: de e para = { tipo: 'um', 'mais' ou 'boca', q, arcada, tem }; r: o que ele respondeu ('' enquanto espera).
// conv.noite.disse = hora da mensagem dele: o que foi escrito até ali não muda mais o tratamento nem a quantidade (ver noiteModo, em lib/madrugada.js)
const { noiteModo, noiteModoFala, noiteQuanto, noiteQuantos, noiteSemResposta, noiteMensagem } = require('./madrugada.js');
const { perfilEscolher, perfilNovo, perfilAbrir, perfilAberto, continuarOrcamento } = require('./perfil.js');

const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9$?]+/g, ' ').trim();
const NUMEROS = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10 }, NUM = `\\d{1,2}|${Object.keys(NUMEROS).join('|')}`;
const PROT = /\bprotocolos?\b|\b(boca|arcadas?) (toda|inteira|completa|superior|inferior|de cima|de baixo)\b|\b(toda|inteira) (a )?(boca|arcada)\b|\b(duas|2) arcadas\b|\btodos (os )?(meus )?dentes\b/;
const CIMA = /\b(superior(es)?|(de|em|parte de|la em) cima|encima|maxila)\b/, BAIXO = /\b(inferior(es)?|(de|em|parte de|la em) baixo|embaixo|debaixo|mandibula)\b/;
const arcadaDe = t => { const c = CIMA.test(t), b = BAIXO.test(t); return c && b ? 'superior e inferior' : c ? 'superior' : b ? 'inferior' : ''; };
const QUER = /\b(quero|queria|preciso|precisando|precisa|gostaria|fazer|faco|colocar|botar|por|trocar|falta|faltam|quanto|valor|preco|custa)\b/;
// O preço ou a história de outro lugar, e o exame, não são outro pedido
const DE_FORA = /\b(outr[oa]s? (clinicas?|dentistas?|lugar(es)?|orcamentos?)|la cobr\w+|me passaram|raio|raios|rx|panoramic[oa]|radiografia|tomografia|o que (e|seria|significa)|qual (e )?a diferenca|diferenca entre|como (e|funciona|seria))\b/;
const IMPLANTES = new RegExp(`\\b(${NUM}|uns|umas|alguns|varios|outros?|mais) (\\w+ )?implantes?\\b|\\bimplantes? (unitarios?|simples|normal|normais|separados?|avulsos?)\\b|\\bunitarios?\\b|\\b(so|apenas|somente) (o |um |os )?(implantes?|dentes?)\\b|\\b(quero|preciso( de)?|fazer|colocar)( \\w+){0,2} (${NUM}) dentes?\\b`);
const JA_TEM = new RegExp(`\\b(ja )?(tenho|tem|possuo|fiz|coloquei|botei)( \\w+){0,3} (implantes?|pinos?)\\b`), FALTA_FAZER = /\b((para|pra|a|que|vou|preciso|quero) (fazer|colocar|por|botar)|fazendo)\b/;
// "O protocolo leva 4 implantes?", "são 4 ou 6 implantes?": é do próprio protocolo
const DO_PROTOCOLO = new RegExp(`\\b(com|sao|leva\\w*|usa\\w*|vao|vai|coloca|colocam|em cima de|sobre|nesses|esses|desses)( \\w+){0,2} (${NUM})( (ou|a) (${NUM}))? (implantes?|pinos?)\\b`);

const ABERTAS = ['pfddd', 'pfinicio', 'pflocal', 'pfimplante', 'pfmais', 'pfquantos'];
const VIU = ['pfsimulacao', 'total', 'parcelado', 'boleto', 'possopagar', 'entcartao', 'entboletook', 'entboletonome'];
const viuPreco = conv => (conv.noite?.vistos || []).some(x => VIU.includes(x));
const quantosEm = t => { const m = [...t.matchAll(new RegExp(`\\b(${NUM}) (?:\\w+ )?(?:implantes?|dentes?|pinos?)\\b`, 'g'))].pop(); return m ? Number(m[1]) || NUMEROS[m[1]] || 0 : 0; };
// O tratamento em conversa, sem contar a mensagem que acabou de chegar. null enquanto ele ainda não escolheu
function tratAtual(conv) {
  const p = conv.noite?.perfil, x = conv.noite?.trat;
  if (!viuPreco(conv) && (!p?.implante || perfilAberto(p) && ABERTAS.includes(p.q) && !(p.q === 'pflocal' && p.depois && !ABERTAS.includes(p.depois)))) return null;
  if (noiteModo(conv) === 't') {
    const ditas = (conv.msgs || []).filter(m => m.de === 'paciente' && m.tipo === 'text' && !m.botao).map(m => norm(m.texto)).filter(t => PROT.test(t) || t.length <= 40 && !IMPLANTES.test(t));
    return { tipo: 'boca', q: 0, arcada: p?.arcada || x?.de?.arcada || ditas.map(arcadaDe).filter(Boolean).pop() || '' };
  }
  const q = Number(p?.quantos) || noiteQuanto(conv).q || 0;
  if (p?.implante === 'um' && !(conv.noite?.q > 1)) return { tipo: 'um', q: 1 };
  if (['mais', 'alguns'].includes(p?.implante)) return { tipo: 'mais', q: q > 1 ? q : 0 };
  if (!viuPreco(conv) || !noiteQuantos(conv, 0)) return null;
  return q > 1 ? { tipo: 'mais', q } : { tipo: 'um', q: 1 };
}
// O outro tratamento de que ele falou, 'mesmo' (falou de número de implantes ou dentes, mas é do tratamento de agora) ou null
function tratOutro(de, texto) {
  const t = norm(texto), sem = t.replace(/\?/g, ' ').replace(/ +/g, ' ').trim(), pergunta = /\?/.test(texto);
  if (de.tipo === 'boca') {
    const imp = IMPLANTES.test(sem) || JA_TEM.test(sem) && quantosEm(sem) > 0, muda = noiteModoFala(texto, 't') === '';
    if (DE_FORA.test(sem)) return muda ? 'mesmo' : null;
    if (imp && !(DO_PROTOCOLO.test(sem) && !QUER.test(sem.replace(/\bquanto\b/g, ''))) && !(PROT.test(sem) && !/\b(e|mais|tambem|nao)\b/.test(sem))) {
      const q = quantosEm(sem), tem = JA_TEM.test(sem) && !FALTA_FAZER.test(sem);
      return { tipo: q === 1 ? 'um' : 'mais', q, ...(tem ? { tem: true } : {}) };
    }
    if (muda && !/\bnao (e|quero|preciso|seria)\b/.test(sem)) return 'mesmo'; // "ainda tenho 4 dentes em cima"
    const a = arcadaDe(sem);
    if (a && de.arcada && de.arcada !== 'superior e inferior' && a !== de.arcada && (PROT.test(sem) || QUER.test(sem)) && !/\bnao (precisa|preciso|quero|vou)\b/.test(sem)) return { tipo: 'boca', q: 0, arcada: a === 'superior e inferior' ? (de.arcada === 'superior' ? 'inferior' : 'superior') : a };
    return null;
  }
  if (PROT.test(sem) && noiteModoFala(texto, '') === 't') return DE_FORA.test(sem) || /\b(tenho|estao|sao|com) todos\b|\bnao (e|quero|preciso)\b/.test(sem) ? 'mesmo' : { tipo: 'boca', q: 0, arcada: arcadaDe(sem) };
  if (DE_FORA.test(sem) || /\b(coroas?|protese)\b/.test(sem) || FALTA_FAZER.test(sem) || pergunta || !JA_TEM.test(sem)) return null;
  const q = quantosEm(sem);
  return q && (q !== de.q || /\bja (tenho|tem|fiz|coloquei|botei)\b/.test(sem)) ? { tipo: q === 1 ? 'um' : 'mais', q, tem: true } : null;
}

const implantes = q => q === 1 ? '1 implante' : q > 1 ? `${q} implantes` : 'implantes';
const nomeDe = x => x.tipo === 'boca' ? 'o protocolo' + (x.arcada ? ' ' + x.arcada : '') : x.tipo === 'mais' && !x.q ? 'mais de um implante' : implantes(x.q);
const nomePara = x => x.tipo === 'outro' ? 'de outro tratamento' : x.tem ? `que já tem ${implantes(x.q)}` : x.tipo === 'boca' ? 'do protocolo' + (x.arcada ? ' ' + x.arcada : '') : `de ${implantes(x.q)}`;
const so = x => x.tipo === 'boca' ? 'Só o protocolo' : x.q ? `Só ${implantes(x.q)}` : 'Só implantes';
const B = (id, t) => ({ id: 'n|trat' + id, t }), EXPLICAR = B('explicar', 'Explicar melhor');
function botoesDe({ de, para }) {
  if (para.tipo === 'outro') return [B('manter', so(de)), EXPLICAR];
  if (de.tipo === 'boca' && para.tipo === 'boca') return [B('manter', `Só o ${de.arcada}`), B('trocar', `Só o ${para.arcada}`), B('dois', 'Os dois')];
  if (de.tipo !== 'boca' && para.tipo !== 'boca') return [B('manter', de.q ? `Fazer ${implantes(de.q)}` : 'Fazer implantes'), ...(para.q !== de.q ? [B('trocar', `Fazer ${implantes(para.q)}`)] : []), EXPLICAR];
  if (para.tem) return [B('manter', so(de)), B('dois', 'Protocolo + implante'), EXPLICAR];
  return [B('manter', so(de)), B('trocar', so(para)), B('dois', 'Os dois')];
}
const emPartes = t => String(t || '').split(/\n\s*\n/).map(x => x.trim()).filter(Boolean);
const textoDe = (n, id) => n.mensagens.find(m => m.id === id).texto;
// A pergunta, com os botões. curta: quando já foi feita e só repete
function tratPergunta(n, trat, curta) {
  const partes = emPartes(textoDe(n, 'confirmatrat').replace('{tratamento}', nomeDe(trat.de)).replace('{outro}', nomePara(trat.para)));
  return { interativo: { texto: curta ? partes.pop() : partes.join('\n\n'), botoes: botoesDe(trat) } };
}
// Segura o tratamento de agora: o que ele escreveu até aqui não muda o preço
const segurar = (conv, de, em) => ({ disse: em, c: de.tipo === 'boca' ? 't' : conv.noite?.c === 't' ? '' : conv.noite?.c || '', ...(de.q > 1 ? { q: de.q } : {}),
  ...(conv.noite?.perfil ? { perfil: { ...conv.noite.perfil, implante: de.tipo === 'boca' ? 'boca' : conv.noite.perfil.implante, ...(de.arcada ? { arcada: de.arcada } : {}) } } : {}) });
const abrirPergunta = (n, conv, de, para, em) => { const trat = { em, de, para, r: '' }; return { id: 'confirmatrat', muda: { ...segurar(conv, de, em), trat }, partes: [tratPergunta(n, trat)], hist: `Quer fazer ${nomeDe(de)} e falou ${nomePara(para)}: o sistema perguntou do que ele precisa` }; };
// A mensagem que acabou de chegar fala de outro tratamento? { id, partes, muda, hist }, { muda } quando só segura o de agora, ou null
function tratConferir(n, conv, msg) {
  if (msg?.tipo !== 'text' || msg.botao || !msg.texto) return null;
  const antes = { ...conv, msgs: (conv.msgs || []).filter(m => m.id !== msg.id) }, de = tratAtual(antes);
  if (!de) return null;
  let x = tratOutro(de, msg.texto);
  if (!x) { // escreveu em pedaços: "eu já tenho 2" e, em seguida, "implantes lá atrás"
    const juntas = noiteSemResposta(conv).filter(m => !(m.em <= conv.noite?.disse));
    if (juntas.length > 1) x = tratOutro(de, juntas.map(m => m.texto).join(' '));
  }
  if (!x) return null;
  if (x === 'mesmo') return { muda: segurar(antes, de, msg.em) };
  const ja = conv.noite?.trat;
  if (ja?.r === 'manter' && ja.para.tipo === x.tipo && (ja.para.q || 0) === (x.q || 0) && !!ja.para.tem === !!x.tem && (ja.para.arcada || '') === (x.arcada || '')) return { muda: segurar(antes, de, msg.em) }; // já respondeu isso
  return abrirPergunta(n, antes, de, x, msg.em);
}
// A IA percebeu outro tratamento que as regras não pegaram
function tratDaIA(n, conv) {
  const m = (conv.msgs || []).filter(x => x.de === 'paciente').pop(), antes = { ...conv, msgs: conv.msgs.filter(x => x !== m) }, de = tratAtual(antes);
  return de && abrirPergunta(n, antes, de, { tipo: 'outro', q: 0 }, m.em);
}
// O que ele escreveu em vez de tocar: 'manter', 'trocar', 'dois' ou ''
function tratLer(trat, texto) {
  const t = norm(texto).replace(/\?/g, ' ').replace(/ +/g, ' ').trim(), { de, para } = trat;
  if (/\?/.test(texto) || t.length > 80) return '';
  if (/\b(os dois|as duas|ambos|ambas|os 2|as 2|tudo)\b/.test(t) || para.tipo !== de.tipo && (de.tipo === 'boca' || para.tipo === 'boca') && PROT.test(t) && /\bimplantes?\b/.test(t) && !/\b(so|apenas|somente|nao)\b/.test(t)) return 'dois';
  if (/\bnao\b/.test(t)) return '';
  if (de.tipo === 'boca' && para.tipo === 'boca') { const a = arcadaDe(t); return a === de.arcada ? 'manter' : a === para.arcada ? 'trocar' : a ? 'dois' : ''; }
  const eh = x => x.tipo === 'boca' ? PROT.test(t) && !/\bimplantes?\b/.test(t) : x.tipo !== 'outro' && !PROT.test(t) && (x.q ? quantosEm(t) === x.q || new RegExp(`^((so|apenas|e|quero|preciso( de)?|fazer) )*(${x.q}|${Object.keys(NUMEROS).filter(k => NUMEROS[k] === x.q).join('|') || 'zz'})$`).test(t) : /\bimplantes?\b/.test(t));
  return JA_TEM.test(t) && !FALTA_FAZER.test(t) ? '' : eh(de) ? 'manter' : !para.tem && eh(para) ? 'trocar' : /\b(outro|mais um|tambem)\b/.test(t) && /\bimplantes?\b/.test(t) ? 'dois' : '';
}
// Preços e perguntas da negociação do tratamento anterior: com outro tratamento, voltam a poder sair
const DE_ANTES = /^(valor|valorunitario|anuncio|total|parcelar|parcelado|boleto|juros\w+|entrada\w+|proximos|simulacao|possopagar|pf\w+|pg\w+|ent\w+|caro\w*|pessoa|naoentendi|motivo|contorno|despedida)$/;
// O estado da conversa (conv.noite) quando o tratamento passa a ser outro. segue = { tipo, quantos, arcada }, como em lib/recado.js
function tratTrocar(n, conv, noite, segue, em, visto) {
  const { c, q, k, e, b, ec, rep, ...resto } = noite, antes = noite.vistos || [], r = perfilEscolher(n, conv, segue);
  return { r, noite: { ...resto, disse: em, trocou: em, perfil: r.perfil, ...(segue.quantos > 1 ? { q: segue.quantos } : {}),
    vistos: [...new Set([...antes.filter(v => !DE_ANTES.test(v)), ...(antes.some(v => ['boleto', 'pgboletook', 'entboletook', 'pgavalista'].includes(v)) ? ['semrestricao'] : []), visto, r.id])] } };
}
// Continua de onde estava, sem repetir o orçamento inteiro
function seguirDaqui(n, conv) {
  const p = conv.noite?.perfil;
  if (perfilAberto(p)) return perfilAbrir(n, p);
  const r = continuarOrcamento(n, conv);
  if (r?.id === 'pfsimulacao') { const i = r.partes.findIndex(x => x.interativo); return { id: r.id, partes: [{ interativo: { ...r.partes[i].interativo, texto: emPartes(textoDe(n, 'pfforma')).pop() } }, ...r.partes.slice(i + 1)] }; }
  return r && !/R\$/.test(r.partes.map(x => x.texto || x.interativo?.texto).join(' ')) ? r : { id: 'maisajuda', partes: noiteMensagem(n, 'maisajuda', [], true) };
}
// Respondeu do que precisa. { id, partes, muda, grava, hist, atendente }: atendente = o recado para a clínica, e o automático para
function tratResponder(n, conv, r, em) {
  const trat = conv.noite.trat, { de, para } = trat, feito = { trat: { ...trat, r } }, abre = texto => emPartes(texto).map(x => ({ texto: x }));
  if (r === trat.r) return { id: 'confirmatrat', partes: [], muda: {} }; // tocou duas vezes
  if (r === 'explicar') return { id: 'confirmatrat', partes: abre(textoDe(n, 'tratexplica')), muda: feito, hist: 'Vai explicar com as próprias palavras do que precisa' };
  if (r === 'manter') {
    const s = seguirDaqui(n, conv);
    return { id: s.id, muda: feito, ...(de.arcada ? { grava: { implante: 'boca', arcada: de.arcada } } : {}), hist: `Confirmou: só ${nomeDe(de)}${para.tem ? `. Já tem ${implantes(para.q)}` : ''}`, partes: [{ texto: `Certo! Então seguimos só com ${nomeDe(de)}${para.tem ? `. Já anotei que você tem ${implantes(para.q)}` : ''}` }, ...s.partes] };
  }
  if (r === 'dois' && de.tipo === 'boca' && para.tipo === 'boca') { // o preço é por arcada
    const c = { ...conv, noite: { ...conv.noite, perfil: { ...(conv.noite.perfil || perfilNovo(conv.wa)), implante: 'boca', arcada: 'superior e inferior' } } }, s = seguirDaqui(n, c);
    return { id: s.id, muda: { ...feito, perfil: c.noite.perfil }, grava: { implante: 'boca', arcada: 'superior e inferior' }, hist: 'Confirmou: protocolo superior e inferior', partes: [{ texto: 'Certo! Então é o protocolo superior e o inferior. ' + (viuPreco(conv) ? 'O valor que te passei é por arcada' : 'O valor é por arcada') }, ...s.partes] };
  }
  if (r === 'dois') return { id: 'tratdois', partes: abre(textoDe(n, 'tratdois')), muda: feito, atendente: `Quer fazer ${nomeDe(de)} e também falou ${nomePara(para)}. O automático parou nesta conversa: faça um orçamento só, com os dois.` };
  const novo = { tipo: para.tipo, quantos: para.q > 1 ? para.q : 0, ...(para.arcada ? { arcada: para.arcada } : {}) }, x = tratTrocar(n, conv, { ...conv.noite, ...feito }, novo, em, 'confirmatrat');
  return { id: x.r.id, noite: x.noite, grava: x.r.grava, hist: `Mudou o tratamento: antes ${nomeDe(de)}, agora ${nomeDe(para)}`, partes: [{ texto: `Certo! Então o orçamento é para ${nomeDe(para)}` }, ...x.r.partes] };
}
module.exports = { viuPreco, tratAtual, tratOutro, tratConferir, tratDaIA, tratLer, tratResponder, tratPergunta, tratTrocar, nomeDe };
