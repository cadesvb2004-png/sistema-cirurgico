// Perguntas iniciais do lead novo (atendimento automático): o que precisa, se já tem exame e onde mora.
// A data de nascimento saiu daqui em 25/12/2026 (muita gente parava nela): é pedida com o nome, só no pedido da panorâmica.
// Só lógica, sem rede. Textos em /atendimento-madrugada.json (ids pf...); as respostas vão para lead.perfil e para a ficha.
// conv.noite.perfil = { v: 'botao' ou 'lista', q: pergunta em aberto ou 'fim', implante, exame, nascimento, cidade, ... }
// Teste combinado com o doutor em 24/12/2026: metade dos leads recebe as opções em botões e metade em lista (lead.perfil.v), para comparar.
const { nascimentoDe } = require('./dados-paciente.js');
const { retornoDito } = require('./retorno.js');

const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9$?]+/g, ' ').trim();
const emPartes = texto => String(texto || '').split(/\n\s*\n/).map(x => x.trim()).filter(Boolean);

// Botões até 20 letras; na lista, título até 24 e explicação até 72. São no máximo 3 botões, por isso "boca toda" vem num segundo toque
const OPCOES = {
  um: { t: 'Um implante', r: 'Um implante' },
  mais: { t: 'Mais de um implante', r: 'Mais de um implante' },
  boca: { t: 'Boca toda', lista: 'Implante na boca toda', r: 'Implante na boca toda' },
  ja: { t: 'Já tenho o implante', r: 'Já tem o implante' },
  alguns: { t: 'Alguns dentes', r: 'Mais de um implante' },
  sodente: { t: 'Só o dente', d: 'Colocar o dente em cima do implante que já tenho', r: 'Já tem o implante, quer só o dente' },
  outro: { t: 'Outro implante', d: 'Fazer mais um implante', r: 'Já tem implante, quer fazer outro' },
  pan: { t: 'Tenho raio-X', d: 'Panorâmico, da boca toda', r: 'Tem raio-X' },
  tomo: { t: 'Tenho tomografia', r: 'Tem tomografia' },
  sem: { t: 'Não tenho exame', r: 'Não tem exame' },
  naosei: { t: 'Não sei', r: 'não sabe' },
  ...Object.fromEntries(Array.from({ length: 9 }, (_, i) => ['q' + (i + 2), { t: `${i + 2} implantes` }]))
};
const PERGUNTAS = {
  pfimplante: { campo: 'implante', botao: ['um', 'mais', 'ja'], lista: ['um', 'mais', 'boca', 'ja'] },
  pfmais: { campo: 'implante', botao: ['alguns', 'boca'], lista: ['alguns', 'boca'] },
  pfquantos: { campo: 'quantos', botao: ['naosei'], lista: ['q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8', 'q9', 'q10', 'naosei'] }, // nos botões, escreve o número
  pfja: { campo: 'implante', botao: ['sodente', 'outro'], lista: ['sodente', 'outro'] },
  pfexame: { campo: 'exame', botao: ['pan', 'tomo', 'sem'], lista: ['pan', 'tomo', 'sem'] },
  pfcidade: { campo: 'cidade' }
};
const NOMES = { implante: 'precisa de', quantos: 'quantidade', exame: 'exame', nascimento: 'nascimento', cidade: 'mora em' };

