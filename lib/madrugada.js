// Atendimento automático da madrugada: decide o que responder ao lead que chama enquanto ninguém está atendendo.
// Só lógica, sem rede (quem manda é o api/whatsapp.js). Textos em /atendimento-madrugada.json; o que for editado na
// Régua fica em config:marketing.madrugada. Botões chegam como "n|assunto".
// O botão "Atendimento automático" (Conversas) usa o mesmo roteiro a qualquer hora: config:marketing.madrugada.agora = { em }
// guarda quando foi ligado, e só entra quem chamou pela primeira vez depois disso.
// conv.noite = { em, vistos: [assuntos já respondidos] }
const PADRAO = require('../atendimento-madrugada.json');
const { dadosDaConversa, dataErrada, nascimentoDe, pediuDados } = require('./dados-paciente.js');
const { panVaga, panMarcas } = require('./panoramica.js');

const CONHECE = require('../conhecimento-ia.json');
const { taxasDoLead } = require('../orcamento-conta.js'), { quadro } = require('../fases.js');

// Valores do quadro "Valores e informações" (Conversas), em config:marketing.madrugada.info = { valores, texto, em }.
// {total} é o pacote completo à vista no Pix. Nos textos entram como {implante} {total} {parcela} {totalcartao}: mudou no quadro, muda em todas as respostas.
const reais = v => 'R$ ' + Number(v).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
// Pacote completo no cartão, de 2x a 12x: a taxa da maquininha vai por cima, para a clínica receber o valor à vista inteiro.
// Cada parcela é arredondada para o real inteiro de cima. A tela faz a mesma conta (mktParcela, no index.html).
const PARCELAS = 12;
const parcelaDe = (avista, n, taxa) => Math.ceil(avista / (1 - taxa / 100) / n - 1e-6);
// Boleto: o 1º implante completo tem um preço e cada um a mais, no mesmo tratamento, outro; a entrada é uma só. O resto vai em
// boletos de real inteiro arredondado para cima, e o total informado é a soma do que ele paga. A tela faz a mesma conta (mktBoleto).
const MAX_IMPLANTES = 10, MENOR_PRAZO = 10;
// Entrada do implante completo: a do 1º; com 2 ou 3, entrada2 por implante; de 4 em diante, entrada4 por implante (Dr. Cádes, 25/12/2026).
// A entradaMais ficou só para o tratamento por partes
const entradaDe = (v, q) => q >= 4 ? v.entrada4 * q : q > 1 ? v.entrada2 * q : v.entrada;
// O preço do quadro, com a entrada mínima em v.boletos (6), já leva os juros ao mês e a tarifa de cada boleto. Tirando os dois, sobra o valor de hoje: a entrada
// abate dele, e só o que falta paga juros, pelo tempo que levar. Entrada maior ou menos boletos, menos juros (Dr. Cádes, 27/12/2026). null se não dá
function boletoDe(v, q, k, tarifa, entrada) {
  const minima = entradaDe(v, q), j = v.boletoJuros / 100, e = Math.max(minima, entrada || 0), fator = n => j > 0 ? (1 - Math.pow(1 + j, -n)) / j : n;
  const base = Math.ceil((v.boleto + v.boletoMais * (q - 1) - minima) / v.boletos - 1e-6), resta = minima + (base - tarifa) * fator(v.boletos) - e;
  if (!(k >= 1) || k > maxBoletos(v, q) || resta <= 0) return null;
  const p = Math.ceil(resta / fator(k) + tarifa - 1e-6);
  return { entrada: reais(e), boletos: `${k} ${k === 1 ? 'boleto' : 'boletos'} de ${reais(p)}`, totalboleto: reais(e + p * k) };
}
// 2 implantes: no máximo 6 boletos; 3: no máximo 10. A partir de 4, de boletosMax a boletosMax4 (Dr. Cádes, 25/12/2026)
const maxBoletos = (v, q) => Math.max(v.boletos, q >= 4 ? v.boletosMax4 : q === 3 ? v.boletosMax3 : q === 2 ? v.boletosMax2 : v.boletosMax1);
// Já recebeu a simulação de 2 ou 3 implantes em mais boletos do que isso, antes dessa regra: o orçamento dele continua como foi passado
const prazoAntigo = (conv, v, q) => (conv?.msgs || []).some(m => m.de === 'clinica' && m.status !== 'failed' && String(m.texto || '').includes('entrada de ' + reais(v.entrada2 * q)) && [...m.texto.matchAll(/\b(\d{1,2}) boletos de/g)].some(x => Number(x[1]) > v['boletosMax' + q]));
// Tratamento por partes: 'c' só a cirurgia, 'p' cirurgia com provisório, 'd' a coroa feita depois. Os preços do quadro são à vista, por implante,
// então qualquer número de boletos já leva os juros e a tarifa. Só a cirurgia tem preço próprio no boleto, por implante (cirboleto), dividido sem juros
// até v.boletos (6), como o implante completo (Dr. Cádes, 25/12/2026). A entrada cobre o custo daquela parte. A tela faz a mesma conta (mktParte)
const PARTES = {
  c: { preco: v => v.implante, noBoleto: v => v.cirboleto, entrada: (v, q) => v.entrada + v.entradaMais * (q - 1), max1: v => v.boletosCir1, curto: 'só a cirurgia', nome: q => `só a cirurgia de ${implantes(q)}`, longo: q => `só a cirurgia de ${implantes(q)}, sem o provisório e sem a coroa` },
  p: { preco: v => v.cirprov, entrada: (v, q) => v.entrada + v.entradaMais * (q - 1), max1: v => v.boletosParc1, curto: 'a cirurgia com o provisório', nome: q => `a cirurgia com o provisório de ${implantes(q)}`, longo: q => `a cirurgia com o provisório de ${implantes(q)}, sem a coroa` },
  d: { preco: v => v.coroadepois, entrada: (v, q) => v.entradacoroa * q, max1: v => v.boletosParc1, curto: 'a coroa feita depois', nome: q => q > 1 ? `a coroa feita depois, para ${q} implantes,` : 'a coroa feita depois', longo: q => `a coroa de ${implantes(q)} depois da cirurgia` }
};
const implantes = q => q > 1 ? `${q} implantes` : '1 implante';
const maxParte = (v, c, q) => q > 1 ? v.boletosCir : PARTES[c].max1(v);
function boletoParte(v, c, q, k, tarifa, entrada) {
  const j = v.boletoJuros / 100, e = Math.max(PARTES[c].entrada(v, q), entrada || 0), proprio = PARTES[c].noBoleto?.(v) > 0, resta = (proprio ? PARTES[c].noBoleto(v) : PARTES[c].preco(v)) * q - e;
  if (!(k >= 1) || k > maxParte(v, c, q) || !(resta > 0)) return null;
  const p = Math.ceil((proprio && k <= v.boletos ? resta / k : resta / (j > 0 ? (1 - Math.pow(1 + j, -k)) / j : k) + tarifa) - 1e-6);
  return { entrada: reais(e), boletos: `${k} ${k === 1 ? 'boleto' : 'boletos'} de ${reais(p)}`, totalboleto: reais(e + p * k) };
}
// Quem veio de um anúncio que já traz a parcela do cartão em 12x (anunciosParcela, no conhecimento-ia.json) ouve a parcela do anúncio
const veioDaParcela = conv => (conv?.msgs || []).some(m => (CONHECE.anunciosParcela || []).includes(String(m.anuncio?.id || '')));
// Quem veio só de anúncio sem os R$ 700 (anunciosSem700) não ouve a explicação deles; os outros ouvem antes do preço completo (Dr. Cádes, 25/12/2026)
const noiteVem700 = conv => { const ids = (conv?.msgs || []).map(m => String(m.anuncio?.id || '')).filter(Boolean); return !ids.length || ids.some(x => !(CONHECE.anunciosSem700 || []).includes(x)); };
function noiteValores(cfg, conv) {
  const v = quadro(CONHECE.valores, cfg?.madrugada?.info?.valores, cfg?.madrugada?.info?.em), antigo = prazoAntigo(conv, v, 2);
  // Quem já ouviu o protocolo com 18x de R$ 479,90 (só em 02/01/2027) continua com ele
  if (v.protParcela === 499.99 && (conv?.msgs || []).some(m => m.de === 'clinica' && m.status !== 'failed' && String(m.texto || '').includes('479,90'))) v.protParcela = 479.9;
  if (prazoAntigo(conv, v, 3)) v.boletosMax3 = v.boletosMax;
  if (antigo) v.boletosMax2 = v.boletosMax;
  // Para vários implantes o Pix é o valor de 1 vezes a quantidade, sem desconto, e o cartão sai da mesma conta
  // O preço no cartão é fixo e não acompanha as taxas do Financeiro (Dr. Cádes, 30/12/2026): taxasCartao é a tabela que formou o preço de hoje,
  // e só muda quando ele pedir preço novo. A tela usa a mesma (PRECO_CARTAO, no index.html). Quem já ouviu o preço de antes continua com ele (Dr. Cádes, 30/12/2026)
  const hoje = CONHECE.taxasCartao, dele = taxasDoLead(conv?.msgs, v, hoje, veioDaParcela(conv) ? v.parcelaAnuncio : 0);
  const cartao = (avista, taxas = dele.i) => Object.fromEntries(Object.keys(CONHECE.taxasCartao).map(k => { const p = parcelaDe(avista, k, taxas[k]); return [k, { parcela: `${k}x de ${reais(p)}`, total: reais(k * p) }]; }));
  const avistaDe = {};
  for (let q = 1; q <= MAX_IMPLANTES; q++) avistaDe[q] = { pix: reais(v.completo * q), cartao: cartao(v.completo * q) };
  if (v.parcelaAnuncio > 0 && veioDaParcela(conv)) for (let q = 1; q <= MAX_IMPLANTES; q++) {
    const p = Math.min(v.parcelaAnuncio * q, parcelaDe(v.completo * q, PARCELAS, hoje[PARCELAS]));
    avistaDe[q].cartao[PARCELAS] = { parcela: `${PARCELAS}x de ${reais(p)}`, total: reais(PARCELAS * p) };
  }
  const parcelas = avistaDe[1].cartao;
  const tarifa = cfg?.tarifaBoleto ?? CONHECE.taxaBoleto, porImplantes = {};
  // k = 0: não pediu um número. 1 ou 2 implantes: o preço de 6. 3: a de 10, porque a de 6 fica alta. De 4 em diante: as de 12 e de 18 (Dr. Cádes, 25/12/2026). Pediu mais do que dá: ouve o limite antes
  const boletoPara = (q, k, e, c) => {
    if (c) {
      const max = maxParte(v, c, q), b = boletoParte(v, c, q, Math.min(k || max, max), tarifa, e);
      return b && { ...b, limite: k > max ? `No boleto, ${PARTES[c].curto} dá para fazer em até ${max} vezes` : '', maisprazo: '', emvezes: q > 1 ? ` em ${Math.min(k || max, max)} vezes` : '' };
    }
    const max = maxBoletos(v, q), menor = q >= 4 ? v.boletosMax : MENOR_PRAZO, curta = !k && q > 1 && max > menor && boletoDe(v, q, menor, tarifa, e), longa = curta && boletoDe(v, q, max, tarifa, e);
    if (longa) return { ...longa, boletos: `${curta.boletos} ou ${longa.boletos}`, totalboleto: `${curta.totalboleto} em ${menor} vezes ou ${longa.totalboleto} em ${max} vezes`, limite: '', maisprazo: 'Se quiser ver outra simulação no boleto, me escreva em quantas parcelas fica melhor', emvezes: '' };
    if (!k && q > 1 && max === menor) return { ...boletoDe(v, q, max, tarifa, e), limite: '', maisprazo: 'Se quiser ver outra simulação no boleto, me escreva em quantas parcelas fica melhor', emvezes: '' };
    const passou = k > max, b = boletoDe(v, q, passou ? max : k || v.boletos, tarifa, e);
    return b && { ...b, limite: passou ? `No boleto dá para fazer em até ${max} vezes` : '', maisprazo: !k && max > v.boletos ? `Se preferir uma parcela menor, pode ser em até ${boletoDe(v, q, max, tarifa, e).boletos}` : '',
      emvezes: max > v.boletos ? ` em ${passou ? max : k || v.boletos} vezes` : '' };
  };
  for (let q = 1; q <= MAX_IMPLANTES; q++) porImplantes[q] = { minima: entradaDe(v, q), max: maxBoletos(v, q), boletos: Array.from({ length: maxBoletos(v, q) - v.boletos + 1 }, (_, i) => boletoDe(v, q, v.boletos + i, tarifa).boletos) };
  // Cada parte, por quantidade de implantes, no mesmo formato. Sem preço no quadro, a parte não existe e a pergunta vai para uma pessoa
  const partes = {};
  for (const c of Object.keys(PARTES)) {
    partes[c] = {};
    const preco = Number(PARTES[c].preco(v));
    for (let q = 1; preco > 0 && q <= MAX_IMPLANTES; q++) partes[c][q] = { minima: PARTES[c].entrada(v, q), max: maxParte(v, c, q), pix: reais(preco * q), cartao: cartao(preco * q), boletos: Array.from({ length: maxParte(v, c, q) }, (_, i) => boletoParte(v, c, q, i + 1, tarifa)?.boletos).filter(Boolean) };
  }
  // Protocolo (arcada toda), por arcada: os valores do quadro saem como estão, sem conta de juros. O total do boleto só para quem pergunta
  // Protocolo no cartão: as parcelas de 12x e de 18x são fixas (Dr. Cádes, 25/12/2026). Em menos de 12 vezes, a conta das taxas, para ele receber o mesmo que em 12x
  const fixa = (k, p) => ({ parcela: `${k}x de ${reais(p)}`, total: reais(k * p) }), taxa12 = hoje[PARCELAS];
  const protCartao = v.protCartao12 > 0 ? { ...cartao(v.protCartao12 * PARCELAS * (1 - taxa12 / 100), hoje), [PARCELAS]: fixa(PARCELAS, v.protCartao12), ...(v.protCartao18 > 0 ? { 18: fixa(18, v.protCartao18) } : {}) } : cartao(v.protocolo, hoje);
  const doCartao = k => { const l = k ? [k] : protCartao[18] ? [18, PARCELAS] : [PARCELAS]; return { parcela: l.map(x => protCartao[x].parcela).join(' ou '), totaiscartao: l.map(x => `${protCartao[x].total} em ${x}x`).join(' ou ') }; }; // sem dizer em quantas vezes, os dois
  // Protocolo no boleto com outra entrada ou menos boletos: a condição do quadro (1.699 + 18x 499,99) já leva os juros ao mês e a tarifa de cada boleto. Tirando os dois,
  // sobra o valor de hoje; a entrada abate dele e só o que falta paga juros, pelo tempo que levar. A parcela nunca fica abaixo da do quadro (Dr. Cádes, 27/12/2026)
  const jp = v.boletoJuros / 100, fatorP = k => jp > 0 ? (1 - Math.pow(1 + jp, -k)) / jp : k, hojeP = v.protEntrada + (v.protParcela - tarifa) * fatorP(v.protBoletos);
  // Na entrada e no prazo do quadro sai a parcela do quadro, com os centavos; nas outras contas, real inteiro
  const parcelaP = (e, k) => { const p = hojeP - e > 0 ? (hojeP - e) / fatorP(k) + tarifa : 0; return Math.abs(p - v.protParcela) < 0.005 ? v.protParcela : p && Math.ceil(p - 1e-6); };
  const maxP = e => { let k = v.protBoletos; while (k > 1 && parcelaP(e, k) < v.protParcela) k--; return k; };
  const protocolo = v.protocolo > 0 && v.protEntrada > 0 && v.protBoletos > 0 && v.protParcela > 0 ? { total: reais(v.protocolo), entrada: reais(v.protEntrada), boletos: `${v.protBoletos} boletos de ${reais(v.protParcela)}`, totalboleto: reais(v.protEntrada + v.protBoletos * v.protParcela), vezes: v.protBoletos, minima: v.protEntrada, hoje: hojeP, parcelaDe: parcelaP, maxDe: maxP, cartao: protCartao, doCartao, ...doCartao(0) } : null;
  // O protocolo em duas etapas, por arcada, no Pix, no cartão ou no boleto. É proposta de negociação (lib/caro.js): não sai no orçamento
  const protPartes = protocolo && v.protParte1 > 0 && v.protParte2 > 0 ? { parte1: reais(v.protParte1), parte2: reais(v.protParte2), somapartes: reais(v.protParte1 + v.protParte2), cartao1: cartao(v.protParte1, dele.e), cartao2: cartao(v.protParte2, dele.e), // o total só é dito a quem pergunta
    // 1ª etapa no boleto: entrada fixa e só duas opções (Dr. Cádes, 25/12/2026)
    ...(v.protP2Entrada > 0 && v.protP2Em6 > 0 && v.protP2Em12 > 0 ? { p2entrada: reais(v.protP2Entrada), p2em6: reais(v.protP2Em6), p2em12: reais(v.protP2Em12), p2total6: reais(v.protP2Entrada + 6 * v.protP2Em6), p2total12: reais(v.protP2Entrada + 12 * v.protP2Em12) } : {}),
    ...(v.protP1Entrada > 0 && v.protP1Em6 > 0 && v.protP1Em12 > 0 ? { p1entrada: reais(v.protP1Entrada), p1em6: reais(v.protP1Em6), p1em12: reais(v.protP1Em12), p1total6: reais(v.protP1Entrada + 6 * v.protP1Em6), p1total12: reais(v.protP1Entrada + 12 * v.protP1Em12) } : {}) } : null;
  return { prazoAntigo: antigo, protocolo, protPartes, partes, ...boletoPara(1, 0), maxboletos: String(porImplantes[1].max), entradaminima: reais(porImplantes[1].minima), paraquantos: '', boletoPara, porImplantes, avistaDe, menosvezes: 'Se quiser em menos vezes, me diga em quantas', implante: reais(v.implante), total: reais(v.completo), parcela: parcelas[PARCELAS].parcela, totalcartao: parcelas[PARCELAS].total, parcelas };
}
// Respostas que a clínica ensinou à IA (botão na mensagem, em Conversas): config:marketing.madrugada.ensinadas = [{ id, p, r, em, msg }]
const noiteEnsinadas = cfg => (cfg?.madrugada?.ensinadas || []).filter(x => x?.p && x?.r).slice(-80);
const noiteInformacoes = cfg => String(cfg?.madrugada?.info?.texto ?? CONHECE.informacoes);

