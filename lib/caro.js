// Achou o orçamento caro: pergunta se já tem outro orçamento, quanto poderia dar de entrada e que parcela caberia, confirma e passa para o doutor.
// "Forma de pagamento", no lembrete de quem parou depois do preço, entra mais adiante: cartão ou boleto, entrada (só no boleto) e parcela.
// No protocolo, fazer em duas etapas (caropartes, preços do quadro) é o último caso: só depois destas perguntas, se ele quiser encerrar, ou no último lembrete de quem parou no meio.
// Quem tem restrição e não tem avalista ouve antes, porque entrada e parcela não resolvem. Uma vez por lead: c.partes (Dr. Cádes, 25/12/2026).
// Quem decide a condição é sempre o doutor: o sistema não promete nem calcula nada para o lead. Só lógica, sem rede.
// A conversa guarda conv.noite.caro = { p: última pergunta, forma: 'cartao' ou 'boleto', entrada, parcela, foto, nota, denovo, fim, em }. Botões chegam como "caro|<id>".
// nota: os valores do outro orçamento, com as palavras dele (carovalores). Depois perguntamos se tem foto ou arquivo (carotemfoto); sem foto, vale o que ele escreveu.
// Os textos estão em /atendimento-madrugada.json (caro...).
const { soCoroa, emPartes, noiteQuanto, noiteModo, noiteSimNao, noiteMensagem, noitePasso, nasPartes, viuParcelas, falaDeTotal, precoFuturo, contaEntrada, passoEntradaBoleto, entradaPagaTudo } = require('./madrugada.js');
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9$?%.,/ ]+/g, ' ').replace(/\s+/g, ' ').trim();
const reais = v => 'R$ ' + String(Math.round(v)).replace(/\B(?=(\d{3})+$)/g, '.') + ',00';
const curto = t => String(t).replace(/,00/g, '');
// 2 implantes no boleto: na negociação, entradas um pouco maiores, em 6 boletos, antes de perguntar quanto ele poderia dar (Dr. Cádes, 25/12/2026)
const ENTRADAS_MAIORES = [1200, 1500];
const condicaoMaior = (n, i) => { const b = n.valores.boletoPara(2, 6, ENTRADAS_MAIORES[i]); return b ? curto(`${b.entrada} + ${b.boletos}`) : ''; };
const BOTOES = {
  caromais: [...ENTRADAS_MAIORES.map((v, i) => ['mais' + (i + 1), 'Entrada de ' + curto(reais(v))]), ['maisnao', 'Nenhuma das duas']],
  caropartes: [['partes', 'Quero saber'], ['sempartes', 'Não, obrigado']],
  caropartesnome: [['partes', 'Quero saber'], ['sempartes', 'Não, obrigado']],
  caropartessemboleto: [['n|comecar', 'Quero agendar'], ['n|duvida', 'Falar com o doutor'], ['encerrar', 'Encerrar atendimento']],
  caropartesparcelado: [['nocartao', 'Cartão'], ['em6', '6 boletos'], ['em12', '12 boletos']],
  caropartescartao1: [['n|comecar', 'Quero agendar'], ['n|duvida', 'Falar com o doutor'], ['encerrar', 'Encerrar atendimento']],
  caropartes2: [['n|comecar', 'Quero agendar'], ['parcelado', 'Ver parcelado'], ['encerrar', 'Encerrar atendimento']],
  caro: [['tem', 'Sim, tenho'], ['naotem', 'Não tenho']],
  carocompara: [['encerrar', 'Encerrar'], ['n|duvida', 'Falar com o doutor']], // embaixo da comparação, sem nenhum lembrete depois (Dr. Cádes, 29/12/2026)
  carocomparaprot: [['encerrar', 'Encerrar'], ['n|duvida', 'Falar com o doutor']],
// caroencerrar: só agradece, sem botões, porque ele não reclamou do preço (Dr. Cádes, 27/12/2026). Os botões das mensagens antigas (caro|tem, caro|encerrar) ainda funcionam
  caropartesboleto2: [['n|comecar', 'Quero agendar'], ['n|duvida', 'Falar com o doutor'], ['encerrar', 'Encerrar atendimento']],
  caropartesfuturo: [['n|comecar', 'Quero agendar'], ['n|duvida', 'Falar com o doutor'], ['encerrar', 'Encerrar atendimento']],
  caropartescartao2: [['n|comecar', 'Quero agendar'], ['n|duvida', 'Falar com o doutor'], ['encerrar', 'Encerrar atendimento']],
  caropartesboleto: [['em6', '6 boletos'], ['em12', '12 boletos'], ['encerrar', 'Encerrar atendimento']],
  carotemfoto: [['temfoto', 'Tenho, vou enviar'], ['semfoto', 'Não tenho']],
  caromaisvezesnao: [['vezesmais', 'Dar entrada maior'], ['vezesquadro', 'Fazer em {protboletos} vezes'], ['encerrar', 'Encerrar atendimento']],
  caroforma: [['cartao', 'Cartão'], ['boleto', 'Boleto']],
  caroentradaok: [['entradaok', 'Sim'], ['entrada', 'Não, corrigir']],
  caroconfirma: [['ok', 'Sim, é isso mesmo'], ['entrada', 'Corrigir entrada'], ['parcela', 'Corrigir parcela']]
};
// "Vai ser esse valor lá na frente?": respondemos com o preço de hoje, sem garantir (texto aprovado pelo Dr. Cádes, 25/12/2026).
// O que mistura contrato, 1ª etapa, parcelas, prazo curto ou outro serviço vai para o doutor
const futuroDa2a = t => precoFuturo(t) && /\b(valor|preco|quanto|custa\w*|aument\w+|reajust\w*|sub(ir|e)|mudar?)\b/.test(t)
  && !/\b(contrato|garantia|desconto|debito|primeira|1a|cart(ao|oes)|credito|boletos?|parcel\w*|entrada|juros|dias?|semanas?|mes que vem|amanha|manutenc\w+|limpeza|consulta|avaliacao|coroa|provisori\w+|pront[oa]|cirurgia|implantes?)\b/.test(t);