// Cidades do DF e do Entorno, com os jeitos comuns de escrever
const CIDADES = [['Plano Piloto', 'plano piloto', 'plano'], ['Asa Norte'], ['Asa Sul'], ['Águas Claras'], ['Arniqueira', 'arniqueiras'], ['Brazlândia'], ['Candangolândia'], ['Ceilândia', 'ceilandia norte', 'ceilandia sul', 'cei', 'p sul', 'p norte', 'setor o'],
  ['Cruzeiro'], ['Estrutural', 'cidade estrutural'], ['Fercal'], ['Gama'], ['Guará', 'guara 1', 'guara 2', 'guara i', 'guara ii'], ['Itapoã', 'itapoa parque'], ['Jardim Botânico'], ['Lago Norte'], ['Lago Sul'], ['Núcleo Bandeirante', 'bandeirante'],
  ['Octogonal'], ['Paranoá', 'paranoa parque'], ['Park Way'], ['Planaltina', 'arapoanga', 'arapoangas', 'mestre d armas'], ['Recanto das Emas', 'recanto'], ['Riacho Fundo II', 'riacho fundo 2'], ['Riacho Fundo'], ['Samambaia', 'samambaia norte', 'samambaia sul'], ['Santa Maria'],
  ['São Sebastião'], ['SIA'], ['Sobradinho II', 'sobradinho 2'], ['Sobradinho', 'sobradinho 1'], ['Sol Nascente', 'por do sol'], ['Sudoeste'], ['Taguatinga', 'taguatinga norte', 'taguatinga sul', 'tagua'], ['Varjão'], ['Vicente Pires'], ['Noroeste'], ['Vila Planalto'],
  ['Planaltina de Goiás', 'planaltina go', 'planaltina goias', 'brasilinha'], ['Valparaíso de Goiás', 'valparaiso'], ['Novo Gama', 'pedregal'], ['Luziânia', 'jardim inga'], ['Cidade Ocidental', 'ocidental'], ['Águas Lindas de Goiás', 'aguas lindas'],
  ['Santo Antônio do Descoberto', 'santo antonio'], ['Formosa'], ['Cristalina'], ['Padre Bernardo'], ['Alexânia'], ['Unaí'], ['Goiânia'], ['Anápolis'], ['Brasília', 'bsb']]
  .flatMap(([nome, ...outros]) => [nome, ...outros].map(x => ({ nome, p: norm(x).split(' ') }))).sort((a, b) => b.p.join(' ').length - a.p.join(' ').length);
// Quantas letras mudam de uma palavra para a outra
function distancia(a, b) {
  let ant = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const at = [i];
    for (let j = 1; j <= b.length; j++) at[j] = Math.min(ant[j] + 1, at[j - 1] + 1, ant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    ant = at;
  }
  return ant[b.length];
}
const parecida = (a, b) => a === b || b.length >= 5 && distancia(a, b) <= (b.length >= 8 ? 2 : 1);
function acharCidade(texto) {
  const p = norm(texto).replace(/\?/g, ' ').split(' ').filter(Boolean);
  for (const igual of [(a, b) => a === b, parecida]) { // primeiro o que está escrito certo
    let melhor = null;
    for (const c of CIDADES) for (let i = 0; i + c.p.length <= p.length; i++)
      if (c.p.every((x, j) => igual(p[i + j], x)) && (!melhor || i < melhor.i)) melhor = { i, nome: c.nome };
    if (melhor) return melhor.nome;
  }
  return '';
}
const CONVERSA = /^(oi+|ola|ok|okay|sim|nao|bom dia|boa tarde|boa noite|obrigad[oa]|ta|ta bom|certo|beleza|blz|tudo bem|como assim|por ?que|pra que|nao sei|quero|valor|preco)$/;
function lerCidade(texto) {
  const achou = acharCidade(texto);
  if (achou) return achou;
  // Lugar que não está na lista: guarda como a pessoa escreveu
  const t = String(texto).replace(/[.!]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(eu )?(moro|resido|sou)( aqui)? (em|no|na|de|do|da) /i, '');
  if (t.length < 3 || t.length > 40 || /[?\d$]/.test(t) || CONVERSA.test(norm(t)) || t.split(' ').length > 5 || /\b(quanto|custa|quero|preciso|implante|dente|valor|preco|nao)\b/.test(norm(t))) return '';
  return t.toLowerCase().replace(/(^|[\s-])(?!(?:de|da|do|das|dos|e)\s)(\p{L})/gu, (x, a, b) => a + b.toUpperCase());
}

