// A régua nova (Dr. Cádes, 01/01/2027, 12h50): a forma de pagamento vem antes do preço, e quem não tem como pagar nem chega a ver o orçamento.
// Alterna com a régua anterior pela ordem de chegada: um lead na nova, o seguinte na anterior (escolherRoteiro). l.roteiro = 'nova' ou 'anterior', para comparar depois.
// Cada lead fica na régua em que começou. Aqui nada é da IA: a próxima pergunta sai sempre das respostas já tocadas. Só lógica, sem rede.
// Textos em /atendimento-madrugada.json (ids nv...). conv.noite.nova = { q: pergunta em aberto ou 'fim', n: quantas vezes andou, r: respostas, viu: formas já mostradas, semBoleto, outro, ruim }
// conv.noite.perfil e l.perfil continuam preenchidos como na régua anterior, porque as etapas, os lembretes e a ficha leem dali.
const { emPartes, soCortes, condicaoJaneiro } = require('./madrugada.js');
const { perfilNovo, perfilCotou } = require('./perfil.js');
const { vezDoToque, foraDoAviso } = require('./botoes.js');
const { soCortesia } = require('./volta.js');
const { ligacaoPendente } = require('./ligacao.js');

const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/ +/g, ' ').trim();
const curto = t => String(t || '').replace(/,00\b/g, '').replace(/(\d+) boletos? de/g, '$1x de');
const reais = v => 'R$ ' + String(Math.round(v)).replace(/\B(?=(\d{3})+$)/g, '.');
// O que cada botão responde: [campo, valor]. Os que já existiam guardam o mesmo código, e as etiquetas (exame, nome sujo, pagamento) continuam lendo daqui
const DIZ = {
  'p|um': ['trat', 'um'], 'p|mais': ['trat', 'mais'], 'p|boca': ['trat', 'boca'], 'p|naosei': ['quantos', 'naosei'],
  ...Object.fromEntries(Array.from({ length: 9 }, (_, i) => ['p|q' + (i + 2), ['quantos', String(i + 2)]])),
  'p|logo': ['prazo', 'logo'], 'p|ummes': ['prazo', 'ummes'], 'p|pesquisa': ['prazo', 'pesquisa'], 'p|pan': ['exame', 'pan'], 'p|sem': ['exame', 'sem'],
  'n|pgpix': ['pag', 'pix'], 'n|pgcartao': ['pag', 'cartao'], 'n|pgboleto': ['pag', 'boleto'], 'n|semrestricao': ['nome', 'limpo'], 'n|comrestricao': ['nome', 'restricao'],
  'n|avalista': ['aval', 'sim'], 'n|semavalista': ['aval', 'nao'], 'n|naoposso': ['outraforma', 'nao'],
  'n|nventsim': ['ent', 'sim'], 'n|nventnao': ['ent', 'nao'], 'n|nvent2sim': ['ent', 'sim'], 'n|nvent2nao': ['ent', 'nunca'], 'n|nvorcsim': ['outro', 'sim'], 'n|nvorcnao': ['outro', 'nao']
};
const FORMAS = { pix: ['n|pgpix', 'Pix com desconto'], cartao: ['n|pgcartao', 'Parcelar no cartão'], boleto: ['n|pgboleto', 'Parcelar no boleto'] };
// Abaixo do preço: o convite para a ligação (lib/ligacao.js; Dr. Cádes, 01/01/2027, 18h16), ou nada se ele já respondeu. Quero fazer | Falar com o doutor | Encerrar saíram, mas ainda respondem a quem já tinha recebido
const depoisDoPreco = (n, conv) => [ligacaoPendente(n, conv)].filter(Boolean);
const RETOMA = ['interesse|sim', 'modelo|sim', 'n|seguiratend', 'n|orcamento', 'p|simular', 'caro|continuar']; // "Quero continuar", "Quero ver" dos lembretes: volta para onde parou
const bts = l => l.map(([id, t]) => ({ id, t }));
const comecar = (wa, q = 'abre') => ({ nova: { q, n: 1, r: {}, viu: [] }, perfil: { ...perfilNovo(wa), q: 'fim', dddOk: true } });
const aberta = nv => !!nv?.q && nv.q !== 'fim';
// A pergunta que falta, pela ordem da régua; 'preco' quando já pode mostrar, 'ruim' quando não tem como pagar, 'duvida' quando desistiu do boleto depois de ver outra forma
function proxima(nv) {
  const r = nv.r;
  if (!r.trat) return 'trat';
  if (r.trat === 'mais' && !r.quantos) return 'quantos';
  for (const k of ['prazo', 'exame', 'pag']) if (!r[k]) return k;
  if (r.pag !== 'boleto') return 'preco';
  if (!r.nome) return 'nome';
  if (r.nome === 'restricao') {
    if (!r.aval) return 'aval';
    if (r.aval === 'nao') return r.outraforma === 'nao' ? 'ruim' : 'outraforma';
  }
  return !r.ent ? 'ent' : r.ent === 'nao' ? 'ent2' : r.ent === 'sim' ? 'preco' : nv.viu.length ? 'duvida' : 'ruim';
}
// O preço do caso dele, do quadro: { pix, cartao: [...], entrada, boletos }, ou null se a conta não cobre
function valores(n, r) {
  const v = n.valores, q = Number(r.quantos) || 1;
  if (r.trat === 'boca') return v.protocolo ? { pix: curto(v.protocolo.total), cartao: Object.values(v.protocolo.cartao).map(x => curto(x.parcela)), entrada: reais(v.protocolo.minima), boletos: curto(v.protocolo.boletos) } : null;
  const a = v.avistaDe[q], b = a && v.boletoPara(q, 0, 0);
  return b ? { pix: curto(a.pix), cartao: Object.values(a.cartao).map(x => curto(x.parcela)), entrada: curto(b.entrada), boletos: curto(b.boletos) } : null;
}
const texto = (n, id, x = {}) => n.mensagens.find(m => m.id === id).texto.replace(/\{(\w+)\}/g, (y, k) => x[k] ?? y);
const falas = (n, id, x) => emPartes(texto(n, id, x)).map(t => ({ texto: t }));
const botoes = (n, id, l, x) => ({ interativo: { texto: texto(n, id, x), botoes: bts(l) } });
// A pergunta em aberto, com os botões dela
function pergunta(n, nv, q = nv.q) {
  const r = nv.r, e = valores(n, r)?.entrada || '', qt = Number(r.quantos) || 1;
  switch (q) {
    case 'abre': return botoes(n, 'nvabre', [['n|nvsimular', 'Simular']]);
    case 'trat': return botoes(n, 'nvtrat', [['p|um', 'Um implante'], ['p|mais', 'Mais de um implante'], ['p|boca', 'Boca toda/Protocolo']]);
    case 'quantos': return { interativo: { texto: texto(n, 'nvquantos'), lista: { botao: 'Escolher', itens: bts([['p|naosei', 'Não sei'], ...Array.from({ length: 9 }, (_, i) => ['p|q' + (i + 2), `${i + 2} implantes`])]) } } };
    case 'prazo': return botoes(n, 'nvprazo', [['p|logo', 'O quanto antes'], ['p|ummes', 'Dentro de 1 mês'], ['p|pesquisa', 'Só estou pesquisando']]);
    case 'exame': return botoes(n, 'nvexame', [['p|pan', 'Tenho exame'], ['p|sem', 'Não tenho exame']]);
    case 'pag': return botoes(n, 'nvpagar', Object.values(FORMAS));
    case 'nome': return botoes(n, 'nvnome', [['n|semrestricao', 'Tenho nome limpo'], ['n|comrestricao', 'Estou com restrição']]);
    case 'aval': return botoes(n, 'nvavalista', [['n|avalista', 'Tenho avalista'], ['n|semavalista', 'Não tenho avalista']]);
    case 'outraforma': return botoes(n, 'nvsemavalista', [['n|pgpix', 'Pago no Pix'], ['n|pgcartao', 'Cartão de terceiros'], ['n|naoposso', 'Não consigo']]);
    case 'ent': return botoes(n, 'nventrada', [['n|nventsim', `Tenho ${e}`], ['n|nventnao', 'Não consigo']], { nventrada: e, oque: r.trat === 'boca' ? 'Para o protocolo' : qt > 1 ? `Para ${qt} implantes` : 'Para 1 implante' });
    case 'ent2': return botoes(n, 'nventrada2', [['n|nvent2sim', 'Sim, consigo'], ['n|nvent2nao', 'Não consigo']], { nventrada: e });
  }
  return null;
}
const outrasFormas = (nv, forma) => ['pix', 'cartao', 'boleto'].filter(f => f !== forma && !(f === 'boleto' && nv.semBoleto)).map(f => FORMAS[f]);
// O preço na forma que ele escolheu, com as outras em botões; logo abaixo, o convite para a ligação. A pergunta do outro orçamento saiu daqui (Dr. Cádes, 01/01/2027, 17h33); os botões dela (nvorcsim, nvorcnao) continuam respondendo a quem já tinha recebido
function preco(n, conv) {
  const nv = conv.noite.nova, r = nv.r, f = r.pag, v = valores(n, r), q = Number(r.quantos) || 1;
  if (!v) return null;
  const oque = r.trat === 'boca' ? 'Seus dentes fixos (protocolo), por arcada, a de cima ou a de baixo' : r.quantos === 'naosei' ? 'Como você ainda não sabe quantos implantes precisa, este é o valor de 1 implante completo, já com a coroa de porcelana'
    : q > 1 ? `Seus ${q} implantes completos, já com a coroa de porcelana` : 'Seu implante completo, já com a coroa de porcelana';
  return [botoes(n, 'nvpreco' + f, outrasFormas(nv, f), { oque, pix: v.pix, parcelas: v.cartao.join('\n'), nventrada: v.entrada, nvboletos: v.boletos + (r.trat === 'boca' ? condicaoJaneiro(n) : '') }), ...depoisDoPreco(n, conv)];
}
// Depois de uma resposta: a próxima pergunta, o preço ou a despedida. Devolve o que receber() precisa fazer
function seguir(n, conv, em, antes = []) {
  const noite = conv.noite, nv = noite.nova, q = proxima(nv);
  if (q === 'preco') {
    nv.q = 'fim';
    const partes = preco(n, conv), primeiro = !nv.viu.length;
    if (!partes) return doutor(n, 'nvrecebi', 'Terminou as perguntas, mas o quadro não tem o preço deste caso. Passe o valor para ele');
    if (!nv.viu.includes(nv.r.pag)) nv.viu.push(nv.r.pag);
    perfilCotou(noite, em);
    noite.vistos = [...new Set([...(noite.vistos || []), 'pfsimulacao'])];
    return { id: 'pfsimulacao', partes: [...antes, ...partes], preco: true, primeiro };
  }
  if (q === 'ruim') {
    nv.q = 'fim'; nv.ruim = nv.r.ent === 'nunca' ? 'entrada' : 'nome';
    return { id: 'encerrar', partes: falas(n, nv.ruim === 'entrada' ? 'nvsementrada' : 'nvsempagar'), ruim: nv.ruim };
  }
  if (q === 'duvida') { // já viu o preço no Pix ou no cartão e não tem a entrada do boleto: o boleto sai dos botões e as outras formas continuam valendo
    nv.q = 'fim'; nv.semBoleto = true;
    return { id: 'nvsemboleto', partes: [botoes(n, 'nvsemboleto', [FORMAS.pix, FORMAS.cartao]), ...depoisDoPreco(n, conv)] };
  }
  nv.q = q;
  return { id: { trat: 'pfimplante', quantos: 'pfquantos', prazo: 'pfprazo', exame: 'pfexame', pag: 'pfpagar', nome: 'pgboleto', aval: 'comrestricao', outraforma: 'semavalista', ent: 'nventrada', ent2: 'nventrada2' }[q], partes: [...antes, pergunta(n, nv)] };
}
const doutor = (n, id, porque) => ({ id, partes: falas(n, id), doutor: porque });
// O que cada resposta leva para a ficha (l.perfil)
const naFicha = (campo, v) => ({ trat: { implante: v, quantos: '' }, quantos: { quantos: v }, prazo: { prazo: v }, exame: { exame: v }, nome: { nome: v }, aval: { nome: v === 'sim' ? 'avalista' : 'semavalista' }, ent: v === 'nao' ? {} : { entrada: v === 'sim' ? 'entsim' : 'entnao' }, outro: { outroorc: v === 'sim' ? 'orcsim' : 'orcnao' } })[campo] || {};
// Mensagem do lead na régua nova. null: não é daqui, segue o atendimento de sempre. Muda conv.noite. Devolve { id, partes, grava, doutor, quer, encerra, ruim, arquivo, aviso }
function novaReceber(n, conv, msg, em) {
  const noite = conv.noite, nv = noite?.nova, b = msg?.botao || '';
  if (!nv?.q || !msg || msg.tipo === 'reaction') return null;
  if (b) return tocou(n, conv, b, em);
  const enc = msg.tipo === 'text' && /^((quero|pode|vou|prefiro) )?encerrar?( o)?( atendimento)?$/.test(norm(msg.texto));
  if (!aberta(nv)) return escreveuNoFim(n, conv, msg, em, enc);
  // Escreveu, mandou áudio ou qualquer foto no meio das perguntas (a foto não vale como resposta, nem na pergunta do exame; 17h35): o aviso da sirene e, em seguida, a pergunta que ele não respondeu (Dr. Cádes, 01/01/2027, 12h51). Na 3ª vez seguida, o doutor
  const vez = vezDoToque(conv, em);
  if (!vez) return { id: 'pfaviso', partes: [], pedaco: true };
  if (vez === 'naocompreende') return doutor(n, 'naocompreende', 'Escreveu três vezes em vez de tocar nos botões. Fale com ele');
  if (nv.q === 'abre') nv.q = 'trat'; // quem escreve na abertura não recebe ela de novo
  return { id: 'pfaviso', partes: [...falas(n, 'nvaviso'), pergunta(n, nv)], aviso: true };
}
function tocou(n, conv, b, em) {
  const noite = conv.noite, nv = noite.nova, r = nv.r;
  if (b === 'n|duvida') return doutor(n, 'nvdoutor', 'Quer falar com o doutor. O automático parou nesta conversa: responda pelo sistema.');
  if (b === 'n|nvsimular') {
    if (nv.q !== 'abre') return aberta(nv) ? repetir(n, nv) : fim(n, conv);
    nv.n++;
    return seguir(n, conv, em, falas(n, 'nvinicia'));
  }
  if (b === 'n|nvquer') {
    if (!nv.viu.length) return aberta(nv) ? repetir(n, nv) : null;
    if (nv.quer && em - nv.quer < 60000) return { id: 'nvquer', partes: [] };
    nv.quer = em;
    return { id: 'nvquer', partes: falas(n, 'nvquer'), quer: true };
  }
  if (['n|pesqfim', 'n|fimja'].includes(b)) return nv.viu.length ? { id: 'pesqfim', partes: falas(n, 'nvencerra'), encerra: true } : null;
  if (RETOMA.includes(b)) return nv.q === 'abre' ? tocou(n, conv, 'n|nvsimular', em) : aberta(nv) ? repetir(n, nv) : voltar(n, conv, em);
  const [campo, v] = DIZ[b] || [];
  if (!campo) return aberta(nv) && /^[np]\|/.test(b) ? repetir(n, nv) : null;
  if (campo === 'outro') {
    if (nv.outro === v) return { id: 'nvoutro' + v, partes: [] };
    nv.outro = v;
    return { id: 'nvoutro' + v, partes: [...falas(n, 'nvoutro' + v), ...(aberta(nv) ? [pergunta(n, nv)] : [])], grava: naFicha('outro', v) };
  }
  if (campo === 'ent' && !['ent', 'ent2', 'fim'].includes(nv.q) || campo === 'aval' && r.nome !== 'restricao') return aberta(nv) ? repetir(n, nv) : fim(n, conv); // botão antigo, de um caminho que ele já largou
  const mesma = r[campo] === v, forma = campo === 'pag', grava = mesma ? {} : naFicha(campo, v);
  if (mesma && !(forma && (nv.q === 'fim' || nv.q === 'outraforma'))) return aberta(nv) ? repetir(n, nv) : fim(n, conv);
  r[campo] = v; nv.n++;
  // Mudou o tratamento ou a quantidade: a entrada é outra
  if (campo === 'trat') { delete r.quantos; delete r.ent; noite.perfil = { ...noite.perfil, implante: v }; delete noite.perfil.quantos; }
  if (campo === 'quantos') { delete r.ent; r.trat = 'mais'; noite.perfil = { ...noite.perfil, implante: 'mais', quantos: v }; grava.implante = 'mais'; }
  if (campo === 'nome') { delete r.aval; delete r.outraforma; }
  if (campo === 'aval') delete r.outraforma;
  if (campo === 'nome' || campo === 'aval') delete nv.ruim;
  if (campo === 'aval' && v === 'nao') nv.semBoleto = true; else if (campo === 'nome' || campo === 'aval') delete nv.semBoleto;
  if (['prazo', 'exame'].includes(campo)) noite.perfil = { ...noite.perfil, [campo]: v };
  if (forma) {
    delete nv.ruim;
    if (v === 'boleto') { if (r.ent === 'nunca') delete r.ent; delete nv.semBoleto; if (r.aval === 'nao') { delete r.aval; delete r.outraforma; } }
    if (v !== 'boleto' || !nv.viu.length) grava.pagamento = v; // quem já viu o Pix ou o cartão só passa para boleto na ficha quando puder pagar assim
  }
  if (campo === 'ent' && v === 'sim') grava.pagamento = 'boleto';
  if (nv.q === 'fim' && ['prazo', 'exame'].includes(campo)) return { ...fim(n, conv), grava }; // corrigiu um botão antigo depois do preço
  return { ...seguir(n, conv, em, campo === 'aval' && v === 'sim' ? falas(n, 'nvavalistaok') : []), grava };
}
const repetir = (n, nv) => ({ id: nv.q === 'trat' ? 'pfimplante' : 'pf' + nv.q, partes: [pergunta(n, nv)] });
const fim = (n, conv) => ({ id: 'nvopcoes', partes: conv.noite.nova.viu.length ? depoisDoPreco(n, conv) : [] });
// Voltou depois: quem não tinha a entrada ouve a pergunta dela de novo; quem já viu o preço vê de novo na última forma
function voltar(n, conv, em) {
  const nv = conv.noite.nova;
  if (nv.ruim === 'entrada') { delete nv.ruim; delete nv.r.ent; nv.n++; return seguir(n, conv, em); }
  if (nv.ruim === 'nome') { delete nv.ruim; delete nv.r.outraforma; nv.n++; return seguir(n, conv, em); }
  if (!nv.viu.length) return null;
  if (!nv.viu.includes(nv.r.pag)) nv.r.pag = nv.viu[nv.viu.length - 1];
  nv.n++;
  return seguir(n, conv, em);
}
// Depois do preço, escrever também traz o aviso da sirene, com o convite para a ligação (ou a pergunta do período) (Dr. Cádes, 01/01/2027, 17h34: "sempre que ele escrever").
// Vai direto para o doutor quem já aceitou a ligação ou pediu mensagem, falou de dor ou de saúde, pediu uma pessoa ou deixou para depois; e, na 3ª vez seguida, qualquer um
function escreveuNoFim(n, conv, msg, em, enc) {
  const nv = conv.noite.nova;
  if (enc && nv.viu.length) return { id: 'pesqfim', partes: falas(n, 'nvencerra'), encerra: true };
  if (msg.tipo === 'sticker' || soCortesia(msg) || msg.tipo === 'text' && soCortes(conv, msg.texto)) return { id: 'nvcortesia', partes: [], calado: true };
  if (nv.ruim) return voltar(n, conv, em);
  if (['image', 'document'].includes(msg.tipo) && (nv.quer || nv.outro === 'sim' || nv.r.exame === 'pan')) { // só quem disse que tem o exame ou o outro orçamento, ou já quer fazer
    const repetida = nv.arq && em - nv.arq < 60000;
    nv.arq = em;
    return { id: 'carorecebi', partes: repetida ? [] : falas(n, 'carorecebi'), arquivo: true };
  }
  if (!nv.quer && !(msg.tipo === 'text' && foraDoAviso(msg.texto))) {
    const vez = vezDoToque(conv, em);
    if (!vez) return { id: 'pfaviso', partes: [], pedaco: true };
    if (vez === 'naocompreende') return doutor(n, 'naocompreende', 'Escreveu três vezes em vez de tocar nos botões. Fale com ele');
    return { id: 'pfaviso', partes: [...falas(n, 'nvaviso'), ...depoisDoPreco(n, conv)], aviso: true };
  }
  return doutor(n, 'nvrecebi', `Viu o preço e escreveu: "${String(msg.texto || (msg.tipo === 'audio' ? 'áudio' : 'mensagem')).slice(0, 160)}"`);
}
// Para os lembretes (lib/sumiu.js): a pergunta em aberto, sem a explicação, ou, depois do preço, os botões do convite para a ligação
function novaPendente(n, conv) {
  const nv = conv.noite.nova, { texto, ...opcoes } = (aberta(nv) ? pergunta(n, nv) : ligacaoPendente(n, conv) || { interativo: { texto: '', botoes: [] } }).interativo;
  return { pergunta: texto, opcoes };
}
const novaPasso = nv => aberta(nv) ? 'pergunta' : nv?.viu?.length && !nv.quer && !nv.ruim ? 'preco' : '';
// De quem é a vez: um na nova, o seguinte na anterior. guardado = o que está em config:roteiro. quem: os últimos números, para duas mensagens do mesmo lead não contarem como dois leads
function escolherRoteiro(guardado, wa, modo = 'alternar') {
  const g = guardado || {}, ja = (g.quem || []).find(x => x[0] === wa);
  if (ja) return { roteiro: ja[1], muda: null };
  const roteiro = ['nova', 'anterior'].includes(modo) ? modo : g.ult === 'nova' ? 'anterior' : 'nova';
  return { roteiro, muda: { ult: roteiro, nova: (g.nova || 0) + (roteiro === 'nova'), anterior: (g.anterior || 0) + (roteiro === 'anterior'), quem: [...(g.quem || []), [wa, roteiro]].slice(-30) } };
}
// Resumo para o aviso do celular: "1 implante, no Pix, quer fazer o quanto antes, já tem exame"
function novaResumo(nv) {
  const r = nv.r, q = Number(r.quantos) || 1;
  return [r.trat === 'boca' ? 'Protocolo' : r.quantos === 'naosei' ? 'Mais de um implante' : q > 1 ? `${q} implantes` : '1 implante', { pix: 'no Pix', cartao: 'no cartão', boleto: 'no boleto' }[r.pag], { logo: 'quer fazer o quanto antes', ummes: 'quer fazer em até 1 mês', pesquisa: 'está pesquisando' }[r.prazo], r.exame === 'pan' ? 'já tem exame' : '', nv.outro === 'sim' ? 'já fez outro orçamento' : ''].filter(Boolean).join(', ');
}
module.exports = { comecar, pergunta, aberta, novaReceber, novaPendente, novaPasso, escolherRoteiro, novaResumo, valores };
