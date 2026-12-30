// Conta do orçamento ditado: Pix, cartão e boleto de cada opção. A mesma conta vale na tela (window.OrcConta) e nos testes (require).
// Implantes seguem o quadro "Valores e informações" do Marketing, com as mesmas fórmulas do lib/madrugada.js.
// O protocolo completo (com provisória ou carga imediata) também vem do quadro: Pix, entrada, número e valor dos boletos, por arcada.
// As duas etapas do protocolo também: Pix, entrada e a parcela fechada de 6 ou de 12 boletos, por arcada.
// Os demais procedimentos usam o preço ditado ou o guardado em config:orcamento.
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.OrcConta = fabrica();
})(typeof self !== 'undefined' ? self : this, function () {
  const TIPOS = {
    implante_completo: { nome: 'Implante completo', modo: 'i', ia: 'implante unitário com provisório e coroa definitiva' },
    implante_provisorio: { nome: 'Implante com provisório', modo: 'p', ia: 'cirurgia do implante com provisório, sem a coroa' },
    implante_cirurgia: { nome: 'Só a cirurgia do implante', modo: 'c', ia: 'só a cirurgia do implante (pino), sem provisório e sem coroa' },
    coroa_depois: { nome: 'Coroa sobre implante', modo: 'd', ia: 'só a coroa sobre implante, quando a cirurgia não faz parte deste orçamento' },
    seio: { nome: 'Levantamento de seio', ia: 'levantamento de seio maxilar; qtd 1 por lado, 2 se for dos dois lados' },
    protocolo: { nome: 'Protocolo com provisória', arcada: true, ia: 'protocolo (arcada toda fixa) com prótese provisória por alguns meses e a definitiva depois; qtd é o número de arcadas' },
    protocolo_imediata: { nome: 'Protocolo com carga imediata', arcada: true, semBoleto: true, ia: 'protocolo com carga imediata: a prótese definitiva fica pronta em poucos dias; qtd é o número de arcadas' },
    protocolo_cirurgia: { nome: 'Protocolo, 1ª etapa', parte: 1, ia: 'só a primeira etapa (parte) do protocolo: cirurgia e prótese provisória, sem a definitiva; qtd é o número de arcadas' },
    protocolo_definitiva: { nome: 'Protocolo, 2ª etapa', parte: 2, ia: 'só a segunda etapa (parte) do protocolo: a prótese definitiva; qtd é o número de arcadas' },
    outro: { nome: 'Outro procedimento', ia: 'qualquer outro procedimento (enxerto ósseo, extração sem implante, prótese removível...), com o nome em "nome"' }
  };
  // Preço que já vale sem ninguém guardar nada: o seio, dito pelo doutor em 24/12/2026
  const PRECOS_PADRAO = { seio: { pix: 850 } };
  const MAX_PROGRAMADO = 18; // boletos do tratamento programado (Dr. Cádes, 30/12/2026)
  const PEQUENO = 1500; // até aqui, sem entrada definida, o procedimento entra inteiro na entrada do boleto

  const plural = (q, um, varios) => `${q} ${q > 1 ? varios : um}`;
  const semAcento = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const chaveDe = i => i.tipo === 'outro' ? 'nome:' + semAcento(i.nome) : i.tipo;
  const fator = (j, k) => j > 0 ? (1 - Math.pow(1 + j, -k)) / j : k;
  const teto = x => Math.ceil(x - 1e-6);
  const cent = x => Math.round(x * 100) / 100;

  // Texto do procedimento para o paciente. Regra do doutor (25/12/2026): o orçamento diz o que é e quanto custa, sem prazos nem
  // a ordem do tratamento; isso é explicado só se o paciente perguntar. O doutor pode trocar na tela (item.texto)
  function textoItem(i) {
    if (i.texto) return i.texto;
    const q = i.qtd, l = i.local ? ' ' + i.local : '';
    switch (i.tipo) {
      case 'implante_completo': return `${plural(q, 'implante', 'implantes')}${l}, com provisório e ${q > 1 ? 'coroas definitivas' : 'coroa definitiva'}`;
      case 'implante_provisorio': return `${plural(q, 'implante', 'implantes')}${l}, com provisório. Não inclui ${q > 1 ? 'as coroas definitivas' : 'a coroa definitiva'}`;
      case 'implante_cirurgia': return `Cirurgia de ${plural(q, 'implante', 'implantes')}${l}. Não inclui o provisório nem ${q > 1 ? 'as coroas definitivas' : 'a coroa definitiva'}`;
      case 'coroa_depois': return `${plural(q, 'coroa definitiva', 'coroas definitivas')} sobre implante${l}`;
      case 'seio': return `Levantamento de seio maxilar${l || (q > 1 ? ' dos dois lados' : '')}`;
      case 'protocolo': return `Protocolo sobre 4 implantes${q > 1 ? ' em cada arcada' : ''}${l}, com as extrações necessárias e prótese fixa de resina com barra metálica`;
      case 'protocolo_imediata': return `Protocolo sobre 4 implantes${q > 1 ? ' em cada arcada' : ''}${l}, com carga imediata, as extrações necessárias e prótese fixa de resina com barra metálica`;
      case 'protocolo_cirurgia': return `Protocolo${l}, 1ª etapa: cirurgia com 4 implantes${q > 1 ? ' em cada arcada' : ''}, as extrações necessárias e prótese provisória`;
      case 'protocolo_definitiva': return `Protocolo${l}, 2ª etapa: prótese fixa definitiva de resina com barra metálica`;
      default: { const n = i.nome || 'procedimento'; return `${q > 1 ? q + ' x ' : ''}${q > 1 ? n : n.charAt(0).toUpperCase() + n.slice(1)}${l}`; }
    }
  }

  const PARTES = {
    c: { preco: v => v.implante, noBoleto: v => v.cirboleto, max: v => v.boletosCir1 }, p: { preco: v => v.cirprov, max: v => v.boletosParc1 }, d: { preco: v => v.coroadepois, max: v => v.boletosParc1 }
  };
  const entradaImplantes = (v, modo, q) => modo === 'd' ? v.entradacoroa * q : modo === 'i' ? (q >= 4 ? v.entrada4 * q : q > 1 ? v.entrada2 * q : v.entrada) : v.entrada + v.entradaMais * (q - 1);

  // Protocolo completo no cartão, por arcada: 12x e 18x têm a parcela do quadro; nas outras vezes o doutor recebe o mesmo que nos 12x (ou nos 18x, acima de 12)
  const temCartao = v => v.protCartao12 > 0 && v.protCartao18 > 0;
  function parcelaProtocolo(v, taxas, n) {
    const base = n > 12 ? 18 : 12, p = v['protCartao' + base];
    return n === base ? p : teto(p * base * (1 - taxas[base] / 100) / (1 - taxas[n] / 100) / n);
  }

  // Preço no cartão que o lead já ouviu continua valendo para ele (Dr. Cádes, 30/12/2026). As taxas de antes, da mais antiga para a mais nova, e até quando
  // cada uma valeu: a promoção da PagBank; Visa e Master da PagBank; as outras bandeiras da PagBank, no preço único. Hoje valem as do Mercado Pago
  const TAXAS_ANTIGAS = [
    { ate: Date.parse('2026-12-30T12:06:00Z'), t: { 1: 0.58, 2: 3.98, 3: 3.98, 4: 4.98, 5: 5.98, 6: 6.98, 7: 7.98, 8: 7.98, 9: 7.98, 10: 7.98, 11: 7.98, 12: 7.98, 13: 13.39, 14: 13.39, 15: 13.39, 16: 13.39, 17: 13.39, 18: 13.39 } },
    { ate: Date.parse('2026-12-30T12:13:00Z'), t: { 1: 4.99, 2: 9.9, 3: 11.28, 4: 12.64, 5: 13.97, 6: 15.27, 7: 16.55, 8: 17.81, 9: 19.04, 10: 20.24, 11: 21.43, 12: 22.59, 13: 23.73, 14: 24.85, 15: 25.95, 16: 27.02, 17: 28.08, 18: 29.12 } },
    { ate: Date.parse('2026-12-30T20:30:00Z'), t: { 1: 6.17, 2: 11.09, 3: 12.47, 4: 13.83, 5: 15.16, 6: 16.46, 7: 17.74, 8: 19, 9: 20.23, 10: 21.43, 11: 22.62, 12: 23.78, 13: 24.92, 14: 26.04, 15: 27.14, 16: 28.21, 17: 29.27, 18: 30.31 } }
  ];
  const HOJE_DESDE = Date.parse('2026-12-30T19:58:00Z'); // antes disso, nenhuma mensagem pode ter saído com as taxas de hoje
  // msgs: a conversa; v: o quadro de valores; atuais: as taxas de hoje; anuncio: a parcela do anúncio de onde ele veio, se for o caso.
  // Devolve { i: taxas dos implantes, e: das etapas do protocolo, p: do protocolo completo }: a tabela antiga se a clínica já passou uma parcela dela, senão a de hoje.
  // A mesma parcela pode existir em duas tabelas (3 cirurgias em 10x na promoção = 1 implante em 10x depois): quem decide é a data da mensagem.
  // Fora da época da tabela (a clínica repetiu à mão um preço antigo), só vale a parcela que nenhuma outra tabela tem
  function taxasDoLead(msgs, v, atuais, anuncio) {
    const ditas = new Map(); // parcela: a primeira vez que a clínica disse
    for (const m of msgs || []) if (m.de === 'clinica' && m.status !== 'failed' && m.texto)
      for (const x of String(m.texto).matchAll(/\b(\d{1,2})\s*(?:x|vezes)\s*(?:de\s*)?(?:R\$\s*)?(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{2}))?(?!\d)/gi)) {
        const p = Number(x[1]) + '|' + Math.ceil(Number(x[2].replace(/\./g, '') + '.' + (x[3] || 0)));
        ditas.set(p, Math.min(ditas.get(p) ?? Infinity, m.em || 0));
      }
    if (!ditas.size) return { i: atuais, e: atuais, p: atuais };
    const dez = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    // bases(t): o que ele recebe em cada tratamento; vezes: em quantas parcelas procurar
    const acha = (bases, vezes = k => k >= 2) => {
      const tem = (t, p) => { const [k, valor] = p.split('|').map(Number); return vezes(k) && t[k] != null && bases(t).some(b => teto(b / (1 - t[k] / 100) / k) === valor); };
      const l = [...ditas];
      return (TAXAS_ANTIGAS.find(({ ate, t }) => l.some(([p, em]) => em < ate && tem(t, p) && (em < HOJE_DESDE || !tem(atuais, p))))
        || TAXAS_ANTIGAS.find(({ ate, t }) => l.some(([p, em]) => em >= ate && tem(t, p) && !tem(atuais, p) && !TAXAS_ANTIGAS.some(o => o.t !== t && tem(o.t, p)))))?.t;
    };
    const implantes = [v.completo, v.implante, v.cirprov, v.coroadepois].filter(x => x > 0).flatMap(x => dez.map(q => x * q)), etapas = [v.protParte1, v.protParte2].filter(x => x > 0);
    return { i: acha(() => implantes) || anuncio > 0 && dez.some(q => ditas.has('12|' + anuncio * q)) && TAXAS_ANTIGAS[0].t || atuais,
      e: acha(() => etapas) || atuais,
      p: v.protCartao12 > 0 && acha(t => [v.protCartao12 * 12 * (1 - t[12] / 100)], k => k >= 2 && k < 12) || atuais }; // 12x e 18x têm parcela fixa: não dizem de que época é
  }

  // ctx: { valores (quadro do Marketing), taxas: { 1: 0.58, ... }, antigas (taxasDoLead, se ele já ouviu preço), tarifa, precos (config:orcamento) }
  function calcularOpcao(op, todas, ctx) {
    // A soma acompanha a entrada e o preço fechado que ele mudou nos orçamentos somados, se ela não tiver os seus
    const filhos = op.junta.map(n => todas[n - 1]).filter(Boolean);
    if (filhos.length && !op.itens.length && filhos.some(o => o.entrada > 0 && !op.entrada || o.total_pix > 0 && !op.total_pix || o.programado && !op.programado)) {
      const rs = filhos.map(o => calcularOpcao(o, todas, ctx));
      if (rs.every(r => r.pix > 0 && !r.faltas.length)) op = { ...op, entrada: op.entrada || (filhos.some(o => o.entrada > 0) && rs.every(r => r.entrada > 0) ? cent(rs.reduce((s, r) => s + r.entrada, 0)) : 0),
        total_pix: op.total_pix || (filhos.some(o => o.total_pix > 0) ? cent(rs.reduce((s, r) => s + r.pix, 0)) : 0),
        ...(filhos.some(o => o.programado) ? { programado: true, minimo: op.minimo || (rs.every(r => (r.minimo || r.entrada) > 0) ? cent(rs.reduce((s, r) => s + (r.minimo || r.entrada), 0)) : 0) } : {}) };
    }
    const v = ctx.valores, j = v.boletoJuros / 100, precos = { ...PRECOS_PADRAO, ...(ctx.precos || {}) };
    const origem = [...op.junta.flatMap(n => (todas[n - 1]?.itens || []).map((item, k) => ({ item, de: n - 1, k }))), ...op.itens.map((item, k) => ({ item, de: todas.indexOf(op), k }))];
    const avisos = [], faltas = [], linhas = [], grupos = {}; // cada linha: { ent: entrada, resta: o que vai para os boletos, max }
    const doQuadro = t => t.arcada && v.protocolo > 0 && v.protEntrada > 0 && v.protBoletos > 0 && v.protParcela > 0;
    const daParte = t => { // 1ª ou 2ª etapa do protocolo, por arcada
      const n = t.parte, p = n && { pix: v['protParte' + n], ent: v[`protP${n}Entrada`], tabela: { 6: v[`protP${n}Em6`], 12: v[`protP${n}Em12`] } };
      return p && p.pix > 0 && p.ent > 0 && p.tabela[6] > 0 && p.tabela[12] > 0 ? p : null;
    };
    const itens = origem.map(({ item, de, k }) => {
      const t = TIPOS[item.tipo], q = item.qtd, chave = chaveDe(item), guardado = precos[chave], etapa = daParte(t);
      const base = { item, de, k, chave, texto: textoItem(item), tipo: t.nome };
      if (item.valor > 0) {
        const pix = cent(item.valor * (item.valor_por === 'cada' ? q : 1));
        const ent = t.modo ? Math.min(pix, entradaImplantes(v, t.modo, q)) : doQuadro(t) ? Math.min(pix, v.protEntrada * q) : etapa ? Math.min(pix, etapa.ent * q) : guardado?.entrada > 0 ? Math.min(pix, guardado.entrada * q) : pix <= PEQUENO ? pix : 0;
        linhas.push({ ent, resta: pix - ent, max: doQuadro(t) ? v.protBoletos : v.boletosMax, prot: doQuadro(t), semEntrada: !ent });
        return { ...base, pix, fonte: 'ditado' };
      }
      if (t.modo) {
        (grupos[t.modo] = grupos[t.modo] || { q: 0 }).q += q;
        const um = t.modo === 'i' ? v.completo : PARTES[t.modo].preco(v);
        return { ...base, pix: um * q, fonte: 'quadro' };
      }
      if (doQuadro(t)) { // o que vai para os boletos é o que dá a parcela do quadro no número de boletos do quadro
        linhas.push({ prot: true, q, ent: v.protEntrada * q, resta: (v.protParcela - ctx.tarifa) * fator(j, v.protBoletos) * q, max: v.protBoletos });
        return { ...base, pix: v.protocolo * q, noCartao: temCartao(v) ? q : 0, fonte: 'quadro' };
      }
      if (etapa) { // a parcela de 6 e a de 12 são fechadas; "de" guarda o financiado, para ajustar se a entrada mudar
        const resta = (etapa.tabela[12] - ctx.tarifa) * fator(j, 12) * q;
        linhas.push({ tabela: etapa.tabela, de: resta, q, ent: etapa.ent * q, resta, max: 12 });
        return { ...base, pix: etapa.pix * q, fonte: 'quadro' };
      }
      if (guardado?.pix > 0) {
        const pix = guardado.pix * q, ent = guardado.entrada > 0 ? Math.min(pix, guardado.entrada * q) : pix <= PEQUENO * q ? pix : 0;
        linhas.push({ ent, resta: pix - ent, max: v.boletosMax, semEntrada: !ent });
        return { ...base, pix, fonte: 'guardado' };
      }
      faltas.push({ de, k, chave, nome: item.tipo === 'outro' ? item.nome || t.nome : t.nome });
      return { ...base, pix: 0, fonte: 'falta' };
    });
    // Implantes do mesmo tipo contam juntos: a entrada é uma só e o preço do boleto cai a partir do 2º
    // Implante completo: vai para os boletos o valor de hoje, sem os juros e a tarifa do quadro; entrada maior ou menos boletos paga menos juros (Dr. Cádes, 27/12/2026)
    for (const [modo, { q }] of Object.entries(grupos)) {
      const ent = entradaImplantes(v, modo, q);
      if (modo === 'i') linhas.push({ ent, resta: (teto((v.boleto + v.boletoMais * (q - 1) - ent) / v.boletos) - ctx.tarifa) * fator(j, v.boletos), max: Math.max(v.boletos, q >= 4 ? v.boletosMax4 : q === 3 ? v.boletosMax3 : q === 2 ? v.boletosMax2 : v.boletosMax1) });
      else if (PARTES[modo].noBoleto?.(v) > 0) linhas.push({ quadro: true, ent, resta: PARTES[modo].noBoleto(v) * q - ent, max: q > 1 ? v.boletosCir : PARTES[modo].max(v) }); // preço próprio no boleto
      else { const pix = PARTES[modo].preco(v) * q; linhas.push({ ent: Math.min(ent, pix), resta: Math.max(0, pix - ent), max: q > 1 ? v.boletosCir : PARTES[modo].max(v) }); }
    }
    const soma = cent(itens.reduce((s, i) => s + i.pix, 0));
    if (op.total_pix > 0 && faltas.length) { avisos.push('Os procedimentos sem preço ficam dentro do valor fechado que você ditou.'); faltas.length = 0; }
    const pix = op.total_pix > 0 ? op.total_pix : soma;
    const r = { titulo: op.titulo, observacao: op.observacao, itens, faltas, avisos, soma, pix, cartao: [], boletos: [], entrada: 0, formas: op.formas, semBoleto: '' };
    if (faltas.length || !(pix > 0)) return r;

    // No cartão, o protocolo completo tem parcela fechada em 12 e em 18 vezes. Preço à vista fechado pelo doutor vale para tudo.
    const fechado = op.total_pix > 0, soProt = !fechado && itens.every(i => i.noCartao), outros = fechado ? pix : cent(itens.reduce((s, i) => s + (i.noCartao ? 0 : i.pix), 0));
    const arcadas = fechado ? 0 : itens.reduce((s, i) => s + (i.noCartao || 0), 0), maxCartao = soProt ? 18 : 12;
    // O que passar no cartão para ele receber "outros"; quem já ouviu preço antes fica com a taxa daquela época
    const taxaDe = (i, n, taxa) => { const t = TIPOS[i.item.tipo], a = t.modo ? ctx.antigas?.i : t.parte ? ctx.antigas?.e : null; return a?.[n] ?? taxa; };
    const noCartao = (n, taxa) => { const l = itens.filter(i => fechado || !i.noCartao), s = l.reduce((x, i) => x + i.pix, 0); return s > 0 ? outros * l.reduce((x, i) => x + i.pix / (1 - taxaDe(i, n, taxa) / 100), 0) / s : outros / (1 - taxa / 100); };
    const semCartao = !(op.total_pix > 0) && itens.some(i => i.fonte === 'quadro' && TIPOS[i.item.tipo].arcada && !i.noCartao);
    if (semCartao && op.formas.includes('cartao')) avisos.push('O protocolo está sem preço no cartão até você definir o valor novo. Este orçamento sai sem o cartão.');
    else if (op.formas.includes('cartao')) for (const n of op.cartao.length ? op.cartao : soProt ? [12, 18] : [12]) {
      const taxa = ctx.taxas[n];
      if (taxa == null) { avisos.push(`Não tenho a taxa do cartão em ${n} vezes.`); continue; }
      const parcela = teto(noCartao(n, taxa) / n) + arcadas * (arcadas ? parcelaProtocolo(v, ctx.antigas?.p || ctx.taxas, n) : 0);
      r.cartao.push({ n, parcela, total: parcela * n });
      if (n > maxCartao) avisos.push(`Cartão em ${n} vezes passa do seu limite de ${maxCartao}.`);
    }
    if (!op.formas.includes('boleto')) return r;
    if (itens.some(i => TIPOS[i.item.tipo].semBoleto)) { r.semBoleto = 'Carga imediata é só no Pix ou no cartão, pela sua regra.'; return r; }

    // Entrada diferente da normal, ou preço fechado: a diferença sai do que ia para os boletos (ou entra nele)
    let normal = linhas.reduce((s, l) => s + l.ent, 0);
    r.entradaNormal = normal;
    // Tratamento programado (Dr. Cádes, 30/12/2026): entrada menor, e o tratamento só começa quando a entrada e os boletos pagos completam
    // a entrada mínima. Ele não recebe nem um centavo a menos: o que falta da entrada é financiado no mesmo prazo, com os juros, e somado à parcela do plano normal.
    let prog = !!op.programado;
    if (prog) {
      if (!(op.minimo > 0) && linhas.some(l => l.semEntrada)) { r.semBoleto = 'Tratamento programado: diga com quanto pago o tratamento pode começar.'; return r; }
      if (!(op.entrada > 0)) { r.semBoleto = 'Tratamento programado: diga quanto o paciente dá de entrada.'; r.pedeEntrada = true; return r; }
      if (op.entrada >= (op.minimo || normal)) { prog = false; avisos.push(`A entrada já cobre o mínimo para começar (${brl(op.minimo || normal)}): ficou como orçamento comum.`); }
    }
    const pedida = prog ? op.minimo || 0 : op.entrada;
    let tirar = (pedida > 0 ? pedida - normal : 0) + (op.total_pix > 0 ? soma - op.total_pix : 0);
    r.entrada = pedida > 0 ? pedida : normal;
    if (tirar < 0) { linhas.push({ ent: 0, resta: -tirar, max: v.boletosMax }); tirar = 0; }
    for (const l of [...linhas].sort((a, b) => b.resta - a.resta)) { const x = Math.min(l.resta, tirar); l.resta -= x; tirar -= x; }
    if (tirar > 0.004 && pedida > 0) { r.semBoleto = 'A entrada cobre o tratamento inteiro.'; return r; }
    r.entrada = cent(r.entrada - tirar);
    if (!pedida && linhas.some(l => l.semEntrada)) { r.entrada = 0; r.semBoleto = 'Diga o valor da entrada para eu calcular o boleto.'; r.pedeEntrada = true; return r; }
    const financiadas = linhas.filter(l => l.resta > 0.004);
    if (!financiadas.length) { r.semBoleto = 'O valor inteiro ficou na entrada. Diga uma entrada menor para ter boletos.'; r.pedeEntrada = true; return r; }
    if (pedida > 0 && pedida < normal && !linhas.some(l => l.semEntrada)) avisos.push(`A entrada está abaixo da normal (${brl(normal)}), que cobre os custos do começo.`);
    const outras = financiadas.filter(l => !l.prot); // com outro tratamento junto, vale o limite dele: os 18 boletos são só do protocolo
    const max = Math.max(...(outras.length ? outras : financiadas).map(l => l.max)), n0 = v.boletos;
    r.maxBoletos = max;
    const parcela = (l, k) => {
      if (l.tabela?.[k]) return l.q * teto((l.tabela[k] - ctx.tarifa) * l.resta / l.de + ctx.tarifa);
      if (!l.quadro) return (l.q || 1) * teto(l.resta / (l.q || 1) / fator(j, k) + ctx.tarifa);
      const base = teto(l.resta / n0);
      return k <= n0 ? teto(l.resta / k) : teto((base - ctx.tarifa) * fator(j, n0) / fator(j, k) + ctx.tarifa);
    };
    const etapas = financiadas.some(l => l.tabela), falta = prog ? cent(r.entrada - op.entrada) : 0;
    if (prog) {
      r.programado = true; r.minimo = r.entrada; r.entrada = op.entrada;
      avisos.push(`As parcelas já incluem os ${brl(falta)} que faltam da entrada, com os juros de ${String(v.boletoJuros).replace('.', ',')}% ao mês: você não recebe menos que no plano normal.`);
      if (op.boletos.some(k => k > MAX_PROGRAMADO)) avisos.push(`O tratamento programado vai até ${MAX_PROGRAMADO} boletos, pela sua regra.`);
    }
    const prazos = op.boletos.length ? op.boletos : prog ? [12, MAX_PROGRAMADO] : financiadas.every(l => l.tabela) ? [6, 12] : [max]; // programado: 12 e 18 sempre que ele não disser outro prazo
    for (const k of prog ? [...new Set(prazos.map(k => Math.min(k, MAX_PROGRAMADO)))] : prazos) {
      let p = financiadas.reduce((s, l) => s + parcela(l, k), 0);
      if (prog) p = teto(p + falta / fator(j, k));
      r.boletos.push({ k, parcela: p, total: cent(r.entrada + p * k), ...(prog ? { inicio: Math.min(k, Math.ceil(falta / p)) } : {}) });
      if (etapas && k !== 6 && k !== 12) avisos.push(`Nas etapas do protocolo você só oferece 6 ou 12 boletos; em ${k} a parcela é calculada com os juros.`);
      else if (k > max) avisos.push(`${k} boletos passa do seu limite de ${max} para este tratamento.`);
    }
    return r;
  }
  // Tratamento programado, para o paciente. O texto é o que o Dr. Cádes aprovou em 30/12/2026, "exatamente como ficou": só mudam nome, tratamento,
  // valores, a parcela do início e o senhor/a senhora/você. Prazo maior primeiro, como no texto dele.
  const prazosProg = r => [...r.boletos].sort((a, b) => b.k - a.k);
  const minimoProg = r => `O tratamento é iniciado quando os pagamentos, somando a entrada e as parcelas, atingirem o valor mínimo de ${brl(r.minimo)}`;
  const ehProgramado = r => !!(r.programado && r.boletos.length);
  // Versão corrida, para o PDF e a tela. '' se o orçamento não é programado
  function textoProgramado(r) {
    if (!ehProgramado(r)) return '';
    return `${minimoProg(r)}: ${prazosProg(r).map(b => `em ${b.k} vezes, após o pagamento da ${b.inicio}ª parcela`).join('; ')}. Depois do início, as parcelas continuam normalmente, até a última.`;
  }
  // "protocolo superior", como ele fala; os outros procedimentos usam o texto do orçamento
  function nomeCurto({ item, texto }) {
    if (item.tipo === 'protocolo' && !item.texto) {
      const l = semAcento(item.local), s = /superior|cima/.test(l), i = /inferior|baixo/.test(l);
      return 'protocolo' + (s && i || item.qtd > 1 ? ' superior e inferior' : s ? ' superior' : i ? ' inferior' : '');
    }
    return texto.charAt(0).toLowerCase() + texto.slice(1);
  }
  // rs: o que o calcular devolveu (todas as opções programadas). trato: 'senhor', 'senhora' ou '' (você)
  function mensagemProgramado(rs, { nome, trato } = {}) {
    const p = String(nome || '').trim().split(/\s+/)[0], quem = p && p.charAt(0).toUpperCase() + p.slice(1).toLowerCase();
    const voce = trato === 'senhor' ? 'o senhor' : trato === 'senhora' ? 'a senhora' : 'você', titulo = quem && (trato === 'senhor' ? 'Sr. ' : trato === 'senhora' ? 'Sra. ' : '');
    const bloco = (r, n) => {
      const b = prazosProg(r), nomes = r.itens.map(nomeCurto);
      const outras = [r.formas.includes('pix') ? `• À vista no Pix: ${brl(r.pix)}` : '', ...r.cartao.map(c => `• Cartão: ${c.n} parcelas de ${brl(c.parcela)}`)].filter(Boolean);
      return [rs.length > 1 ? `*OPÇÃO ${n + 1}*` : '', nomes.length > 1 ? `*Tratamento:*\n${nomes.map(x => '• ' + x).join('\n')}` : `*Tratamento:* ${nomes[0]}`, `*Entrada:* ${brl(r.entrada)}`,
        `*Restante no boleto${b.length > 1 ? ', à sua escolha' : ''}:*\n${b.map(x => `• ${x.k} parcelas de ${brl(x.parcela)}`).join('\n')}`,
        outras.length ? `*Outras formas de pagamento:*\n${outras.join('\n')}` : '',
        `*Como funciona:*\n${minimoProg(r)}:\n${b.map(x => `• Em ${x.k} vezes, após o pagamento da ${x.inicio}ª parcela`).join('\n')}`, r.observacao].filter(Boolean).join('\n\n');
    };
    const quantas = rs.length > 1 ? 0 : rs[0].boletos.length + (rs[0].formas.includes('pix') ? 1 : 0) + rs[0].cartao.length;
    return [`Olá${quem ? `, ${titulo}${quem}` : ''}! Conforme conversamos, preparei o seu orçamento na modalidade *Tratamento Programado*.`, ...rs.map(bloco),
      `Assim, ${voce} já garante o seu tratamento hoje, com uma entrada menor. Depois do início, as parcelas continuam normalmente, até a última.`,
      'Como a entrada ficou menor, a diferença foi distribuída nas parcelas.',
      quantas === 1 ? `Essa opção fica boa para ${voce}?` : `Qual das ${quantas === 2 ? 'duas ' : ''}opções fica melhor para ${voce}?`].join('\n\n');
  }
  // A mensagem que a clínica mandou é um orçamento? PDF, texto do orçamento ditado ou escrito à mão: um valor com a forma de pagamento.
  // Usada para levar o lead à etapa "Em negociação" (index.html e api/whatsapp.js)
  function ehOrcamento({ texto, nome }) {
    if (/^\W*or[cç]amento\b/i.test(nome || '') || /^\W*or[cç]amento\b[^?\n]*(\n|:)/i.test(texto || '')) return true;
    const t = String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    return !/\b(panoramica|raio|exames?|tomografia|fenelon)\b/.test(t) && /r\$ ?\d|\b\d{1,3}(\.\d{3})*,\d{2}\b|\b\d{3,5}\b(?! ?(%|anos|metros|horas))/.test(t)
      && /\b(pix|a vista|cartao|boletos?|entrada|parcel\w*|\d{1,2} ?(x|vezes))\b/.test(t);
  }
  const calcular = (opcoes, ctx) => opcoes.map(o => calcularOpcao(o, opcoes, ctx));
  const brl = x => 'R$ ' + (Number.isInteger(x) ? String(x) : Number(x).toFixed(2).replace('.', ',')).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return { TIPOS, TAXAS_ANTIGAS, taxasDoLead, temCartao, parcelaProtocolo, PRECOS_PADRAO, calcular, textoProgramado, mensagemProgramado, ehProgramado, ehOrcamento, textoItem, chaveDe, brl };
});
