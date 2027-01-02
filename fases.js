// Separação dos leads (Dr. Cádes, 28/12/2026; Sem resposta, Novo e Conversando desde 31/12/2026): 9 etapas, a cor (quente, morno, frio) e a lista "Sua vez". Só lógica, sem rede.
// A mesma regra vale na tela (window.Fases) e no servidor (require). Nada daqui é gravado: sai do lead e da conversa toda vez.
// l.etapa continua por dentro, porque é ela que comanda o automático e os lembretes (api/whatsapp.js); aqui ela vira uma das 9 etapas que o doutor vê.
// l.faseMao = { id, nat, v: 2 }: etapa escolhida à mão. Vale até a conversa andar sozinha para outra (nat = a que o sistema via quando ele escolheu).
//   Sem o v: escolhida antes de 31/12/2026, quando 'novo' era quem não respondeu e 'conversando' era quem respondeu (faseMaoDe traduz).
// "Recebeu o valor" deixou de ser etapa em 01/01/2027 (Dr. Cádes, 18h27): quase todos recebem. Ficou o contrário, a etiqueta "Sem orçamento" (semOrcamento). Escolhas antigas à mão valem como Novo.
// l.vezEm: quando ele tocou em "Feito" na lista. Só volta para a lista se acontecer algo novo depois.
(function (raiz, f) { const x = f(); if (typeof module === 'object' && module.exports) module.exports = x; else raiz.Fases = x; })(typeof self !== 'undefined' ? self : this, function () {
  const H = 3600000, DIA = 24 * H;
  const FASES = [
    { id: 'semresposta', nome: 'Sem resposta', quem: 'Só mandou a mensagem do anúncio' },
    { id: 'novo', nome: 'Novo', quem: 'Respondeu ao automático, ainda não falou com você' },
    { id: 'conversando', nome: 'Conversando', quem: 'Você já falou com ele' },
    { id: 'raiox', nome: 'Fazendo o raio-X', quem: 'Recebeu o pedido do exame' },
    { id: 'agendado', nome: 'Agendado', quem: 'Tem dia e hora' },
    { id: 'compareceu', nome: 'Compareceu', quem: 'Veio e ainda não fechou' },
    { id: 'faltou', nome: 'Faltou', quem: 'Não veio e ainda não remarcou' },
    { id: 'fechou', nome: 'Fechou', quem: 'Aprovou o orçamento' },
    { id: 'perdido', nome: 'Perdido', quem: 'Desistiu, ou não dá para atender' }
  ];
  const FIXAS = { perdido: 'perdido', fora_perfil: 'perdido', fechou: 'fechou', faltou: 'faltou', pensando: 'compareceu', agendado: 'agendado', confirmado: 'agendado', pan_solicitada: 'raiox' };
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9?$]+/g, ' ').replace(/\s+/g, ' ').trim();
  const ms = x => typeof x === 'number' ? x : Date.parse(x || '') || 0;
  const validas = conv => (conv?.msgs || []).filter(m => m.status !== 'failed' && m.tipo !== 'reaction' && !m.apagada);
  const humana = m => m.de === 'clinica' && !m.auto;
  // Valor do tratamento em alguma mensagem nossa. Fora: o raio-X (R$ 85)
  const valores = t => [...String(t || '').matchAll(/R\$\s?(\d{1,3}(?:\.\d{3})+|\d+)/g)].map(x => Number(x[1].replace(/\./g, '')));
  const viuValor = (l, conv) => !!(l.orcEnviadoEm || l.orcAvulso?.enviado || ['negociacao', 'proposta'].includes(l.etapa)) || validas(conv).some(m => m.de === 'clinica' && (conv.noite?.nova ? m.noite === 'pfsimulacao' : valores(m.texto).some(v => v > 120))); // régua nova: a entrada mínima aparece na pergunta, antes do preço
  // Orçamento feito à mão pelo doutor: um valor escrito, ou um arquivo com orçamento no nome ou na legenda. Por áudio não dá para saber
  const orcMao = m => humana(m) && (m.tipo === 'document' && /or[cç]amento/i.test(`${m.midia?.nome || ''} ${m.texto || ''}`) || valores(m.texto).some(v => v > 120) || /\b\d{1,2} ?x (de )?(R\$ ?)?\d/i.test(m.texto || ''));
  const temOrcamento = (l, conv) => viuValor(l, conv) || validas(conv).some(orcMao);
  // Sem orçamento: ainda não sabe quanto custa, nem pelo automático nem pelo doutor. Não vale para quem saiu do funil ou já é paciente
  const semOrcamento = (l, conv) => !l.pid && !['perdido', 'fechou', 'compareceu'].includes(faseDe(l, conv)) && !temOrcamento(l, conv);
  function falou(l, conv) {
    const m = validas(conv), i = m.findIndex(x => x.de === 'clinica');
    if (!m.length) return !['novo', 'sem_resposta'].includes(l.etapa);
    return i < 0 ? m.length > 1 : m.slice(i).some(x => x.de === 'paciente');
  }
  // Conversando: o doutor já atendeu esta pessoa (escreveu, mandou áudio, ditou uma mensagem ou mandou orçamento). Continua assim mesmo se ele religar o
  // automático, para ele achar fácil quem atendeu (Dr. Cádes, 31/12/2026, 19h50). Só desligar o botão não conta, porque o automático também se desliga sozinho
  function doutorAtendeu(l, conv) {
    if (l.orcEnviadoEm || l.orcAvulso?.enviado) return true;
    if (!validas(conv).length) return l.etapa === 'manual';
    return falou(l, conv) && (validas(conv).some(humana) || (l.hist || []).some(h => /^Mensagem ditada:/.test(h.txt || '')));
  }
  // A etapa que sai da conversa, sem olhar o que foi escolhido à mão
  // l.voltou: estava em Perdido e escreveu de novo. Por dentro a conversa anda (andando), mas para o doutor continua Perdido
  const andando = (l, conv) => FIXAS[l.etapa] || (doutorAtendeu(l, conv) ? 'conversando' : falou(l, conv) ? 'novo' : 'semresposta');
  const natural = (l, conv) => l.voltou ? 'perdido' : andando(l, conv);
  const ANTES = { novo: ['semresposta'], conversando: ['novo', 'conversando'], valor: ['novo', 'conversando'] };
  function faseMaoDe(l, n) {
    const f = l.faseMao;
    if (!f) return '';
    const hoje = id => id === 'valor' ? 'novo' : id;
    if (f.v) return hoje(f.nat) === n ? hoje(f.id) : '';
    return (ANTES[f.nat] || [f.nat]).includes(n) ? f.id === 'novo' ? 'semresposta' : hoje(f.id) : '';
  }
  function faseDe(l, conv) { const n = natural(l, conv), f = faseMaoDe(l, n); return FASES.some(x => x.id === f) ? f : n; }
  const nomeFase = id => FASES.find(f => f.id === id)?.nome || id;

  // O que ele disse de pagamento e do nome: vale a última vez. Pergunta ("aceita pix?") não conta
  const PIX = /\b(pix|a vista|dinheiro)\b/, CARTAO = /\b(no|pelo|com o|tenho|em ate \w+ x no) cartao\b|^cartao\b/, NEGA = /\bnao\b|\bsem\b|\bnem\b/;
  const FUTURO = /\b(limpar|limpando|quando|assim que|depois que|vai ficar|vou (ficar|estar|limpar|resolver))\b/;
  const LIMPO = /\bnome( \w+)? limpo\b|\b(nao (tenho|ha|possuo|tem)|sem)( \w+){0,3} restric\w+|\bnao (estou|to|esta|ta)( \w+){0,2} (negativad|suj)/;
  const RESTRITO = /\b(tenho|possuo|com)( \w+){0,2} restric\w+|\bnome( \w+){0,2} (sujo|negativado|restrito)\b|\bnegativad[oa]\b/;
  const BOTAO = { 'n|pgpix': ['paga', 'pix'], 'n|pgcartao': ['paga', 'cartao'], 'n|parcelado': ['paga', 'cartao'], 'n|pgboleto': ['paga', ''], 'n|possopagar': ['paga', 'posso'], 'n|pgposso': ['paga', 'posso'], 'n|naoposso': ['paga', ''],
    'n|semcartao': ['semcartao'], 'n|semrestricao': ['nome', 'limpo'], 'n|comrestricao': ['nome', 'restricao'], 'n|avalista': ['nome', 'avalista'], 'n|pgavalista': ['nome', 'avalista'], 'n|semavalista': ['nome', 'semavalista'] };
  function disse(l, conv) {
    let paga = null, nome = null;
    for (const m of validas(conv)) {
      if (m.de !== 'paciente') continue;
      const b = BOTAO[m.botao];
      if (b) { if (b[0] === 'paga') paga = b[1]; else if (b[0] === 'nome') nome = b[1]; else if (paga === 'cartao') paga = ''; continue; }
      const t = m.botao ? '' : norm(m.texto);
      if (!t || /\?/.test(t) || t.length > 220) continue;
      if (PIX.test(t) && !NEGA.test(t)) paga = 'pix'; else if (CARTAO.test(t) && !NEGA.test(t)) paga = 'cartao';
      if (LIMPO.test(t) && !FUTURO.test(t)) nome = 'limpo'; else if (RESTRITO.test(t) && nome !== 'avalista') nome = 'restricao';
    }
    // A ficha (o que a IA entendeu ou a clínica escolheu) completa o que os botões não disseram
    const p = l.perfil || {};
    if (paga === null && ['pix', 'cartao'].includes(p.pagamento)) paga = p.pagamento;
    if (p.nome && (nome === null || nome === 'restricao')) nome = p.nome;
    if (l.nomeSujo === true) nome = 'semavalista';
    return { paga: paga || '', nome: nome || '' };
  }
  const pediuExame = l => l.pediuExame === true || !!l.pan?.enviadoEm || !!l.panPronta;
  // Quente (Dr. Cádes, 28/12/2026, 16h31): pediu o raio-X, quer pagar no Pix ou no cartão, nome limpo, ou restrição com avalista.
  // Sem avalista nunca é quente: morno se pode pagar no Pix ou no cartão de terceiros (16h36), frio enquanto não responde.
  // Régua nova: consegue pagar? true (Pix, cartão, ou boleto com a entrada), false (não tem como) ou null (ainda não disse)
  function novaPaga(l) {
    const p = l?.perfil || {};
    if (l?.roteiro !== 'nova') return null;
    if (l.etapa === 'perdido' && l.nomeSujo === true && p.nome === 'semavalista') return false;
    if (p.entrada === 'entsim' && p.nome !== 'semavalista' || ['pix', 'cartao'].includes(p.pagamento) || l.pixCartaoEm) return true;
    return p.entrada === 'entnao' ? false : null;
  }
  // Régua nova (Dr. Cádes, 01/01/2027, 12h48): pode pagar e quer o quanto antes ou em até 1 mês = quente; pode pagar e só está pesquisando = morno; não pode pagar = frio
  function calorNova(l) {
    const p = l.perfil || {}, paga = novaPaga(l), por = [];
    if (paga === false) return { cor: 'frio', por: [p.entrada === 'entnao' ? 'não tem a entrada mínima' : 'sem avalista, sem Pix e sem cartão'] };
    if (!paga) return null;
    if (l.querFazer) por.push('tocou em Quero fazer');
    por.push(p.entrada === 'entsim' ? 'tem a entrada do boleto' : p.pagamento === 'cartao' ? 'quer pagar no cartão' : 'quer pagar no Pix');
    if (p.prazo === 'logo') por.push('quer fazer o quanto antes'); else if (p.prazo === 'ummes') por.push('quer fazer em até 1 mês'); else if (p.prazo === 'pesquisa') por.push('só está pesquisando');
    if (l.temExame) por.push('já tem exame');
    if (p.outroorc === 'orcsim') por.push('já fez outro orçamento');
    if (pediuExame(l)) por.push('pediu o raio-X');
    if (p.entrada === 'entnao') por.push('disse que não tem a entrada do boleto');
    return { cor: l.querFazer || pediuExame(l) || ['logo', 'ummes'].includes(p.prazo) && p.entrada !== 'entnao' ? 'quente' : 'morno', por };
  }
  function calorDe(l, conv) {
    const nova = l.roteiro === 'nova' ? calorNova(l) : null;
    if (nova) return nova;
    const d = disse(l, conv), por = [];
    if (d.nome === 'semavalista') {
      const pode = l.podePagar ?? !!d.paga;
      return pode ? { cor: 'morno', por: ['sem avalista, mas pode pagar no Pix ou no cartão'] } : { cor: 'frio', por: ['restrição e sem avalista'] };
    }
    if (pediuExame(l)) por.push('pediu o raio-X');
    if (d.paga === 'pix') por.push('quer pagar no Pix');
    if (d.paga === 'cartao') por.push('quer pagar no cartão');
    if (d.nome === 'limpo') por.push('nome limpo');
    if (d.nome === 'avalista') por.push('tem avalista');
    if (por.length) return { cor: 'quente', por };
    if (l.temExame) por.push('já tem exame');
    if (l.agendou || l.sinais?.quis) por.push('tocou em Quero agendar');
    if (l.perfil?.prazo === 'logo') por.push('quer fazer o quanto antes');
    if (l.perfil?.prazo === 'ummes') por.push('quer fazer em até 1 mês');
    if (l.retorno) por.push('disse que volta');
    return por.length ? { cor: 'morno', por } : { cor: 'frio', por: [] };
  }

  // Qualidade do lead (Dr. Cádes, 01/01/2027): excelente, bom ou ruim, pelo que ele já respondeu, nas duas réguas. À parte da cor, que continua como está.
  // Pode pagar: Pix, cartão, ou boleto com a entrada mínima e nome limpo ou avalista (a régua anterior não pergunta a entrada). null: ainda não disse
  function podePagar(l, conv) {
    const p = l.perfil || {}, d = disse(l, conv), nova = novaPaga(l);
    if (nova === false) return false;
    if (d.nome === 'semavalista') return !!(d.paga || l.podePagar || l.pixCartaoEm);
    if (nova || d.paga) return true;
    if (p.entrada === 'entnao') return false;
    const boleto = p.pagamento === 'boleto' || validas(conv).some(m => m.de === 'paciente' && m.botao === 'n|pgboleto');
    return boleto && ['limpo', 'avalista'].includes(d.nome) && l.roteiro !== 'nova' ? true : null;
  }
  // ordem: 1 é o primeiro para ligar. Só pesquisando para no bom; quem toca em Quero fazer sobe para excelente
  const QUALIDADES = [{ id: 'excelente', nome: 'Excelente' }, { id: 'bom', nome: 'Bom' }, { id: 'ruim', nome: 'Ruim' }];
  function qualidadeDe(l, conv) {
    const paga = podePagar(l, conv), prazo = l.perfil?.prazo;
    if (paga === null || l.etapa === 'fechou') return null;
    if (!paga) return { id: 'ruim', ordem: 9 };
    const exame = !!l.temExame || ['pan', 'tomo'].includes(l.perfil?.exame);
    const outro = l.perfil?.outroorc === 'orcsim' || (conv?.noite?.vistos || []).includes('pesqsim') || validas(conv).some(m => m.de === 'paciente' && m.botao === 'n|pesqsim');
    if (l.querFazer || prazo === 'logo') return { id: 'excelente', ordem: 1 };
    if (prazo === 'ummes') return exame || outro ? { id: 'excelente', ordem: 2 } : { id: 'bom', ordem: 3 };
    return { id: 'bom', ordem: prazo !== 'pesquisa' ? 4 : exame || outro ? 5 : 6 }; // sem prazo ainda: bom, e muda quando ele responder
  }

  // Sua vez: quem depende do doutor, na ordem em que ele deve atender. null: não depende dele agora. desde: quando começou a esperar
  const CORTESIA = /^((ok|okay|ta|bom|certo|beleza|blz|muito|obrigad[oa]|obg|valeu|sim|amem|de nada|dia|boa|tarde|noite|igualmente|combinado|perfeito|otimo|voce|vc|tambem|tamben|tbm|pra|para|doutor|dr) ?)*$/;
  const ENCERROU = ['n|fim', 'n|fimja', 'n|semint', 'n|encerraratend', 'n|desistir', 'seguir|nao', 'seguir|fim'];
  const ATENDENTE = ['orcatendente', 'falaratendente', 'naocompreende'], DOUTOR = ['carofim', 'carosemfoto', 'carorecebi', 'caroveja']; // respostas em que o automático disse que a clínica continua
  const EXAME = ['pfjafoto', 'pfjafotodia', 'arquivo', 'pffimrecebido'];
  function vezDe(l, conv, agora = Date.now()) {
    if (!l || l.optout) return null;
    const fase = l.voltou && l.etapa !== 'perdido' ? andando(l, conv) : faseDe(l, conv), msgs = validas(conv).filter(m => !m.lembrete), ult = msgs[msgs.length - 1];
    if (['perdido', 'fechou'].includes(fase)) return null;
    const minha = msgs.filter(humana).pop()?.em || 0, dele = msgs.filter(m => m.de === 'paciente').pop()?.em || 0, visto = Math.max(l.vezEm || 0, minha);
    const novo = t => t > visto, vez = (ordem, motivo, desde) => ({ ordem, motivo, desde });
    const nossa = msgs.filter(m => m.de === 'clinica').pop(), mais = l.etapasMais || [];
    // "Sim", "ok" respondendo a uma pergunta nossa não é só cortesia: a vez é da clínica
    const todas = validas(conv), antes = ult?.de === 'paciente' ? todas.slice(0, todas.indexOf(ult)).filter(m => m.de === 'clinica').pop() : null;
    const respondeu = /^h\d$/.test(antes?.lembrete || '') || antes && humana(antes) && /\?/.test(antes.texto || '') && /^(sim|quero|pode)( sim)?$/.test(norm(ult.texto));
    // 1. Pediu atendente, ou escreveu e ninguém respondeu
    const toque = msgs.filter(m => m.de === 'paciente').pop(), doutor = /^(seguir|chamar)\|/.test(toque?.botao || '') && /^(falar com o doutor|tirar duvidas?|tenho uma duvida)$/.test(norm(toque.texto)); // o sistema pediu para escrever a dúvida, e a vez continua sendo do doutor
    if (l.querFazer && novo(l.querFazer) && l.querFazer >= dele - 1000) return vez(1, 'Quer fazer o tratamento', l.querFazer);
    const chamou = l.etapa === 'atendente' || mais.includes('atendente') || doutor;
    if ((chamou || ATENDENTE.includes(nossa?.noite)) && novo(dele)) return vez(1, nossa?.noite === 'naocompreende' ? 'O automático não entendeu: fale com ele logo' : 'Pediu para falar com você', dele);
    if (ult?.de === 'paciente' && agora - ult.em > 5 * 60000 && novo(ult.em) && !(!respondeu && ult.tipo === 'text' && CORTESIA.test(norm(ult.texto))) && ult.tipo !== 'sticker' && (!conv?.noite?.nada || conv.noite.nada !== ult.id))
      return vez(1, 'Escreveu e está sem resposta', ult.em);
    // 2. Fez uma proposta de valor
    const prop = ms(l.contraproposta?.em) || (l.etapa === 'proposta' ? l.etapaEm || dele : 0);
    if (['novo', 'conversando'].includes(fase) && (l.etapa === 'proposta' || DOUTOR.includes(nossa?.noite)) && novo(prop || dele))
      return vez(2, l.contraproposta?.texto ? 'Fez uma proposta: ' + l.contraproposta.texto : 'Espera a sua resposta sobre o valor', prop || dele);
    // 3. Mandou o exame, ou é boca toda: espera o orçamento do doutor
    const exame = Math.max(0, ...msgs.filter(m => m.de === 'paciente' && m.exame === 'exame').map(m => m.em));
    const orc = Math.max(ms(l.orcEnviadoEm), ms(l.orcAvulso?.enviado && l.orcAvulso.em));
    if (exame > orc && novo(exame)) return vez(3, 'Mandou o exame e espera o orçamento', exame);
    if (novo(ms(l.pan?.feito))) return vez(3, 'Disse que já fez o exame', ms(l.pan.feito));
    if (EXAME.includes(nossa?.noite) && novo(dele)) return vez(3, 'Mandou um arquivo e espera você', dele);
    if (['pfboca', 'pffimboca'].includes(nossa?.noite) && novo(dele)) return vez(3, 'Boca toda: espera a sua simulação', dele);
    if (nossa?.noite === 'dadosplano' && !l.pan?.enviadoEm && novo(dele)) return vez(3, 'Espera o pedido do raio-X assinado', dele);
    // 4. Quer agendar
    const quis = Math.max(ms(l.sinais?.quis), ms(l.sinais?.agendou));
    if (['novo', 'conversando', 'raiox'].includes(fase) && quis && novo(quis) && (l.temExame || l.agendou)) return vez(4, l.reserva?.d ? 'Escolheu a data ' + l.reserva.d.split('-').reverse().slice(0, 2).join('/') : l.temExame ? 'Quer agendar e já tem exame' : 'Quer agendar', quis);
    // Depois da avaliação
    if (fase === 'faltou' && agora - (l.etapaEm || agora) >= 2 * DIA && novo(l.etapaEm)) return vez(4, 'Faltou e não remarcou', l.etapaEm);
    if (fase === 'compareceu' && agora - (l.etapaEm || agora) >= 7 * DIA && novo(l.etapaEm)) return vez(4, 'Compareceu e ainda não fechou', l.etapaEm);
    if (['agendado', 'compareceu', 'faltou'].includes(fase)) return null;
    // 5. Chegou o dia combinado e o automático não falou com ele
    if (l.retorno?.em) {
      if (l.retorno.em > agora) return null; // combinou um dia que ainda não chegou
      if (novo(l.retorno.em) && !msgs.some(m => m.em > l.retorno.em)) return agora - l.retorno.em > 15 * 60000 ? vez(5, 'Chegou o dia que ele combinou', l.retorno.em) : null;
    }
    if (l.voltou) return null; // continua Perdido: só entra na lista quando é a vez da clínica
    // 6. Está com o pedido do raio-X: espera o dia que ele disse, ou 5 dias
    const semVoltar = ult?.de === 'clinica';
    if (!semVoltar) return null;
    if (fase === 'raiox') {
      const dia = l.panDia ? Date.parse(l.panDia + 'T12:00:00-03:00') + DIA : (ms(l.pan?.enviadoEm) || l.etapaEm || agora) + 5 * DIA;
      return dia <= agora && novo(dia) ? vez(6, 'Está com o pedido do raio-X e não disse se fez', dia) : null;
    }
    const c = calorDe(l, conv), falou = msgs.filter(m => m.de === 'paciente').pop();
    // A última mensagem foi sua e ele não voltou: quem já tem orçamento ou exame, ou é quente
    if (humana(ult)) return agora - ult.em >= DIA && ult.em > (l.vezEm || 0) && (l.orcEnviadoEm || l.temExame || c.cor === 'quente') ? vez(7, l.orcEnviadoEm ? 'Recebeu o seu orçamento e não respondeu' : 'Não respondeu a sua última mensagem', ult.em) : null;
    if (c.cor !== 'quente' || !novo(dele) || ENCERROU.includes(falou?.botao) || /^encerrar\b/.test(norm(falou?.texto))) return null;
    return agora - ult.em >= 2 * H ? vez(6, 'Quente e parou de responder', dele) : null;
  }
  // Até quando dá para escrever de graça: 24 h da última mensagem dele, ou o prazo do anúncio
  const gratisAte = conv => Math.max((conv?.ultimaRecebidaEm || 0) + DIA, conv?.gratisAte || 0);
  // O quadro de valores: o que está no conhecimento-ia.json com o que o doutor salvou na tela por cima. Quadro salvo antes de 02/01/2027 (sem protProgMinimo)
  // ainda guarda o boleto antigo do protocolo, R$ 2.500 + 18x R$ 499: nele vale o novo (Dr. Cádes, 01/01/2027, 23h52).
  // O mesmo para o quadro salvo com os R$ 479,90 enquanto eles valeram: a parcela passou a R$ 499,99 (Dr. Cádes, 02/01/2027, 12h49). Salvo depois disso, vale o que ele escreveu
  function quadro(padrao, salvo, em) {
    const v = { ...padrao, ...(salvo || {}) };
    if (salvo && !(salvo.protProgMinimo > 0) && salvo.protEntrada === 2500 && salvo.protParcela === 499) { v.protEntrada = padrao.protEntrada; v.protParcela = padrao.protParcela; }
    if (salvo && salvo.protEntrada === 1699 && salvo.protParcela === 479.9 && !(em >= Date.UTC(2027, 0, 2, 16, 15))) v.protParcela = padrao.protParcela;
    return v;
  }
  return { quadro, FASES, FIXAS, viuValor, temOrcamento, semOrcamento, natural, faseDe, nomeFase, disse, calorDe, novaPaga, QUALIDADES, qualidadeDe, vezDe, gratisAte };
});
