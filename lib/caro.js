// Achou o orçamento caro: pergunta se já tem outro orçamento, quanto poderia dar de entrada e que parcela caberia, confirma e passa para o doutor.
// "Forma de pagamento", no lembrete de quem parou depois do preço, entra mais adiante: cartão ou boleto, entrada (só no boleto) e parcela.
// No protocolo, antes de tudo isso, oferece fazer em duas etapas (caropartes, preços do quadro). Só na negociação e uma vez por lead: c.partes (Dr. Cádes, 25/12/2026).
// Quem decide a condição é sempre o doutor: o sistema não promete nem calcula nada para o lead. Só lógica, sem rede.
// A conversa guarda conv.noite.caro = { p: última pergunta, forma: 'cartao' ou 'boleto', entrada, parcela, foto, nota, denovo, fim, em }. Botões chegam como "caro|<id>".
// Os textos estão em /atendimento-madrugada.json (caro...).
const { emPartes, noiteModo, noiteSimNao, noiteMensagem, noitePasso, nasPartes, viuParcelas } = require('./madrugada.js');
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9$?%.,/ ]+/g, ' ').replace(/\s+/g, ' ').trim();
const reais = v => 'R$ ' + String(Math.round(v)).replace(/\B(?=(\d{3})+$)/g, '.') + ',00';
const curto = t => String(t).replace(/,00/g, '');
const BOTOES = {
  caropartes: [['partes', 'Quero saber'], ['sempartes', 'Não, obrigado']],
  caropartesnome: [['partes', 'Quero saber'], ['sempartes', 'Não, obrigado']],
  caropartessemboleto: [['n|comecar', 'Quero agendar'], ['n|duvida', 'Tenho dúvidas'], ['encerrar', 'Encerrar atendimento']],
  caropartes2: [['n|comecar', 'Quero agendar'], ['n|duvida', 'Tenho dúvidas'], ['encerrar', 'Encerrar atendimento']],
  caro: [['tem', 'Sim, tenho'], ['naotem', 'Não tenho']],
  caropartescartao2: [['n|comecar', 'Quero agendar'], ['n|duvida', 'Tenho dúvidas'], ['encerrar', 'Encerrar atendimento']],
  caropartesboleto: [['em6', '6 boletos'], ['em12', '12 boletos'], ['encerrar', 'Encerrar atendimento']],
  caroforma: [['cartao', 'Cartão'], ['boleto', 'Boleto']],
  caroentradaok: [['entradaok', 'Sim'], ['entrada', 'Não, corrigir']],
  caroconfirma: [['ok', 'Sim, é isso mesmo'], ['entrada', 'Corrigir entrada'], ['parcela', 'Corrigir parcela']],
  carofim: [['ver', 'Quero que ele veja'], ['encerrar', 'Encerrar atendimento']]
};
// Está na oferta em duas etapas e pergunta do boleto ou das parcelas da 1ª. Cartão da 1ª, boleto da 2ª e desconto vão para o doutor
const noBoleto = t => /\b(boletos?|carne|promissorias?|parcel\w*|vezes|\d+ ?x|entrada|dividir)\b/.test(t) && !/\b(cart(ao|oes)|credito|debito|juros|acrescimo|total|tudo|desconto|segunda|2a?|definitiva|outra etapa)\b/.test(t);
const SEGUNDA = /\b(segunda|2a?|definitiva|outra) ?(etapa|parte|protese|fase)?\b/, DINHEIRO = /\b(juros|acrescimo|total|tudo|desconto|soma\w*)\b/;
const TEXTO = /\b(car[oa]s?|carissim[oa]|salgad[oa]|sem condic\w+|nao cabe|(valor|preco|parcela|orcamento|entrada)s? (\w+ ){0,3}(alt[oa]s?|pesad[oa]s?)|(muito|bem|bastante) alt[oa]s?|fora d[oe] (meu |minha )?(orcamento|alcance|condic\w+|realidade)|nao (tenho|to com|estou com|tenho como) (\w+ ){0,3}(condic\w+|dinheiro|(esse|este|todo esse) valor)|nao (consigo|posso|da|dou conta|tem como|tenho como|vou conseguir) (\w+ ){0,4}(valor|preco|orcamento|parcela))\b/;
const FORA = /\?|\b(nao (e|ta|esta|achei|acho|foi|ficou) (tao |muito )?car[oa]|nao (e|foi) (o |pelo )(preco|valor)|fechei|outro dentista|ja fiz)\b/;
// Já ouviu algum preço nosso e ainda não passou por estas perguntas
const caroPode = conv => !conv.noite?.caro && (conv.msgs || []).some(m => m.de === 'clinica' && m.status !== 'failed' && /R\$/.test(m.texto || ''));
// Pode ouvir a oferta em duas etapas: protocolo com as etapas no quadro, e ainda não ouviu
const cabePartes = (conv, n) => !!n?.valores.protPartes && noiteModo(conv) === 't' && !conv.noite?.caro?.partes;
// Restrição no nome e nenhum avalista: o boleto não serve para nenhuma etapa
const semAvalista = conv => { const v = conv.noite?.vistos || []; return v.includes('semavalista') && !v.some(x => ['avalista', 'pgavalista', 'semrestricao'].includes(x)); };
// "Você consegue pagar no Pix?", depois de dizer que não tem avalista, e a resposta foi não
const naoPaga = (conv, msg) => (conv.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed' && !m.lembrete).pop()?.noite === 'semavalista'
  && (['n|encerrar', 'n|naoposso'].includes(msg?.botao) || msg?.tipo === 'text' && !msg.botao && noiteSimNao(conv, msg.texto) === 'encerrar');
const SEM_COMO = /\b(nao (tenho|teria|tem|consigo|posso|uso)( \w+){0,4}|sem( a| um| dar)?) (cartao|entrada)\b|\bentrada (\w+ ){0,3}alta\b/, MAIS_BARATO = /\b(orcamento|preco|valor) (\w+ ){0,3}(menor|mais (barato|baixo|em conta))\b|\bmais (barato|em conta)\b|(?<!nao )\b(tenho|fiz|peguei|recebi) (um |outro |um outro )?orcamento\b/;
// n: com ele, quem está no protocolo também entra aqui ao dizer que não tem cartão ou entrada, ou que tem um orçamento menor
const caroAchou = (conv, msg, n) => {
  if (cabePartes(conv, n) && naoPaga(conv, msg)) return true;
  const t = norm(msg?.texto);
  if (msg?.tipo !== 'text' || msg.botao || t.length > 160 || !caroPode(conv)) return false;
  return TEXTO.test(t) && !FORA.test(t) || cabePartes(conv, n) && (SEM_COMO.test(t) || MAIS_BARATO.test(t) && !FORA.test(t));
};
const caroInicio = (conv, n) => cabePartes(conv, n) ? semAvalista(conv) ? 'caropartesnome' : 'caropartes' : 'caro';

const CENTENAS = { cem: 100, cento: 100, duzentos: 200, trezentos: 300, quatrocentos: 400, quinhentos: 500, seiscentos: 600, setecentos: 700, oitocentos: 800, novecentos: 900 };
const DEZENAS = { vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90 }, UNIDADES = { um: 1, dois: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10 };
// Valor em reais que ele escreveu ("400", "R$ 1.500,00", "2 mil", "mil e quinhentos"), ou null. "10x de 300" é 300
function caroValor(texto) {
  let t = norm(texto).replace(/\b\d{1,2} ?(x|vezes|parcelas|boletos|meses|implantes?|dentes?)\b/g, ' ').replace(/\bdia \d{1,2}\b/g, ' ');
  if (/%/.test(t)) return null;
  const m = /(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2})(?!\d))?(?: ?(mil|k)\b)?(?: e (\d{3})\b)?/.exec(t);
  let v = null;
  if (m) v = Number(m[1].replace(/\./g, '')) * (m[3] ? 1000 : 1) + (m[3] && m[2] ? Number(m[2].padEnd(3, '0')) : 0) + (m[3] && m[4] ? Number(m[4]) : 0);
  else {
    let soma = 0, mil = 0, achou = false;
    for (const p of t.replace(/[^a-z ]/g, ' ').split(' ')) {
      if (p === 'mil') { mil = (soma || 1) * 1000; soma = 0; achou = true; }
      else if (CENTENAS[p] || DEZENAS[p]) { soma += CENTENAS[p] || DEZENAS[p]; achou = true; }
      else if (UNIDADES[p]) soma += UNIDADES[p];
    }
    if (achou) v = mil + soma;
  }
  return v >= 20 && v <= 100000 ? v : null;
}
const SEM = /\b(sem entrada|nada|nenhum\w*|zero|nao (tenho|teria|consigo|posso)( (dar|como dar))?( (entrada|nada))?)\b|^(r\$ ?)?0$/;
const SIM = /^(sim|s|isso|e isso|certo|correto|exato|ok|pode|pode ser|quero|claro|tenho|confirmo|com certeza|ta certo|esta certo)\b/, NAO = /^(nao|n|nn|errado|corrigir)\b/;