const NUM = 'dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|[2-9]|1\\d';
const BOCA = /\b(boca|arcada|dentes?) (toda|todos|inteira|completa|de cima|de baixo|superior|inferior)\b|\btodos (os )?(meus )?dentes\b|\b(toda|inteira) (a )?(boca|arcada)\b|\bprotocolo\b|\bdentadura\b/;
// Quantidade que ele escreveu: "4", "uns quatro", "acho que 3 implantes". Vazio se não disse
const EXTENSO = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12 };
const quantosDe = t => { const x = t.replace(/(\d)([a-z])/g, '$1 $2').replace(/\b(mais de|mais do que)( um| 1)?\b/g, ' ').match(/\b(\d{1,2}|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze)\b/)?.[1], q = Number(x) || EXTENSO[x] || 0; return q >= 1 && q <= 32 ? String(q) : ''; };
const LER = {
  pfimplante(t) {
    if (/\bja (tenho|fiz|coloquei|botei)\b( \w+){0,3} (implantes?|pinos?)\b|\b(so|apenas|somente) (a |o )?(coroa|protese)\b/.test(t) || /^ja tenho$/.test(t)) return 'ja';
    if (BOCA.test(t)) return 'boca';
    if (new RegExp(`\\b(${NUM}|varios|varias|alguns|muitos) (implantes?|dentes?)\\b`).test(t) || new RegExp(`^(sao |preciso de |quero |uns )?(${NUM}|varios|alguns)$`).test(t)) return 'alguns';
    if (/^(preciso de |quero )?mais de (um|1)\b/.test(t)) return 'mais';
    if (/^((quero|preciso( de)?|um|e|seria|so) )*(implante )?unitario$/.test(t)) return 'um';
    if (/^((e|so|apenas|somente|preciso( de)?|quero|fazer|seria|de) )*(um|uma|1|unico)( (so|implante|dente|unico|mesmo))*$/.test(t)) return 'um';
    return '';
  },
  pfmais: t => BOCA.test(t) || /^(toda|tudo|todos|inteira|a boca)$/.test(t) ? 'boca' : new RegExp(`\\b(alguns|poucos|varios|${NUM})\\b`).test(t) ? 'alguns' : '',
  pfquantos: t => quantosDe(t) || (/\bnao\b|\bsei la\b|\bnem ideia\b/.test(t) ? 'naosei' : ''),
  pfja: t => /\b(outr[oa]|mais um|novo)\b/.test(t) ? 'outro' : /\b(so|apenas|dente|coroa|protese|em cima)\b/.test(t) ? 'sodente' : '',
  pfexame(t) { // "tenho" e "não" só valem sozinhos ou falando de exame: "tenho diabetes" não é resposta
    const exame = /\b(tomografia|raio|raios|rx|panoramic[oa]|radiografia|exames?)\b/.test(t);
    const feito = /\bja (tenho|fiz|tirei|tem)\b|\b(fiz|tirei|vou (te )?(enviar|mandar))\b/.test(t) && !/\b(nao|nunca|nem)\b/.test(t);
    if (exame && !feito && /\bsem\b|\b(preciso|precisando|precisava|quero|queria|gostaria|falta|fazer|pedido)\b/.test(t) && !/\b(enviar|mandar)\b/.test(t) || /^(eu )?(ainda )?(preciso( fazer)?|(quero|vou) fazer)( (um|de um|dele))?$/.test(t)) return 'sem'; // "sem raio x", "preciso de um raio-x"
    if (exame && /^((o|um|uma|de|do|da|e|exame|raio|raios|rx|x|panoramic[oa]|radiografia|tomografia|dental|dente|dentes|boca|toda) ?)+$/.test(t)) return 'confirmar'; // só o nome do exame: não dá para saber se ele tem ou se precisa
    if (/\btomografia\b/.test(t) && !/\b(nao|nem)( \w+){0,3} tomografia\b/.test(t)) return 'tomo';
    if (exame && /\b(nao|nunca|nenhum|ainda|nem)\b/.test(t) || /^(n|nn|nao|nunca|nenhum|ainda nao|(eu )?(ainda )?nao (tenho|fiz)( ainda| nada| nenhum| nao)?|tenho nao)$/.test(t)) return 'sem';
    return exame || /^(s|ss|sim|tenho|tenho sim|sim tenho|ja tenho|os dois|tenho os dois)$/.test(t) ? 'pan' : '';
  }
};
const PULAR = /\b(nao (quero|vou|gostaria de) (informar|falar|dizer|responder|passar)|prefiro nao)\b/;