// Pagamento das duas etapas do protocolo: o que ele disse
const CARTAO = /\b(cart(ao|oes)|credito)\b/, BOLETO = /\b(boletos?|carne|promissorias?)\b/, PARCELAR = /\b(parcel\w*|quantas vezes|\d+ ?(x|vezes)|dividir|dividid\w+)\b/;
const PRIMEIRA = /\bprimeira\b|\b1a? ?(etapa|parte)\b/, SEGUNDA = /\b(segunda|definitiva|outra etapa)\b|\b2a? ?(etapa|parte|protese|fase)\b/;
const TEXTO = /\b(car[oa]s?|carissim[oa]|salgad[oa]|sem condic\w+|nao cabe|(valor|preco|parcela|orcamento|entrada)s? (\w+ ){0,3}(alt[oa]s?|pesad[oa]s?)|(muito|bem|bastante) alt[oa]s?|fora d[oe] (meu |minha )?(orcamento|alcance|condic\w+|realidade)|nao (tenho|to com|estou com|tenho como) (\w+ ){0,3}(condic\w+|dinheiro|(esse|este|todo esse) valor)|nao (consigo|posso|da|dou conta|tem como|tenho como|vou conseguir) (\w+ ){0,4}(valor|preco|orcamento|parcela))\b/;
const FORA = /\?|\b(nao (e|ta|esta|achei|acho|foi|ficou) (tao |muito )?car[oa]|nao (e|foi) (o |pelo )(preco|valor)|fechei|outro dentista|ja fiz)\b/;
// Já ouviu algum preço nosso e ainda não passou por estas perguntas
const caroPode = conv => !conv.noite?.caro && !soCoroa(conv) && (conv.msgs || []).some(m => m.de === 'clinica' && m.status !== 'failed' && /R\$/.test(m.texto || ''));
// Restrição no nome e nenhum avalista: o boleto não serve para nenhuma etapa
const semAvalista = conv => { const v = conv.noite?.vistos || []; return v.includes('semavalista') && !v.some(x => ['avalista', 'pgavalista', 'semrestricao'].includes(x)); };
// Pode ouvir a oferta em duas etapas: protocolo com as etapas no quadro, e ainda não ouviu. Quem tem restrição e nenhum avalista não ouve:
// se também não pode no Pix nem no cartão de terceiros, só a despedida (Dr. Cádes, 25/12/2026)
const cabePartes = (conv, n) => !!n?.valores.protPartes && noiteModo(conv) === 't' && !semAvalista(conv) && !conv.noite?.caro?.partes;
// Disse que não tem cartão: não oferecemos o cartão (se perguntar dele, respondemos). Vale a última vez que falou
const SEM_CARTAO = /\bnao (tenho|uso|possuo|consigo)( \w+){0,2} cart(ao|oes)\b|\bsem( um| nenhum| o)? cart(ao|oes)\b|\bninguem( \w+){0,4} cart(ao|oes)\b/;
const semCartao = conv => (conv.msgs || []).filter(m => m.de === 'paciente').reduce((sem, m) => {
  const t = norm(m.texto);
  return m.botao === 'n|semcartao' || !m.botao && SEM_CARTAO.test(t) ? true : !m.botao && /\b(tenho|consegui|arrumei|empresta)( \w+){0,3} cart(ao|oes)\b/.test(t) ? false : sem;
}, false);
const SEM_COMO = /\b(nao (tenho|teria|tem|consigo|posso)( \w+){0,4}|sem( a| dar)?) entrada\b|\bentrada (\w+ ){0,3}alta\b/, MAIS_BARATO = /\b(orcamento|preco|valor) (\w+ ){0,3}(menor|mais (barato|baixo|em conta))\b|\bmais (barato|em conta)\b|(?<!nao )\b(tenho|fiz|peguei|recebi) (um |outro |um outro )?orcamento\b/;
// n: com ele, quem está no protocolo também entra aqui ao dizer que não tem entrada, ou que tem um orçamento menor
const caroAchou = (conv, msg, n) => {
  const t = norm(msg?.texto);
  if (msg?.tipo !== 'text' || msg.botao || t.length > 160 || !caroPode(conv)) return false;
  return TEXTO.test(t) && !FORA.test(t) || cabePartes(conv, n) && (SEM_COMO.test(t) || MAIS_BARATO.test(t) && !FORA.test(t));
};
// Achou caro: compara com o preço de mercado, com [Encerrar | Falar com o doutor], e não cobra resposta. Depois do "ok", "vou pesquisar", só se despede: carotchau, e p passa a 'caropesquisar' (Dr. Cádes, 29/12/2026). Implante completo ou protocolo, para quem já ouviu esse preço.
// Quem já falou de outro orçamento, e quem quer só uma parte do tratamento, recebe a pergunta de antes ('caro'). A conversa guarda p: 'caro' e cmp: o texto que saiu
const caroInicio = (conv, n, msg) => {
  const modo = noiteModo(conv), t = norm(msg?.texto);
  if (msg?.botao === 'n|contraprop' || /\borcamento\b/.test(t) && MAIS_BARATO.test(t) || SEM_COMO.test(t) || soCoroa(conv) || !temOrcamento(conv)) return 'caro';
  return modo === 't' ? n?.valores.protocolo ? 'carocomparaprot' : 'caro' : modo ? 'caro' : 'carocompara';
};
// Parou no meio das perguntas e o último lembrete vai sair: no protocolo, é a hora de oferecer as duas etapas. Quem falou de outro orçamento continua nele
const caroUltimoCaso = (conv, n, id) => /^caro/.test(id) && !/^caro(partes|valores|temfoto|foto)/.test(id) && cabePartes(conv, n);
const caroBotoes = id => BOTOES[id].map(([b, t]) => ({ id: b.includes('|') ? b : 'caro|' + b, t }));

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
  if (id === 'caro' && c.cmp) id = c.cmp;
  const semEntrada = id === 'caroentradaok' && c.entrada === 0;
  const texto = n.mensagens.find(m => m.id === (semEntrada ? 'carosementrada' : id === 'carofoto' && c.pesq ? 'pesqfoto' : id)).texto.replace('{umimplante}', c.varios ? 'cada implante completo' : 'o implante completo').replace('{umcompleto}', curto(n.valores.total)).replace('{umprotocolo}', curto(n.valores.protocolo?.total || '')).replace(/\{vparcela\}/g, reais(c.parcela || 0)).replace(/\{(vezes|protentrada|protboletos)\}/g, (m, k) => ({ vezes: c.vezes, protentrada: curto(n.valores.protocolo?.entrada || ''), protboletos: n.valores.protocolo?.vezes })[k])
    .replace(/a entrada boa seria \{ventrada\}/g, c.entrada === 0 ? 'seria sem entrada' : 'a entrada boa seria {ventrada}').replace(/\{ventrada\}/g, reais(c.entrada || 0)).replace(/,?\s*\{nome\}/g, nome ? ', ' + nome : '').replace(/\{(parte1|parte2|somapartes|p1entrada|p1em6|p1em12|p1total6|p1total12|p2entrada|p2em6|p2em12|p2total6|p2total12)\}/g, (m, k) => curto(n.valores.protPartes?.[k] || '')).replace(/\{maior([12])\}/g, (m, k) => condicaoMaior(n, k - 1)).replace(/\{p1cartao\}/g, c.cartao1 || '').replace(/\{p2cartao\}/g, c.cartao2 || '').replace(/\{(etapa|pcartao|ptotal)\}/g, (m, k) => c[k] || '');
  const partes = emPartes(texto).map(x => ({ texto: x }));
  if (id === 'caroparcela' && c.forma === 'cartao' && partes.length > 1) partes.shift(); // no cartão não houve a pergunta da entrada: "E a parcela?" ficaria solto
  const semParcelado = id === 'caropartes2' && c.semCartao && c.semBoleto; // não tem cartão nem avalista: sobra o Pix
  if (BOTOES[id]) partes.push({ interativo: { texto: partes.pop().texto, botoes: (semParcelado ? BOTOES.caropartescartao1 : BOTOES[id]).map(([b, t]) => ({ id: b.includes('|') ? b : 'caro|' + b, t: t.replace('{protboletos}', n.valores.protocolo?.vezes) })) } });
  return { id: c.cmp === id ? 'caro' : id, partes };
}
// O texto da comparação com o preço das outras clínicas, em uma mensagem, para quem está só pesquisando
const caroComparar = (n, quanto) => caroPartes(n, quanto?.c === 't' && n.valores.protocolo ? 'carocomparaprot' : 'carocompara', { varios: quanto?.q > 1 }).partes.map(x => x.texto || x.interativo.texto).join('\n\n').replace(/\{nome\}/g, '');
// A pergunta em aberto, para os lembretes de quem parou de responder
function caroPendente(conv, n) {
  const c = conv.noite?.caro || {};
  const fim = caroPartes(n, c.p || 'caro', c).partes.pop();
  return { pergunta: (fim.interativo?.texto || fim.texto).split('\n').pop(), botoes: fim.interativo?.botoes || [] };
}
const caroAbrir = (n, nome, em, p = 'caro', x = {}) => /^carocompara/.test(p) ? caroAbrir(n, nome, em, 'caro', { ...x, cmp: p }) : ({ estado: { ...x, p, em, ...(/^caropartes/.test(p) ? { partes: true } : {}), ...(p === 'caropartesnome' ? { nome: true } : {}) }, ...caroPartes(n, p, x, nome) });
// Quer uma entrada menor ("tem como diminuir a entrada?", "só tenho 500"): vai direto para as perguntas de quanto poderia dar de entrada e de parcela,
// e o doutor decide (Dr. Cádes, 25/12/2026). Devolve { entrada } (undefined se não disse quanto) ou null
const MENOR = '(diminu\\w+|abaix\\w+|baix(ar|a|o)|reduz\\w+|menor(es)?|menos|negoci\\w+|facilit\\w+)', PEDE_MENOR = new RegExp(`\\b${MENOR} (\\w+ ){0,3}entrada\\b|\\bentrada (\\w+ ){0,3}${MENOR}\\b|\\bentrada (\\w+ ){0,3}(alt[ao]|pesad[ao]|car[ao]|puxad[ao]|salgad[ao])\\b|\\bsem (a |dar )?entrada\\b`);
const SO_TENHO = /\b(so|somente|apenas) (tenho|tem|teria|consigo|posso|dou|da|daria)\b|\b(tenho|tem|teria|consigo|posso|dou|daria) (dar )?(so|somente|apenas)\b/, NEGA_VALOR = /\bnao (tenho|teria|tem|consigo|posso|dou)\b/;
const minimaDe = (conv, n) => { const { q = 1 } = noiteQuanto(conv) || {}, modo = noiteModo(conv); return (modo === 't' ? n.valores.protocolo?.minima : ((modo ? n.valores.partes[modo] : n.valores.porImplantes) || {})[q || 1]?.minima) || 0; };
function caroEntrada(conv, msg, n) {
  const t = norm(msg?.texto).replace(/[?.,]+(?= |$)/g, '');
  if (msg?.tipo !== 'text' || msg.botao || !t || t.length > 160 || !caroPode(conv) || nasPartes(conv) || /\b(entrada maior|mais entrada|aument\w+)\b/.test(t)) return null;
  const v = caroValor(msg.texto), menor = v && v < minimaDe(conv, n) && !NEGA_VALOR.test(t.replace(SO_TENHO, '')) ? v : undefined;
  if (/\bentrada\b/.test(t)) return menor ? { entrada: menor } : v && !NEGA_VALOR.test(t) ? null : PEDE_MENOR.test(t) || SEM_COMO.test(t) ? {} : null;
  // "Só tenho 200", sem falar em entrada: vale logo depois de ouvir o valor da entrada
  const nossas = (conv.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed').slice(-4);
  return menor && SO_TENHO.test(t) && !/\b(parcelas?|mes|mensa\w+|cart(ao|oes)|pix|dentes?|implantes?|dias?)\b/.test(t) && nossas.some(m => /entrada de R\$/i.test(m.texto || '')) ? { entrada: menor } : null;
}
// Entrada e o restante parcelado (Dr. Cádes, 26/12/2026). "Quero dar 1.000 de entrada e o resto em 2x no cartão", "e parcelas de 200 no boleto": { id, ec } com a conta
// pronta (ec: ver contaEntrada). Falta a forma, a entrada ou em quantas vezes: pergunta (entqual, entvalor, entvezes). Não deu para entender: pede para digitar de novo
// (entrepete), uma vez; depois, chama o atendente. Depois da conta, outro número de vezes, outra parcela, outra entrada ou outra forma refaz a conta.
// Abaixo da entrada mínima do boleto: { menor }, que vai para a negociação. null quando não é o caso
const VALOR = '(?:r\\$ ?)?((?:\\d{1,3}(?:\\.\\d{3})+|\\d+)(?:,\\d{1,2})?(?: ?mil\\b)?|mil\\b)', JUNTO_DA_ENTRADA = [new RegExp(`${VALOR}(?: reais)?,? (?:de|na|como|pra|para|a)?(?: a| uma)? ?entrada\\b`), new RegExp(`\\bentrada (?:maior )?(?:de |com |no valor de |seria |e )?${VALOR}`)];
const NO_CARTAO = ['parcelado', 'juroscartao', 'pgcartao', 'entcartao', 'enttotal'], NO_BOLETO = ['boleto', 'jurosboleto', 'restricao', 'comrestricao', 'avalista', 'entradamaior', 'entradamenor', 'pgboleto', 'pgboletook', 'pgavalista', 'entboletonome', 'entboletook'], OUTRAS = ['total', 'pfsimulacao', 'pgpix', 'jurosambos', 'possopagar', 'parcelar'];
const NUMEROS = { duas: 2, dois: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12 }, NUMERO = `(\\d{1,2}|${Object.keys(NUMEROS).join('|')})`;
const VEZES = `\\b${NUMERO} ?(?:x|vezes|parcelas|boletos|pagamentos|prestacoes)\\b|\\b(?:em|so|somente|apenas) (?:ate )?${NUMERO}\\b(?! ?(?:de |mil\\b|reais|dias?\\b|implantes?|dentes?|anos?\\b|horas?))`;
const ENTRADA_MAIOR = /\b(entrada (um pouco |bem )?(maior|mais alta)|mais (de )?entrada|aumentar (a |essa )?entrada)\b/, NAO_BOLETO = /\b(nao|sem)\b( \w+){0,2} (boletos?|carne)\b/;
const SO_NUMERO = new RegExp(`^(?:(?:em|so|pode ser|quero|acho que|no maximo|umas?) )*${NUMERO}(?: ?(?:x|vezes|parcelas|boletos))?$`);
// O valor da parcela que ele quer: "parcelas de 200", "4 boletos de 250", "200 por mês"
const DA_PARCELA = [new RegExp(`\\b(?:parcel(?:a|as|ado|ando|ar)|prestac(?:ao|oes)|mensalidades?|boletos?) (?:(?:de|em|com|no valor de|ate|seria|ficar|fique|a|uns|umas) )*${VALOR}(?! ?(?:x|vezes|parcelas|boletos)\\b)(?! de entrada)(?: reais)?(?: (?:por|ao) mes)?`), new RegExp(`${VALOR}(?: reais)? (?:por mes|ao mes|mensa(?:l|is)|cada(?: uma?)?|de parcelas?|(?:a|cada) parcela|na parcela)\\b`)];
const parcelaDita = t => { const m = DA_PARCELA.map(r => r.exec(t)).find(x => x && caroValor(x[1]) >= 50); return m ? { p: caroValor(m[1]), resto: t.replace(m[0], ' ') } : { p: 0, resto: t }; };
const parcelaDoTexto = texto => parcelaDita(norm(texto)).p;
function entradaParcelada(conv, msg, n) {
  const t = norm(msg?.texto).replace(/[?.,]+(?= |$)/g, ''), clinica = (conv.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed' && !m.lembrete), ult = clinica[clinica.length - 1]?.noite;
  const ec = conv.noite?.ec, quanto = noiteQuanto(conv), vistos = conv.noite?.vistos || [], aberto = conv.noite?.caro && !conv.noite.caro.fim;
  const total = x => entradaPagaTudo(n, { ...quanto, ec: x }) ? { id: 'total', ec: { e: 0, k: 0 } } : null;
  const noCartao = x => { const y = { ...x, b: undefined, longe: 0 }, r = contaEntrada(n, { ...quanto, ec: y }); return r ? { id: 'entcartao', ec: { ...(x.metade ? { metade: true } : { e: r.e }), k: x.k > r.k ? x.k : x.k || x.p ? r.k : 0, ...(r.longe ? { longe: r.longe } : {}) } } : total(x); };
  const noBoleto = x => {
    if (!x.e && !x.metade) return { id: 'entvalor', ec: { e: 0, k: x.k || 0, p: x.p || 0, b: true } };
    if (x.e < minimaDe(conv, n)) return conv.noite?.caro || quanto.c === 't' ? null : { menor: { entrada: x.e } };
    return total(x) || passoEntradaBoleto(n, { ...quanto, ec: { e: x.e, metade: x.metade, k: x.k || 0, p: x.p || 0 } }, vistos);
  };
  if (msg?.botao === 'n|entboleto' && ec) return noBoleto(ec);
  if (msg?.tipo !== 'text' || msg.botao || !t || t.length > 200 || nasPartes(conv) || soCoroa(conv) || !clinica.some(m => m.noite !== 'raiovalor' && /R\$/.test(m.texto || ''))) return null;
  const cartao = CARTAO.test(t) && !SEM_CARTAO.test(t), boleto = BOLETO.test(t) && !NAO_BOLETO.test(t), nega = NEGA_VALOR.test(t.replace(SEM_CARTAO, ''));
  if (/\b(debito|desconto)\b/.test(t) || cartao && boleto || BOLETO.test(t) && !boleto && !cartao) return null;
  const perguntamos = ec && ['entvalor', 'entvezes', 'entrepete'].includes(ult) && t.length <= 100, achou = new RegExp(VEZES).exec(t) || perguntamos && (ult === 'entvezes' && SO_NUMERO.exec(t) || new RegExp(`\\d{3} (?:reais )?(?:e|em|mais) ${NUMERO}$`).exec(t)), dito = achou && (achou[1] || achou[2]), k = Number(dito) || NUMEROS[dito] || 0;
  // A parcela sai do texto antes de procurar a entrada: em "1.000 e 4 boletos de 250", a entrada é 1.000
  const dita = parcelaDita(t), semVezes = dita.resto.replace(new RegExp(VEZES, 'g'), ' ').replace(/\b\d{1,2} +(?= |$)/g, ' ').replace(new RegExp(`\\b${NUMERO} ?(?:implantes?|dentes?)\\b`, 'g'), ' '), valores = semVezes.match(new RegExp('(?:^| )' + VALOR, 'g')) || [];
  const perto = JUNTO_DA_ENTRADA.map(r => r.exec(semVezes)?.[1]).find(Boolean), lido = valores.length > 1 ? perto && caroValor(perto) : caroValor(semVezes);
  let v = lido >= 50 ? lido : 0, p = dita.p;
  const repete = x => ({ id: vistos.includes('entrepete') ? 'orcatendente' : 'entrepete', ec: x });
  if (perguntamos && !nega) {
    if (ult === 'entvezes' && v && !k && !p && v < ec.e && !/\bentrada\b/.test(t)) { p = v; v = 0; } // "em quantas parcelas?" "200": é o valor da parcela
    const x = { e: v || ec.e, k: k || (p ? 0 : ec.k), p: k ? 0 : p || ec.p };
    if (v || k || p || cartao || boleto && x.e) return !x.e ? { id: 'entvalor', ec: { ...x, b: ec.b } } : (cartao || !ec.b && !boleto ? noCartao : noBoleto)(x);
    if (!/\?/.test(msg.texto) && /\d|\b(entrada|parcel\w*|vezes|boletos?)\b/.test(t)) return repete(ec);
  } else if (ec && ['entcartao', 'enttotal', 'entqual', 'entboletonome', 'entboletook'].includes(ult) && t.length <= 60 && !/\bimplantes?\b/.test(t)) {
    const fez = ult === 'entqual' ? null : ec.b ? noBoleto : noCartao, forma = cartao ? noCartao : boleto ? noBoleto : fez, vez = { k: k || (p ? 0 : ec.k), p: k ? 0 : p || ec.p };
    if (fez && !v && !k && !p && falaDeTotal(t)) return ec.b ? { id: 'jurosboleto', ec } : contaEntrada(n, { ...quanto, ec }) && { id: 'enttotal', ec };
    if (forma && !v && (k || p || forma !== fez && !nega)) return forma({ e: ec.e, metade: ec.metade, ...vez });
    if (fez && v && !/\b(mes|mensa\w+|parcelas?|dia)\b/.test(semVezes) && !nega) return forma({ e: v, ...vez });
  }
  const forma = clinica.map(m => m.noite).filter(x => [...NO_CARTAO, ...NO_BOLETO, ...OUTRAS].includes(x)).pop(), QUER = /\b(quero|queria|quer|posso|dou|dar|dando|consigo|daria|vou|pago|pagar|pagando|se|com|prefiro|gostaria|tem como)\b/;
  const peloCartao = cartao || NO_CARTAO.includes(forma) && !boleto, peloBoleto = !cartao && (boleto || NO_BOLETO.includes(forma) || SEM_CARTAO.test(t));
  // "Posso dar uma entrada maior e dividir em 4?", sem o valor: pergunta quanto
  if (!v && ENTRADA_MAIOR.test(t) && QUER.test(t) && !nega && !aberto) return { id: 'entvalor', ec: { e: 0, k, p, b: !peloCartao } };
  const metade = !v && (cartao || boleto) && /\bmetade\b/.test(t), resto = /\b(resto|restante|outra (parte|metade)|diferenca|que (falta|faltar|sobrar))\b/.test(t);
  if (!v && valores.length > 1 && /\bentrada\b/.test(t) && QUER.test(t) && peloBoleto && !nega && !aberto) return repete({ e: 0, k, p, b: true }); // dois valores e não dá para saber qual é a entrada
  if (!v && !metade || nega || /\b(resto|restante|outra (parte|metade)|diferenca)\b( \w+){0,3} (pix|dinheiro|a vista)\b/.test(t) || v && new RegExp(VALOR + '(?: reais)? no (cartao|credito|boleto)').test(semVezes)) return null;
  const naEntrada = /\bentrada\b/.test(t) || (cartao || boleto) && (resto || metade || p || /\b(pix|a vista|dinheiro|especie)\b/.test(t));
  if (!naEntrada) return null;
  const x = { ...(metade ? { metade: true } : { e: v }), k, p: k ? 0 : p };
  // No meio da negociação, só quando ele já disse a entrada e as parcelas
  if (aberto && !k && !p && !cartao) return null;
  if (cartao || peloCartao && !aberto) return noCartao(x);
  if (PEDE_MENOR.test(t) || SO_TENHO.test(t)) return null; // quem pede uma entrada menor segue para a negociação
  if (peloBoleto || aberto) { const r = noBoleto(x); return r?.id ? r : null; }
  return total(x) || (QUER.test(t) && contaEntrada(n, { ...quanto, ec: x }) ? { id: 'entqual', ec: x } : null);
}
// Protocolo em mais boletos do que a clínica faz ("dá para fazer em 24 vezes?"): precisa de uma entrada maior que a do quadro. Pergunta quanto, e o doutor decide
// (Dr. Cádes, 27/12/2026). Já disse a entrada na mesma mensagem: passa direto para ele. Entrada que não passa da do quadro: a proposta nem vai para o doutor (caromaisvezesnao). null quando não é o caso
const POR_EXTENSO = { vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60 };
const MAIS_VEZES = new RegExp(`\\b(?:(\\d{2})|(${Object.keys(POR_EXTENSO).join('|')})(?: e (um|uma|${Object.keys(NUMEROS).join('|')}))?) ?(?:x|vezes|parcelas|boletos|prestacoes)\\b`);
const vezesPedidas = texto => { const m = MAIS_VEZES.exec(norm(texto)); return !m ? 0 : Number(m[1]) || POR_EXTENSO[m[2]] + (/^uma?$/.test(m[3] || '') ? 1 : NUMEROS[m[3]] || 0); };
function abrirMaisVezes(n, nome, em, vezes, entrada, parcela) {
  const direto = entrada > n.valores.protocolo.minima, estado = { p: direto ? 'carofim' : entrada ? 'caromaisvezesnao' : 'caromaisvezes', em, forma: 'boleto', vezes, ...(direto ? { entrada, ...(parcela ? { parcela } : {}), fim: 'veja' } : {}) };
  return { estado, ...caroPartes(n, estado.p, estado, nome), ...(direto ? { veja: true } : {}) };
}
// Fica puxado para ele: agradece uma vez e deixa a porta aberta, sem lembretes (Dr. Cádes, 27/12/2026). Se depois disser uma entrada maior, ou que fica nas vezes do quadro, continua daqui
const maisVezesAte = (n, nome, em, vezes) => ({ estado: { p: 'caromaisvezesnao', em, forma: 'boleto', vezes }, ...caroPartes(n, 'caromaisvezesate', { vezes }, nome) });
function caroMaisVezes(conv, msg, n, nome, em) {
  const t = norm(msg?.texto), vezes = msg?.tipo === 'text' && !msg.botao && t.length <= 200 ? vezesPedidas(msg.texto) : 0, c = conv.noite?.caro, p = n.valores.protocolo;
  // Está respondendo à pergunta da entrada: vem antes da negociação de uma entrada menor ("só tenho 2.000 de entrada")
  if (p && msg?.tipo === 'text' && !msg.botao && /^caromaisvezes/.test(c?.p || '') && !c.fim && (!vezes || vezes === c.vezes)) return caroSeguir(conv, msg, n);
  if (!p || !(vezes > p.vezes && vezes <= 60) || noiteModo(conv) !== 't' || nasPartes(conv) || semAvalista(conv) || c?.fim === 'veja') return null;
  const nossas = (conv.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed' && !m.lembrete), forma = nossas.map(m => m.noite).filter(x => [...NO_CARTAO, ...NO_BOLETO, ...OUTRAS].includes(x)).pop();
  if (!nossas.some(m => m.noite !== 'raiovalor' && /R\$/.test(m.texto || '')) || !BOLETO.test(t) && (CARTAO.test(t) || NO_CARTAO.includes(forma)) || NAO_BOLETO.test(t)) return null;
  const dita = parcelaDita(t.replace(MAIS_VEZES, ' '));
  return abrirMaisVezes(n, nome, em, vezes, /\bentrada\b/.test(t) ? caroValor(dita.resto) : 0, dita.p);
}
// Abre as perguntas: já disse a entrada, falta a parcela. Restrição no nome sem avalista: a entrada não resolve, segue o caminho de caroInicio
function caroAbrirEntrada(n, nome, em, inicio, x) {
  if (inicio === 'caropartesnome') return caroAbrir(n, nome, em, inicio);
  if (!x.entrada) return caroAbrir(n, nome, em, 'caroentrada', { forma: 'boleto' });
  const r = caroAbrir(n, nome, em, 'caroparcela', { forma: 'boleto', entrada: x.entrada });
  return { ...r, partes: [{ texto: `Entendi${nome ? ', ' + nome : ''}! Entrada de ${curto(reais(x.entrada))}` }, ...r.partes] };
}
// Já recebeu um orçamento: a explicação dos R$ 700 do anúncio, sozinha, não conta
const temOrcamento = conv => (conv.msgs || []).some(m => m.de === 'clinica' && m.status !== 'failed' && /R\$/.test(m.texto || '') && !['valor', 'valorunitario', 'anuncio', 'raiovalor'].includes(m.noite));
// Resposta ao lembrete "O que você achou?" do valor: 'caro', 'carovalores' (tem outro orçamento), 'caroforma' ou null. Vale o toque e também quem escreve o nome do botão
function caroEscolha(conv, msg) {
  // Tocou em Encerrar depois de um preço: só agradece; no segundo toque, despedida curta (Dr. Cádes, 27/12/2026)
  if (msg?.botao === 'n|contraprop') return 'caro'; // "Fazer contraproposta", na mensagem de 24 horas (lib/despedida.js)
  if (soCoroa(conv)) return null; // queria só a coroa: encerra sem perguntar do preço
  if (['n|fimja', 'n|encerraratend'].includes(msg?.botao) || msg?.tipo === 'text' && !msg.botao && /^(quero )?encerrar?( o)?( atendimento)?$/.test(norm(msg.texto))) return caroPode(conv) && temOrcamento(conv) || conv.noite?.caro?.p === 'caroencerrar' && Date.now() - conv.noite.caro.em < 15000 ? 'caroencerrar' : null;
  if (msg?.botao) return { 'n|caro': 'caro', 'n|temorc': 'carovalores', 'n|pesqfoto': 'carofoto', 'n|forma': 'caroforma' }[msg.botao] || null;
  const ult = (conv.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed').pop(), t = norm(msg?.texto);
  if (msg?.tipo !== 'text' || !ult?.lembrete || !(ult.botoes || []).includes('Forma de pagamento') && !/(nosso|seu) orçamento/.test(ult.texto || '')) return null;
  return /^((foi|e|so|a|o) )*(forma|formas|condicao|condicoes)( de (pagamento|pagar))?$|^((foi|e|so|a|o) )*(pagamento|parcelamento|parcelas?)$/.test(t) ? 'caroforma' : /^((foi|e|so|a|o) )*(preco|valor|dinheiro)$/.test(t) ? 'caro' : null;
}
// Resposta dele a uma das perguntas: { estado, id, partes, veja, encerra } ou null (perguntou ou disse outra coisa: segue o atendimento normal)
function caroSeguir(conv, msg, n) {
  // Só pesquisando (pesqoutro, em lib/madrugada.js): mandou a foto do outro orçamento depois de responder Sim ou Não
  // ou logo depois do nosso orçamento, que agora vem junto com o convite para mandar o dele (Dr. Cádes, 01/01/2027)
  const ultNoite = (conv.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed' && !m.lembrete).pop()?.noite || '', convidado = (conv.noite?.vistos || []).some(x => ['pesqsim', 'pesqnao'].includes(x));
  const semToque = ['image', 'document'].includes(msg.tipo) && !conv.noite?.caro && (/^pesq(sim|nao|semfoto)$/.test(ultNoite) || convidado && ['pfsimulacao', 'parcelar', 'pesquisou', 'continuar'].includes(ultNoite));
  const c = semToque ? { p: 'carofoto', pesq: true, em: msg.em } : conv.noite?.caro;
  if (!c) return null;
  const vai = (p, x = {}, antes) => { const estado = { ...c, denovo: 0, ...x, p }, r = caroPartes(n, p, estado); return { estado, id: p, partes: antes ? [{ texto: antes }, ...r.partes] : r.partes }; };
  // Quanto poderia dar de entrada. Com 2 implantes completos no boleto, antes oferece as entradas maiores, uma vez só. Quem já recebeu a simulação antiga, em 10 ou 12 boletos, não ouve: a parcela dela é menor
  const cabeMais = x => !c.mais && (x.forma || c.forma) !== 'cartao' && !noiteModo(conv) && noiteQuanto(conv).q === 2 && !semAvalista(conv) && !n.valores.prazoAntigo && condicaoMaior(n, 0) && condicaoMaior(n, 1);
  const comparou = c.p === 'caro' && !!c.cmp;
  // Vai pesquisar, ou só disse "ok": despedida curta. Não vai para Perdido; no dia seguinte segue a régua de quem viu o preço
  const pesquisar = () => ({ estado: { ...c, denovo: 0, p: 'caropesquisar' }, id: 'carotchau', partes: caroPartes(n, 'carotchau').partes });
  // Tocou em "Continuar" (ou escreveu "estou aqui") no lembrete antigo da comparação, que não sai mais
  const seguirComparado = () => ({ estado: c, id: 'caro', partes: [{ interativo: { texto: 'Certo! Como posso te ajudar?', botoes: caroBotoes('carocompara') } }] });
  const pedirEntrada = (x = {}) => cabeMais(x) ? vai('caromais', { ...x, mais: true }) : vai('caroentrada', x);
  // Escolheu uma das entradas maiores: segue para a pergunta da restrição no nome, como no fim do orçamento
  const aceitar = i => { const plano = condicaoMaior(n, i), vistos = conv.noite?.vistos || [], id = noitePasso('pgboleto', vistos); return { estado: { ...c, denovo: 0, p: 'caromais', forma: 'boleto', entrada: ENTRADAS_MAIORES[i], plano: 'entrada de ' + plano, fim: 'aceitou' }, id, partes: [{ texto: `Combinado! Entrada de ${plano}` }, ...noiteMensagem(n, id, vistos, true)] }; };
  const depois = x => { const y = { ...c, ...x }; return y.parcela ? vai('caroconfirma', x) : vai('caroparcela', x); }; // corrigiu só a entrada: não pergunta a parcela de novo
  const mandou = x => { const estado = { ...c, ...x, p: 'caroveja', fim: 'veja' }; return { ...caroPartes(n, estado.foto ? 'carorecebi' : 'carosemfoto', estado), estado, veja: true }; }; // mandou o outro orçamento: agradece e vai direto para o doutor
  const ver = () => ({ ...vai('caroveja', { fim: 'veja' }), veja: true }), encerrar = () => { const id = c.nome ? 'encerrar' : c.p === 'caroencerrar' ? 'atelogo' : c.p === 'caropesquisar' ? 'atelogo' : comparou ? 'carotchau' : 'semint'; return { estado: { ...c, fim: 'encerrou' }, id, partes: caroPartes(n, id, {}).partes, encerra: true, nomeSujo: !!c.nome }; };
  // Disse a entrada e a parcela. Se cabe nas regras do boleto, já recebe o orçamento (Dr. Cádes, 26/12/2026); se não cabe, passa direto para o doutor, sem perguntar mais nada
  const cabe = y => { const quanto = noiteQuanto(conv), r = y.forma !== 'cartao' && y.entrada > 0 && y.parcela > 0 && !semAvalista(conv) && passoEntradaBoleto(n, { ...quanto, ec: { e: y.entrada, k: 0, p: y.parcela } }, conv.noite?.vistos || []); return r && !r.ec.longe ? { estado: { ...y, p: 'caroconfirma', fim: 'boleto' }, id: r.id, ec: r.ec, partes: noiteMensagem(n, r.id, conv.noite?.vistos || [], true, { ...quanto, e: r.ec.e, k: r.ec.k, ec: r.ec }) } : null; };
  const fim = (x = {}) => cabe({ ...c, ...x }) || ({ ...vai('carofim', { ...x, fim: 'veja' }), veja: true });
  // Protocolo em mais vezes do que o quadro: pede de novo a entrada maior, ou fica na condição do quadro e segue para a pergunta da restrição
  const ate = x => ({ ...maisVezesAte(n, '', c.em, c.vezes), ...x }), PUXADO = /\b(puxad\w+|pesad\w+|apertad\w+|encerrar|desisti\w*|vou (pensar|ver|analisar)|depois|(nao tenho|sem) (interesse|condic\w+)|nao quero)\b/;
  const outroValor = () => { const r = caroPartes(n, 'caromaisvezesdenovo', c); return { estado: { ...c, denovo: 1, p: 'caromaisvezes', fim: undefined, plano: '' }, id: 'caromaisvezes', partes: r.partes.slice(-1) }; };
  const noQuadro = () => { const q = n.valores.protocolo, plano = curto(`${q.entrada} + ${q.boletos}`), vistos = conv.noite?.vistos || [], id = noitePasso('pgboleto', vistos); return { estado: { ...c, denovo: 0, p: 'caromaisvezesnao', vezes: undefined, forma: 'boleto', plano: 'entrada de ' + plano, fim: 'aceitou' }, id, partes: [{ texto: `Combinado! Entrada de ${plano}` }, ...noiteMensagem(n, id, vistos, true)] }; };
  const b = /^caro\|(\w+)$/.exec(msg.botao || '')?.[1];
  if (c.fim === 'aceitou' && /^mais/.test(b || '') && b !== 'mais' + (ENTRADAS_MAIORES.indexOf(c.entrada) + 1)) return b === 'maisnao' ? vai('caroentrada', { fim: undefined, entrada: undefined, plano: '' }) : aceitar(Number(b.slice(-1)) - 1); // mudou de ideia
  if (c.p === 'caromaisvezesnao' && c.fim === 'aceitou' && b === 'vezesmais') return outroValor(); // mudou de ideia
  if (c.fim) return b ? { estado: c, id: 'caroveja', partes: [] } : null; // já passou para o doutor: toque repetido não faz nada
  const semFoto = () => c.pesq ? { estado: { ...c, fim: 'semfoto' }, id: 'pesqsemfoto', partes: n.passo('pesqsemfoto') } : c.nota ? mandou({}) : pedirEntrada(); // sem valores nem foto, não há o que o doutor comparar: segue para a entrada e a parcela
  const sair = () => !['caroencerrar', 'caropesquisar'].includes(c.p) && !comparou && cabePartes(conv, n) ? vai('caropartes', { partes: true }) : encerrar(); // a condição ainda ficou ruim: no protocolo, oferece as duas etapas antes de encerrar. Quem tocou em Encerrar duas vezes seguidas não quer mais
  const achei = () => { const q = caroInicio({ ...conv, noite: { ...conv.noite, caro: null } }, n); return c.p === 'caroencerrar' && /^carocompara/.test(q) ? vai('caro', { cmp: q }) : q !== 'caropartesnome' ? pedirEntrada() : vai(q, { partes: true, nome: true }); };
  const p = n.valores.protPartes, vistos = conv.noite?.vistos || [], etapas = { semCartao: semCartao(conv), semBoleto: semAvalista(conv) || !p?.p1entrada };
  // Escolheu 6 ou 12 boletos: segue para a pergunta da restrição no nome, como no fim do orçamento. Escolheu o cartão: convida para agendar
  const plano = k => { const id = noitePasso('pgboleto', vistos); return etapas.semBoleto ? verBoleto() : { estado: { ...c, ...etapas, p: 'caropartesboleto', plano: `no boleto, com entrada de ${curto(p.p1entrada)} + ${k} boletos de ${curto(p[k === 6 ? 'p1em6' : 'p1em12'])}` }, id, partes: noiteMensagem(n, id, vistos, true) }; };
  const noCartao = () => { const cartao1 = curto(p.cartao1[12].parcela); return { estado: { ...c, ...etapas, p: 'caropartescartao1', cartao1, plano: 'no cartão, em ' + cartao1 }, id: 'pgcartao', partes: noiteMensagem(n, 'pgcartao', vistos, true) }; };
  const verCartao = (e, k = 12) => p['cartao' + e][k] ? vai('caropartescartao' + e, { ...etapas, ...(e === 2 ? { boleto2: false } : {}), ['cartao' + e]: curto(p['cartao' + e][k].parcela) }) : null;
  const verBoleto = () => semAvalista(conv) ? vai('caropartessemboleto', { ...etapas, plano: '' }) : p.p1entrada ? vai('caropartesboleto', etapas) : null;
  const verBoleto2 = () => semAvalista(conv) ? vai('caropartessemboleto', { ...etapas, plano: '' }) : p.p2entrada ? vai('caropartesboleto2', { ...etapas, boleto2: true }) : null;
  const verParcelado = () => etapas.semBoleto ? etapas.semCartao ? vai('caropartessemboleto', { ...etapas, plano: '' }) : verCartao(1) : etapas.semCartao ? verBoleto() : vai('caropartesparcelado', { ...etapas, cartao1: curto(p.cartao1[12].parcela) });
  if (!p && ['em6', 'em12', 'nocartao', 'parcelado', 'partes'].includes(b)) return null; // tiraram as etapas do quadro
  if (/^vezes/.test(b || '') && !n.valores.protocolo) return null;
  if (c.p === 'caromaisvezesnao' && b === 'encerrar') return ate({ estado: { ...c, fim: 'encerrou' }, encerra: true });
  if (b) return { vezesmais: outroValor, vezesquadro: noQuadro, continuar: () => comparou ? seguirComparado() : c.p === 'caropesquisar' ? null : vai(c.p), pesquisar, em6: () => plano(6), em12: () => plano(12), nocartao: noCartao, parcelado: verParcelado, partes: () => vai('caropartes2', etapas), sempartes: encerrar, cartao: () => vai('caroparcela', { forma: 'cartao' }), boleto: () => pedirEntrada({ forma: 'boleto' }), tem: () => vai('carovalores'), temfoto: () => vai('carofoto'), semfoto: semFoto, achei, naotem: () => pedirEntrada(), mais1: () => aceitar(0), mais2: () => aceitar(1), maisnao: () => vai('caroentrada'), entrada: () => vai('caroentrada'), entradaok: () => depois({}), parcela: () => vai('caroparcela'), ok: () => fim(), ver, encerrar: sair }[b]?.() || null;
  const ult = (conv.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed').pop(), t = norm(msg.texto);
  if (msg.tipo === 'text' && !msg.botao && ult?.lembrete && (ult.botoes || []).includes('Continuar') && /^((sim|oi|ola|opa|estou|to|tou|aqui|quero|continuar|pode|vamos|ainda|boa tarde|boa noite|bom dia) ?)+$/.test(t)) return comparou ? seguirComparado() : c.p === 'caropesquisar' ? null : vai(c.p); // "você ainda está aí?" "estou"
  if (['image', 'document'].includes(msg.tipo)) return c.p === 'caropesquisar' && ['caropesquisar', 'carotchau'].includes(ult?.noite) || ['caro', 'caroencerrar', 'carovalores', 'carotemfoto', 'carofoto'].includes(c.p) ? mandou({ foto: true }) : null;
  if (msg.tipo === 'text' && !msg.botao && ['caropartes', 'caropartesnome'].includes(ult?.noite) && /\b(como (que )?(e|funciona|seria|faz)|explic\w+|quero saber)\b/.test(t)) return p ? vai('caropartes2', etapas) : null;
  if (msg.tipo === 'text' && !msg.botao && p && nasPartes(conv) && t.length <= 120) {
    const r = etapasFala();
    if (r !== undefined) return r;
  }
  // Pergunta de pagamento na oferta em duas etapas. null: quem responde é o doutor (desconto, débito, garantia de preço, as duas etapas juntas, prazo que não existe); undefined: não falou disso.
  // O total no cartão ou no boleto só sai quando ele pergunta (Dr. Cádes, 25/12/2026)
  function etapasFala() {
    const nega = SEM_CARTAO.test(t), cartao = !nega && CARTAO.test(t), boleto = BOLETO.test(t), primeira = PRIMEIRA.test(t), segunda = SEGUNDA.test(t), total = falaDeTotal(t), onde = c.p.replace('caropartes', '');
    const vezes = Number(/\b(\d{1,2}) ?(?:x|vezes|parcelas|boletos)\b/.exec(t)?.[1] || 0), entrada = /\bentrada\b/.test(t), comBotoes = (id, fim, x) => { const estado = { ...c, ...etapas, ...x, p: fim }, partes = caroPartes(n, id, estado).partes; partes.push({ interativo: { texto: partes.pop().texto, botoes: caroPartes(n, fim, estado).partes.pop().interativo.botoes } }); return { estado, id: fim, partes }; };
    if (futuroDa2a(t) && ult?.noite !== 'caropartesfuturo') return vai('caropartesfuturo', etapas); // insistiu: o doutor responde
    if (/\b(desconto|debito)\b/.test(t) || precoFuturo(t)) return null;
    if (['caropartesparcelado', 'caropartesboleto'].includes(ult?.noite) && !/\?/.test(t) && !total) { // está escolhendo
      const dito = t.replace(/[.,]/g, '').replace(/\b(quero|prefiro|pode ser|fico com|melhor|de credito|em|de|o|a|no|na|os|as|parcelas)\b/g, ' ').replace(/ +/g, ' ').trim(), k = /^(?:boletos? )?(6|12|seis|doze)(?: ?x| vezes)?(?: boletos?)?$/.exec(dito)?.[1];
      if (ult.noite === 'caropartesparcelado' && /^cartao( 12 ?(x|vezes))?$/.test(dito)) return noCartao();
      if (k && (boleto || ult.noite === 'caropartesboleto')) return plano(/^(6|seis)$/.test(k) ? 6 : 12);
    }
    if (primeira && segunda && (cartao || boleto || total || PARCELAR.test(t))) return null;
    const da2a = segunda || /^(cartao|boleto)2$/.test(onde) && !primeira; // continua falando da 2ª etapa
    if (da2a && cartao && boleto) return null;
    const falou = nega || cartao || boleto || entrada || total || PARCELAR.test(t);
    if (!falou || total && !cartao && !boleto && !viuParcelas(conv)) return undefined;
    const alvo = da2a ? !cartao && (boleto || nega || entrada || onde === 'boleto2' || etapas.semCartao) ? 'boleto2' : 'cartao2' : cartao && boleto || nega && !boleto ? 'parcelado' : boleto || entrada && !cartao ? 'boleto' : cartao || onde === 'cartao1' ? 'cartao1' : onde === 'boleto' && total ? 'boleto' : 'parcelado';
    if (/^cartao/.test(alvo)) {
      const e = Number(alvo.slice(-1)), k = vezes || total && Number(/^\d+/.exec(c[alvo] || '')?.[0]) || 12, x = p[alvo][k];
      return !x ? null : total ? comBotoes('caropartestotalcartao', 'caropartes' + alvo, { [alvo]: curto(x.parcela), etapa: e + 'ª', pcartao: curto(x.parcela), ptotal: curto(x.total) }) : verCartao(e, k);
    }
    if (alvo === 'boleto2') return total && p.p2entrada && !semAvalista(conv) ? comBotoes('caropartestotalboleto2', 'caropartesboleto2', { boleto2: true }) : verBoleto2();
    if (alvo === 'boleto') return total && !etapas.semBoleto ? comBotoes('caropartestotalboleto', 'caropartesboleto') : verBoleto();
    return total && !etapas.semBoleto && !etapas.semCartao ? comBotoes('caropartestotalparcelado', 'caropartesparcelado', { cartao1: curto(p.cartao1[12].parcela), pcartao: curto(p.cartao1[12].parcela), ptotal: curto(p.cartao1[12].total) }) : verParcelado();
  }
  if (msg.tipo === 'text' && !msg.botao && p && nasPartes(conv) && !viuParcelas(conv) && !precoFuturo(t) && t.length <= 90 && (falaDeTotal(t) || /\b(quanto|valor|preco)\b.*\bas duas\b/.test(t))) { const partes = caroPartes(n, 'caropartestotal').partes; partes.push({ interativo: { texto: partes.pop().texto, botoes: caroPartes(n, 'caropartes2', { ...c, ...etapas }).partes.pop().interativo.botoes } }); return { estado: { ...c, ...etapas }, id: 'caropartes2', partes }; }
  if (msg.tipo !== 'text' || msg.botao || !t || t.length > (c.p === 'carovalores' ? 600 : 200) || /\?/.test(t) && !(c.p === 'caromaisvezes' && caroValor(msg.texto))) return null;
  const nota = () => [c.nota, String(msg.texto).replace(/\s+/g, ' ').trim()].filter(Boolean).join(' / ').slice(0, 400), temNumero = /\d{2}/.test(t) || !!caroValor(msg.texto); // valores do outro orçamento, com as palavras dele
  const valor = caroValor(msg.texto), naVez = /^caro/.test(ult?.noite || '');
  if (!naVez && !(ult?.noite === 'ia' && valor && t.length <= 25)) return null; // a conversa já está em outro assunto
  if (c.p === 'caromaisvezesnao' && PUXADO.test(t) && !valor) return ult?.noite === 'caromaisvezesate' ? null : ate();
  if (/\b(encerrar|desisti\w*|nao quero mais|(nao tenho|sem) interesse)\b/.test(t)) return sair();
  // Escreveu algo que não é um valor: pede de novo uma vez; depois segue sem ele
  const outraVez = seguir => c.denovo ? seguir() : { estado: { ...c, denovo: 1 }, ...caroPartes(n, c.p === 'caroparcela' ? 'carovalorparcela' : 'carovalorentrada'), id: c.p };
  switch (c.p) {
    case 'caropartes':
    case 'caropartesnome':
      return NAO.test(t) ? encerrar() : SIM.test(t) || /^(pode|vamos|bora|manda)\b/.test(t) ? vai('caropartes2', etapas) : null;
    case 'caroencerrar':
      if (/^(nao|n|nn)( quero| obrigad[oa]| precisa)*$/.test(t)) return encerrar();
      if ((ult?.botoes?.length && /^(sim|quero|pode ser)( (sim|quero))*$/.test(t) || /\bcontra ?proposta\b/.test(t)) && !/\bnao\b/.test(t)) return vai('carovalores');
      if (/\bnao (tenho|fiz|peguei)\b.*\borcamento\b/.test(t)) return achei();
      if (/\borcamento\b/.test(t) && MAIS_BARATO.test(t) || /^(sim )?(ja )?tenho( sim)?$/.test(t)) return temNumero ? vai('carotemfoto', { nota: nota() }) : vai('carovalores');
      if (/^((nao gostei|achei ruim|foi|so|a|o|da|do) )*(formas? de (pagamento|pagar)|pagamento|parcelamento|parcelas?)( (ruim|alta|altas|pesad[oa]s?))?$/.test(t)) return vai('caroforma'); // o que pesou foi a forma de pagamento
      return TEXTO.test(t) || /^(ruim|(achei )?(ruim|alto)|nao (ficou|gostei|achei)( bo[ma])?|((nao gostei|foi) )?(o |do )?(preco|valor)( (ruim|alto))?)$/.test(t) ? achei() : null;
    case 'caropesquisar': // foi pesquisar e voltou
      if (/\bnao\b/.test(t) && !TEXTO.test(t)) return null;
      if (temNumero && !/\b(entrada|parcel\w*)\b/.test(t)) return vai('carotemfoto', { nota: nota() });
      return MAIS_BARATO.test(t) || /^(ja )?(tenho|fiz|consegui|peguei)( (um|outro|o))* orcamentos?\b/.test(t) ? vai('carovalores') : TEXTO.test(t) || /\bnegociar\b/.test(t) ? pedirEntrada() : null;
    case 'caro':
      if (c.cmp) { // não fizemos uma pergunta de sim ou não: vale o que ele escreveu
        const limpo = t.replace(/[.,]+/g, ' ').replace(/ +/g, ' ').trim();
        if (/\bnao (tenho|fiz|peguei)\b|\b(negoci\w+|desconto|condic\w+ melhor|melhorar)\b/.test(t)) return pedirEntrada();
        if (/\b(ja |tambem )?(tenho|fiz|peguei|recebi)\b.*\borcamentos?\b|^(ja |sim )*tenho( sim)?$/.test(t) || MAIS_BARATO.test(t)) return temNumero ? vai('carotemfoto', { nota: nota() }) : vai('carovalores');
        if (/\b(pesquisar|pesquisando|comparar|procurar|(outros|mais) orcamentos?|outros lugares|outras clinicas|vou (ver|verificar|olhar|pensar|analisar|falar|conversar)|(te|lhe) (aviso|falo|chamo|retorno)|qualquer coisa|(eu )?(volto|retorno)|mais tarde|depois)\b/.test(t) || /^nao (muito )?obrigad[oa]\b/.test(limpo) || /^((ta|esta|tudo) )?(sim|ok|bom|bem|certo|beleza|blz|entendi|combinado|obrigad[oa]|muito obrigad[oa]|valeu)( (ok|entendi|obrigad[oa]|muito obrigad[oa]|valeu|ta bom|ta certo|pela atencao))*$/.test(limpo)) return pesquisar();
        return TEXTO.test(t) || NAO.test(t) ? pedirEntrada() : null;
      }
      if (NAO.test(t) || /\bnao (tenho|fiz)\b/.test(t)) return pedirEntrada();
      return !SIM.test(t) ? null : temNumero ? vai('carotemfoto', { nota: nota() }) : vai('carovalores');
    case 'carovalores':
      if (temNumero) return vai('carotemfoto', { nota: nota() });
      if (/\b(amanha|depois|outro dia|mais tarde)\b/.test(t)) return null; // conta outro dia: a IA marca quando chamar
      if (/\bnao (tenho|fiz|peguei)\b/.test(t) && !/\b(foto|arquivo|aqui)\b/.test(t)) return pedirEntrada(); // não tem outro orçamento
      return /\bnao (sei|lembro|me lembro|recordo)\b/.test(t) || c.denovo ? vai('carotemfoto') : { estado: { ...c, denovo: 1 }, ...caroPartes(n, 'carovaloresdenovo'), id: 'carovalores' };
    case 'carotemfoto':
      if (temNumero) return { estado: { ...c, nota: nota() }, id: 'carotemfoto', partes: [] }; // completou os valores em outra mensagem: a pergunta da foto continua valendo
      if (NAO.test(t) || /\bnao (tenho|achei|encontrei|consegui|consigo|guardei|peguei)\b/.test(t)) return semFoto();
      return SIM.test(t) ? vai('carofoto') : null;
    case 'carofoto':
      if (valor) return mandou({ nota: nota() }); // escreveu quanto ficou no outro lugar
      if (/\b(amanha|depois|outro dia|mais tarde|semana|segunda|terca|quarta|quinta|sexta|sabado|domingo)\b/.test(t)) return null; // manda outro dia: a IA marca quando chamar
      if (/^(nao|n|nn)$|\b(nao (tenho|fiz|achei|encontrei|consegui|consigo|guardei|peguei)|sem orcamento|perdi|joguei fora)\b/.test(t)) return semFoto(); // não tem: vale o que ele disse, ou pergunta a entrada e a parcela
      return !c.aguardo && (SIM.test(t) || /^(ta( bom| bem)?|beleza|blz|combinado|perai?|calma|um (momento|minuto|instante)|so um (momento|minuto|instante)|ja (te )?(mando|envio)|(eu )?vou (te )?(mandar|enviar|procurar|ver|achar|pegar)|estou procurando|to procurando)\b/.test(t)) ? { estado: { ...c, aguardo: true }, id: 'carofoto', partes: [{ texto: 'Combinado, fico no aguardo!' }] } : null;
    case 'caroforma':
      return /\bcart(ao|oes)\b|\bcredito\b/.test(t) ? vai('caroparcela', { forma: 'cartao' }) : /\b(boletos?|carne|promissorias?)\b/.test(t) ? pedirEntrada({ forma: 'boleto' }) : null;
    case 'caromais': {
      const i = ENTRADAS_MAIORES.findIndex((e, k) => valor === e || valor === caroValor(condicaoMaior(n, k).split(' de ').pop())), nega = NAO.test(t) || /\b(nenhuma?|nao (consigo|posso|tenho|da|cabe|fica))\b/.test(t);
      if (nega && !valor) return vai('caroentrada');
      if (valor && (nega || i < 0)) return /\b(parcelas?|por mes|mensa\w+)\b/.test(t) ? vai('caroentrada', { parcela: valor }) : vai('caroentradaok', { entrada: valor });
      if (i >= 0) return aceitar(i);
      if (/\b(primeira|1a)\b/.test(t)) return aceitar(0);
      if (/\b(segunda|2a|ultima)\b/.test(t)) return aceitar(1);
      return TEXTO.test(t) ? vai('caroentrada') : SIM.test(t) && !c.denovo ? { estado: { ...c, denovo: 1 }, id: 'caromais', partes: [{ interativo: { ...caroPartes(n, 'caromais').partes.pop().interativo, texto: 'Qual delas fica melhor para você?' } }] } : null;
    }
    case 'caroentrada':
      if (valor) return vai('caroentradaok', { entrada: valor });
      return SEM.test(t) ? vai('caroentradaok', { entrada: 0 }) : outraVez(() => vai('caroparcela', { entrada: undefined }));
    case 'caroentradaok':
      if (valor) return vai('caroentradaok', { entrada: valor });
      return NAO.test(t) ? vai('caroentrada') : SIM.test(t) ? depois({}) : null;
    case 'caroparcela':
      return valor ? c.entrada === undefined ? fim({ parcela: valor }) : vai('caroconfirma', { parcela: valor }) : outraVez(() => fim());
    case 'caroconfirma':
      if (SIM.test(t)) return fim();
      if (/entrada/.test(t)) return valor ? vai('caroconfirma', { entrada: valor }) : vai('caroentrada');
      if (/parcela/.test(t)) return valor ? vai('caroconfirma', { parcela: valor }) : vai('caroparcela');
      return NAO.test(t) ? vai('caroentrada') : null;
    case 'caromaisvezes':
    case 'caromaisvezesnao': {
      const q = n.valores.protocolo, naoDa = /\b(nao (tenho|consigo|posso|da|teria)|so (tenho|consigo|posso)|no maximo|nada|sem entrada)\b/.test(t) || NAO.test(t);
      if (new RegExp(`\\b(${q?.vezes}|dezoito)\\b`).test(t)) return !valor || valor === q.minima ? noQuadro() : null; // fica no prazo do quadro
      if (valor > q?.minima) return fim({ entrada: valor });
      if (c.p === 'caromaisvezesnao') return valor === q?.minima ? noQuadro() : (naoDa || TEXTO.test(t)) && ult?.noite !== 'caromaisvezesate' ? ate() : null; // já ouviu que não dá
      // Só até a entrada do quadro: não leva a proposta para o doutor (Dr. Cádes, 27/12/2026)
      return valor || naoDa || c.denovo ? vai('caromaisvezesnao') : { estado: { ...c, denovo: 1 }, ...caroPartes(n, 'caromaisvezesdenovo', c), id: c.p };
    }
    case 'carofim':
      return NAO.test(t) ? sair() : SIM.test(t) || /\b(veja|ver|passa)\b/.test(t) ? ver() : null;
  }
  return null;
}
// O que ele pediu, em uma linha
const caroPedido = c => [c.forma === 'cartao' ? 'no cartão' : c.forma ? 'no boleto' : '', c.entrada === undefined ? '' : c.entrada ? 'entrada de ' + curto(reais(c.entrada)) : 'sem entrada', c.parcela ? 'parcela de ' + curto(reais(c.parcela)) : '', c.vezes ? `em ${c.vezes} vezes` : '', c.foto ? 'mandou outro orçamento' : '', c.nota ? `outro orçamento: "${c.nota}"` : ''].filter(Boolean).join(', ') || 'não disse valores';
// Para o doutor decidir: o boleto de hoje e os prazos maiores que a conta da clínica já permite (juros e tarifa embutidos)
function caroOpcoes(n, quanto, c = {}) {
  // Pediu mais boletos do que o quadro: a parcela sai da mesma conta de juros, só para o doutor ver
  const pedido = c.vezes && c.entrada && n.valores.protocolo?.parcelaDe(c.entrada, c.vezes);
  if (quanto.c === 't' || c.vezes) { const p = n.valores.protocolo; return p ? curto(`${pedido > 0 ? `Pela conta de juros da clínica: ${c.vezes} boletos de R$ ${pedido.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.')}. ` : ''}Protocolo, por arcada: ${p.total} no Pix, ${p.parcela} no cartão ou entrada ${p.entrada} + ${p.boletos}`) : 'Protocolo'; }
  const q = quanto.q || 1, b = k => n.valores.boletoPara(q, k, 0, quanto.c), hoje = b(quanto.c ? 0 : 6), max = (quanto.c ? n.valores.partes[quanto.c] : n.valores.porImplantes)[q]?.max || 0;
  if (!hoje) return `${q} implantes`;
  const maiores = [8, 10, 12, 18].filter(k => k <= max).map(b).filter(x => x && x.boletos !== hoje.boletos).map(x => x.boletos.replace(/ boletos? de /, 'x '));
  return curto(`${q === 1 ? '1 implante' : q + ' implantes'}: entrada ${hoje.entrada} + ${hoje.boletos}${maiores.length ? `. Mais prazo, mesma entrada: ${maiores.join(', ')}` : ''}`);
}
module.exports = { caroComparar, maisVezesAte, caroMaisVezes, abrirMaisVezes, entradaParcelada, parcelaDoTexto, caroEntrada, caroAbrirEntrada, minimaDe, caroUltimoCaso, caroBotoes, caroInicio, caroPode, caroAchou, caroValor, caroAbrir, caroEscolha, caroSeguir, caroPendente, caroPedido, caroOpcoes };