// Mensagens de um passo, com os valores que ele disse. { id, partes }
function caroPartes(n, id, c = {}, nome = '') {
  const semEntrada = id === 'caroentradaok' && c.entrada === 0;
  const texto = n.mensagens.find(m => m.id === (semEntrada ? 'carosementrada' : id)).texto.replace(/\{vparcela\}/g, reais(c.parcela || 0))
    .replace(/a entrada boa seria \{ventrada\}/g, c.entrada === 0 ? 'seria sem entrada' : 'a entrada boa seria {ventrada}').replace(/\{ventrada\}/g, reais(c.entrada || 0)).replace(/,?\s*\{nome\}/g, nome ? ', ' + nome : '').replace(/\{(parte1|parte2|somapartes|p1entrada|p1em6|p1em12|p1total6|p1total12)\}/g, (m, k) => curto(n.valores.protPartes?.[k] || '')).replace(/\{p2cartao\}/g, c.cartao2 || '').replace(/\{p2total\}/g, c.total2 || '');
  const partes = emPartes(texto).map(x => ({ texto: x }));
  if (id === 'caroparcela' && c.forma === 'cartao' && partes.length > 1) partes.shift(); // no cartão não houve a pergunta da entrada: "E a parcela?" ficaria solto
  if (BOTOES[id]) partes.push({ interativo: { texto: partes.pop().texto, botoes: BOTOES[id].map(([b, t]) => ({ id: b.includes('|') ? b : 'caro|' + b, t })) } });
  return { id, partes };
}
// A pergunta em aberto, para os lembretes de quem parou de responder
function caroPendente(conv, n) {
  const c = conv.noite?.caro || {}, fim = caroPartes(n, c.p || 'caro', c).partes.pop();
  return { pergunta: (fim.interativo?.texto || fim.texto).split('\n').pop(), botoes: fim.interativo?.botoes || [] };
}
const caroAbrir = (n, nome, em, p = 'caro') => ({ estado: { p, em, ...(/^caropartes/.test(p) ? { partes: true } : {}), ...(p === 'caropartesnome' ? { nome: true } : {}) }, ...caroPartes(n, p, {}, nome) });
// Resposta ao lembrete "O que faltou para você decidir?": 'caro', 'caroforma' ou null. Vale o toque e também quem escreve o nome do botão
function caroEscolha(conv, msg) {
  if (msg?.botao) return { 'n|caro': 'caro', 'n|forma': 'caroforma' }[msg.botao] || null;
  const ult = (conv.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed').pop(), t = norm(msg?.texto);
  if (msg?.tipo !== 'text' || !ult?.lembrete || !(ult.botoes || []).includes('Forma de pagamento')) return null;
  return /^((foi|e|so|a|o) )*(forma|formas|condicao|condicoes)( de (pagamento|pagar))?$|^((foi|e|so|a|o) )*(pagamento|parcelamento|parcelas?)$/.test(t) ? 'caroforma' : /^((foi|e|so|a|o) )*(preco|valor|dinheiro)$/.test(t) ? 'caro' : null;
}
// Resposta dele a uma das perguntas: { estado, id, partes, veja, encerra } ou null (perguntou ou disse outra coisa: segue o atendimento normal)
function caroSeguir(conv, msg, n) {
  const c = conv.noite?.caro;
  if (!c) return null;
  const vai = (p, x = {}, antes) => { const estado = { ...c, denovo: 0, ...x, p }, r = caroPartes(n, p, estado); return { estado, id: p, partes: antes ? [{ texto: antes }, ...r.partes] : r.partes }; };
  const depois = x => { const y = { ...c, ...x }; return y.parcela ? vai('caroconfirma', x) : vai('caroparcela', x); }; // corrigiu só a entrada: não pergunta a parcela de novo
  const mandou = x => { const estado = { ...c, ...x, p: 'caroveja', fim: 'veja' }; return { ...caroPartes(n, 'carorecebi', estado), estado, veja: true }; }; // mandou o outro orçamento: agradece e vai direto para o doutor
  const ver = () => ({ ...vai('caroveja', { fim: 'veja' }), veja: true }), encerrar = () => { const id = c.nome ? 'encerrar' : 'semint'; return { estado: { ...c, fim: 'encerrou' }, id, partes: emPartes(n.mensagens.find(m => m.id === id).texto).map(texto => ({ texto })), encerra: true, nomeSujo: !!c.nome }; };
  const b = /^caro\|(\w+)$/.exec(msg.botao || '')?.[1];
  if (c.fim) return b ? { estado: c, id: 'caroveja', partes: [] } : null; // já passou para o doutor: toque repetido não faz nada
  const semPartes = () => c.nome ? encerrar() : c.entrada !== undefined ? depois({}) : c.forma ? vai('caroentrada') : vai('caro'); // não quis em duas etapas: volta às perguntas. Sem avalista, entrada e parcela não resolvem: encerra
  // Escolheu 6 ou 12 boletos: segue para a pergunta da restrição no nome, como no fim do orçamento
  const plano = k => { const vistos = conv.noite?.vistos || [], id = noitePasso('pgboleto', vistos), p = n.valores.protPartes || {}; return { estado: { ...c, p: 'caropartesboleto', plano: `entrada de ${curto(p.p1entrada)} + ${k} boletos de ${curto(p[k === 6 ? 'p1em6' : 'p1em12'])}` }, id, partes: noiteMensagem(n, id, vistos, true) }; };
  if (['em6', 'em12'].includes(b) && !n.valores.protPartes?.p1entrada) return null;
  if (['em6', 'em12'].includes(b) && semAvalista(conv)) return vai('caropartessemboleto', { plano: '' });
  if (b) return { em6: () => plano(6), em12: () => plano(12), partes: () => vai('caropartes2'), sempartes: semPartes, cartao: () => vai('caroparcela', { forma: 'cartao' }), boleto: () => vai('caroentrada', { forma: 'boleto' }), tem: () => vai('carofoto'), naotem: () => vai('caroentrada'), entrada: () => vai('caroentrada'), entradaok: () => depois({}), parcela: () => vai('caroparcela'), ok: () => vai('carofim'), ver, encerrar }[b]?.() || null;
  const ult = (conv.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed').pop(), t = norm(msg.texto);
  if (['image', 'document'].includes(msg.tipo)) return ['caro', 'carofoto'].includes(c.p) ? mandou({ foto: true }) : null;
  if (msg.tipo === 'text' && !msg.botao && ['caropartes', 'caropartesnome'].includes(ult?.noite) && /\b(como (que )?(e|funciona|seria|faz)|explic\w+|quero saber)\b/.test(t)) return vai('caropartes2');
  if (msg.tipo === 'text' && !msg.botao && nasPartes(conv) && n.valores.protPartes?.p1entrada && t.length <= 120) {
    const k = ult?.noite === 'caropartesboleto' && /^(?:(?:quero|prefiro|pode ser|fico com|melhor|em|de|o|a|as|os) )*(6|12|seis|doze)(?: ?x| vezes| boletos| parcelas)?$/.exec(t.replace(/[.?!]/g, ''))?.[1];
    if (k) return plano(/^(6|seis)$/.test(k) ? 6 : 12);
  }
  const texto = msg.tipo === 'text' && !msg.botao && t.length <= 120, prot = nasPartes(conv) && n.valores.protPartes;
  // Perguntou o total ou os juros: responde o do cartão da 2ª etapa ou o do boleto da 1ª, conforme o que ele disse ou acabou de ver. Por conta própria, nunca (Dr. Cádes, 25/12/2026)
  if (texto && prot && DINHEIRO.test(t) && !/\bdesconto\b/.test(t)) {
    const cartao = /\b(cart(ao|oes)|credito)\b/.test(t), boleto = /\b(boletos?|carne)\b/.test(t), daPrimeira = /\bprimeira\b|\b1a? ?(etapa|parte)\b/.test(t), daSegunda = SEGUNDA.test(t);
    const total = (id, estado, fim) => { const partes = caroPartes(n, id, estado).partes; partes.push({ interativo: { texto: partes.pop().texto, botoes: caroPartes(n, fim, estado).partes.pop().interativo.botoes } }); return { estado: { ...estado, p: fim }, id: fim, partes }; };
    if (!boleto && !daPrimeira && (cartao && daSegunda || ult?.noite === 'caropartescartao2')) {
      const k = Number(/\b(\d{1,2}) ?(?:x|vezes|parcelas)\b/.exec(t)?.[1] || /^\d+/.exec(c.cartao2 || '')?.[0] || 12), x = prot.cartao2[k];
      return x ? total('caropartestotalcartao', { ...c, cartao2: curto(x.parcela), total2: curto(x.total) }, 'caropartescartao2') : null;
    }
    if (prot.p1entrada && !cartao && !daSegunda && (boleto || ult?.noite === 'caropartesboleto')) return semAvalista(conv) ? vai('caropartessemboleto', { plano: '' }) : total('caropartestotalboleto', c, 'caropartesboleto');
  }
  if (texto && prot && !DINHEIRO.test(t)) {
    // 2ª etapa no cartão: só a parcela. Continua valendo quando ele só muda o número de vezes ("e em 6x?")
    const vezes = Number(/\b(\d{1,2}) ?(?:x|vezes|parcelas)\b/.exec(t)?.[1] || 0), noCartao = /\b(cart(ao|oes)|credito)\b/.test(t) && SEGUNDA.test(t) && !/\b(primeira|1a?) ?(etapa|parte)?\b/.test(t);
    if (!/\b(boletos?|debito)\b/.test(t) && (noCartao || vezes && ult?.noite === 'caropartescartao2')) {
      const parcela = n.valores.protPartes.cartao2[vezes || 12]?.parcela;
      return parcela ? vai('caropartescartao2', { cartao2: curto(parcela) }) : null;
    }
    if (semAvalista(conv) && noBoleto(t) && !/\b(tenho|consegui|arrumei|achei) (um |uma )?(avalista|pessoa)\b/.test(t)) return vai('caropartessemboleto', { plano: '' });
    if (n.valores.protPartes.p1entrada && noBoleto(t)) return vai('caropartesboleto');
  }
  if (msg.tipo === 'text' && !msg.botao && nasPartes(conv) && !viuParcelas(conv) && !/\b(boletos?|cart(ao|oes))\b/.test(t) && t.length <= 90 && /\b(quanto|valor|preco)\b.*\b(tudo|total|junt[oa]s?|as duas|soma\w*)\b|\b(valor|preco) total\b/.test(t)) { const partes = caroPartes(n, 'caropartestotal').partes; partes.push({ interativo: { texto: partes.pop().texto, botoes: caroPartes(n, 'caropartes2').partes.pop().interativo.botoes } }); return { estado: c, id: 'caropartes2', partes }; }
  if (msg.tipo !== 'text' || msg.botao || !t || t.length > 200 || /\?/.test(t)) return null;
  const valor = caroValor(msg.texto), naVez = /^caro/.test(ult?.noite || '');
  if (!naVez && !(ult?.noite === 'ia' && valor && t.length <= 25)) return null; // a conversa já está em outro assunto
  if (/\b(encerrar|desisti\w*|nao quero mais|(nao tenho|sem) interesse)\b/.test(t)) return encerrar();
  // Escreveu algo que não é um valor: pede de novo uma vez; depois segue sem ele
  const outraVez = seguir => c.denovo ? seguir() : { estado: { ...c, denovo: 1 }, ...caroPartes(n, c.p === 'caroparcela' ? 'carovalorparcela' : 'carovalorentrada'), id: c.p };
  const pouca = v => c.forma === 'boleto' && cabePartes(conv, n) && v < n.valores.protocolo.minima; // a entrada do boleto não cabe: oferece as duas etapas
  switch (c.p) {
    case 'caropartes':
    case 'caropartesnome':
      return NAO.test(t) ? semPartes() : SIM.test(t) || /^(pode|vamos|bora|manda)\b/.test(t) ? vai('caropartes2') : null;
    case 'caro':
      if (NAO.test(t) || /\bnao (tenho|fiz)\b/.test(t)) return vai('caroentrada');
      return SIM.test(t) ? vai('carofoto') : null;
    case 'carofoto':
      if (valor) return mandou({ nota: String(msg.texto).slice(0, 200) }); // escreveu quanto ficou no outro lugar
      if (/\b(amanha|depois|outro dia|mais tarde|semana|segunda|terca|quarta|quinta|sexta|sabado|domingo)\b/.test(t)) return null; // manda outro dia: a IA marca quando chamar
      if (/^(nao|n|nn)$|\b(nao (tenho|fiz|achei|encontrei|consegui|consigo|guardei|peguei)|sem orcamento|perdi|joguei fora)\b/.test(t)) return vai('caroentrada'); // não tem: pergunta a entrada e a parcela
      return !c.aguardo && (SIM.test(t) || /^(ta( bom| bem)?|beleza|blz|combinado|perai?|calma|um (momento|minuto|instante)|so um (momento|minuto|instante)|ja (te )?(mando|envio)|(eu )?vou (te )?(mandar|enviar|procurar|ver|achar|pegar)|estou procurando|to procurando)\b/.test(t)) ? { estado: { ...c, aguardo: true }, id: 'carofoto', partes: [{ texto: 'Combinado, fico no aguardo!' }] } : null;
    case 'caroforma':
      return /\bcart(ao|oes)\b|\bcredito\b/.test(t) ? vai('caroparcela', { forma: 'cartao' }) : /\b(boletos?|carne|promissorias?)\b/.test(t) ? vai('caroentrada', { forma: 'boleto' }) : null;
    case 'caroentrada':
      if (valor ? pouca(valor) : SEM.test(t) && pouca(0)) return vai('caropartes', { entrada: valor || 0, partes: true });
      if (valor) return vai('caroentradaok', { entrada: valor });
      return SEM.test(t) ? vai('caroentradaok', { entrada: 0 }) : outraVez(() => vai('caroparcela', { entrada: undefined }));
    case 'caroentradaok':
      if (valor) return vai('caroentradaok', { entrada: valor });
      return NAO.test(t) ? vai('caroentrada') : SIM.test(t) ? depois({}) : null;
    case 'caroparcela':
      return valor ? c.entrada === undefined ? vai('carofim', { parcela: valor }) : vai('caroconfirma', { parcela: valor }) : outraVez(() => vai('carofim'));
    case 'caroconfirma':
      if (SIM.test(t)) return vai('carofim');
      if (/entrada/.test(t)) return valor ? vai('caroconfirma', { entrada: valor }) : vai('caroentrada');
      if (/parcela/.test(t)) return valor ? vai('caroconfirma', { parcela: valor }) : vai('caroparcela');
      return NAO.test(t) ? vai('caroentrada') : null;
    case 'carofim':
      return NAO.test(t) ? encerrar() : SIM.test(t) || /\b(veja|ver|passa)\b/.test(t) ? ver() : null;
  }
  return null;
}
// O que ele pediu, em uma linha
const caroPedido = c => [c.forma === 'cartao' ? 'no cartão' : c.forma ? 'no boleto' : '', c.entrada === undefined ? '' : c.entrada ? 'entrada de ' + curto(reais(c.entrada)) : 'sem entrada', c.parcela ? 'parcela de ' + curto(reais(c.parcela)) : '', c.foto ? 'mandou outro orçamento' : '', c.nota ? `outro orçamento: "${c.nota}"` : ''].filter(Boolean).join(', ') || 'não disse valores';
// Para o doutor decidir: o boleto de hoje e os prazos maiores que a conta da clínica já permite (juros e tarifa embutidos)
function caroOpcoes(n, quanto) {
  if (quanto.c === 't') { const p = n.valores.protocolo; return p ? curto(`Protocolo, por arcada: ${p.total} no Pix ou entrada ${p.entrada} + ${p.boletos}`) : 'Protocolo'; }
  const q = quanto.q || 1, b = k => n.valores.boletoPara(q, k, 0, quanto.c), hoje = b(0), max = (quanto.c ? n.valores.partes[quanto.c] : n.valores.porImplantes)[q]?.max || 0;
  if (!hoje) return `${q} implantes`;
  const maiores = [8, 10, 12].filter(k => k <= max).map(b).filter(x => x && x.boletos !== hoje.boletos).map(x => x.boletos.replace(/ boletos? de /, 'x '));
  return curto(`${q === 1 ? '1 implante' : q + ' implantes'}: entrada ${hoje.entrada} + ${hoje.boletos}${maiores.length ? `. Mais prazo, mesma entrada: ${maiores.join(', ')}` : ''}`);
}
module.exports = { caroInicio, caroPode, caroAchou, caroValor, caroAbrir, caroEscolha, caroSeguir, caroPendente, caroPedido, caroOpcoes };