const perfilNovo = wa => ({ v: Number(String(wa).slice(-1)) % 2 ? 'lista' : 'botao', q: 'pfimplante', em: Date.now() });
const aberto = p => !!p?.q && p.q !== 'fim';
const perfilFechar = p => { if (aberto(p)) p.q = 'fim'; }; // para de perguntar: a conversa segue livre

// Conversas de antes de 25/12/2026 que ficaram na data de nascimento passam para a próxima pergunta
const semNasc = p => { if (p.q !== 'pfnasc') return false; p.q = 'pfcidade'; p.t = 0; return true; };
// A pergunta em aberto, pronta para o enviar(). A primeira vai com a explicação; repetida, só a pergunta
function perguntar(n, p) {
  semNasc(p);
  const partes = emPartes(n.mensagens.find(m => m.id === p.q).texto), op = PERGUNTAS[p.q][p.v];
  const texto = partes[partes.length - 1], antes = p.viu === p.q ? [] : partes.slice(0, -1).map(x => ({ texto: x }));
  p.viu = p.q;
  if (!op) return [...antes, { texto }];
  if (p.v === 'botao') return [...antes, { interativo: { texto, botoes: op.map(o => ({ id: 'p|' + o, t: OPCOES[o].t })) } }];
  return [...antes, { interativo: { texto, lista: { botao: 'Escolher', itens: op.map(o => ({ id: 'p|' + o, t: OPCOES[o].lista || OPCOES[o].t, ...(OPCOES[o].d ? { d: OPCOES[o].d } : {}) })) } } }];
}
// Guarda a resposta e passa para a próxima pergunta
function guardar(p, q, valor, grava) {
  const campo = PERGUNTAS[q].campo;
  if (campo === 'quantos' && /^q\d+$/.test(valor)) valor = valor.slice(1);
  if (campo === 'quantos' && valor === '1') { p.implante = grava.implante = 'um'; valor = ''; }
  if (valor) { p[campo] = grava[campo] = valor; }
  if (campo === 'implante' && !['mais', 'alguns'].includes(valor)) { delete p.quantos; if (valor) grava.quantos = ''; } // mudou de ideia
  if (q !== p.q) return;
  p.t = 0;
  if (q === 'pfquantos' && p.volta) { p.q = p.volta; delete p.volta; return; } // corrigiu a quantidade mais adiante: continua de onde estava
  p.q = q === 'pfimplante' && valor === 'mais' && p.v === 'botao' ? 'pfmais' : q === 'pfimplante' && valor === 'ja' ? 'pfja' : valor === 'sodente' ? 'fim'
    : ['mais', 'alguns'].includes(valor) && !p.quantos ? 'pfquantos' : ['implante', 'quantos'].includes(campo) ? 'pfexame' : q === 'pfexame' ? 'pfcidade' : 'fim';
}
const jaDisse = (p, t, grava) => { const q = quantosDe(t); if (Number(q) > 1) p.quantos = grava.quantos = q; }; // "quero 3 implantes": não pergunta quantos
function terminar(n, p) {
  if (p.implante === 'sodente') return { id: 'socoroa', partes: emPartes(n.mensagens.find(m => m.id === 'socoroa').texto).map(texto => ({ texto })) };
  const q = Number(p.quantos) || (p.implante === 'um' ? 1 : 0), simulacao = p.implante !== 'boca' && q ? n.simulacaoDe(q) : '';
  const fecho = texto => { const partes = emPartes(texto), fim = partes.pop(); return { id: 'pfsimulacao', partes: [...partes.map(x => ({ texto: x })), { interativo: { texto: fim, botoes: ['comecar', 'local', 'como'].map(a => ({ id: 'n|' + a, t: n.botoes[a] })) } }] }; };
  if (simulacao) return fecho(simulacao); // já sabemos quantos: passa os preços do quadro para essa quantidade
  if (p.implante === 'boca' && n.simulacaoProtocolo) return fecho(n.simulacaoProtocolo);
  const boca = p.implante === 'boca' || q > 1, id = boca ? 'pffimboca' : 'pffim', partes = emPartes(n.mensagens.find(m => m.id === id).texto), texto = partes.pop();
  if (q > 1) partes.forEach((x, i) => { partes[i] = x.replace('Para a boca toda', `Para ${q} implantes`); });
  return { id, boca, partes: [...partes.map(x => ({ texto: x })), { interativo: { texto, botoes: (boca ? ['comecar', 'local', 'como'] : ['valor', 'local', 'como']).map(a => ({ id: 'n|' + a, t: n.botoes[a] })) } }] };
}
const perfilAbrir = (n, p) => seguir(n, p);
const seguir = (n, p) => aberto(p) ? { id: p.q, partes: perguntar(n, p) } : terminar(n, p);