// Dias de atendimento do quadro: [{ d: 'aaaa-mm-dd', p: período }]. Vale o primeiro que ainda não terminou, no horário de Brasília; acabou o período, passa sozinho para o seguinte
const PERIODOS_AGENDA = { manha: [12, 'apenas pelo período da manhã'], tarde: [18, 'apenas pelo período da tarde'], dia: [18, 'pela manhã e à tarde'], noite: [22, 'apenas pelo período da noite'] };
const SEMANA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
function noiteProximoDia(cfg, agora = Date.now()) {
  const hoje = new Date(agora - 3 * 3600000).toISOString(), dia = hoje.slice(0, 10), hora = Number(hoje.slice(11, 13));
  const x = (cfg?.madrugada?.info?.agenda || CONHECE.agenda || []).filter(a => /^\d{4}-\d{2}-\d{2}$/.test(a?.d) && PERIODOS_AGENDA[a.p] && (a.d > dia || a.d === dia && hora < PERIODOS_AGENDA[a.p][0]))
    .sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : PERIODOS_AGENDA[a.p][0] - PERIODOS_AGENDA[b.p][0])[0];
  if (!x) return '';
  const [, mes, d] = x.d.split('-').map(Number);
  return `dia ${d}/${mes} (${SEMANA[new Date(x.d + 'T12:00:00Z').getUTCDay()]}), ${PERIODOS_AGENDA[x.p][1]}`; // sempre com o dia da semana e o período (Dr. Cádes, 25/12/2026)
}

const ASSUNTOS = ['valor', 'pagamento', 'local', 'como'];
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9$?]+/g, ' ').trim();

// conv: a conversa de quem vai receber, porque um anúncio pode ter a sua parcela
function noiteCfg(cfg, conv) {
  const c = cfg?.madrugada || {}, t = c.textos || {}, v = noiteValores(cfg, conv), proximoDia = noiteProximoDia(cfg);
  v.proximodia = proximoDia;
  const vaga = panVaga(cfg?.madrugada?.info?.agenda || CONHECE.agenda), marcasVaga = panMarcas(vaga);
  // Sem dia em que o exame chegue a tempo, vale o texto que não promete vaga. Os textos da panorâmica (pan...) são preenchidos na hora de mandar
  const editado = m => t[m.chave || m.id] || m.texto; // chave: o texto padrão mudou a pedido do doutor, então a edição guardada antes não vale mais
  const comVaga = m => { const x = editado(m); return /^pan/.test(m.id) ? x : m.semVaga && !vaga && /\{(diavaga|prazoexame)\}/.test(x) ? m.semVaga : x.replace(/\{(diavaga|prazoexame)\}/g, (y, k) => marcasVaga[k] ?? y); };
  const preencher = (x, y = v) => x.replace(/\{(implante|total|parcela|totalcartao|totaiscartao|quantos|entrada|boletos|totalboleto|maisprazo|menosvezes|limite|emvezes|maxboletos|entradaminima|paraquantos|oque|proximodia)\}/g, (m, k) => y[k] ?? v[k] ?? m);
  const n = { ...PADRAO, vem700: noiteVem700(conv), exame: conv?.noite?.perfil?.foto || conv?.noite?.vistos?.includes('arquivo') ? 'recebido' : ['pan', 'tomo'].includes(conv?.noite?.perfil?.exame) ? 'tem' : '', maisAjuda: () => noiteMensagem(n, 'maisajuda', [], true), passo: (id, q) => noiteMensagem(n, id, [], true, { q, k: 0, c: '' }), perfil: !!(c.perfil ?? PADRAO.perfil), proximoDia, vaga, marcasVaga, anotaNome: !!vaga && /\{diavaga\}/.test(t.comecar || PADRAO.mensagens.find(m => m.id === 'comecar').texto), ligado: !!(c.ligado ?? PADRAO.ligado), agoraEm: Number(c.agora?.em) || 0, valores: v, informacoes: noiteInformacoes(cfg), ensinadas: noiteEnsinadas(cfg).map(x => ({ p: x.p, r: preencher(x.r) })), mensagens: PADRAO.mensagens.map(m => ({ ...m, texto: preencher(comVaga(m)) })),
    // Só o valor total ("a partir de", que é o do Pix), para q implantes completos (1 tem texto próprio), no fim das perguntas iniciais. As parcelas saem depois, em Quero parcelar (Dr. Cádes, 31/12/2026). '' se a conta não cobre essa quantidade
    simulacaoDe: (q, id = q > 1 ? 'pfsimulacao' : 'pfsimulacao1') => v.avistaDe[q] ? preencher(editado(PADRAO.mensagens.find(m => m.id === id)), { quantos: String(q), total: v.avistaDe[q].pix }) : '',
    simulacaoProtocolo: v.protocolo ? preencher(editado(PADRAO.mensagens.find(m => m.id === 'pfsimulacaoprotocolo')), v.protocolo) : '',
    // Texto de preço (total, parcelado ou boleto) para q implantes em k vezes; k = 0: não pediu um número. null se a clínica não faz
    textoPreco: (id, q, k, e, parte) => {
      if (parte === 't') { const x = v.protocolo && PADRAO.mensagens.find(m => m.id === id + 'protocolo'); const vezes = ['parcelado', 'juroscartao'].includes(id) && k || 0; return x && (!vezes || v.protocolo.cartao[vezes]) ? preencher(t[x.id] || x.texto, { ...v.protocolo, ...v.protocolo.doCartao(vezes), menosvezes: vezes ? '' : v.menosvezes }) : null; }
      const a = (parte ? v.partes[parte] : v.avistaDe)[q], c = a?.cartao[k || PARCELAS], b = a && v.boletoPara(q, k, e, parte), boletos = (parte ? v.partes[parte] : v.porImplantes)[q];
      const y = !a ? null : id === 'total' ? { total: a.pix } : id === 'parcelado' ? c && { parcela: c.parcela, totalcartao: c.total, total: a.pix, menosvezes: k ? '' : v.menosvezes } : id === 'juroscartao' ? c && { parcela: c.parcela, totalcartao: c.total } : id === 'jurosambos' ? b && { ...b, parcela: a.cartao[PARCELAS].parcela, totalcartao: a.cartao[PARCELAS].total } : b;
      const m = parte && PADRAO.mensagens.some(x => x.id === id + 'cirurgia') ? id + 'cirurgia' : q > 1 && PADRAO.mensagens.some(x => x.id === id + 'varios') ? id + 'varios' : id;
      return y ? preencher(t[m] || PADRAO.mensagens.find(x => x.id === m).texto, { ...y, quantos: String(q), oque: parte ? PARTES[parte][id === 'total' ? 'longo' : 'nome'](q) : '', maxboletos: String(boletos.max), entradaminima: reais(boletos.minima), paraquantos: q > 1 ? ` para ${q} implantes` : '' }) : null;
    } };
  return n;
}
// Quantos implantes a pessoa disse que precisa (vale a última vez que falou); 1 se não disse
const NUMEROS = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10 };
// conv.noite.disse: hora em que o doutor ditou o que o caso precisa (lib/recado.js). O que o lead tinha dito antes sobre isso não vale mais
const antesDoDoutor = (conv, m) => m.em <= conv.noite?.disse;
function noiteQuantos(conv, padrao = 1) {
  let q = 0;
  for (const m of conv.msgs || []) if (m.de === 'paciente' && m.texto && !m.botao && !antesDoDoutor(conv, m))
    for (const x of norm(m.texto).replace(/\bcirurgias? de (\w+)(?! (?:implantes?|dentes?|horas?|minutos?|mil)\b)/g, 'cirurgia de $1 implantes').matchAll(/\b(\d{1,2}|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez) (?:dentes?|implantes?)\b/g)) q = Number(x[1]) || NUMEROS[x[1]] || q;
  return q || padrao;
}
// O que a pessoa quer fazer agora, pela última vez que falou: uma das PARTES, ou '' o implante completo
const SO_CIRURGIA = /\b(so|apenas|somente)( \w+){0,3} (cirurgia|cirurgica|pino|implante)\b|\bcoroa( \w+){0,4} depois\b|\bdepois( \w+){0,4} coroa\b|\bsem( \w+){0,3} coroa\b/;
const noiteTempo = texto => /\b(quanto tempo|quando|quantos (dias|meses))\b/.test(norm(texto));
const SO_O_PINO = /\b(so|apenas|somente)( \w+){0,3} (cirurgia|cirurgica|pino|implante)\b/, COROA_DEPOIS = /\bcoroa( \w+){0,4} depois\b|\bdepois( \w+){0,4} coroa\b|\bsem( \w+){0,3} coroa\b|\bdeix\w+( \w+){0,3} coroa\b/;
const FALA_PRECO = /\b(quanto|qto|qnto|qt|valor|valores|preco|custa|sai|parcel\w*|cartao|boletos?|entrada|vezes|\d+ ?x)\b/;
// Protocolo: os dentes fixos de uma arcada inteira. 't' entra, '' volta ao implante unitário, null não fala disso. "Raio-X da boca toda" não conta
const PROTOCOLO = /\bprotocolos?\b|\b(boca|arcadas?) (toda|inteira|completa|superior|inferior|de cima|de baixo)\b|\b(toda|inteira) (a )?(boca|arcada)\b|\b(duas|2) arcadas\b|\btodos (os )?(meus )?dentes\b/;
function noiteProtocolo(t, jaEsta) {
  if (/\bnao (e|quero|preciso|seria)( \w+){0,3} (protocolo|boca toda|arcada)\b/.test(t)) return '';
  if (PROTOCOLO.test(t)) return !/\bprotocolos?\b/.test(t) && /\b(raio|raios|rx|panoramic[oa]|radiografia|tomografia|exames?)\b/.test(t) ? null : 't';
  return jaEsta && /\b(um|uma|1|dois|duas|tres|[2-9]|unico) (implantes?|dentes?)( so)?\b|\bunitario\b|\bimplante (normal|simples)\b/.test(t) ? '' : null;
}
// O que esta mensagem muda, ou null. emPartes: a conversa já é do tratamento por partes
function noiteModoFala(texto, emPartes) {
  const prot = noiteProtocolo(norm(texto), emPartes === 't');
  if (prot !== null || emPartes === 't') return prot;
  const t = norm(texto), depois = COROA_DEPOIS.test(t), coroa = /\bcoroas?\b/.test(t), preco = FALA_PRECO.test(t);
  if (/\bcomplet[oa]s?\b|\btudo junto\b/.test(t)) return '';
  if (noiteTempo(t)) return null;
  if (/\bprovisori/.test(t) && !/\bsem( \w+){0,4} provisori/.test(t) && (/\bcirurgia( \w+){0,7} provisori/.test(t) || SO_CIRURGIA.test(t) || emPartes && (preco || /\bcom (o |um )?provisori/.test(t)))) return coroa && !depois ? '' : 'p';
  if (/\bcoroa( depois)? (custa|sai|fica|vai (custar|ficar|sair)|e) (por )?(quanto|qto)\b|\b(quanto|qto|valor|preco) (\w+ ){0,3}(a|da) coroa\b/.test(t) && !/\b(quanto|valor|preco)( \w+){0,3} cirurgia\b|\b(com|sem|deix\w+|(?<!coroa )depois)( \w+){0,2} coroa\b/.test(t) && (emPartes || depois && /\b(cirurgia|pino)\b/.test(t))) return 'd'; // "se eu fizer só a cirurgia, a coroa depois custa quanto?"
  if (coroa && preco && !/\b(cirurgia|pino|sem|deix\w+)\b/.test(t) && !SO_O_PINO.test(t) && !(depois && /\bimplante\b/.test(t) && !emPartes)) { // pergunta o preço da coroa
    if (/\bja (tenho|fiz|coloquei|botei)\b/.test(t) || !emPartes && /\b(so|apenas|somente) (a |as )?coroas?\b/.test(t)) return null;
    return depois || emPartes && !/\b(com|tudo|junto|total)\b/.test(t) ? 'd' : '';
  }
  return SO_CIRURGIA.test(t) ? 'c' : null;
}
// A frase pronta do anúncio do protocolo só vale enquanto ele não escolhe outra coisa: "Um implante" ou "Mais de um implante" (Dr. Cádes, 27/12/2026)
// "Olá! Vi o protocolo com entrada de R$ 2.500 e quero saber mais" (anúncios de 30/12/2026) também é a frase pronta: dizia "boca toda" e pulava a pergunta 1 (Dr. Cádes, 31/12/2026)
const FRASE_DO_ANUNCIO = /^((ola|oi) )?vi o (anuncio d[oe]s? )?(implantes?|protocolos?)( (com|de|por|em|a partir) [a-z0-9$ ]{1,50})? e quero saber mais$/;
const fraseDoAnuncio = texto => FRASE_DO_ANUNCIO.test(norm(texto)), fraseDoProtocolo = texto => fraseDoAnuncio(texto) && /\bprotocolos?\b/.test(norm(texto));
const semBocaToda = conv => ['um', 'mais', 'alguns'].includes(conv.noite?.perfil?.implante);
function noiteModo(conv) {
  const guardado = conv.noite?.c ? PARTES[conv.noite.c] || conv.noite.c === 't' ? conv.noite.c : 'c' : conv.noite?.perfil?.implante === 'boca' ? 't' : ''; // boca toda nas perguntas iniciais: é o protocolo
  let modo = null;
  const outro = semBocaToda(conv);
  for (const m of conv.msgs || []) if (m.de === 'paciente' && m.texto && !antesDoDoutor(conv, m) && !(outro && fraseDoProtocolo(m.texto))) modo = m.botao ? m.botao === 'n|total' ? '' : modo : noiteModoFala(m.texto, (modo ?? guardado) === 't' ? 't' : guardado === 't' ? '' : guardado) ?? modo;
  return modo ?? guardado;
}
// Ordem da conversa de preço: primeiro o Pix; o parcelado só depois de perguntar do cartão; o boleto só depois de saber da restrição no CPF
const NOME_VISTO = ['entboletook', 'semrestricao', 'avalista', 'boleto', 'boletovarios', 'pgboletook', 'pgavalista'];
// Fim do orçamento: "Qual forma de pagamento fica melhor?". Quem escolhe o boleto já viu os valores: passa pela restrição e pelo avalista e é convidado a agendar, sem repetir preço
const DEPOIS_DO_BOLETO = { semrestricao: 'pgboletook', avalista: 'pgavalista', possopagar: 'pgposso' };
function formaDita(texto) {
  if (/\?/.test(texto)) return null;
  const t = norm(texto).split(' ').filter(x => !/^(a|o|no|na|em|de|pelo|pela|por|pra|para|mim|eu|sim|quero|prefiro|seria|melhor|pago|pagar|pagamento|acho|que|e|fica|forma|opcao|vou|querer|ok)$/.test(x)).join(' ');
  if (/^(parcelar|parcelad[oa]|parcelamento|parcelas?|dividir)$/.test(t)) return 'parcelar';
  return /^(pix|a?vista|dinheiro|pix a?vista|a?vista pix|pix( com)? desconto)$/.test(t) ? 'pgpix' : /^boletos?( parcelado)?$/.test(t) ? 'pgboleto' : /^cartao( credito)?( parcelado)?( (12|18) ?(x|vezes))?$/.test(t) ? 'pgcartao' : null;
}
// No protocolo não há outra entrada nem outro prazo no boleto: null (vai para uma pessoa)
// ja: o id já passou pelo noitePasso
const passoProtocolo = (id, vistos, ja) => ['entradamaior', 'entradamenor'].includes(id) ? null : ['valor', 'anuncio'].includes(id) ? 'total' : ja ? id : noitePasso(id, vistos);
function noitePasso(id, vistos, toque) {
  if (id === 'orcamento') return 'valor'; // sem as perguntas iniciais; com elas, quem responde é o lib/perfil.js
  // Aceitou o pedido: primeiro o nome e o nascimento, depois "particular ou plano?" (Dr. Cádes, 28/12/2026)
  if (['pedir', 'querpedido'].includes(id)) return vistos.includes('pedir') ? 'pedir' : 'pandados';
  if (id === 'diaok') return 'comecar'; // escolheu o próximo dia de atendimento
  if (id === 'naoposso') return 'encerrar'; // no protocolo, antes disso, o lib/caro.js oferece as duas etapas
  if (id === 'pgboleto' && NOME_VISTO.some(x => vistos.includes(x))) return 'pgboletook';
  if (DEPOIS_DO_BOLETO[id] && ['pgboleto', 'entboletonome'].some(x => vistos.includes(x)) && !vistos.includes('restricao')) return DEPOIS_DO_BOLETO[id];
  if (id === 'simulacao' || id === 'semrestricao') return 'boleto';
  if (['boleto', 'entradamaior'].includes(id) && !NOME_VISTO.some(x => vistos.includes(x))) return 'restricao';
  if (id === 'parcelar' && !toque && vistos.includes('parcelado')) return 'parcelado';
  return id;
}
// Resposta digitada a uma pergunta nossa com botões de sim ou não
const PERGUNTAS = { valor: ['total', null], total: ['parcelar', null], parcelar: ['parcelar', null], semcartao: ['comrestricao', 'semrestricao'], restricao: ['comrestricao', 'semrestricao'], comrestricao: ['avalista', 'semavalista'], avalista: ['simulacao', null], semavalista: ['possopagar', 'encerrar'],
  caropartes2: ['comecar', null], pgboleto: ['comrestricao', 'semrestricao'], entboletonome: ['comrestricao', 'semrestricao'], entboletook: ['proximos', null], ...Object.fromEntries(['pgpix', 'pgcartao', 'pgboletook', 'pgavalista', 'pgposso'].map(k => [k, [null, null]])), entcartao: ['proximos', null], enttotal: ['proximos', null], proximos: ['duvida', 'comecar'], maisajuda: ['duvida', 'fimja'], atendente: ['duvida', 'fimja'], // "Ficou com alguma dúvida?"
  naotenho: ['pedir', 'depois'], agendarpedido: ['pandados', 'depois'], depois: ['pedir', 'fimpan'], pedir: ['complano', 'semplano'] };