// Mensagem do lead com as perguntas em andamento. Muda p (conv.noite.perfil) e devolve null quando não é resposta a elas, ou
// { id, partes, grava, boca }; partes = null: só guardou, o resto do atendimento responde
// Só confirma que entendeu a nossa explicação ("Entendir"): não é uma resposta, mas também não é algo que não entendemos
const CERTO = /^((ah|a|sim|ok|okay|ta|tudo|muito|agora|eu|que) )*(ok|okay|entend\w*|compreendi\w*|certo|bom|bem|beleza|blz|legal|joia|obrigad[oa]|valeu)( (obrigad[oa]|agora|entao|sim))?$/;
// A pergunta em aberto se responde tocando? (nome, data, cidade e o número de implantes, nos botões, ele escreve)
const tocar = p => !!PERGUNTAS[p.q][p.v] && !(p.q === 'pfquantos' && p.v === 'botao');
// Só cumprimentou ("Olá, boa tarde", "oi tudo bem?"), sem responder: { texto, perguntou } ou null
const OI = '(oi+e?|ola+|opa|alo|e ai|bom dia|boa tarde|boa noite)';
const SO_OI = new RegExp(`^((${OI}|lucas|doutor|dr|amig[oa]|(tudo|td) (bem|bom|certo)|como vai|(com|e) (voce|vc)) )+$`);
function cumprimentou(texto) {
  const t = norm(texto).replace(/[?$]/g, ' ').replace(/ +/g, ' ').trim(), perguntou = /\b((tudo|td) (bem|bom|certo)|como vai|e (voce|vc))\b/.test(t) && /\?|\be (voce|vc)\b/.test(norm(texto));
  if (!SO_OI.test(t + ' ') || !perguntou && !new RegExp(`\\b${OI}\\b`).test(t)) return null;
  const hora = /bom dia|boa tarde|boa noite/.exec(t)?.[0];
  return { texto: hora ? hora[0].toUpperCase() + hora.slice(1) : 'Oi', perguntou };
}
const tirarOi = t => t.replace(new RegExp(`^(${OI} )+`), '');
const INTERESSE = /^((sim|eu|ola|oi) )*((tenho|estou com|to com) (muito |sim )?interesse|(estou |to |fiquei )?(muito )?interessad[oa]|quero (sim|fazer|saber mais|muito))( sim)?$/;
// "Lucas meu nome adao" -> "Adao"
const nomeDito = t => { const x = /^(?:(?:oi|ola|lucas|bom dia|boa tarde|boa noite|o) )*(?:meu nome(?: e)?|me chamo) ([a-z]{3,14})\b/.exec(t)?.[1]; return x ? x[0].toUpperCase() + x.slice(1) : ''; };
// Escreveu algo de uma pergunta que já passou ("unitário", "na verdade são 3"): guarda o que ele disse e devolve o que entendemos, ou ''
function atrasada(p, texto, grava) {
  const t = tirarOi(norm(String(texto).replace(/^\s*n[aã]o\s*,/i, ''))).replace(/^((na verdade|alias|desculpa|desculpe|errei|corrigindo|ops|mas|quero dizer) )+| (na verdade|desculpa|desculpe)$/g, '').trim();
  if (!/[a-z]/.test(norm(texto)) || /\b(quanto|qto|valor|preco|custa)\b/.test(t)) return '';
  if (p.q === 'pfcidade' && /\b(tomografia|raio|raios|rx|panoramic[oa]|radiografia|exames?)\b/.test(t)) {
    const x = LER.pfexame(t);
    if (x && x !== 'confirmar') { guardar(p, 'pfexame', x, grava); return x === 'sem' ? 'não tem exame' : x === 'tomo' ? 'tem uma tomografia' : 'tem o raio-X'; }
  }
  const v = p.implante ? LER.pfimplante(t) : '';
  if (!v || v === 'ja') return '';
  const era = p.q, q = quantosDe(t);
  if (v === 'um' || v === 'boca') { guardar(p, 'pfimplante', v, grava); if (['pfmais', 'pfquantos', 'pfja'].includes(era)) p.q = 'pfexame'; return v === 'um' ? 'precisa de um implante unitário' : 'precisa de implante na boca toda'; }
  guardar(p, 'pfimplante', 'alguns', grava);
  jaDisse(p, t, grava);
  if (Number(q) > 1) return `precisa de ${q} implantes`;
  if (!p.quantos && era !== 'pfquantos') { p.volta = era; p.q = 'pfquantos'; } // falta saber quantos
  return 'precisa de mais de um implante';
}
// nome: primeiro nome do lead, ou '' quando o do perfil não serve
function perfilReceber(n, conv, msg, entendeu, nome = '') {
  const p = conv.noite?.perfil, grava = {};
  if (!p) return null;
  if (semNasc(p) && msg.tipo === 'text' && !msg.botao) { // estava parado na data: se mandar, guarda; se não, segue sem ela
    const data = nascimentoDe(msg.texto);
    if (data) { p.nascimento = grava.nascimento = data; return /\?/.test(msg.texto) ? { grava, partes: null } : { grava, ...seguir(n, p) }; }
  }
  const toque = /^p\|(\w+)$/.exec(msg.botao || '')?.[1];
  if (toque) {
    const q = PERGUNTAS[p.q]?.[p.v]?.includes(toque) ? p.q : Object.keys(PERGUNTAS).find(k => PERGUNTAS[k][p.v]?.includes(toque));
    if (!q) return { grava, partes: [] };
    const era = p.q;
    guardar(p, q, toque, grava);
    return era === q ? { grava, ...seguir(n, p) } : { grava, partes: [] }; // tocou de novo numa pergunta antiga: corrige a ficha, sem repetir nada
  }
  if (msg.botao === 'n|tenho' || msg.botao === 'n|naotenho') { p.exame = grava.exame = msg.botao === 'n|tenho' ? 'pan' : 'sem'; return { grava, partes: null }; }
  if (msg.botao || !aberto(p)) return null;
  if (['image', 'document'].includes(msg.tipo) && p.q === 'pfexame') {
    guardar(p, p.q, 'pan', grava);
    return { grava, partes: null }; // a resposta é a do arquivo, com a próxima pergunta no fim
  }
  if (msg.tipo !== 'text') return null;
  const t = norm(msg.texto), pergunta = /\?/.test(msg.texto), semMarca = tirarOi(t.replace(/\?/g, '').replace(/ +/g, ' ').trim());
  const ult = (conv.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed').pop(), nossaVez = ult?.segue && Date.now() - ult.em < 15000; // ainda estamos mandando mensagens
  if (retornoDito(msg.texto, Date.now())) return null; // "estou viajando, dia 26 falamos": não insiste nas perguntas, quem responde é a IA
  const oi = cumprimentou(msg.texto), chama = nomeDito(t);
  if (oi || chama || INTERESSE.test(semMarca)) {
    if (nossaVez) return null;
    let antes = [chama ? `Prazer, ${chama}!` : 'Que bom!'];
    if (oi) {
      antes = emPartes(n.mensagens.find(m => m.id === 'pfoi').texto.replace('{cumprimento}', oi.texto + (nome ? ', ' + nome : '')).replace('Tudo bem?', oi.perguntou ? 'Tudo bem sim, obrigado' : 'Tudo bem?'));
      if (!tocar(p)) antes = antes.slice(0, 1); // pergunta sem opções para tocar
    }
    return { id: p.q, grava, partes: [...antes.map(texto => ({ texto })), ...perguntar(n, p)] };
  }
  if (!pergunta && !nossaVez && t.length <= 60 && (p.q === 'pfcidade' ? !acharCidade(msg.texto) : p.q !== 'pfimplante' && !LER[p.q](semMarca))) {
    const entendido = atrasada(p, msg.texto, grava);
    if (entendido) {
      const antes = emPartes(n.mensagens.find(m => m.id === 'pfentendi').texto.replace('{entendido}', entendido));
      const partes = tocar(p) ? antes.map(x => p.v === 'lista' ? x.replace('aperte um dos botões abaixo', 'escolha uma das opções abaixo') : x) : antes.slice(0, 1);
      return { id: p.q, grava, partes: [...partes.map(texto => ({ texto })), ...perguntar(n, p)] };
    }
  }
  let valor = p.q === 'pfcidade' ? (pergunta ? acharCidade(msg.texto) : lerCidade(msg.texto)) : LER[p.q](semMarca);
  const outro = pergunta || entendeu && !(p.q === 'pfcidade' && ['regiao', 'local'].includes(entendeu)) && !(['pfimplante', 'pfquantos'].includes(p.q) && ['total', 'socoroa'].includes(entendeu) && valor && !/\b(quanto|qto|valor|preco|custa)\b/.test(t)) && !(p.q === 'pfexame' && ['tenho', 'naotenho'].includes(entendeu));
  if (valor === 'confirmar') { // escreveu "raio x": pergunta uma vez se já tem ou se precisa fazer
    if (!p.conf && !pergunta) {
      p.conf = true;
      const tem = /\btomografia\b/.test(t) && !/\b(raio|raios|rx)\b/.test(t) ? 'tomo' : 'pan';
      return { id: 'pfexamequal', grava, partes: [{ interativo: { texto: n.mensagens.find(m => m.id === 'pfexamequal').texto, botoes: [{ id: 'p|' + tem, t: 'Já tenho o exame' }, { id: 'p|sem', t: 'Preciso fazer um' }] } }] };
    }
    valor = '';
  }
  if (valor) {
    if (valor === 'alguns') jaDisse(p, semMarca, grava);
    guardar(p, p.q, valor, grava);
    return outro ? { grava, partes: null } : { grava, ...seguir(n, p) }; // respondeu e perguntou outra coisa: a pergunta dele vem primeiro
  }
  if (outro || t.length > 60 || nossaVez) return null;
  // Não deu para entender: pergunta mais uma vez e depois passa para a próxima
  p.t = (p.t || 0) + 1;
  if (p.t > 1 || PULAR.test(t)) { guardar(p, p.q, '', grava); return { grava, ...seguir(n, p) }; }
  if (CERTO.test(semMarca)) return { id: p.q, grava, partes: [{ texto: 'Certo!' }, ...perguntar(n, p)] };
  const aviso = emPartes(n.mensagens.find(m => m.id === 'pfdenovo').texto).map(texto => ({ texto }));
  return { id: p.q, grava, partes: [...aviso, ...perguntar(n, p)] };
}
// O que ele já contou antes das boas-vindas ("quero 3 implantes")
function perfilAntes(p, msgs) {
  const grava = {};
  for (const m of msgs) { const v = p.q === 'pfimplante' && LER.pfimplante(norm(m.texto).replace(/\?/g, '').trim()); if (v === 'alguns') jaDisse(p, norm(m.texto).match(/\b(\w+) (implantes|dentes)\b/)?.[0] || '', grava); if (v && v !== 'ja') guardar(p, 'pfimplante', v, grava); }
  return grava;
}

const PRECOS = ['valor', 'total', 'parcelar', 'parcelado', 'semcartao', 'restricao', 'comrestricao', 'semrestricao', 'avalista', 'semavalista', 'possopagar', 'simulacao', 'boleto', 'jurosboleto', 'juroscartao', 'jurosambos', 'entradamaior', 'entradamenor'];
const COM_PERGUNTA = ['retomar', 'valor', 'anuncio', 'total', 'parcelado', 'boleto', 'jurosboleto', 'juroscartao', 'jurosambos', 'entradamenor', 'agenda', 'agendaoutro', 'pagamento', 'local', 'regiao', 'como', 'arquivo', 'ia'];
const FECHO = /^(quer saber mais alguma coisa|vamos dar inicio)\s*\?$/;
// Ajusta uma resposta do atendimento ao que já sabemos do lead. Devolve { id, partes, vistos (a mais), boca } ou null se não muda nada
function perfilResposta(n, conv, id, partes, dia) {
  const p = conv.noite?.perfil;
  if (!p || !partes?.length) return null;
  const ult = String((conv.msgs || []).filter(m => m.de === 'paciente').pop()?.texto || ''), textoDe = x => emPartes(n.mensagens.find(m => m.id === x).texto);
  const quando = t => dia ? t.replace(/\b(d)e manhã/gi, (x, d) => d === 'D' ? 'Em breve' : 'em breve') : t;
  // Boca toda sem o preço do protocolo no quadro: quem prepara é o doutor
  if (!n.valores.protocolo && p.implante === 'boca' && PRECOS.includes(id) && LER.pfimplante(norm(ult).replace(/\?/g, '').trim()) !== 'um' && !/\b(um|1) (implante|dente)\b/.test(norm(ult))) {
    const r = { id: 'pfboca', boca: true, vistos: [], partes: textoDe('pfboca').map(texto => ({ texto: quando(texto) })) };
    if (aberto(p)) r.partes.push(...perguntar(n, p));
    return r;
  }
  if (id === 'comecar') { // já sabemos se tem exame: não pergunta de novo
    if (aberto(p)) p.q = 'fim';
    if (!p.exame) return null;
    const explica = partes.slice(0, -1);
    if (p.exame !== 'sem') return { id: 'tenho', vistos: ['comecar'], partes: [...explica, ...textoDe('pftemexame').map(texto => ({ texto: quando(texto) }))] };
    const m = n.mensagens.find(x => x.id === 'naotenho'), nao = textoDe('naotenho').map(texto => ({ texto: texto.replace(/^Sem problema! /, '') }));
    return { id: 'naotenho', vistos: ['comecar'], partes: [...explica, ...nao.slice(0, -1), { interativo: { texto: nao[nao.length - 1].texto, botoes: m.opcoes.map(a => ({ id: 'n|' + a, t: n.botoes[a] })) } }] };
  }
  if (['semplano', 'complano'].includes(id) && p.nascimento) return { id, vistos: [], partes: partes.map(x => x.texto ? { ...x, texto: x.texto.replace(/ e sua data de nascimento/i, '') } : x) };
  if (!aberto(p) || !COM_PERGUNTA.includes(id) || (p.n || 0) >= 3) return null;
  p.n = (p.n || 0) + 1;
  const fim = partes[partes.length - 1], texto = fim.interativo?.texto || fim.texto || '';
  return { id, vistos: [], partes: [...partes.slice(0, -1), ...(FECHO.test(norm(texto).replace(/ ?\?/, '?')) ? [] : [{ texto }]), ...perguntar(n, p)] };
}
// Guarda na ficha do lead e devolve a linha do histórico
function perfilNaFicha(l, grava) {
  const ks = Object.keys(grava).filter(k => grava[k]);
  if (!ks.length) return '';
  const rotulo = k => k === 'nascimento' ? grava[k].split('-').reverse().join('/') : OPCOES[grava[k]]?.r || grava[k];
  l.perfil = { ...(l.perfil || {}), ...grava };
  if (!l.perfil.quantos) delete l.perfil.quantos;
  if (grava.nascimento && !l.pid) { l.nascimento = grava.nascimento; l.dadosLidos = { ...(l.dadosLidos || {}), nascimento: grava.nascimento, em: Date.now() }; }
  return 'Respondeu: ' + ks.map(k => `${NOMES[k]} ${rotulo(k)}`).join(', ');
}

// Pergunta em aberto (ou null). Com n, devolve também o texto e as opções dela, para chamar de novo quem parou aqui
function perfilPendente(p, n) {
  if (!aberto(p)) return null;
  if (!n) return p.q === 'pfnasc' ? 'pfcidade' : p.q;
  const fim = perguntar(n, { ...p, viu: p.q }).pop(), { texto, ...opcoes } = fim.interativo || { texto: fim.texto };
  return { pergunta: texto, ...opcoes };
}
module.exports = { perfilFechar, cumprimentou, perfilPendente, perfilNovo, perfilReceber, perfilAntes, perfilResposta, perfilNaFicha, perfilAbrir, acharCidade, lerCidade, LER };