// "Qual plano aceita?", "aceita unimed?": pergunta dos planos, e não a resposta dele
const PLANOS = 'planos?( de saude)?|convenios?|unimed|amil|bradesco|sulamerica|hapvida|odontoprev|geap|cassi|inas|gdf saude|assefaz|notredame|quallity|porto seguro', PERG_PLANO = new RegExp(`\\b(qual|quais|aceita\\w*|atende\\w*|cobre\\w*|pega\\w*|trabalha\\w*)\\b.*\\b(${PLANOS})\\b|\\b(${PLANOS})\\b.*\\b(aceit\\w*|atende\\w*|cobre\\w*|pega\\w*|serve)\\b`);
// Resposta digitada a "quer fazer pelo plano?"
const planoDito = t => PERG_PLANO.test(t) || /\b(nao sei|sera que|vou (ver|olhar))\b/.test(t) ? null : /\b(nao|sem|particular|dinheiro|pix|pagar|nenhum)\b/.test(t) ? 'semplano' : /^(sim|quero|pelo|tenho|com)?\b.{0,20}\b(plano|convenio|unimed|amil|bradesco|sulamerica|hapvida|odontoprev|geap|cassi|inas|gdf saude|assefaz|notredame|quallity|porto seguro)\b/.test(t) ? 'complano' : null;
// Ele já está no assunto da panorâmica e pergunta de dia, horário ou endereço: pode ser da Fenelon (exame) ou do consultório (consulta)
const NO_EXAME = ['agendarpedido', 'nascerrado', 'fenelonplano', 'naotenho', 'pedir', 'pandados', 'depois', 'semplano', 'complano', 'faltanome', 'faltanasc', 'fenelonhora', 'fenelonlocal'];
const DA_FENELON = /\b(fenelon|exames?|raio|raios|rx|panoramica|radiografia|la)\b/, DO_CONSULTORIO = /\b(consultas?|consultorio|doutor|dr|dentista|cirurgia|avaliacao|implantes?)\b/;
const pergHora = t => /\b(sabados?|domingos?|feriados?|(segunda|terca|quarta|quinta|sexta)( feira)?|(fim|final) de semana|horarios?|que horas?|(que|quais) dias?|abre\w*|abert[oa]s?|fecha\w*|funcionam?)\b/.test(t) && !/\bcomo (e que )?funciona/.test(t);
const pergLugar = t => /\b(onde|aonde|endereco|localizacao|unidades?)\b/.test(t);
// 'qual' (pergunta de qual dos dois ele fala), 'fenelonhora', 'fenelonlocal', ou null quando não é o caso
function noiteQual(conv, texto) {
  const ult = (conv.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed' && !m.lembrete).pop(), t = norm(texto).replace(/\?/g, ' ? ').replace(/\s+/g, ' ');
  // No assunto da panorâmica, quem sabe os planos é a Fenelon (Dr. Cádes, 27/12/2026). Do implante, a resposta é outra: só atendemos particular
  if (ult && t.length <= 90 && PERG_PLANO.test(t) && !DO_CONSULTORIO.test(t) && !PERG_VALOR.test(t) && (NO_EXAME.includes(ult.noite) || noiteFalta(conv).length || recebeuPedido(ult) || RAIOX.test(t) || /\bfenelon\b/.test(t))) return 'fenelonplano';
  if (!ult || !(NO_EXAME.includes(ult.noite) || noiteFalta(conv).length || /\bfenelon\b/.test(t)) || t.length > 90 || !/\?|\b(funcionam?|abre\w*|atende\w*|tem|qual|quais|que|onde|aonde)\b/.test(t)) return null;
  const hora = pergHora(t), lugar = pergLugar(t);
  if (DO_CONSULTORIO.test(t) || !hora && !lugar && !REGIOES.test(t)) return null;
  const f = hora ? 'fenelonhora' : 'fenelonlocal';
  return DA_FENELON.test(t) || !hora && REGIOES.test(t) ? f : 'qual';
}
// "Qual o valor?" logo depois de receber o pedido da panorâmica (ou no meio do assunto do exame): não dá para saber se é do raio-X ou do implante.
// 'valorde' pergunta de qual dos dois, 'raiovalor' é o preço do raio-X, 'valor' o do implante, null quando não é o caso (Dr. Cádes, 26/12/2026)
const RAIOX = /\b(raios?( ?x)?|rx|panoramic[oa]|radiografias?|exames?)\b/, PERG_VALOR = /\b(valor|valores|precos?|custa\w*|custo|cobra\w*|quant[oa]s? reais|(quanto|qto) (que )?(e|eh|fica|sai|ta|esta|seria|da|pag\w+|vou pagar)|gratis|gratuit[oa]|de graca|(e|eh) pag[oa]|(tem|tenho|precis\w+)( que)? pagar)\b/;
const OUTRO_VALOR = /\b(implantes?|coroas?|protese|protocolo|dentes?|pinos?|cirurgia|provisori[oa]s?|consulta|avaliacao|tomografia|boletos?|cart(ao|oes)|parcel\w*|vezes|entrada|pix|tratamento|orcamento)\b/;
const MAIS_QUE_VALOR = /\b(onde|aonde|endereco|dias?|horas?|horarios?|tempo|resultado|sangue|desconto n[oa] (implante|tratamento))\b/, PEDIDO_PAN = /pedido de radiografia panor/i;
const recebeuPedido = m => m?.de === 'clinica' && (m.noite === 'panpedido' || PEDIDO_PAN.test(m.texto || ''));
function noiteValorExame(conv, texto) {
  const clinica = (conv.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed' && !m.lembrete), ult = clinica[clinica.length - 1], t = norm(texto).replace(/\?/g, ' ').replace(/ +/g, ' ').trim();
  if (!ult || !t || t.length > 120 || MAIS_QUE_VALOR.test(t)) return null;
  const semImplante = t.replace(/\bnao (e |eh |era |quero |to falando |estou falando )?(o |a )?(valor |preco )?(do |de |o |no )?implantes?\b/g, ' '); // "não é o implante, é o raio-x"
  const raio = RAIOX.test(t), outro = OUTRO_VALOR.test(semImplante), pergunta = PERG_VALOR.test(t);
  const k = clinica.map(m => m.noite).lastIndexOf('valorde'); // o fechamento do pedido pode ter saído logo depois da nossa pergunta
  if (k >= 0 && k >= clinica.length - 5 && !clinica.slice(k + 1).some(m => /R\$/.test(m.texto || '')) && t.length <= 60 && raio !== outro) return raio ? 'raiovalor' : /\bimplantes?\b/.test(semImplante) ? 'valor' : null;
  if (raio) {
    if (outro || ult.noite === 'raiovalor' || /\b(plano|convenio)\b/.test(t) && !/\bsem\b/.test(t)) return null;
    if (pergunta) return 'raiovalor';
    // Corrigiu a nossa resposta de preço: "não, do raio x"
    const falouDePreco = clinica.slice(-4).some(m => /R\$/.test(m.texto || '')) || /compreendi/i.test(ult.texto || '');
    return falouDePreco && t.length <= 60 && /\b(d[oa]|n?[oa]|e) (raios?|rx|panoramic[oa]|radiografia|exame)\b/.test(t) && (semImplante !== t || /^(nao |e )?(e |eh |era |quero |falo |to falando |estou falando )?(o |a )?d[oa] /.test(t)) ? 'raiovalor' : null;
  }
  if (!pergunta || outro || t.length > 60) return null;
  const i = clinica.map(recebeuPedido).lastIndexOf(true), depois = clinica.slice(i + 1);
  if (i >= 0 && !depois.some(m => /R\$/.test(m.texto || '') || m.noite === 'valorde')) return 'valorde';
  if (!NO_EXAME.includes(ult.noite)) return null;
  return /\bsem\b.{0,12}\b(plano|convenio)\b|\bparticular\b/.test(t) ? 'raiovalor' : /\b(plano|convenio)\b/.test(t) ? null : 'valorde';
}
// Respondeu de qual dos dois está falando: volta à pergunta que ele tinha feito
function noiteQualResposta(conv, fenelon) {
  const t = (conv.msgs || []).filter(m => m.de === 'paciente' && m.tipo === 'text').map(m => norm(m.texto)).filter(x => pergHora(x) || pergLugar(x)).pop() || 'sabado';
  if (fenelon) return pergHora(t) ? 'fenelonhora' : 'fenelonlocal';
  return !pergHora(t) ? 'local' : /\b(sabados?|domingos?|feriados?|segunda|terca|quarta|quinta|sexta|semana|tarde|noite)\b/.test(t) ? 'agendaoutro' : 'agenda';
}
const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
// "Pode marcar a consulta", "quero agendar uma avaliação": resposta ao convite escrito em 'continuar'
const QUER_CONSULTA = /^((sim|eu|quero|queria|gostaria de|pode|podemos|vamos|entao) )*(marcar?|agendar?)( (a|uma|essa|minha|com o))?( (consulta|avaliacao|doutor))?( de avaliacao)?( gratuita)?( com o (doutor|dr))?( sim| por favor)*$|^(sim )?(eu )?(quero|queria|gostaria) (d?a |uma |essa )?(consulta|avaliacao)( de avaliacao)?( gratuita)?$/;
function noiteSimNao(conv, texto) {
  const ult = (conv.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed').pop(), p = PERGUNTAS[noiteOfereceuAjuda(conv) ? 'maisajuda' : ult?.noite], t = norm(texto).replace(/\?/g, '').trim();
  if (ult?.noite === 'qual' && t.length <= 60) { const f = DA_FENELON.test(t), c = DO_CONSULTORIO.test(t) || /\b(voces|vcs|clinica)\b/.test(t); return f || c ? noiteQualResposta(conv, f) : null; }
  if (ult?.noite === 'retorno' && (SIM.test(t) || /^(sim )?(podemos|pode( sim)?|vamos|claro)( sim)?$/.test(t))) return 'retomar';
  if (['continuar', 'retorno'].includes(ult?.noite)) { // quer continuar com o atendimento?
    if (/^(nao|n|nn|nao obrigad[oa]|nao quero( mais)?( obrigad[oa])?|(nao tenho|sem) (mais )?interesse( obrigad[oa])?)$/.test(t)) return 'semint';
    if (/^(pode )?encerrar?$/.test(t)) return 'fimja';
    if (/^((so|estou|to|tava|estava|apenas|eu|por enquanto|no momento) )*(pesquisando|olhando|pesquisa)( precos?| valores?)?( obrigad[oa])?$/.test(t)) return 'sopesquisa';
    if (SIM.test(t) || /^(sim )?(quero|tenho interesse|quero sim|quero continuar|quero marcar|quero agendar)$/.test(t) || QUER_CONSULTA.test(t)) return 'comecar';
    if (!ult.lembrete || ult.alvo === 'continuar') return null; // ficou mudo depois do orçamento: "no boleto" ainda responde à pergunta da forma de pagamento, logo abaixo
  }
  if (ult?.noite === 'agendaoutro' && t.length <= 80) { // o próximo dia serve, ou procuramos uma nova data?
    const dia = /Dia (\d+)\/(\d+)/.exec((ult.botoes || []).join(' ')), mes = dia && MESES[dia[2] - 1];
    if (dia && !/\bnao\b/.test(t) && new RegExp(`\\bdia 0?${dia[1]}\\b(?! de (?!${mes}))|^0?${dia[1]} 0?${dia[2]}$|\\b0?${dia[1]} de ${mes}\\b`).test(t)) return 'diaok';
    return SIM.test(t) || new RegExp(`\\b(outr[ao]|nov[ao]|melhor) (data|dia|horario)\\b|\\b(${MESES.join('|')})\\b|\\b(mes|ano) que vem\\b|\\bproximo mes\\b|\\bnao (posso|consigo|da|serve|vou poder|vai dar)\\b|\\bmais (pra|para) frente\\b|\\bposterior\\b`).test(t) ? 'outradata' : null;
  }
  const semLembrete = (conv.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed' && !m.lembrete).pop();
  if (semLembrete?.noite === 'pfsimulacao' && [PADRAO.botoes.pgboleto, 'Falar com o doutor', 'Tirar dúvidas'].some(b => (semLembrete.botoes || []).includes(b))) { // respondeu digitando à pergunta da forma de pagamento, no fim da simulação
    if (/^encerrar?( atendimento)?$/.test(t)) return 'fimja';
    if (/^((quero|queria|gostaria de|sim|tenho|preciso) )*(tirar )?(uma |umas |algumas )?duvidas?$/.test(t)) return 'duvida';
    return formaDita(texto) || (/^(sim )?(quero|vamos|gostaria de|pode) (agendar|marcar)( (a )?(avaliacao|consulta))?$/.test(t) ? 'comecar' : null);
  }
  if (ult?.noite === 'pfsimulacao' && conv.noite?.perfil) { // o convite antigo, já enviado: // respondeu digitando ao convite no fim da simulação
    const { exame, foto } = conv.noite.perfil;
    if (/^encerrar?$/.test(t)) return 'fimja';
    if (foto || !(SIM.test(t) || /^((sim|ok|claro|entao|me|vou|quero|gostaria) )*(pode( sim)?|(pode |por favor )?(envi(ar|a|e)|mand(ar|a|e))( sim| o pedido| por favor)?|quero( sim| o pedido)?)$/.test(t))) return null;
    return exame === 'sem' ? 'pedir' : exame ? 'tenho' : 'comecar';
  }
  // Já tentamos contornar o motivo dele e a resposta foi não
  if (ult?.noite === 'contorno') return /^(nao|n|nn|encerrar|nao obrigad[oa]|nao (quero|precisa)( mais)?( nao)?( obrigad[oa])?|(nao tenho|sem) (mais )?interesse( obrigad[oa])?)$/.test(t) ? 'semint' : null;
  if (!p) return null;
  if (['valor', 'valorunitario', 'total'].includes(ult.noite) && t.length <= 40 && !/\b(nao|sem|so)\b/.test(t)) { // respondeu digitando o que está no botão
    if (ult.noite !== 'total' ? /\b(implante|valor|preco|orcamento|quero|saber|o|ver)( \w+)? complet[oa]\b|^complet[oa]$/.test(t) : /^(quero |saber |ver |o |sim )*(valor )?parcelad[oa]$/.test(t)) return ult.noite !== 'total' ? 'total' : 'parcelar';
  }
  if (ult.noite === 'total' && /^((sim|quero|prefiro|vou|pagar|fazer|pode ser|no|a) )*pix$/.test(t)) return 'pgpix';
  if (ult.noite === 'parcelar') { // cartão ou boleto?
    if (/\b(nao (tenho|uso|possuo)|sem) (o )?cart(ao|oes)\b/.test(t)) return 'semcartao';
    const d = formaDita(texto);
    if (d) return d;
  }
  if (p[1] === 'encerrar') { // Pix ou cartão de terceiros
    if (t.length > 60 || /\b(avalista|quanto|valor|vou (ver|tentar|falar))\b/.test(t)) return null;
    if (/^(nao|n|nn|nenhum|nenhuma)$|^(infelizmente |poxa |no momento |agora |eu )*nao (posso|consigo|da|tenho|quero)\b|\bencerrar?\b/.test(t)) return 'encerrar';
    return SIM.test(t) || /^(sim )?(posso|consigo)( sim)?$|^((sim|posso|consigo|pago|da|no|na|e|em|um|o|a|pelo) )*(pix|cartao)( (de|da|do) .{0,30})?$/.test(t) ? 'possopagar' : null;
  }
  if (/^(nao|n|nn|agora nao|nao agora|depois|mais tarde|nao tenho|tenho nao|ainda nao|nenhuma?|nao tenho (nenhuma? )?(cartao|restricao|avalista)( de credito)?)$/.test(t)) return p[1];
  if (SIM.test(t) || /^(pode( sim| enviar| mandar)*|(pode )?(me )?(manda|envia|mande|envie)( sim| por favor)?|sim (pode|por favor|quero).{0,20}|quero sim|(sim )?(quero|manda|envia|pode (mandar|enviar|encaminhar))( o)? pedido|pode encaminhar|encaminha)$/.test(t) && (p[0] === 'pedir' || ult.noite === 'agendarpedido')) return p[0];
  return p[0] === 'complano' && t.length <= 60 ? planoDito(t) : null;
}
const noiteNaHora = (n, hora) => hora >= n.ini && hora < n.fim;

// É uma pergunta, e não o nome ou a data que pedimos: nunca pode ficar sem resposta
const noitePergunta = texto => /\?/.test(texto) || !!noiteEntender(texto);
// Alguém da clínica já escreveu para este lead: a conversa é de uma pessoa
// (conv.noite.livre: hora em que o doutor devolveu a conversa ao automático; o que a pessoa escreveu antes não conta)
// (conv.noite.manual: o doutor desligou o automático no botão da conversa; conv.noite.ligado: ligou, e vale também em outras etapas)
const noiteAssumida = conv => !!conv.noite?.manual || (conv.msgs || []).some(m => m.de === 'clinica' && !m.auto && m.status !== 'failed' && !(m.em <= conv.noite?.livre));
const NOITE_LIGADO = ['pan_solicitada', 'qualificado', 'proposta', 'fora_perfil'];
// Na etapa 'manual' (Conversa manual) o automático nunca responde, nem quando o cartão foi arrastado para lá
// Está só pesquisando, mandou o outro orçamento e espera o doutor: se tocar em um botão ("Ver meu orçamento"), o automático ainda responde (31/12/2026)
const naPesquisa = conv => !!conv.noite?.caro?.pesq && /^[np]\|/.test((conv.msgs || []).filter(m => m.de === 'paciente' && m.tipo !== 'reaction').pop()?.botao || '');
const noiteAtende = (conv, l) => !l.optout && !l.pid && ['novo', 'sem_resposta', 'conversa', 'contatar', 'negociacao', ...(conv.noite?.livre ? ['pan_solicitada'] : []), ...(conv.noite?.ligado ? NOITE_LIGADO : []), ...(naPesquisa(conv) ? ['proposta'] : [])].includes(l.etapa) && !noiteAssumida(conv);

// Outra cidade ou região do DF e entorno, ou pergunta por outra unidade: só atendemos na Asa Norte
const REGIOES = /\b(aguas claras|taguatinga|taguaparque|ceilandia|samambaia|gama|guara|sobradinho|planaltina|santa maria|sao sebastiao|paranoa|itapoa|riacho fundo|recanto( das emas)?|nucleo bandeirante|candangolandia|vicente pires|arniqueiras?|sudoeste|octogonal|cruzeiro|lago (sul|norte)|jardim botanico|brazlandia|estrutural|park way|fercal|sol nascente|varjao|asa sul|valparaiso|luziania|cidade ocidental|aguas lindas|santo antonio do descoberto|cristalina|formosa|goiania|goias|entorno|outr[oa]s? (unidades?|enderecos?|cidades?|regiao))\b/;

// Escreveu que não tem o exame ("Sem raio x", "preciso de um raio-x"), ou só "não tenho" quando pedimos para enviar
const SEM_EXAME = /\b(sem|nao (tenho|tem|fiz|achei|encontrei)|nunca (fiz|tirei)|falta)( \w+){0,3} (raio|raios|rx|panoramic[oa]|radiografia|tomografia|exame)\b|\b(preciso|precisando|precisava|quero|queria|gostaria)( (de|do|fazer|tirar|um|uma|o|a)){0,4} (raio|raios|rx|panoramic[oa]|radiografia)\b/;
function noiteSemExame(conv, texto) {
  const t = norm(texto).replace(/ +/g, ' ').trim(), ult = (conv.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed' && !m.lembrete).pop();
  if (/\?/.test(texto) || t.length > 60 || /\b(ja (tenho|fiz|tirei)|enviar|mandar|sangue)\b/.test(t)) return null;
  if (!SEM_EXAME.test(t) && !(['tenho', 'naoexame', 'fotoboca', 'arquivo'].includes(ult?.noite) && /^(eu )?(nao|ainda nao|nao tenho|nao tenho ainda|ainda nao tenho|tenho nao|nao tenho (nada|nenhum))$/.test(t))) return null;
  const vistos = conv.noite?.vistos || [];
  return !vistos.includes('naotenho') ? 'naotenho' : !vistos.includes('pedir') ? 'pedir' : null;
}

// Assunto de uma mensagem digitada, ou null. Preço de exame não é o preço do implante: vai para uma pessoa
function noiteEntender(texto) {
  const t = norm(texto);
  if (/\b(pedido|solicitacao|requisicao|guia|encaminhamento)\b.*\b(panoramica|raio|rx|radiografia|exame)\b/.test(t)) return 'naotenho'; // quer o pedido do exame
  if (/\bja (tenho|fiz|tirei)\b.*\b(panoramica|raio|rx|radiografia|tomografia|exame)\b/.test(t)) return 'tenho';
  if (/\bprotocolos?\b/.test(t) && !/\b(panoramica|exame|exames|raio|tomografia|radiografia|desconto|debito)\b/.test(t))
    return /\bcart(ao|oes)\b/.test(t) ? /\b(boletos?|nao|sem)\b/.test(t) ? null : /\b(juros|acrescimo|total|tudo)\b/.test(t) ? 'juroscartao' : 'parcelado' : /\b(boletos?|entrada|parcel\w*|promissoria|carne)\b/.test(t) ? 'boleto' : /\b(quanto|qto|valor|valores|preco|precos|custa|custo|sai)\b/.test(t) ? 'total' : null;
  if (/\bespecialidades?\b/.test(t) || /\b(fazem?|faz|tem|teria|atendem?|trabalham?|realizam?)\b.*\b(clareamento|limpeza|aparelhos?|ortodontia|canal|restaurac\w+|obturac\w+|facetas?|lentes?|botox|harmonizacao|outros (tratamentos|procedimentos|servicos))\b/.test(t) && !/\b(implantes?|protocolo|ja (fiz|tenho))\b/.test(t)) return 'especialidade';
  if (!t || /\b(protocolo|panoramica|exame|exames|raio|tomografia|radiografia)\b/.test(t)) return null;
  if (/\b(sabados?|domingos?|feriados?|(fim|final|fins|finais) de semana|(segunda|terca|quarta|quinta)( feira)?|(a|de|pela|na) (tarde|noite)|outr[oa]s? (dias?|datas?|horarios?)|todos os dias|dia de semana)\b/.test(t) && !/^(boa (tarde|noite)|bom dia)$/.test(t) && /\b(atende\w*|tem|teria|abre\w*|funciona\w*|pode\w*|da|faz\w*|trabalha\w*|so|e (de|a|no|na|em|sabado|outro))\b/.test(t)) return 'agendaoutro';
  if (/\b(que|quais|qual) (e |sao )?(o |os |a |as )?(proxim[oa]s? )?(dias?|datas?|horarios?|horas?)\b|\b(dias?|horarios?|datas?) de (atendimento|funcionamento)\b|\bquando (o |a |voces |vcs )?(doutor|dr|dentista|atende\w*|tem (vaga|horario|agenda|consulta))\b|\b(tem|proxim[oa]) (vaga|horario|agenda|data)\b/.test(t)) return 'agenda';
  if (/\b(so|apenas|somente) (a |o |as |os )?(coroas?|provisori[oa]s?|protese|dente (de|por|em) cima)\b/.test(t)) return 'socoroa';
  if (SO_CIRURGIA.test(t) && !noiteTempo(t)) return /\b(boletos?|entrada)\b/.test(t) ? 'boleto' : /\bcartao\b/.test(t) ? 'parcelado' : /\b(parcel\w*|vezes)\b/.test(t) ? 'parcelar' : 'total';
  if (/\b(varios|alguns|muitos|todos( os)?|1[1-9]|[2-9]\d) (dentes|implantes)\b/.test(t) && /\b(quanto|valor|preco|total|boleto|cartao|parcel\w*)\b/.test(t)) return null; // sem quantidade certa: vai para uma pessoa
  if (/\bboletos?\b/.test(t) && /\b(juros|acrescimo|aumenta|fica tudo|no total|valor total)\b/.test(t)) return 'jurosboleto';
  if (/\bcartao\b/.test(t) && /\b(juros|acrescimo|aumenta|no total|valor total|mais caro)\b/.test(t)) return 'juroscartao';
  if (/\bboletos?\b/.test(t) && /\b(quanto|quantas|quantos|valor|total|entrada|vezes|\d+ ?x)\b/.test(t)) return 'boleto';
  if (/\b(parcel\w*|cartao|dividir|dividido|\d+ ?x|vezes)\b/.test(t) && /\b(quanto|quantas|valor|total|complet[oa]|tudo)\b/.test(t) && !/\bboleto\b/.test(t)) return /\bcartao\b/.test(t) ? 'parcelado' : 'parcelar';
  if (/\b(\d{1,2}|um|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez) (implantes?|dentes)\b/.test(t) && (/\b(quanto|valor|preco|total|custa)\b/.test(t) || /\b(tenho|preciso|sao|faltam?|quero|fazer)\b/.test(t))) return 'total';
  if (/\b(total|final|complet[oa]|pront[oa]|acabad[oa])\b/.test(t) && /\b(valor|valores|preco|precos|quanto|custa|custo|700|implante|dente)\b/.test(t)) return 'total';
  if (/\b(quanto|valor|preco)\b/.test(t) && /\b(com (a |o )?(coroa|provisorio|dente)|tudo)\b/.test(t)) return 'total'; // "quanto fica com a coroa?"
  if (/\b(parcel\w*|cartao|boleto|pix|entrada|avalista|restricao|negativad\w+|formas? de pag\w*|pagamentos?|dividir|divide)\b/.test(t)) return 'pagamento';
  if (/\bprovisori[oa]s?\b/.test(t)) return 'total';
  if (/\b(coroas?|protese|dente (de cima|por cima|em cima))\b/.test(t)) return 'total';
  if (/\b(valor|valores|preco|precos|quanto (custa|e|fica|sai|ta|esta|cobra\w*)|quantos? reais|custo|700)\b/.test(t)) return 'valor';
  if (REGIOES.test(t)) return 'regiao';
  if (/\b(atende\w*|clinica|consultorio|unidade|ficam?) (em|no|na|perto)\b/.test(t)) return 'local';
  if (/\b(aonde|(fica|e|seria) onde|local|localizacao|localizado|endereco|lugar|(a?onde|qual cidade) (e|fica|voces?|vcs?|atende\w*|esta\w*))\b/.test(t)) return 'local';
  if (/\b(como (e|que|funciona|faz|seria)|funciona\w*|passo a passo|procedimento)\b/.test(t)) return 'como';
  if (/\b(quero|gostaria de|vamos) (comecar|agendar|marcar|fazer)\b/.test(t)) return 'comecar';
  return null;
}
// Pergunta se fazemos enxerto ósseo, mesmo com erro ("incherto oceo", "em certo no osso"). Preço, se está incluso ou se ele vai precisar é com a IA (Dr. Cádes, 27/12/2026)
const ENXERTO = /\b[ei][nm]?(x|ch|sh|xc)er?t(o|os|u|a|ar|ia)\b|\b[ei][nm]? ?(s|c|ss|z)er?t[ou]s?( (de|do|no))? os+[eio]*u?\b/;
// Devolve 'enxerto' (vocês fazem?), 'enxertoprecisa' (é necessário? vou precisar?) ou '' (não é isso, ou já respondemos). Quem quer saber se precisa ouve
// o que é o enxerto e que só o raio-X responde (Dr. Cádes, 28/12/2026)
function perguntouEnxerto(conv, texto) {
  const t = norm(texto).replace(/\?/g, ' ').replace(/ +/g, ' ').trim(), vistos = conv.noite?.vistos || [], pergunta = /\?/.test(texto || '');
  if (!ENXERTO.test(t) || t.length > 160 || /\b(quanto|qto|valor|valores|precos?|custa\w*|custo|reais|pag\w+|gratis|inclu\w+|ja (fiz|tenho)|doi|dor|tempo|demora\w*|parcel\w*|boletos?|cartao)\b/.test(t)) return '';
  const fazem = /\b(voces?|vcs?|vs|clinica|doutor|dr|ai|la) (ja |tambem |tb )?(faz|fazem|realizam?|tem|trabalham?)\b|^(e )?(faz|fazem|realizam?|tem(?! (que|de|necessidade)\b)) |\b(fazem|realizam)\b/.test(t);
  const contou = /\b(disse(ram)?|falou|falaram|me passaram)\b/.test(t); // outro dentista já disse que ele precisa
  const necessario = /\b(necessari[oa]|necessidade|necessitad?[ao]?|obrigatori[oa]|obrigad[oa]|precisa|precisam|precisaria|precisar|precisarei|terei|teria|sera|depende)\b|\b(tem|tenho|vou ter|vai ter) (que|de)\b|\b(vou|vai) (fazer|ter)\b|\b(todo|toda|sempre)\b/.test(t) || /\bpreciso\b/.test(t) && (pergunta || /\b(se|sera que) (eu )?preciso\b/.test(t));
  const id = necessario && !fazem && !contou ? 'enxertoprecisa' : 'enxerto';
  return vistos.includes(id) || id === 'enxerto' && t.length > 120 ? '' : id;
}
// O lead só quer informação: de dia, com o botão ligado, não precisa tocar o celular
const noiteInforma = id => [...ASSUNTOS, 'nascerrado', 'fenelonplano', 'agendarpedido', 'valorunitario', 'enxerto', 'enxertoprecisa', 'valorde', 'raiovalor', 'precoestranho', 'iavalor', 'entqual', 'entcartao', 'enttotal', 'entvalor', 'entvezes', 'entrepete', 'entboletonome', 'entboletook', 'especialidade', 'sotratamento', 'maisajuda', 'atendente', 'anuncio', 'total', 'parcelar', 'parcelado', 'semcartao', 'restricao', 'comrestricao', 'semrestricao', 'avalista', 'semavalista', 'possopagar', 'encerrar', 'pgcartao', 'pgboleto', 'pgboletook', 'pgavalista', 'simulacao', 'boleto', 'prazoboleto', 'prazoimediata', 'prazoprotese', 'jurosboleto', 'juroscartao', 'jurosambos', 'entradamaior', 'entradamenor', 'socoroa', 'agenda', 'agendaoutro', 'regiao', 'inicio', 'proximos', 'naotenho', 'pedir', 'pandados', 'depois', 'semplano', 'complano', 'qual', 'fenelonhora', 'fenelonlocal', 'pesquisou', 'pesqoutro', 'pesqsim', 'pesqnao', 'pesqsemfoto', 'pesqfim', 'continuar', 'sopesquisa', 'semint', 'fimja', 'despedida', 'atelogo', 'desistir', 'motivo', 'contorno', 'voltadepois', 'voltadia', 'retomar'].includes(id);
// Concordou com o que acabamos de responder (👍, "ok", "entendi"), sem perguntar nada: 'maisajuda' uma vez, depois 'calado'. '' quando não é o caso (Dr. Cádes, 25/12/2026)
const CONCORDA = /^((ah|sim|ok|ta|tudo|muito|agora) )*(ok|okay|entend\w*|compreendi\w*|certo|bom|bem|beleza|blz|legal|joia|obrigad[oa]|valeu)( (obrigad[oa]|agora|entao|sim))?$/, POSITIVO = /[👍👌🙏✅👏🤝🙂😊😉😀😃😄😁❤🥰]/u;
// Quer só a coroa: dissemos que não fazemos e perguntamos se podemos ajudar em algo mais (Dr. Cádes, 25/12/2026)
const ALGO_MAIS = 'Posso te ajudar em algo mais?';
// Dissemos que não fazemos só a coroa (prótese, provisório), e depois disso ele não viu preço nem começou a agendar: Encerrar encerra, sem perguntar do preço, e nenhum lembrete sai
const naoFazemos = t => /n[aã]o (fazemos|podemos te ajudar)/i.test(t) && /coroa|pr[oó]tese|provis[oó]ri/i.test(t);
const soCoroa = conv => {
  const ms = (conv?.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed'), i = ms.map(m => m.noite !== 'sotratamento' && naoFazemos(m.texto || '')).lastIndexOf(true);
  return i >= 0 && !ms.slice(i + 1).some(m => /R\$/.test(m.texto || '') || ['comecar', 'tenho', 'naotenho', 'pedir', 'pandados', 'proximos', 'agenda', 'agendaoutro'].includes(m.noite));
};
const encerraCoroa = (conv, msg) => msg?.tipo === 'text' && !msg.botao && /^(pode )?encerrar?( (o )?atendimento)?$/.test(norm(msg.texto)) && soCoroa(conv); // escreveu em vez de tocar
const noiteOfereceuAjuda = conv => { const ult = (conv.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed' && !m.lembrete).pop(); return ult?.noite !== 'atendente' && [ALGO_MAIS, PADRAO.mensagens.find(m => m.id === 'maisajuda').texto].includes(ult?.texto); };
const RESPONDIDAS = ['especialidade', 'sotratamento', 'ia', 'local', 'regiao', 'socoroa', 'agenda', 'como', 'maisajuda'];
function concordou(conv, msg) {
  const texto = String(msg?.texto || ''), vistos = conv.noite?.vistos || [];
  if (msg?.botao || !(msg?.tipo === 'reaction' ? POSITIVO.test(texto) : msg?.tipo === 'text' && (norm(texto) ? CONCORDA.test(norm(texto)) : POSITIVO.test(texto)))) return '';
  const ult = (conv.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed').pop();
  if (!ult?.auto || ult.segue && Date.now() - ult.em < 15000 || !RESPONDIDAS.includes(ult.noite) || !['especialidade', 'sotratamento'].includes(ult.noite) && vistos.some(x => PRECO_VISTO.includes(x) || ['valor', 'valorunitario', 'comecar', 'tenho', 'naotenho', 'pedir', 'pandados'].includes(x))) return '';
  return vistos.includes('maisajuda') || noiteOfereceuAjuda(conv) ? 'calado' : 'maisajuda';
}
const DESPEDIDA = /^(ok|okay|ta|ta bom|certo|beleza|blz|nao|nao obrigad[oa]|obrigad[oa]|muito obrigad[oa]|valeu|tchau|so isso|por enquanto nao|ate amanha)$/;

const SIM = /^(sim|s|ss|sim sim|claro|com certeza|quero|vamos|pode ser|bora|isso|tenho|ja tenho|sim tenho|tenho sim|sim ja tenho)$/;
// Escreve muita coisa, sem perguntar nada nem tocar em botão, e as nossas respostas começam a ficar confusas: passa para uma pessoa (Dr. Cádes, 25/12/2026).
// São 3 vezes que ele escreveu (2 se já dissemos que não compreendemos, ou 5 mensagens). 'naocompreende' avisa e passa direto para o atendente (Dr. Cádes, 29/12/2026); 'falaratendente' quando já tínhamos oferecido e ele continuou contando; '' quando não é o caso
const PEDE_PESSOA = /\b(falar|conversar|atendimento) com (um |uma |o |a )?(atendente|pessoa|humano|alguem|secretaria|recepcionista)\b|^(um |o )?atendente$/;
const DECIDIU = /\b(vou (pensar|ver|falar|conversar)|pensando|depois|amanha|semana que vem|viaj\w+|nao (quero|tenho interesse|vou querer)|desist\w+|car[oa]|caro|sem condic\w+|obrigad[oa])\b/;
function noiteFalaDemais(conv) {
  const msgs = (conv.msgs || []).filter(m => m.status !== 'failed' && m.tipo !== 'reaction'), dele = m => m.de === 'paciente', ult = msgs[msgs.length - 1];
  if (!ult || !dele(ult) || ult.tipo !== 'text' || ult.botao) return '';
  if (noiteValorExame(conv, ult.texto)) return ''; // pergunta que já sabemos responder
  if (nascimentoDe(ult.texto)) return ''; // mandou a data de nascimento que a clínica pediu
  const desde = msgs.map(m => dele(m) && !!m.botao).lastIndexOf(true) + 1, trecho = msgs.slice(desde);
  let vezes = 0, total = 0, confuso = false, antes = null, agora = [];
  for (const m of trecho) {
    if (!dele(m)) { if (agora.length) vezes++; agora = []; antes = m; if (/^n[aã]o (compreendi|entendi)/i.test(m.texto || '')) confuso = true; continue; }
    const t = norm(m.texto), resposta = /^(caro|falta|semplano|complano|pan)/.test(antes?.noite || '') || /^pf/.test(antes?.noite || '') && t.length <= 25; // respondeu a uma pergunta nossa
    if (m.tipo === 'text' && t.split(' ').length > 1 && !resposta && !/^((oi+e?|ola|bom dia|boa tarde|boa noite|tudo bem|tudo bom) ?)+$/.test(t) && !noiteDespedida(m.texto) && !noitePergunta(m.texto)) { agora.push(m); total++; }
  }
  const seguidas = msgs.slice(msgs.map(m => m.de).lastIndexOf('clinica') + 1);
  if (!agora.includes(ult) || seguidas.some(m => noitePergunta(m.texto || '') || DECIDIU.test(norm(m.texto)))) return ''; // perguntou ou decidiu alguma coisa: responde a isso
  if (antes?.noite === 'atendente') return 'falaratendente';
  return ++vezes >= (confuso ? 2 : 3) || total >= 5 ? 'naocompreende' : '';
}
// Assuntos que saem do roteiro das perguntas mesmo com uma delas aberta (Dr. Cádes, 29/12/2026): pedir uma pessoa, desistir ou deixar para depois, reclamar do preço, saúde, nome ou CRO do dentista, sala
const FORA_DO_ROTEIRO = /\b(encerrar?|desist\w+|nao (quero mais|tenho interesse|vou querer)|sem interesse|vou (pensar|ver|falar|conversar|viajar)|viajando|pensar|(mes|ano|semana) que vem|mais (tarde|para frente|pra frente)|depois (eu )?(retorno|falo|volto|entro|te|a gente)|car[oa]s?|enganos[ao]|golpe|dor|dores|doi|doendo|inchad\w*|inchaco|sangr\w+|inflamad\w*|infecc\w+|infeccion\w+|remedios?|gravida|gestante|diabet\w+|hipertens\w+|pressao|cancer|coracao|cardiac\w+|avc|anticoagulante|osteoporose|cro|registro|sala|andar|torre|nome d(o|a|e) (doutor\w*|dr|dentista)|quem e o (doutor|dr|dentista)|robo)\b/;
// O botão "Falar com o doutor" (antes "Tirar dúvida") pede para escrever a dúvida (Dr. Cádes, 31/12/2026)
const FALAR_DOUTOR = /^(falar com o doutor|tirar duvidas?|tenho uma duvida)$/;
// Tocou nele numa mensagem da régua ou das de chamar de novo, que não passam pelo atendimento (n|duvida, pan|duvida)
const tocouDoutor = msg => /^(seguir|chamar)\|/.test(msg?.botao || '') && FALAR_DOUTOR.test(norm(msg.texto));
// Escreveu "falar com o doutor" em vez de tocar: vale como o botão da nossa última mensagem. '' se ela não tinha esse botão
function doutorDito(conv, msg) {
  if (msg?.tipo !== 'text' || msg.botao || !/^((eu )?(quero|queria|gostaria de|prefiro|preciso) )?(falar|conversar) com (o |um )?(doutor|dr|dentista)$/.test(norm(msg.texto))) return '';
  const ult = (conv.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed').pop();
  const id = ult?.ids?.[(ult.botoes || []).indexOf('Falar com o doutor')] || '';
  return /^(n|pan)\|/.test(id) ? id : '';
}
const foraDoRoteiro = texto => { const t = norm(texto); return PEDE_PESSOA.test(t) || FORA_DO_ROTEIRO.test(t); };
const FALA_DE_PRECO = /\b(quanto (e|eh|fica|sai|ta|esta|custa|cobra\w*|seria|que|vou|pago|a|da|de)|valor\w*|precos?|custa\w*|custo|entrada|parcel\w*|prestac\w+|vezes|\d+ ?x|boletos?|carne|promissoria|cartao|cartoes|pix|descontos?|juros|orcamentos?|simulacao|pagar|pagamentos?|reais)\b|\$/;
// Mensagens escritas dele que ainda não tiveram resposta nossa
function noiteSemResposta(conv) {
  const msgs = (conv.msgs || []).filter(m => m.status !== 'failed' && m.tipo !== 'reaction'), i = msgs.map(m => m.de).lastIndexOf('clinica');
  return msgs.slice(i + 1).filter(m => m.tipo === 'text' && !m.botao && m.texto && Date.now() - m.em < 5 * 60000);
}
const noiteDespedida = texto => DESPEDIDA.test(norm(texto).replace(/\?/g, ''));
// Só agradeceu ou se despediu com mais palavras ("ok, muito obrigado pela atenção", "obrigada, boa noite"): todas as palavras são de cortesia e uma é o agradecimento ou o tchau.
// Quando perguntamos se pode enviar o pedido do exame, "ok, obrigado" é resposta, e não despedida
const AGRADECE = /\b(obrigad[oa]|obg|obgd[oa]?|brigad[oa]|valeu|vlw|agradec\w+|grat[oa]|gratidao|tchau|ate (mais|logo|breve))\b/;
const CORTESIAS = new Set('ok okay ta tah bom boa bem certo beleza blz entendi perfeito joia legal muito muita muitissimo mesmo obrigado obrigada obg obgd obgdo obgda brigado brigada valeu vlw agradeco agradecido agradecida grato grata gratidao pela pelas pelo pelos por a o as os e eu sua seu atencao atendimento orcamento retorno resposta informacao informacoes explicacao ajuda gentileza tudo viu ai ate mais logo breve tchau bom noite tarde dia deus abencoe te voce voces vc vcs doutor dr amigo amiga querido querida'.split(' '));
function soCortes(conv, texto, clinica) {
  if (noiteDespedida(texto)) return true;
  const t = norm(texto).replace(/ +/g, ' ').trim();
  if (!t || t.length > 90 || /[?\d]/.test(texto) || !AGRADECE.test(t) || !t.split(' ').every(p => CORTESIAS.has(p))) return false;
  return !['naotenho', 'agendarpedido', 'depois', 'pedir'].includes((clinica || (conv.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed' && !m.lembrete)).slice(-1)[0]?.noite);
}

// Quantidades da conversa de preço, guardadas em conv.noite: q, k, e e b (ver noiteMensagem)
const noiteQuanto = conv => { const x = conv.noite || {}; return { q: noiteQuantos({ noite: x, msgs: (conv.msgs || []).filter(m => m.de === 'paciente').slice(-1) }, 0) || (x.q > 1 ? x.q : noiteQuantos(conv)), k: x.k, e: x.e, b: x.b, c: noiteModo(conv), ec: x.ec, negociou: !!x.caro?.plano || x.caro?.fim === 'aceitou', contaVista: /^entboleto/.test((conv.msgs || []).filter(m => m.de === 'clinica' && ['boleto', 'entboletonome', 'entboletook'].includes(m.noite)).pop()?.noite || '') ? x.ec : null }; };
const noiteGuardar = (x, id, quanto) => { if (quanto?.ec) x.ec = quanto.ec; if (quanto?.q) Object.assign(x, { q: quanto.q, k: quanto.k || 0, e: quanto.e || 0, c: quanto.c || '', ...(id === 'boleto' ? { b: quanto.k || 0 } : {}) }); return x; };

// Está na oferta do protocolo em duas etapas (lib/caro.js) e pergunta de pagamento: desconto e débito vão para uma pessoa. O resto é respondido antes, no lib/caro.js
const nasPartes = conv => /^caropartes(2|parcelado|boleto|boleto2|cartao1|cartao2|semboleto|futuro)$/.test(conv.noite?.caro?.p || '') && noiteModo(conv) === 't';
// Já viu parcelas: o total que ele pergunta é o do cartão ou do boleto, não a soma das etapas no Pix
const viuParcelas = conv => /^caropartes(parcelado|boleto|boleto2|cartao1|cartao2)$/.test(conv.noite?.caro?.p || '');
const falaDeTotal = t => /\b(juros|acrescimo|total|soma\w*)\b|\b(quanto|fica|da|sai|pago|custa|valor)\b.*\b(tudo|junt[oa]s?)\b|\b(tudo|junt[oa]s?)\b.*\b(quanto|fica|da|sai|custa)\b/.test(t);
// "Daqui a um ano vai ser esse valor?": o preço da 2ª etapa lá na frente não é garantido: caro.js responde com o preço de hoje, e o que não couber ali vai para o doutor (Dr. Cádes, 25/12/2026)
const precoFuturo = t => /\b(garant\w*|reajust\w*|contrato)\b/.test(t) || /\b(valor|preco|quanto|custa\w*|pagar|pago)\b/.test(t) && /\b(la na frente|futuro|futuramente|certeza|certo mesmo|mesmo (valor|preco)|(o|esse|este) mesmo|aument\w+|sub(ir|e|iu)|mud(a|ar|ou)|continua\w*|mant(em|er|ido|em se)|fixo|daqui( a)? \w+|(ano|mes) que vem|depois (de|dos) \w+|quando eu (voltar|for))\b/.test(t) || /\b(vai|pode|nao) (aumentar|subir|mudar)\b|\b(aumenta|muda|sobe) (o |de )?(valor|preco)\b/.test(t);
const falaDasPartes = (conv, texto) => { const t = norm(texto); return nasPartes(conv) && (precoFuturo(t) || viuParcelas(conv) && falaDeTotal(t) || /\b(cart(ao|oes)|credito|debito|boletos?|parcel\w*|\d+ ?(x|vezes)|entrada|carne|promissorias?|dividir|desconto|juros|acrescimo)\b/.test(t)); };
// O que responder à última mensagem do paciente: id da mensagem, ou null para não mandar nada
// Pediu o preço e ainda não ouviu nenhum: primeiro a explicação dos R$ 700. Quem já pergunta do completo, da coroa ou do total vai direto para ele
const PEDE_COMPLETO = /\b(complet\w+|coroas?|provisori\w+|protese|total|tudo|pront[oa]s?|acabad\w+|pix|dente (de cima|por cima|em cima))\b/;
// Veio do anúncio do protocolo e não sabe quantos implantes precisa: o caso pode ser de um só. Antes de qualquer preço, o do implante unitário (Dr. Cádes, 27/12/2026)
const protocoloSemQuantos = conv => semBocaToda(conv) && conv.noite.perfil.quantos === 'naosei' && noiteQuantos(conv, 0) < 2 && !!noiteAnuncioProtocolo(conv).length && !noiteModo(conv) && !(conv.noite.vistos || []).some(x => ['valor', 'valorunitario'].includes(x) || PRECO_VISTO.includes(x));
function noitePrimeiro700(conv, id, texto) {
  if ((id === 'valor' || id === 'total' && texto && !PEDE_COMPLETO.test(norm(texto))) && protocoloSemQuantos(conv)) return 'valorunitario';
  if (id === 'valor' && (conv.noite?.vistos || []).includes('valorunitario')) return 'total';
  if (id === 'valor' && !noiteVem700(conv)) return 'total';
  if (id !== 'total' || !texto || noiteModo(conv) || !noiteVem700(conv) || (conv.noite?.vistos || []).some(x => x === 'valor' || PRECO_VISTO.includes(x))) return id;
  return PEDE_COMPLETO.test(norm(texto)) ? id : 'valor';
}
function noiteDecidir(conv, msg) {
  const id = noiteEscolher(conv, msg), v = conv.noite?.vistos || [];
  return id;
}
function noiteEscolher(conv, msg) {
  const sinal = concordou(conv, msg);
  if (sinal) return sinal === 'calado' ? null : sinal;
  if (msg.tipo === 'text' && falaDasPartes(conv, msg.botao ? '' : msg.texto)) return 'naoentendi';
  const juntas = msg.tipo === 'text' && !msg.botao ? noiteSemResposta(conv) : [];
  if (juntas.length > 1 && !noiteEntender(msg.texto) && noiteEntender(juntas.map(m => m.texto).join(' '))) msg = { ...msg, texto: juntas.map(m => m.texto).join(' ') }; // escreveu em pedaços: entende tudo junto
  let id = noitePrimeiro700(conv, decidir(conv, msg), msg.botao ? '' : msg.texto);
  if (id === 'como') id = 'proximos'; // "Como funciona" é um texto só, o dos próximos passos (Dr. Cádes, 26/12/2026)
  return id && noiteModo(conv) === 't' ? passoProtocolo(id, conv.noite?.vistos || [], true) || 'naoentendi' : id;
}
// Já recebeu o orçamento e diz que está só pesquisando: não vai para Perdido, recebe a comparação de preços (Dr. Cádes, 31/12/2026)
const viuTotal = conv => (conv.noite?.vistos || []).some(x => ['pfsimulacao', 'total', 'parcelado', 'boleto', 'possopagar'].includes(x));
// Desde a tarde de 31/12/2026, na primeira vez pergunta antes se já fez outro orçamento (pesqoutro), também a quem ainda não viu o preço. A comparação ficou para quem já passou por isso e toca de novo
function pesquisou(conv) {
  const m = (conv.msgs || []).filter(x => x.de === 'clinica' && x.status !== 'failed').pop(), v = conv.noite?.vistos || [], respondeu = ['pesqsim', 'pesqnao'].find(x => v.includes(x));
  const id = !respondeu ? 'pesqoutro' : viuTotal(conv) ? 'pesquisou' : respondeu;
  return m?.noite === id && Date.now() - m.em < 15000 ? null : id; // tocou duas vezes
}
// O que vale como toque nessas mensagens: "Ver meu orçamento" é o mesmo Ver orçamento das perguntas iniciais, e quem escreve "sim", "não" ou o nome do botão também é atendido. '' quando não é o caso
function pesquisaDita(conv, msg) {
  if (msg?.botao === 'n|verorc') return 'p|simular';
  if (msg?.tipo !== 'text' || msg.botao || /\?/.test(msg.texto || '')) return '';
  const onde = (conv.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed').pop()?.noite, t = norm(msg.texto);
  if (onde === 'pesqoutro') return /^(s|ss|sim|ja|fiz|tenho|(sim )?(eu )?ja (fiz|tenho)|sim (fiz|tenho))( (sim|um|outro|varios|orcamento|obrigad[oa]))*$/.test(t) ? 'n|pesqsim' : /^(n|nn|nao|nunca|ainda nao|nao ainda|(nao )?(eu )?(ainda )?nao (fiz|tenho))( (ainda|nenhum|outro|orcamento|obrigad[oa]))*$/.test(t) ? 'n|pesqnao' : '';
  if (!['pesqsim', 'pesqnao', 'pesqsemfoto'].includes(onde) && !(onde === 'pfsimulacao' && (conv.noite?.vistos || []).some(x => ['pesqsim', 'pesqnao'].includes(x)))) return '';
  return /^((eu )?(quero|vou|posso|pode) )?(enviar|mandar)( (o|um|meu|esse|orcamento))*$/.test(t) ? 'n|pesqfoto' : /^((eu )?(quero|queria|pode) )?(ver|fazer)( o)?( meu)? orcamento$/.test(t) ? 'p|simular' : '';
}
// Tocou em Encerrar embaixo dessa comparação, ou escreveu "encerrar" logo depois dela: só agradece, e ficam as réguas
const encerrouPesquisa = (conv, msg) => msg?.botao === 'n|pesqfim' || msg?.tipo === 'text' && !msg.botao && /^((quero|pode|vou|prefiro) )?encerrar?( o)?( atendimento)?$/.test(norm(msg.texto)) && (conv.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed').pop()?.noite === 'pesquisou';
function decidir(conv, msg) {
  const clinica = (conv.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed');
  if (!clinica.length) return conv.noite?.espera && Date.now() - conv.noite.em < 120000 || Date.now() - (conv.noite?.saudou || 0) < 120000 ? null : 'inicio'; // espera: as boas-vindas ainda vão sair; saudou: já estão saindo
  const comEntrada = id => id === 'boleto' && conv.noite?.e && !conv.noite.k ? 'entradamaior' : id; // ofereceu uma entrada maior: falta saber em quantas vezes
  const vistos = conv.noite?.vistos || [], toque = /^n\|(\w+)$/.exec(msg.botao || '');
  if (toque && ['provisorio', 'coroa'].includes(toque[1])) return 'total'; // botões antigos, já enviados: hoje a resposta é o preço completo
  if (['modelo|sim', 'interesse|sim'].includes(msg.botao)) return 'retomar'; // "Tenho interesse", "Sim, tenho interesse", "Sim, podemos", "Quero continuar"
  if (toque?.[1] === 'encerraratend') return 'semint'; // já perguntamos o motivo antes (ou a IA está desligada): encerra
  if (toque?.[1] === 'valorimplante') return 'valor';
  if (toque?.[1] === 'entboleto') return comEntrada(noitePasso('boleto', vistos, true));
  if (toque && /^qual/.test(toque[1])) return noiteQualResposta(conv, toque[1] === 'qualfenelon');
  if (toque?.[1] === 'sopesquisa') return pesquisou(conv);
  if (msg.tipo === 'text' && !msg.botao && viuTotal(conv) && /^(nao |obrigad[oa] |por enquanto |eu |estou |to |tou |so |apenas |somente |na verdade |ainda )*pesquisando( (por enquanto|mesmo|ainda|preco|precos|valores|obrigad[oa]))*$/.test(norm(msg.texto))) return pesquisou(conv); // escreveu em vez de tocar
  if (msg.botao === 'p|simular') return 'total'; // sem as perguntas iniciais
  if (toque) return PADRAO.botoes[toque[1]] ? comEntrada(noitePasso(toque[1], vistos, true)) : null;
  const ult = clinica[clinica.length - 1];
  // Particular ou plano? Pode responder depois de falar de outra coisa, ou no meio das nossas mensagens
  const jaPerguntou = conv.noite?.plano === '?' && vistos.includes('pedir'), forma = norm(msg.texto);
  const disseForma = jaPerguntou && msg.tipo === 'text' && forma.length <= 60 && /\b(particular|plano|convenio)\b/.test(forma) && planoDito(forma);
  if (disseForma) return disseForma;
  if (ult.segue && Date.now() - ult.em < 15000) { // escreveu no meio das nossas mensagens: só responde se for outro assunto, a última já traz a pergunta
    const a = msg.tipo === 'text' ? noiteEntender(msg.texto) : null;
    return a && !vistos.includes(a) ? a : null;
  }
  if (['reaction', 'sticker'].includes(msg.tipo)) return null;
  if (['image', 'document'].includes(msg.tipo)) return vistos.includes('arquivo') ? null : 'arquivo';
  if (msg.tipo === 'audio') { // o primeiro áudio recebe o pedido para escrever ou tocar; se insistir, passa para o atendente (Dr. Cádes, 29/12/2026). Os que já vinham junto do primeiro não contam
    const pedido = clinica.filter(m => m.noite === 'audio' || /ouvir [aá]udio/i.test(m.texto || '')).pop();
    return !pedido ? vistos.includes('audio') ? null : 'audio' : msg.em - pedido.em > 15000 ? 'naocompreende' : null;
  }
  if (msg.tipo === 'text') {
    if (precoEstranho(conv, msg.texto)) return 'precoestranho';
    const enxerto = perguntouEnxerto(conv, msg.texto);
    if (enxerto) return enxerto;
    const valorExame = noiteValorExame(conv, msg.texto);
    if (valorExame) return valorExame;
    if (noiteQual(conv, msg.texto) === 'fenelonplano') return 'fenelonplano';
    const plano = noiteSimNao(conv, msg.texto);
    if (['complano', 'semplano'].includes(plano)) return plano;
    const qual = noiteQual(conv, msg.texto);
    if (qual) return qual;
    if (noiteDataErrada(conv, msg)) return 'nascerrado';
    // A clínica pediu os dados com as próprias palavras, para a panorâmica, e a data chegou: agradece e o doutor é avisado para enviar o pedido
    if (!pediuDados(conv.msgs) && !vistos.some(x => ['dados', 'semplano', 'complano', 'pandados', 'panpedido'].includes(x)) && nascimentoDe(msg.texto) && !noitePergunta(msg.texto) && (d => d?.pan && d.nascimento)(dadosDaConversa(conv.msgs))) return 'dados';
    if (pediuDados(conv.msgs) && !vistos.includes('dados') && !noitePergunta(msg.texto)) {
      const d = noiteDados(conv) || {};
      // Com os dois, o pedido sai pelo panAutomatico (api/whatsapp.js). Se ainda não sabemos do plano, pergunta
      if (d.nome && d.nascimento) { if (conv.noite?.plano && !jaPerguntou) return null; if (!vistos.includes('pedir')) return 'pedir'; }
      else if (d.nome || d.nascimento) return null; // mandou um dos dois: o outro costuma vir em seguida
    }
    // Respondeu digitando a uma pergunta nossa que tinha botões
    const t = norm(msg.texto);
    if (ult.noite === 'comecar' && SIM.test(t)) return 'tenho';
    if (ult.noite === 'comecar' && /^(nao|ainda nao|nao tenho|nao tenho ainda|ainda nao tenho|tenho nao)$/.test(t)) return 'naotenho';
    const sn = noiteSimNao(conv, msg.texto);
    if (sn === 'sopesquisa' && viuTotal(conv)) return pesquisou(conv);
    if (sn) return comEntrada(noitePasso(sn, vistos));
    if (soCortes(conv, msg.texto)) return null;
    if (PEDE_PESSOA.test(t)) return 'falaratendente';
    if (encerraCoroa(conv, msg)) return 'fimja';
    const semExame = noiteSemExame(conv, msg.texto);
    if (semExame) return semExame;
    const e = noiteEntender(msg.texto), a = e && noitePasso(e, vistos);
    if (a === 'naotenho' && vistos.includes(a) && !vistos.includes('pedir')) return 'pandados'; // já explicamos e ele pediu o pedido
    if (a && (!vistos.includes(a) || a === 'total' && noiteQuantos(conv) > 1)) return a;
  }
  // A dúvida dele já está anotada, ou já dissemos que respondemos de manhã: não repete
  return vistos.includes('duvida') || vistos.includes('naoentendi') ? null : 'naoentendi';
}

// Já temos nome completo e nascimento da resposta dele
// O nascimento pode ter vindo antes, nas perguntas iniciais (lib/perfil.js)
const noiteDados = conv => { const d = pediuDados(conv.msgs) && dadosDaConversa(conv.msgs); return d && (d.nome || d.nascimento) ? { ...d, nascimento: d.nascimento || conv.noite?.perfil?.nascimento || '' } : null; };
// Entrada e o restante parcelado (Dr. Cádes, 26/12/2026). O preço à vista só vale para quem paga tudo no Pix: a conta parte do valor no cartão, na quantidade de vezes
// pedida, ou do valor no boleto, menos a entrada; a parcela é arredondada para o real inteiro de cima. ec: { e: entrada, metade, k: vezes (0 se não disse), p: parcela que
// ele quer, b: no boleto }. Com p, vale o menor número de vezes que cabe nessa parcela; se nenhum cabe, o maior, e longe guarda o p. null se não dá
const doTexto = x => Number(String(x).split('R$').pop().replace(/[^\d,]/g, '').replace(',', '.'));
function vezesDaEntrada(ec, de, max, parcela) {
  if (ec.k) return { k: Math.min(ec.k, max), longe: ec.longe || 0 };
  if (!ec.p) return { k: max, longe: 0 };
  for (let k = de; k <= max; k++) if (parcela(k) > 0 && parcela(k) <= ec.p) return { k, longe: 0 };
  return { k: max, longe: ec.p };
}
const daEntrada = (c, q) => ({ oque: c === 't' ? 'o protocolo, por arcada,' : c ? PARTES[c].nome(q) : q > 1 ? `os ${q} implantes completos` : 'o implante completo de 1 dente', ficam: !c && q > 1 ? 'ficam' : 'fica' });
const foraDaConta = (ec, x, max, onde) => x.longe ? `Com parcelas de ${reais(x.longe)} não é possível. A menor parcela que conseguimos é esta` : ec.k > max ? `No ${onde}, dá para fazer em até ${max} vezes` : '';
function contaEntrada(n, { q = 1, c = '', ec } = {}) {
  const a = c === 't' ? n.valores.protocolo && { pix: n.valores.protocolo.total, cartao: n.valores.protocolo.cartao } : (c ? n.valores.partes[c] : n.valores.avistaDe)?.[q || 1];
  if (!a || !ec || !(ec.e > 0 || ec.metade)) return null;
  const entrada = k => ec.metade ? Math.round(doTexto(a.cartao[k].total) / 2) : ec.e, parcela = k => a.cartao[k] ? Math.ceil((doTexto(a.cartao[k].total) - entrada(k)) / k - 1e-6) : 0, vezes = k => `${k}x de ${reais(parcela(k))}`;
  const max = a.cartao[18] ? 18 : PARCELAS, x = ec.k || ec.p ? vezesDaEntrada(ec, 2, max, parcela) : { k: PARCELAS }, k = x.k;
  if (!a.cartao[k] || entrada(k) >= doTexto(a.pix)) return null;
  const maior = ec.k || ec.p ? (k < PARCELAS ? `Se preferir uma parcela menor, dá para fazer em até ${vezes(max)}` : '') : max > PARCELAS ? `Também dá para fazer em ${vezes(max)}` : 'Se quiser em menos vezes, me diga em quantas';
  return { e: entrada(k), k, longe: x.longe || 0, entrada: reais(entrada(k)), parcela: vezes(k), maior, limite: foraDaConta(ec, x, max, 'cartão'), total: reais(entrada(k) + k * parcela(k)), ...daEntrada(c, q || 1) };
}
// No protocolo, quanto maior a entrada e menos boletos, menos juros (parcelaDe) e menos vezes (maxDe); nos implantes também menos juros (boletoDe)
function contaBoleto(n, { q = 1, c = '', ec } = {}) {
  const p = c === 't' ? n.valores.protocolo : null, regra = p ? { minima: p.minima, max: p.maxDe(ec?.metade ? p.hoje / 2 : ec?.e || 0) } : c === 't' ? null : (c ? n.valores.partes[c] : n.valores.porImplantes)?.[q || 1];
  if (!regra || !ec) return null;
  const e = ec.metade ? Math.round((p ? p.hoje : doTexto(n.valores.boletoPara(q || 1, Math.min(6, regra.max), 0, c)?.totalboleto)) / 2) : ec.e;
  if (!(e >= regra.minima)) return null;
  const conta = k => {
    if (!p) { const x = n.valores.boletoPara(q || 1, k, e, c); return x?.boletos && x.entrada === reais(e) ? x.boletos : ''; }
    const x = p.parcelaDe(e, k);
    return x > 0 ? `${k} ${k === 1 ? 'boleto' : 'boletos'} de ${reais(x)}` : '';
  };
  const x = vezesDaEntrada(ec, 1, regra.max, k => doTexto(conta(k))), parcela = conta(x.k);
  return parcela ? { e, k: x.k, longe: x.longe, max: String(regra.max), total: reais(e + x.k * doTexto(parcela)), entrada: reais(e), parcela, maior: x.k < regra.max ? `Se preferir uma parcela menor, dá para fazer em até ${conta(regra.max)}` : '', limite: foraDaConta(ec, x, regra.max, p && ec.e > p.minima ? 'boleto, com essa entrada' : 'boleto'), ...daEntrada(c, q || 1) } : null;
}
// O que responder a essa entrada no boleto, { id, ec }: em quantas vezes, a conta com a pergunta da restrição, ou só a conta se o nome já está resolvido
function passoEntradaBoleto(n, quanto, vistos) {
  const x = contaBoleto(n, quanto), sabe = quanto.ec.k || quanto.ec.p;
  if (!x) return null;
  if (sabe && !NOME_VISTO.some(y => vistos.includes(y)) && vistos.includes('comrestricao')) return null;
  return { id: !sabe ? 'entvezes' : NOME_VISTO.some(y => vistos.includes(y)) ? 'entboletook' : 'entboletonome', ec: { e: x.e, k: sabe ? quanto.ec.k > x.k ? quanto.ec.k : x.k : 0, b: true, ...(x.longe ? { longe: x.longe } : {}) } };
}
// A entrada cobre o preço à vista: não há o que parcelar
const entradaPagaTudo = (n, { q = 1, c = '', ec }) => { const pix = c === 't' ? n.valores.protocolo?.total : (c ? n.valores.partes[c] : n.valores.avistaDe)?.[q || 1]?.pix; return !!pix && ec?.e >= doTexto(pix); };
// '?': pedimos os dados e ainda falta perguntar se é particular ou pelo plano. Quem já disse não perde a resposta
const PLANO = { pandados: '?', semplano: 'nao', complano: 'sim' };
const planoDepois = (noite, id) => id === 'pandados' && noite?.plano || PLANO[id];
// O que ainda falta para o pedido da panorâmica ("nome completo", "data de nascimento"); vazio se não pedimos ou já temos
function noiteFalta(conv) {
  if (!conv.noite?.plano || (conv.noite.vistos || []).includes('dados') || !pediuDados(conv.msgs)) return [];
  const d = noiteDados(conv) || {};
  return [!d.nome && 'seu nome completo', !d.nascimento && !conv.noite.perfil?.nascimento && 'sua data de nascimento'].filter(Boolean);
}
// Pedimos a data de nascimento e veio de um jeito que não dá para ler: mostra como escrever (Dr. Cádes, 27/12/2026). No máximo 3 vezes; depois, quem vê é a clínica
const noiteDataErrada = (conv, msg) => msg.tipo === 'text' && !msg.botao && noiteFalta(conv).includes('sua data de nascimento') && dataErrada(msg.texto) && conv.msgs.filter(m => m.noite === 'nascerrado' && m.status !== 'failed').length < 3;
// Respondeu uma pergunta no meio do pedido da panorâmica: termina lembrando dos dados, no lugar dos botões
function noiteLembrarDados(n, conv, id, partes) {
  const falta = ['agenda', 'agendaoutro', 'local', 'regiao', 'fenelonhora', 'fenelonlocal', 'fenelonplano', 'raiovalor', 'ia'].includes(id) && partes?.length ? noiteFalta(conv) : [];
  if (!falta.length) return partes;
  const fim = partes[partes.length - 1], t = fim.texto || fim.interativo?.texto || '';
  return [...partes.slice(0, -1), ...(/^Quer saber mais/.test(t) ? [] : [{ texto: t }]), { texto: n.mensagens.find(m => m.id === 'faltadados').texto.replace('{falta}', falta.join(' e ')) }];
}

// Precisa de mais de um implante e não sabe quantos: logo depois do preço de 1, avisa que não é só multiplicar. No Pix e no cartão a conta é sempre o preço de 1 vezes a quantidade, e qualquer desconto depende do doutor; no boleto, a entrada e o valor dos outros já são menores (Dr. Cádes, 25/12/2026)
function noiteMaisDeUm(n, conv, id, partes) {
  const p = conv.noite?.perfil, ditos = p?.avisouMais || [];
  if (!['total', 'parcelado', 'boleto'].includes(id) || !partes?.length || !['mais', 'alguns'].includes(p?.implante) || Number(p.quantos) > 1 || ditos.includes(id)) return partes;
  const j = partes.map(x => /\b(1|um) (dente|implante)\b/.test(x.texto || '')).lastIndexOf(true), i = j >= 0 && /^Esse valor é referente/.test(partes[j + 1]?.texto || '') ? j + 1 : j; // o preço de outra quantidade não leva o aviso
  if (i < 0) return partes;
  p.avisouMais = [...ditos, id];
  return [...partes.slice(0, i + 1), { texto: n.mensagens.find(m => m.id === (ditos.length ? 'maisdeumdenovo' : 'maisdeum')).texto }, ...partes.slice(i + 1)];
}

// O que ele escreveu com as próprias palavras antes das boas-vindas (a frase pronta do anúncio e um "oi" não contam)
const noiteEscreveuAntes = conv => (conv.msgs || []).filter(m => m.de === 'paciente' && m.tipo === 'text' && !fraseDoAnuncio(m.texto) && !/^(oi+|ola|bom dia|boa tarde|boa noite|tudo bem\??)$/.test(norm(m.texto)));
// Veio do anúncio do protocolo: a frase pronta já diz o que ele procura
const noiteAnuncioProtocolo = conv => (conv.msgs || []).filter(m => m.de === 'paciente' && m.tipo === 'text' && fraseDoProtocolo(m.texto));
// Já chegou perguntando: assunto da última pergunta que as regras entendem, para responder junto com as boas-vindas
const noitePrimeira = conv => { const m = noiteEscreveuAntes(conv).filter(x => noiteEntender(x.texto)).pop(), a = m && noiteEntender(m.texto); return a ? noiteModo(conv) === 't' ? passoProtocolo(a, []) : noitePrimeiro700(conv, noitePasso(a, []), m.texto) : null; };

// Cada linha em branco separa uma mensagem do WhatsApp
const emPartes = texto => String(texto || '').split(/\n\s*\n/).map(x => x.trim()).filter(Boolean);
// Mensagens prontas para o enviar(), em ordem: até 3 botões na última, sem os assuntos que ele já viu
// dia: fora da madrugada "de manhã" vira "em breve"
// quanto = { q: implantes, k: vezes, e: entrada maior que ofereceu, b: boletos da última simulação, c: a parte do tratamento, ver PARTES } nos textos de preço; vezes que a clínica não faz viram o padrão
const AGENDA = ['agenda', 'agendaoutro'];
const PRECOS = ['total', 'parcelado', 'boleto', 'jurosboleto', 'juroscartao', 'jurosambos', 'entradamaior', 'entradamenor'];
// Já ouviu o preço completo: "Valor" repete esse preço, e nunca volta ao texto do anúncio, que é só o pino
const PRECO_VISTO = ['pfsimulacao', 'total', 'parcelado', 'boleto', 'possopagar', 'anuncio'];
// Já ouviu um preço nosso e volta aos R$ 700 do anúncio, ou reclama dele ("propaganda enganosa", "o preço tá diferente do anúncio"): explica, uma vez,
// o que o anúncio inclui. Devolve 'reclama', 'pergunta' ou ''. Com outra pergunta junto (parcela, entrada...), quem responde é a IA
function noiteDoAnuncio(conv, texto) {
  if (noiteModo(conv) === 't') return ''; // no protocolo a conta é outra
  const t = norm(texto), vistos = conv.noite?.vistos || [];
  const ult = (conv.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed').pop()?.texto || '';
  if (/\d[.,]700|\b(mil|\d+) e setecentos/i.test(texto) || /\?/.test(ult) && /entrada|parcela/i.test(ult)) return ''; // "1.700", ou o valor que acabamos de perguntar
  if (!t || t.length > 90 || vistos.includes('anuncio') || /\b(entrada|parcel\w*|boletos?|cartao|pagar|pago|vezes|interess\w*)\b/.test(t)) return '';
  if (/\b(engan\w*|mentir\w*)\b/.test(t) && (/\b(anuncio|propaganda|preco|valor|voces|vcs)\b/.test(t) || t.split(' ').length <= 3) && !/\bengano\b|\bme enganei\b/.test(t)) return 'reclama';
  if (![...PRECO_VISTO, 'valor', 'valorunitario'].some(x => vistos.includes(x))) return '';
  if (/\b(anuncio|propaganda)\b/.test(t) && /\b(diferente|errad[oa]|outro (valor|preco)|nao (e|era|foi|ta|bate))\b/.test(t)) return 'reclama';
  return PRECO_VISTO.some(x => vistos.includes(x)) && (/(^|[^0-9])700(,00)?($|[^0-9])|\bsetecentos\b/.test(t) || /\b(valor|preco)\b.*\b(anuncio|propaganda)\b|\b(anuncio|propaganda)\b.*\b(valor|preco|diz|dizia|fala|falava|mostra)\b/.test(t)) ? 'pergunta' : '';
}
// Achou o preço estranho ou barato demais: não é "achou caro". Pergunta a dúvida dele, uma vez, e deixa escrever (Dr. Cádes, 26/12/2026)
const DESCONFIOU = /\b(estranh\w+|desconfi\w+|suspeit\w+|golpe|fraude|pegadinha|esmola|bom demais)\b|\b(muito|tao|bem|super|bastante) barat[oa]s?\b|\bbarat[oa]s? demais\b|\b(preco|valor)(es|s)? (\w+ ){0,3}(baix[oa]|barat[oa])s?\b/;
const NAO_DESCONFIOU = /\bnao (\w+ ){0,3}(barat|baix|estranh|desconfi|e golpe)\w*|\bmais (barat|baix)\w+|\bcar[oa]s?\b|\boutr[oa]s? (clinica|dentista|lugar|orcamento)\b|\b(gosto|cheiro|gengiva|dor|boca|sinto|sentindo)\b/;
const precoEstranho = (conv, texto) => {
  const t = norm(texto);
  return !!t && t.length <= 160 && DESCONFIOU.test(t) && !NAO_DESCONFIOU.test(t) && !(conv.noite?.vistos || []).includes('precoestranho') && (conv.msgs || []).some(m => m.de === 'clinica' && m.status !== 'failed' && /R\$/.test(m.texto || ''));
};
// "Quer saber mais alguma coisa?" com menos de 3 botões: o que sobra é Tirar dúvida (Dr. Cádes, 25/12/2026)
const comDuvida = op => op.length < 3 && !op.includes('duvida') ? [...op, 'duvida'] : op;
// Logo abaixo do preço do protocolo no boleto: a condição do anúncio de janeiro. Some sozinha depois do último dia, no horário de Brasília (Dr. Cádes, 02/01/2027)
const condicaoJaneiro = n => { const t = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10) <= CONHECE.protJaneiroAte && n.mensagens.find(m => m.id === 'protjaneiro')?.texto; return t ? '\n' + t : ''; };
// Todas as parcelas do cartão, ou a entrada e as parcelas do boleto, para o orçamento dele. '' se a conta não cobre
function parcelasDe(n, forma, { q = 1, c = '' } = {}) {
  const v = n.valores, prot = c === 't', a = prot ? v.protocolo : (c ? v.partes[c] : v.avistaDe)?.[q], b = !a || forma === 'cartao' ? null : prot ? a : v.boletoPara(q, 0, 0, c);
  if (!a || forma === 'boleto' && !b?.boletos) return '';
  const x = daEntrada(c, q), oque = `${prot ? 'o protocolo, por arcada,' : c ? x.oque : q > 1 ? `seus ${q} implantes` : 'seu implante'} ${x.ficam}`, curto = t => t.replace(/,00\b/g, '').replace(/(\d+) boletos? de/g, '$1x de');
  return curto(n.mensagens.find(m => m.id === forma + 'parcelas').texto.replace('{oque}', oque)
    .replace('{lista}', () => Object.values(a.cartao || {}).map(y => y.parcela).join('\n')).replace('{bentrada}', () => b?.entrada).replace('{bparcelas}', () => b?.boletos)) + (prot && forma === 'boleto' ? condicaoJaneiro(n) : '');
}
function noiteMensagem(n, id, vistos, dia, quanto) {
  const viuPassos = vistos.includes('proximos'); // já sabe como funciona daqui para a frente (Dr. Cádes, 25/12/2026)
  if (quanto?.c === 't' && ['valor', 'anuncio'].includes(id)) id = 'total';
  if (id === 'como') id = 'proximos';
  if (id === 'naocompreende' && !dia) id = 'naocompreendenoite'; // de madrugada ninguém atende em 1 segundo
  if (id === 'valor' && PRECO_VISTO.some(x => vistos.includes(x))) {
    const simulacao = vistos.includes('pfsimulacao') && !quanto?.c ? n.simulacaoDe(quanto?.q || 1) : '';
    if (!simulacao) return noiteMensagem(n, 'total', vistos, dia, quanto);
    const partes = emPartes(simulacao.replace(/^Obrigado! /, '')).map(texto => ({ texto })), fechou = ['tenho', 'naotenho', 'pedir', 'pandados'].some(x => vistos.includes(x));
    const op = [...(fechou ? [] : ['comecar']), ...['local', 'como', 'pagamento'].filter(a => !vistos.includes(a))].slice(0, 3);
    return op.length ? [...partes.slice(0, -1), { interativo: { texto: partes.pop().texto, botoes: op.map(a => ({ id: 'n|' + a, t: n.botoes[a] })) } }] : partes;
  }
  if (['entcartao', 'enttotal', 'entvezes', 'entboletonome', 'entboletook'].includes(id)) {
    const boleto = !['entcartao', 'enttotal'].includes(id), x = (boleto ? contaBoleto : contaEntrada)(n, quanto);
    if (!x) return noiteMensagem(n, boleto ? 'boleto' : 'parcelado', vistos, dia, { ...quanto, ec: null, k: 0, e: 0 });
    const m = n.mensagens.find(y => y.id === id), partes = emPartes(m.texto.replace('{ecsim}', x.limite ? '' : 'Dá para fazer assim, sim! ').replace(/\{ec(\w+)\}/g, (y, k) => x[k] ?? y)).map(texto => ({ texto }));
    if (!m.opcoes) return partes;
    return [...partes.slice(0, -1), { interativo: { texto: partes.pop().texto, botoes: m.opcoes.map(a => ({ id: 'n|' + a, t: m.rotulos?.[a] || n.botoes[a] })) } }];
  }
  // Escolheu o cartão, ou respondeu da restrição para o boleto: as parcelas do orçamento dele, na mesma mensagem da próxima pergunta (Dr. Cádes, 31/12/2026).
  // Sem quanto, ou com uma condição já negociada (lib/caro.js), só a pergunta
  if (['pgcartao', 'pgboletook', 'pgavalista'].includes(id) && quanto?.q && !quanto.ec && !quanto.negociou) {
    const lista = parcelasDe(n, id === 'pgcartao' ? 'cartao' : 'boleto', quanto);
    if (lista) {
      const m = n.mensagens.find(x => x.id === id), partes = emPartes(m.texto).map(texto => ({ texto })), fim = partes.pop().texto.replace(/^[OÓ]timo! /, '');
      return [...partes, { interativo: { texto: `${lista}\n\n${fim}`, botoes: m.opcoes.map(a => ({ id: 'n|' + a, t: m.rotulos?.[a] || n.botoes[a] })) } }];
    }
  }
  if (['pesqsim', 'pesqnao'].includes(id)) return [{ texto: n.mensagens.find(x => x.id === id).texto }, ...noiteMensagem(n, 'total', vistos, dia, quanto)]; // quem nunca passou pelas perguntas iniciais: o preço que ele já tinha visto (os outros: depoisDaPesquisa, em lib/perfil.js)
  if (id === 'pesquisou') { // está só pesquisando, depois do orçamento: a comparação de preços e os dois botões, em uma mensagem (Dr. Cádes, 31/12/2026)
    const x = require('./caro.js').caroComparar(n, quanto);
    return [{ interativo: { texto: x, botoes: ['duvida', 'pesqfim'].map(a => ({ id: 'n|' + a, t: n.botoes[a] })) } }];
  }
  if (id === 'nascerrado') return emPartes(n.mensagens.find(x => x.id === id).texto).map(texto => ({ texto: texto.replace('{hoje}', new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10).split('-').reverse().join('/')) }));
  if (['raiovalor', 'fenelonplano'].includes(id)) { // depois do preço, volta ao ponto em que ele estava no pedido da panorâmica
    const partes = emPartes(n.mensagens.find(x => x.id === id).texto).map(texto => ({ texto }));
    if (['tenho', 'semplano', 'complano', 'dados', 'panpedido'].some(x => vistos.includes(x)) || vistos.includes('pandados') && !vistos.includes('pedir')) return partes;
    const m = n.mensagens.find(x => x.id === (vistos.includes('pedir') ? 'pedir' : vistos.includes('agendarpedido') ? 'agendarpedido' : 'naotenho'));
    return [...partes, { interativo: { texto: m.id === 'pedir' ? emPartes(m.texto).pop() : 'Posso enviar o pedido do raio-X por aqui?', botoes: m.opcoes.map(a => ({ id: 'n|' + a, t: m.rotulos?.[a] || n.botoes[a] })) } }];
  }
  if (id === 'possopagar') { // os preços no Pix e no cartão, para a quantidade que ele disse
    const q = quanto?.q || 1, c = quanto?.c || '', semFecho = x => emPartes(x || '').filter(t => !/^Quer saber (mais|o valor parcelado)/.test(t));
    const m = n.mensagens.find(x => x.id === id), op = comDuvida([...m.assuntos.filter(a => !vistos.includes(a)), 'comecar']);
    const partes = [...emPartes(m.texto), ...semFecho(n.textoPreco('total', q, 0, 0, c)), ...(c === 't' ? [] : semFecho(n.textoPreco('parcelado', q, 0, 0, c))), 'Quer saber mais alguma coisa?'].map(texto => ({ texto }));
    return [...partes.slice(0, -1), { interativo: { texto: partes.pop().texto, botoes: op.map(a => ({ id: 'n|' + a, t: a === 'duvida' ? 'Falar com o doutor' : n.botoes[a] })) } }];
  }
  const parte = quanto?.c || '', preco = PRECOS.includes(id) && (n.textoPreco(id, quanto?.q || 1, (['jurosboleto', 'jurosambos'].includes(id) ? quanto?.b : quanto?.k) || 0, quanto?.e, parte) || n.textoPreco(id, quanto?.q || 1, 0, 0, parte));
  // Protocolo com outra entrada: o total é o da conta que ele recebeu, e não o do quadro
  const daConta = id === 'jurosboleto' && parte === 't' && quanto.contaVista && contaBoleto(n, { ...quanto, ec: quanto.contaVista });
  if (PRECOS.includes(id) && !preco || AGENDA.includes(id) && !n.proximoDia) return n.mensagens.filter(x => x.id === 'naoentendi').map(x => ({ texto: emPartes(dia ? x.texto.replace(/De manhã/g, 'Em breve') : x.texto)[0] })); // mais implantes do que a conta cobre, ou nenhum dia marcado na agenda
  const m = { ...(parte === 't' && n.mensagens.find(x => x.id === id + 'protocolo') || n.mensagens.find(x => x.id === id)), ...(preco ? { texto: daConta ? preco.replace(n.valores.protocolo.totalboleto, daConta.total) : preco } : {}) };
  if (id === 'proximos' && n.exame) m.texto = n.mensagens.find(x => x.id === 'proximos' + n.exame).texto;
  if (id === 'comecar' && viuPassos && !n.anotaNome) m.texto = n.mensagens.find(x => x.id === 'comecarcurto').texto;
  const visto = [...vistos, id, ...(viuPassos ? ['como'] : []), ...(PRECO_VISTO.some(x => vistos.includes(x)) ? ['valor'] : [])], falta = lista => lista.filter(a => !visto.includes(a));
  let op = [];
  if (m.assuntos && m.opcoes && falta(m.opcoes).length) op = falta(m.opcoes); // leva primeiro aos detalhes deste assunto
  else if (m.assuntos) {
    const resta = falta(m.assuntos), fechou = ['tenho', 'naotenho', 'pedir', 'pandados'].some(x => visto.includes(x));
    op = fechou ? resta.slice(0, 3) : resta.length ? [...resta.slice(0, 2), 'comecar'] : ['comecar', 'duvida'];
  } else if (id === 'naoentendi') op = [...falta(m.opcoes), ...falta(ASSUNTOS.filter(a => !m.opcoes.includes(a)))].slice(0, 3);
  else op = m.opcoes || [];
  const viuParcela = m.botoesFixos?.includes('parcelar') && ['parcelado', 'boleto'].some(x => vistos.includes(x)); // já sabe as parcelas: não oferece de novo
  if (m.botoesFixos) op = (viuParcela ? ['comecar', 'local', 'fimja'] : m.botoesFixos).filter(a => !(a === 'comecar' && ['tenho', 'naotenho', 'pedir', 'pandados'].some(x => visto.includes(x)))); // sempre os mesmos botões (Dr. Cádes, 25/12/2026)
  if (viuPassos && ['local', 'regiao'].includes(id)) op = ['comecar', 'duvida', 'fimja'];
  if (['proximos', 'local', 'regiao'].includes(id) && ['tenho', 'naotenho', 'pedir', 'pandados'].some(x => visto.includes(x))) op = op.filter(a => a !== 'comecar');
  if (id === 'proximos' && !PRECO_VISTO.some(x => vistos.includes(x))) op = op.filter(a => !(a === 'local' && visto.includes('local'))).map(a => a === 'fimja' ? 'semint' : a); // ainda não viu o preço: quem não quer seguir conta o motivo
  if (id === 'enxertoprecisa' && (n.exame || ['tenho', 'pedir', 'pandados', 'dados', 'panpedido'].some(x => vistos.includes(x)))) op = op.map(a => a === 'querpedido' ? 'orcamento' : a); // já tem o raio-X, ou o pedido está em andamento
  if (id === 'precoestranho') op = op.filter(a => !(a === 'total' && PRECO_VISTO.some(x => vistos.includes(x))));
  if (m.agendarPrimeiro && op.includes('comecar')) op = ['comecar', ...op.filter(a => a !== 'comecar')];
  if (/^(Quer saber mais alguma coisa|Que bom! Como posso)/.test(emPartes(m.texto).pop()) && !m.botoesFixos) op = comDuvida(op);
  let texto = m.texto.replace(/\{mapa\}/g, '').trim();
  if (viuParcela) texto = texto.replace('Quer saber o valor parcelado?', 'Quer saber mais alguma coisa?');
  if (dia) texto = texto.replace(/\b(d)e manhã/gi, (t, d) => d === 'D' ? 'Em breve' : 'em breve');
  if (id === 'naoentendi' && !op.length) texto = texto.split('\n')[0]; // sem assunto para oferecer, só avisa que recebeu
  const partes = emPartes(texto).map(x => ({ texto: x }));
  if (op.length) partes.push({ interativo: { texto: partes.pop().texto, botoes: op.map(a => ({ id: 'n|' + a, t: a === 'diaok' && /^dia \d+\/\d+ \([^)]*\)/.exec(n.proximoDia)?.[0].replace('dia', 'Dia').replace('-feira', '') || m.rotulos?.[a] || (m.assuntos && a === 'duvida' ? 'Falar com o doutor' : n.botoes[a]) })) } });
  return partes;
}

module.exports = { condicaoJaneiro, pesquisou, pesquisaDita, viuTotal, encerrouPesquisa, fraseDoAnuncio, tocouDoutor, doutorDito, foraDoRoteiro, FALA_DE_PRECO, planoDepois, noiteSemResposta, perguntouEnxerto, ALGO_MAIS, naoFazemos, soCoroa, encerraCoroa, PEDE_PESSOA, noiteFalaDemais, noiteOfereceuAjuda, concordou, noiteVem700, noitePrimeiro700, noiteMaisDeUm, falaDasPartes, nasPartes, viuParcelas, falaDeTotal, precoFuturo, passoProtocolo, noiteAnuncioProtocolo, noiteDoAnuncio, noiteSemExame, noiteCfg, noiteProximoDia, noiteNaHora, noiteAssumida, noiteAtende, noiteEntender, noiteQuantos, noiteQuanto, noiteModo, noiteModoFala, noiteTempo, noiteGuardar, noitePasso, noiteSimNao, noiteDecidir, noiteMensagem, noiteInforma, noiteDespedida, soCortes, noiteEscreveuAntes, noitePrimeira, noiteDados, noiteQual, noiteValorExame, recebeuPedido, precoEstranho, contaEntrada, passoEntradaBoleto, contaBoleto, entradaPagaTudo, noitePergunta, noiteFalta, noiteLembrarDados, PLANO, emPartes };
