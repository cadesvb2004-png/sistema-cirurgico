// Perguntas iniciais do lead novo (atendimento automático): o que precisa e se já tem exame; em seguida sai a simulação.
// A primeira também oferece Tirar dúvida (pede para escrever, sem botões). Orçamento e Local ficaram nela até 25/12/2026 e ainda valem nas mensagens antigas. p.depois = para onde volta depois do pflocal.
// O arquivo do exame não é pedido: se precisar, o doutor pede. Nome e nascimento antes do preço (pfdados) valeram só na manhã de 28/12/2026, das 7h02 às 7h30: ficam para quem recebeu a pergunta nessa hora.
// pfinicio (só Orçamento ou Local) e pfmais ficaram menos de um dia no começo: valem só para as conversas que pararam nelas.
// Data de nascimento e onde mora saíram em 25/12/2026 (gente parava nelas). A data é pedida com o nome, só no pedido da panorâmica.
// Só lógica, sem rede. Textos em /atendimento-madrugada.json (ids pf...); as respostas vão para lead.perfil e para a ficha.
// conv.noite.perfil = { v: 'botao' ou 'lista', q: pergunta em aberto ou 'fim', implante, exame, nascimento, cidade, ... }
// Teste combinado com o doutor em 24/12/2026: metade dos leads recebe as opções em botões e metade em lista (lead.perfil.v), para comparar.
const { nascimentoDe, dadosDaConversa, dataErrada } = require('./dados-paciente.js');
const { retornoDito } = require('./retorno.js');
const { concordou, noiteOfereceuAjuda, noiteSimNao, noiteEntender, noiteSemResposta, noiteModo, noiteQuantos, noiteValorExame, foraDoRoteiro, fraseDoAnuncio, FALA_DE_PRECO } = require('./madrugada.js');

const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9$?]+/g, ' ').trim();
const emPartes = texto => String(texto || '').split(/\n\s*\n/).map(x => x.trim()).filter(Boolean);

// Botões até 20 letras; na lista, título até 24 e explicação até 72. São no máximo 3 botões, por isso "boca toda" vem num segundo toque
const OPCOES = {
  orcamento: { t: 'Orçamento', d: 'Saber quanto fica', r: 'orçamento' },
  local: { t: 'Local', d: 'Onde fica a clínica' },
  duvida: { t: 'Falar com o doutor' },
  fimja: { t: 'Encerrar' },
  um: { t: 'Um implante', r: 'Um implante' },
  mais: { t: 'Mais de um implante', r: 'Mais de um implante' },
  boca: { t: 'Boca toda/Protocolo', lista: 'Implante na boca toda', r: 'Implante na boca toda' },
  ja: { t: 'Já tenho o implante', r: 'Já tem o implante' },
  alguns: { t: 'Alguns dentes', r: 'Mais de um implante' },
  sodente: { t: 'Só o dente', d: 'Colocar o dente em cima do implante que já tenho', r: 'Já tem o implante, quer só o dente' },
  outro: { t: 'Outro implante', d: 'Fazer mais um implante', r: 'Já tem implante, quer fazer outro' },
  pan: { t: 'Tenho raio-X', d: 'Panorâmico, da boca toda', r: 'Tem raio-X' },
  tomo: { t: 'Tenho tomografia', r: 'Tem tomografia' },
  sem: { t: 'Não tenho exame', r: 'Não tem exame' },
  logo: { t: 'O quanto antes', r: 'quer fazer o quanto antes' },
  ummes: { t: 'Em até 1 mês', r: 'quer fazer em até 1 mês' },
  pesquisa: { t: 'Só pesquisando', r: 'só está pesquisando' },
  simular: { t: 'Ver simulação' },
  naosei: { t: 'Não sei', r: 'não sabe' },
  dfsim: { t: 'Sim, em Brasília', r: 'consegue fazer em Brasília' },
  dfnao: { t: 'Não consigo ir', r: 'não consegue fazer em Brasília' },
  // Só para a ficha: vêm da pergunta da forma de pagamento, no fim da simulação
  pix: { r: 'à vista no Pix' }, cartao: { r: 'cartão' }, boleto: { r: 'boleto' }, limpo: { r: 'sem restrição' }, restricao: { r: 'com restrição' }, avalista: { r: 'com restrição, tem avalista' }, semavalista: { r: 'com restrição, sem avalista' },
  ...Object.fromEntries(Array.from({ length: 9 }, (_, i) => ['q' + (i + 2), { t: `${i + 2} implantes` }]))
};
const PERGUNTAS = {
  pfddd: { campo: 'ddd', botao: ['dfsim', 'dfnao'] }, // só para DDD diferente de 61 e 62, antes das outras (Dr. Cádes, 27/12/2026)
  pfinicio: { campo: 'inicio', botao: ['orcamento', 'local'] },
  pflocal: { campo: 'inicio', botao: ['orcamento', 'duvida', 'fimja'] },
  pfimplante: { campo: 'implante', botao: ['um', 'mais', 'boca', 'ja', 'duvida'], lista: ['um', 'mais', 'boca', 'ja', 'duvida'] }, // Dr. Cádes, 25/12/2026: saíram Orçamento e Local
  pfmais: { campo: 'implante', botao: ['alguns', 'boca'], lista: ['alguns', 'boca'] },
  pfquantos: { campo: 'quantos', ...Object.fromEntries(['botao', 'lista'].map(v => [v, ['naosei', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8', 'q9', 'q10']])) }, // sempre em lista, com Não sei primeiro (Dr. Cádes, 27/12/2026)
  pfja: { campo: 'implante', botao: ['sodente', 'outro'], lista: ['sodente', 'outro'] },
  pfexame: { campo: 'exame', botao: ['pan', 'tomo', 'sem'], lista: ['pan', 'tomo', 'sem'] },
  // Para todos, depois do exame. Quem não responde ou pede o valor segue sem ela (Dr. Cádes, 28/12/2026)
  pfprazo: { campo: 'prazo', botao: ['logo', 'ummes', 'pesquisa'], lista: ['logo', 'ummes', 'pesquisa'] },
  pfdados: { campo: 'dados' }, // não é mais perguntada; ele escreve. p.falta: '' (os dois), 'nome' ou 'nasc'
  // Não é mais uma pergunta: a simulação só espera aqui quando outra resposta precisou sair primeiro (mandou a foto do exame, perguntou outra coisa)
  pfsimular: { campo: 'simular', botao: ['simular'], lista: ['simular'] }
};
for (const q of ['pfddd', 'pfinicio', 'pflocal']) PERGUNTAS[q].lista = PERGUNTAS[q].botao; // são poucos: botões nos dois grupos do teste
const DO_ATENDIMENTO = ['local', 'duvida', 'fimja']; // o toque nestes é respondido pelo atendimento, não pelas perguntas
const NOMES = { ddd: 'DDD de fora,', inicio: 'quer', implante: 'precisa de', quantos: 'quantidade', arcada: 'arcada', exame: 'exame', prazo: 'quando:', nascimento: 'nascimento', cidade: 'mora em', pagamento: 'pagamento', nome: 'nome' };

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

const NUM = 'dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|[2-9]|1\\d';
const BOCA = /\b(boca|arcada|dentes?) (toda|todos|inteira|completa|de cima|de baixo|superior|inferior)\b|\btodos (os )?(meus )?dentes\b|\b(toda|inteira) (a )?(boca|arcada)\b|\bprotocolo\b|\bdentadura\b/;
// Quantidade que ele escreveu: "4", "uns quatro", "acho que 3 implantes". Vazio se não disse
const EXTENSO = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12 };
// "dois do lado esquerdo e dois do lado direito" são 4; "um de cada lado", 2 (30/12/2026: o orçamento saiu para 2)
const LUGAR = '(?:(?:implantes?|dentes?|de|do|da|no|na|em|para|pra|a|o|parte|lado|arcada) )*(?:esquerd[oa]|direit[oa]|cima|baixo|encima|embaixo|superior|inferior|frente|tras|atras)';
function somaLados(t) {
  const n = x => Number(x) || EXTENSO[x] || 0, Q = '(\\d{1,2}|' + Object.keys(EXTENSO).join('|') + ')', cada = new RegExp(`\\b${Q} (?:(?:implantes?|dentes?|de|em|do|pra|para) )*cada (?:lado|arcada)\\b`).exec(t);
  if (cada) return n(cada[1]) * 2;
  const l = [...t.matchAll(new RegExp(`\\b${Q} ${LUGAR}\\b`, 'g'))].map(m => n(m[1]));
  return l.length > 1 && !/\bou\b/.test(t) ? l.reduce((a, b) => a + b, 0) : 0;
}
const quantosDe = t => { const soma = somaLados(t); if (soma > 1 && soma <= 32) return String(soma); const x = t.replace(/(\d)([a-z])/g, '$1 $2').replace(/\b(mais de|mais do que)( um| 1)?\b/g, ' ').match(/\b(\d{1,2}|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze)\b/)?.[1], q = Number(x) || EXTENSO[x] || 0; return q >= 1 && q <= 32 ? String(q) : ''; };
const INICIO = ['pfinicio', 'pflocal'];
const pedeOrcamento = t => /\b(orcamentos?|simulacao|simular)\b/.test(t) || /^(o |os |saber (o )?)?(valor|valores|preco|precos)$/.test(t) ? 'orcamento' : '';
// DDD de fora: "moro em Brasília", "não consigo", "foi engano". 'mora' = disse onde mora, mas não se consegue vir
const NO_DF = /\b(brasilia|bsb|df|distrito federal|entorno)\b/, MORA = /\b(moro|morando|mora|resido|vivo|sou (de|do|da)|estou (em|no|na)|to (em|no|na)|fico (em|no|na)|mudei|trabalho (em|no|na))\b/;
function lerDdd(t) {
  const aqui = NO_DF.test(t) || !!acharCidade(t);
  if (/\bnao (sei|entendi)\b/.test(t)) return '';
  if (/(?<!nao )\b(moro|resido|vivo|estou|to) (sim )?(aqui )?(em|no|na) (brasilia|bsb|df|distrito federal|entorno)\b/.test(t)) return 'dfsim';
  if (aqui && MORA.test(t) && !/\bnao (moro|resido|vivo|estou|to|sou|fico)\b/.test(t)) return 'dfsim';
  if (/^(n|nn|nao)\b/.test(t) || /\bnao (\w+ ){0,2}(consigo|posso|da|quero|tenho como|vou|tem como)\b|\b(engano|sem querer|muito longe|longe demais|fica longe)\b/.test(t)) return 'dfnao';
  if (/^(s|ss|sim|claro|certeza|com certeza|pode ser|isso|vou sim|tenho como)\b/.test(t) || /^(eu )?(consigo|posso|quero)( sim| muito| claro)*$/.test(t)) return 'dfsim';
  if (/^((aqui|la|e|em|no|na) )*(brasilia|bsb|df)( mesmo)?$/.test(t) || /\b(consigo|posso|vou|quero|da para|da pra) (sim )?((ir|vir)\b|fazer( (sim|ai|aqui|la|em|no|na|o|meu|tratamento|brasilia|bsb|df))*$)/.test(t)) return 'dfsim';
  return MORA.test(t) ? 'mora' : '';
}
const LER = {
  pfddd: lerDdd,
  pfinicio: pedeOrcamento,
  pflocal: t => pedeOrcamento(t) || (/^(s|ss|sim|quero|pode|claro|gostaria)\b/.test(t) && !/\b(nao|duvidas?|saber|perguntar)\b/.test(t) ? 'orcamento' : ''),
  pfimplante(t) {
    if (/\b(limpeza|manutencao|consert\w+|quebr\w+|solt\w+|ajust\w+|troca\w*|refazer)\b/.test(t)) return ''; // "faz limpeza de protocolo?" não é o que ele precisa fazer
    if (/\bja (tenho|fiz|coloquei|botei)\b( \w+){0,3} (implantes?|pinos?)\b|\b(so|apenas|somente) (a |o )?(coroa|protese)\b/.test(t) || /^ja tenho$/.test(t)) return 'ja';
    if (BOCA.test(t)) return 'boca';
    if (/\b(tenho|possuo)( \w+){0,2} implantes?\b/.test(t) && !/\b(fazer|colocar|por|botar|preciso|quero|falta\w*)\b/.test(t)) return ''; // "tenho 2 implantes": já tem ou quer fazer? A pergunta volta (Dr. Cádes, 29/12/2026)
    if (new RegExp(`\\b(${NUM}|varios|varias|alguns|muitos) (implantes?|dentes?)\\b`).test(t) || new RegExp(`^(sao |preciso de |quero |uns )?(${NUM}|varios|alguns)$`).test(t)) return 'alguns';
    if (/^(preciso de |quero )?mais de (um|1)\b/.test(t)) return 'mais';
    if (/^((quero|preciso( de)?|um|e|seria|so) )*(implante )?unitario$/.test(t)) return 'um';
    if (/^((e|so|apenas|somente|preciso( de)?|quero|fazer|seria|de) )*(um|uma|1|unico)( (so|implante|dente|unico|mesmo))*$/.test(t)) return 'um';
    return '';
  },
  pfmais: t => BOCA.test(t) || /^(toda|tudo|todos|inteira|a boca)$/.test(t) ? 'boca' : new RegExp(`\\b(alguns|poucos|varios|${NUM})\\b`).test(t) ? 'alguns' : '',
  pfquantos: t => quantosDe(t) || (/\bnao\b|\bsei la\b|\bnem ideia\b/.test(t) ? 'naosei' : ''),
  pfprazo(t) {
    if (/\b(pesquis\w+|curios\w+|(ainda )?nao sei|sem (data|pressa|previsao)|(so|apenas|somente) (quero |queria )?(saber|ver|olhando|vendo|orcamento)|mais (para|pra) frente|ano que vem)\b/.test(t)) return 'pesquisa';
    if (/\b(quanto antes|antes possivel|mais rapido|urgent\w+|urgencia|imediat\w+|logo|agora|ja|hoje|amanha|(ess[ae]|nest[ae]|est[ae]) (semana|mes)|semana que vem|proxima semana)\b/.test(t) && !/\bnao\b/.test(t)) return 'logo';
    if (/\b(1|um) mes\b|\b30 dias\b|\b(mes que vem|proximo mes)\b/.test(t)) return 'ummes';
    return '';
  },
  pfdados: () => '',
  pfsimular: t => /^(s|ss|sim|quero|pode|manda|mande|claro|ver|a?guardo)\b/.test(t) && !/\bnao\b/.test(t) ? 'simular' : '',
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
// Número com DDD diferente de 61 e 62, ou de outro país
const dddFora = wa => { const d = String(wa).replace(/\D/g, ''); return !(d.length <= 11 ? /^6[12]/ : /^556[12]\d{8,9}$/).test(d); };
const aberto = p => !!p?.q && p.q !== 'fim';
// Perguntas que não podem ser puladas (Dr. Cádes, 29/12/2026): sem uma resposta clara, tocada ou escrita, não sai preço nem o próximo passo. Vale também a primeira, logo depois da saudação
const ROTEIRO = ['pfddd', 'pfinicio', 'pflocal', 'pfimplante', 'pfmais', 'pfquantos', 'pfja', 'pfexame', 'pfprazo'];
const perfilTravado = conv => { const p = perfilEmDia(conv); return aberto(p) && ROTEIRO.includes(p.q); };
// "Já posso te passar a simulação" só cabe para quem ainda não viu o preço completo: fotos que chegam juntas podem deixar essa pergunta em aberto
const VIU_SIMULACAO = ['pfsimulacao', 'pgpix', 'pgcartao', 'pgboleto', 'pgboletook', 'proximos'];
const perfilEmDia = conv => { const p = conv?.noite?.perfil; if (p && ['pfsimular', 'pfprazo', 'pfdados', ...ANTIGAS].includes(p.q) && (conv.noite.vistos || []).some(x => VIU_SIMULACAO.includes(x) || !p.preco && ['total', 'parcelado', 'boleto'].includes(x))) p.q = 'fim'; return p; };
const perfilFechar = p => { if (aberto(p) && !ROTEIRO.includes(p.q)) p.q = 'fim'; }; // a pergunta do roteiro sem resposta continua valendo, mesmo para quem volta depois de dias (Dr. Cádes, 30/12/2026)

// Conversas de antes de 25/12/2026 que ficaram na data de nascimento ou em onde mora: só falta a simulação
const ANTIGAS = ['pfnasc', 'pfcidade'];
const semAntigas = p => { if (ANTIGAS.includes(p.q)) { p.q = 'pfsimular'; p.t = 0; } };
// A pergunta em aberto, pronta para o enviar(). A primeira vai com a explicação; repetida, só a pergunta
// Até 3 opções, sempre em botões. A primeira pergunta mostra só as três quantidades; Já tenho o implante e Tirar dúvida valem escritos e nas mensagens antigas (Dr. Cádes, 28/12/2026)
function perguntar(n, p) {
  semAntigas(p);
  const partes = emPartes(n.mensagens.find(m => m.id === (p.q === 'pfdados' && p.falta ? 'pfdados' + p.falta : p.q)).texto), op = PERGUNTAS[p.q][p.v]?.filter(o => p.q !== 'pfimplante' || !['ja', 'duvida'].includes(o));
  const texto = partes[partes.length - 1], antes = p.viu === p.q ? [] : partes.slice(0, -1).map(x => ({ texto: x }));
  p.viu = p.q;
  if (!op) return [...antes, { texto }];
  const id = o => (DO_ATENDIMENTO.includes(o) ? 'n|' : 'p|') + o, botoes = os => os.map(o => ({ id: id(o), t: OPCOES[o].t }));
  if (p.v === 'botao' && op.length <= 6 || op.length <= 3) return [...antes, { interativo: { texto, botoes: botoes(op.slice(0, 3)) } },
    ...(op.length > 3 ? [{ interativo: { texto: n.mensagens.find(m => m.id === 'pfoutras').texto, botoes: botoes(op.slice(3, 6)) } }] : [])];
  return [...antes, { interativo: { texto, lista: { botao: 'Escolher', itens: op.map(o => ({ id: id(o), t: OPCOES[o].lista || OPCOES[o].t, ...(OPCOES[o].d ? { d: OPCOES[o].d } : {}) })) } } }];
}
// Perguntou o valor e ainda não sabemos quantos implantes ele precisa: em vez do preço de 1, leva às perguntas do orçamento (Dr. Cádes, 26/12/2026).
// 'so' quando só perguntou o valor, 'junto' quando perguntou também outra coisa ("como funciona, quanto tempo demora e valor"), '' quando não é o caso.
// Acontece uma vez: se insistir no valor sem escolher, recebe o preço
const FALA_VALOR = /\b(valor|valores|precos?|custa\w*|custo|quanto (e|eh|fica|sai|ta|esta|cobra\w*|seria))\b/;
const JUNTO = /\b(como|funciona\w*|tempo|demora\w*|dura\w*|doi|dor|onde|aonde|local|endereco|fica (em|no|na)|parcel\w*|cart(ao|oes)|boletos?|entrada|vezes|exames?|raio|plano|convenio|coroas?|protese|provisori[oa]s?|pinos?|cirurgia|anuncio|desconto|dia|horario|atende\w*|enxerto|extrac\w+|\d{3,})\b/;
function valorSemQuantidade(conv) {
  const p = conv?.noite?.perfil, falas = noiteSemResposta(conv).map(m => norm(m.texto)), t = falas.join(' ');
  if (!aberto(p) || p.orc || p.convite || !['pfimplante', 'pfmais', 'pfquantos', ...INICIO].includes(p.q) || ['um', 'boca'].includes(p.implante) || Number(p.quantos) > 0) return '';
  if (!FALA_VALOR.test(t) || noiteModo(conv) || noiteQuantos(conv, 0) > 1 || BOCA.test(t) || /\b(so|apenas|somente) (um|uma|1)\b|\b(um|1) dente\b|\bunitario\b|\b(alguns|varios|todos) (os )?(dentes|implantes)\b|\bprotocolo\b/.test(t)) return '';
  if (/\b(so|apenas|somente) (a |o )?(coroa|protese|provisorio|dente)\b/.test(t) || /\b(exames?|raio|rx|panoramica|tomografia|radiografia|consulta|avaliacao)\b/.test(t) && !/\bimplantes?\b/.test(t)) return ''; // é o valor de outra coisa
  if ((conv.noite.vistos || []).some(x => ['valor', 'valorunitario', 'anuncio', 'total', 'parcelado', 'boleto', 'pfsimulacao', 'possopagar'].includes(x))) return ''; // já ouviu um preço
  return falas.length === 1 && t.length <= 70 && !JUNTO.test(t) ? 'so' : 'junto';
}
const depoisDoPrazo = () => 'pfsimular';
const depoisDoExame = p => p.prazo ? depoisDoPrazo(p) : 'pfprazo'; // sem a resposta do prazo não há orçamento, nem para quem fica em silêncio (Dr. Cádes, 30/12/2026)
// Guarda a resposta e passa para a próxima pergunta
function guardar(p, q, valor, grava) {
  const campo = PERGUNTAS[q].campo;
  if (campo === 'quantos' && /^q\d+$/.test(valor)) valor = valor.slice(1);
  if (campo === 'quantos' && valor === '1') { p.implante = grava.implante = 'um'; valor = ''; }
  if (valor) { p[campo] = grava[campo] = valor; }
  if (campo === 'implante' && !['mais', 'alguns'].includes(valor)) { delete p.quantos; if (valor) grava.quantos = ''; } // mudou de ideia
  if (q !== p.q) return;
  if (q === 'pfddd') { p.q = 'pfimplante'; p.t = 0; return; } // não respondeu: segue para as outras
  p.t = 0;
  if (INICIO.includes(q)) { p.q = p.depois || 'pfimplante'; return; }
  if (q === 'pfquantos' && p.volta) { p.q = p.volta; delete p.volta; return; } // corrigiu a quantidade mais adiante: continua de onde estava
  if (q === 'pfprazo') { p.q = depoisDoPrazo(p); return; }
  p.q = q === 'pfimplante' && valor === 'ja' ? 'pfja' : valor === 'sodente' ? 'fim'
    : ['mais', 'alguns'].includes(valor) && !p.quantos ? 'pfquantos' : ['implante', 'quantos'].includes(campo) ? (p.reconf && p.exame || ['pan', 'tomo'].includes(p.exame) ? depoisDoExame(p) : 'pfexame') : q === 'pfexame' ? depoisDoExame(p) : 'fim';
}
// Pediu orçamento na primeira pergunta, em vez de dizer o que precisa: explica que sem isso não dá para calcular e mostra as opções de novo
function pediuOrcamento(n, p, grava) {
  p.orc = true; p.t = 0; grava.inicio = 'orcamento';
  return { id: 'pfimplante', grava, partes: [...emPartes(n.mensagens.find(m => m.id === 'pforcamento').texto).map(texto => ({ texto })), ...perguntar(n, { ...p, viu: 'pfimplante' })] };
}
// Deu outra resposta para "O que você precisa?" depois de já ter respondido (tocou em duas opções, ou escreveu uma coisa e tocou em outra)
const mesma = v => v === 'alguns' ? 'mais' : v;
const contradiz = (p, v) => !!p.implante && !['pfimplante', ...INICIO].includes(p.q) && ['um', 'mais', 'alguns', 'boca'].includes(v) && mesma(v) !== mesma(p.implante);
// Pergunta de novo, uma vez só e sempre em botões; se ele se contradisser outra vez, vale a última resposta (Dr. Cádes, 25/12/2026)
function confirmar(n, p, grava, nome) {
  Object.assign(p, { q: 'pfimplante', viu: 'pfimplante', reconf: true, orc: true, t: 0 });
  for (const k of ['implante', 'quantos', 'volta']) delete p[k];
  const antes = emPartes(n.mensagens.find(m => m.id === 'pfconfirma').texto).map(x => nome ? x.replace('{nome}', nome) : x.replace(/^\{nome\},?\s*(.)/, (_, c) => c.toUpperCase()));
  return { id: 'pfimplante', grava, partes: [...antes.map(texto => ({ texto })), ...perguntar(n, { ...p, v: 'botao' })] };
}
const jaDisse = (p, t, grava) => { const q = quantosDe(t); if (Number(q) > 1) p.quantos = grava.quantos = q; }; // "quero 3 implantes": não pergunta quantos
// Fim da simulação: pergunta a forma de pagamento. O exame só é pedido quando a pessoa quiser agendar (Dr. Cádes, 25/12/2026)
// O WhatsApp só aceita 3 botões por mensagem: Tirar dúvidas e Encerrar atendimento vão em outra, logo abaixo da do preço (Dr. Cádes, 29/12/2026)
const maisOpcoes = n => ({ interativo: { texto: n.mensagens.find(m => m.id === 'pfopcoes').texto, botoes: [{ id: 'n|duvida', t: 'Falar com o doutor' }, { id: 'n|fimja', t: n.botoes.fimja }] } });
const soOpcoes = m => m.noite === 'pfsimulacao' && (m.ids || []).includes('n|duvida');
function convidar(n, p, texto, botoes = ['pgpix', 'pgcartao', 'pgboleto']) {
  const partes = emPartes(texto), textoDe = id => emPartes(n.mensagens.find(m => m.id === id).texto);
  if (FECHO.test(norm(partes[partes.length - 1]).replace(/ ?\?/, '?'))) partes.pop();
  // Tudo em uma mensagem só: os valores e a pergunta (Dr. Cádes, 28/12/2026)
  const antes = p.foto ? textoDe('pffimrecebido') : [], fim = [...partes, ...textoDe('pfforma')].join('\n\n').replace(/,00\b/g, '').replace(/(\d+) boletos de/g, '$1x de');
  return { id: 'pfsimulacao', partes: [...antes.map(x => ({ texto: x })), { interativo: { texto: fim, botoes: botoes.map(a => ({ id: 'n|' + a, t: ({ pgpix: 'Pix', pgcartao: 'Cartão' })[a] || n.botoes[a] })) } }, maisOpcoes(n)] };
}
// O que a resposta sobre o pagamento diz do lead, para a ficha: { pagamento, nome } ou null
const DO_PAGAMENTO = { pgpix: { pagamento: 'pix' }, pgcartao: { pagamento: 'cartao' }, entcartao: { pagamento: 'cartao' }, entboletonome: { pagamento: 'boleto' }, orcatendente: { pagamento: 'boleto' }, entboletook: { pagamento: 'boleto' }, pgboleto: { pagamento: 'boleto' }, pgboletook: { pagamento: 'boleto', nome: 'limpo' }, comrestricao: { nome: 'restricao' }, pgavalista: { pagamento: 'boleto', nome: 'avalista' }, avalista: { nome: 'avalista' }, semavalista: { nome: 'semavalista' }, pgposso: { pagamento: 'pix' } };
const perfilPagamento = id => DO_PAGAMENTO[id] || null;
function terminar(n, p) {
  if (p.implante === 'sodente') return { id: 'socoroa', partes: n.passo('socoroa') };
  // Mais de um e não sabe quantos: o preço de 1 implante (Dr. Cádes, 31/12/2026)
  const semSaber = ['mais', 'alguns'].includes(p.implante) && !(Number(p.quantos) > 0);
  const q = Number(p.quantos) || (p.implante === 'um' ? 1 : 0), simulacao = semSaber ? n.simulacaoDe(1, 'pfsimulacaonaosei') : p.implante !== 'boca' && q ? n.simulacaoDe(q) : '';
  if (simulacao) return convidar(n, p, simulacao); // já sabemos quantos: passa os preços do quadro para essa quantidade
  if (p.implante === 'boca' && n.simulacaoProtocolo) return convidar(n, p, n.simulacaoProtocolo, n.botoesProtocolo);
  const boca = p.implante === 'boca' || q > 1, id = boca ? 'pffimboca' : 'pffim', partes = emPartes(n.mensagens.find(m => m.id === id).texto), texto = partes.pop();
  if (q > 1) partes.forEach((x, i) => { partes[i] = x.replace('Para a boca toda', `Para ${q} implantes`); });
  return { id, boca, partes: [...partes.map(x => ({ texto: x })), { interativo: { texto, botoes: (boca ? ['comecar', 'local', 'como'] : ['valor', 'local', 'como']).map(a => ({ id: 'n|' + a, t: n.botoes[a] })) } }] };
}
const perfilAbrir = (n, p) => seguir(n, p);
// Vai passar o orçamento a quem ainda não viu nenhum: antes, a pergunta do roteiro que ficou sem resposta (Dr. Cádes, 30/12/2026)
function orcamentoOuPergunta(n, conv, p) {
  const viu = p.preco || (conv.noite?.vistos || []).some(x => VIU_SIMULACAO.includes(x) || PRECOS.includes(x));
  if (!viu && ['um', 'mais', 'alguns', 'boca'].includes(p.implante) && !(p.exame && p.prazo)) { p.q = p.exame ? 'pfprazo' : 'pfexame'; p.t = 0; return seguir(n, p); }
  return terminar(n, p);
}
// Já tem o implante: só fazemos o tratamento completo. Se tocar em Orçamento, volta à pergunta 1 (Dr. Cádes, 25/12/2026)
function jaTem(n, p) {
  p.q = 'pfimplante'; delete p.implante;
  return { id: 'sotratamento', partes: n.passo('sotratamento') };
}
// Respondeu "Só pesquisando": primeiro a resposta a isso; o orçamento sai só se quiser ver (Dr. Cádes, 30/12/2026)
const soPesquisa = (n, p) => { p.pesq = true; const t = emPartes(n.mensagens.find(m => m.id === 'pfpesquisa').texto), texto = t.pop(); return { id: 'pfpesquisa', partes: [...t.map(x => ({ texto: x })), { interativo: { texto, botoes: [{ id: 'p|simular', t: 'Ver orçamento' }, { id: 'n|duvida', t: 'Falar com o doutor' }, { id: 'n|sopesquisa', t: 'Agora não' }] } }] }; };
const seguir = (n, p) => { semAntigas(p); if (p.q === 'pfsimular' && p.prazo === 'pesquisa' && !p.pesq) return soPesquisa(n, p); if (p.q === 'pfsimular') p.q = 'fim'; if (p.q === 'pfja') return jaTem(n, p); return aberto(p) ? { id: p.q, partes: perguntar(n, p) } : terminar(n, p); };

// Mensagem do lead com as perguntas em andamento. Muda p (conv.noite.perfil) e devolve null quando não é resposta a elas, ou
// { id, partes, grava, boca }; partes = null: só guardou, o resto do atendimento responde
// Só confirma que entendeu a nossa explicação ("Entendir"): não é uma resposta, mas também não é algo que não entendemos
const CERTO = /^((ah|a|sim|ok|okay|ta|tudo|muito|agora|eu|que) )*(ok|okay|entend\w*|compreendi\w*|certo|bom|bem|beleza|blz|legal|joia|obrigad[oa]|valeu)( (obrigad[oa]|agora|entao|sim))?$/;
// A pergunta em aberto se responde tocando? (nome, data e cidade ele escreve)
const tocar = p => !!PERGUNTAS[p.q][p.v];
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
// Só diz que sim, sem escolher nada: "Sim pode", "Simm. Bom dia"
const SO_SIM = /^(?=.*\b(si+m+|s|ss|quero|pode|claro|manda\w*|mande|estou|to)\b)((oi|ola|bom dia|boa tarde|boa noite|si+m+|s|ss|quero|pode|pode ser|claro|ver|manda|mandar|mande|por favor|estou|to|aqui|ainda|obrigad[oa]) ?)+$/;
// "Lucas meu nome adao" -> "Adao"
const nomeDito = t => { const x = /\b(limpo|sujo|negativad\w*|restricao)\b/.test(t) ? null : /^(?:(?:oi|ola|lucas|bom dia|boa tarde|boa noite|o) )*(?:meu nome(?: e)?|me chamo) ([a-z]{3,14})\b/.exec(t)?.[1]; return x ? x[0].toUpperCase() + x.slice(1) : ''; };
// Escreveu algo de uma pergunta que já passou ("unitário", "na verdade são 3"): guarda o que ele disse e devolve o que entendemos, ou ''
function atrasada(p, texto, grava) {
  const t = tirarOi(norm(String(texto).replace(/^\s*n[aã]o\s*,/i, ''))).replace(/^((na verdade|alias|desculpa|desculpe|errei|corrigindo|ops|mas|quero dizer) )+| (na verdade|desculpa|desculpe)$/g, '').trim();
  if (!/[a-z]/.test(norm(texto)) || /\b(quanto|qto|valor|preco|custa)\b/.test(t)) return '';
  if (['pfsimular', 'pfprazo', 'pfdados'].includes(p.q) && /\b(tomografia|raio|raios|rx|panoramic[oa]|radiografia|exames?)\b/.test(t)) {
    const x = LER.pfexame(t);
    if (x && x !== 'confirmar') { guardar(p, 'pfexame', x, grava); p.q = depoisDoExame(p); return x === 'sem' ? 'não tem exame' : x === 'tomo' ? 'tem uma tomografia' : 'tem o raio-X'; }
  }
  const v = p.implante ? p.q === 'pfquantos' && /^((sao|preciso|de|quero|os|as) )*(tod[oa]s|tudo)( eles)?$/.test(t) ? 'boca' : LER.pfimplante(t) : '';
  if (!v || v === 'ja') return '';
  const era = p.q, q = quantosDe(t);
  if (v === 'um' || v === 'boca') { guardar(p, 'pfimplante', v, grava); if (['pfmais', 'pfquantos', 'pfja'].includes(era)) p.q = 'pfexame'; return v === 'um' ? 'precisa de um implante unitário' : 'precisa de implante na boca toda'; }
  guardar(p, 'pfimplante', 'alguns', grava);
  jaDisse(p, t, grava);
  if (Number(q) > 1) return `precisa de ${q} implantes`;
  if (!p.quantos && era !== 'pfquantos') { p.volta = era; p.q = 'pfquantos'; } // falta saber quantos
  return 'precisa de mais de um implante';
}
// "Qual o preço da prótese de parafuso?": pode ser o implante completo, o protocolo ou só a prótese de quem já tem os pinos. Pergunta uma vez,
// se ainda não sabemos o que ele precisa nem passamos preço (Dr. Cádes, 25/12/2026)
const PROTESE = /\bprot[eia][sz][ei]s?\b/;
const JA_DIZ = /\b(implantes?|pinos?|cirurgia|coroas?|provisori\w+|dentaduras?|movel|moveis|removive(l|is)|flexive(l|is)|so|apenas|somente|ja (tenho|fiz|coloquei|botei)|us(o|ava|ando)|minhas?|quando|tempo|dias|mes(es)?|demora\w*|pront[oa]s?)\b/;
function qualProtese(conv, msg) {
  const x = conv.noite || {}, t = norm(msg.texto);
  return msg.tipo === 'text' && !msg.botao && PROTESE.test(t) && !JA_DIZ.test(t) && !BOCA.test(t) && !['um', 'mais', 'alguns', 'boca'].includes(x.perfil?.implante)
    && !(x.vistos || []).some(v => ['qualprotese', 'sotratamento', 'valor', 'anuncio', ...PRECOS, ...VIU_SIMULACAO].includes(v));
}
// A resposta a essa pergunta, tocada ou escrita: 'completo', 'soprotese' ou ''
function respostaProtese(conv, msg) {
  const toque = /^n\|(completo|soprotese)$/.exec(msg.botao || '')?.[1];
  if (toque || msg.botao || msg.tipo !== 'text' || (conv.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed' && !m.lembrete).pop()?.noite !== 'qualprotese') return toque || '';
  const t = norm(msg.texto);
  if (/\bnao (tenho|fiz|coloquei)\b/.test(t)) return 'completo';
  if (/\b(so|apenas|somente)( \w+){0,3} (protese|coroa|dentes?)\b|\b(ja )?(tenho|fiz|coloquei|botei)( \w+){0,3} (pinos?|implantes?)\b|^((sim|eu) )*ja (tenho|fiz|coloquei)\b/.test(t)) return 'soprotese';
  return /\b(complet[oa]|tudo|os dois|pinos?|implantes?)\b/.test(t) && !/\?/.test(msg.texto) ? 'completo' : '';
}
// ---------- Nome completo e nascimento antes do preço ----------
const semObrigado = partes => partes.map((x, i) => i || !x.texto ? x : { ...x, texto: x.texto.replace(/^Obrigado! /, '') });
// Com os dois dados: agradece e manda o orçamento. null se ainda falta algum
function juntarDados(n, conv, p, grava = {}) {
  const d = dadosDaConversa(conv.msgs) || {}, nascimento = d.nascimento || p.nascimento || '';
  if (nascimento && nascimento !== p.nascimento) p.nascimento = grava.nascimento = nascimento;
  p.falta = !d.nome && !nascimento ? '' : !d.nome ? 'nome' : !nascimento ? 'nasc' : 'nada';
  if (p.falta !== 'nada') return null;
  const curto = d.nome.split(' ')[0], r = (p.falta = '', p.q = 'fim', terminar(n, p));
  const nome = (conv.msgs || []).filter(m => m.de === 'paciente' && m.tipo === 'text').flatMap(m => String(m.texto || '').split(/[^\p{L}]+/u)).find(x => norm(x) === norm(curto)) || curto; // do jeito que ele escreveu, com acento
  const id = r.id === 'pfsimulacao' ? 'pfdadosok' : 'pfdadosrecebi'; // sem o preço logo em seguida (é o doutor que prepara), só agradece
  return { grava, ...r, partes: [...emPartes(n.mensagens.find(m => m.id === id).texto.replace('{nome}', nome[0] + nome.slice(1).toLowerCase())).map(texto => ({ texto })), ...semObrigado(r.partes)] };
}
// Não quis dar os dados, ou insistiu no valor: recebe o orçamento assim mesmo
const semDados = (n, p, grava) => { p.q = 'fim'; const r = terminar(n, p); return { grava, ...r, partes: semObrigado(r.partes) }; };
function insistiu(n, p, grava) {
  if (p.insistiu) return semDados(n, p, grava);
  p.insistiu = true;
  return { id: 'pfdados', grava, partes: [...emPartes(n.mensagens.find(m => m.id === 'pfdadosvalor').texto).map(texto => ({ texto })), ...perguntar(n, p)] };
}
// Respondeu escrevendo quando pretende fazer
function receberPrazo(n, conv, p, msg, grava, entendeu) {
  const t = norm(msg.texto).replace(/\?/g, ' ').replace(/ +/g, ' ').trim(), valor = LER.pfprazo(t), pediu = FALA_VALOR.test(t) || /\b(orcamento|simulacao)\b/.test(t);
  if (/\?/.test(msg.texto) && !pediu) return null; // a pergunta dele vem antes
  if (!valor) return null; // não pula mais: a pergunta volta (Dr. Cádes, 29/12/2026)
  if (entendeu && !valor && !pediu || JUNTO.test(t) && pediu || t.length > 60 && !valor || cumprimentou(msg.texto) || CERTO.test(t) || nomeDito(t)) return null;
  if (/\b(tomografia|raio|raios|rx|panoramic[oa]|radiografia|exames?)\b/.test(t) || !valor && LER.pfimplante(t)) return null; // está corrigindo uma resposta de antes
  guardar(p, 'pfprazo', valor, grava);
  if (pediu) p.pesq = true; // pediu o valor na mesma frase
  return { grava, ...seguir(n, p) };
}
function receberDados(n, conv, p, msg, grava) {
  const t = norm(msg.texto).replace(/\?/g, ' ').replace(/ +/g, ' ').trim(), antes = p.falta || '';
  const pronto = juntarDados(n, conv, p, grava);
  if (pronto) return pronto;
  if (p.falta !== antes && !/\?/.test(msg.texto)) return semDados(n, p, grava); // mandou um dos dois: já basta
  if (/\b(sem|nao (tenho|fiz|tem)|nunca (fiz|tirei))( \w+){0,3} (raio|raios|rx|panoramic[oa]|radiografia|tomografia|exames?)\b/.test(t)) { guardar(p, 'pfexame', 'sem', grava); return semDados(n, p, grava); } // só pede a quem já tem
  if (PULAR.test(t) || /^(n|nn|nao|nao obrigad[oa]|agora nao|nao precisa)$/.test(t)) return semDados(n, p, grava);
  if (FALA_VALOR.test(t) && !JUNTO.test(t) && t.length <= 70 || /^(o |meu |quero (o )?|cade (o )?)*(orcamento|simulacao)$/.test(t)) return insistiu(n, p, grava);
  if (p.falta !== 'nome' && dataErrada(msg.texto)) {
    if ((p.erradas = (p.erradas || 0) + 1) > 3) return semDados(n, p, grava);
    return { id: 'pfdadoserrada', grava, partes: [{ texto: n.mensagens.find(m => m.id === 'nascerrado').texto.replace('{hoje}', new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10).split('-').reverse().join('/')) }] };
  }
  return null;
}
// O nome e a data costumam vir em mensagens separadas, quase juntas: antes de pedir o que falta, confere de novo com a conversa atual
function perfilJuntar(n, conv) {
  const p = conv?.noite?.perfil;
  return p?.q === 'pfdados' ? juntarDados(n, conv, p) : null;
}
// A pergunta volta, com os botões. O que ele escreve em pedaços conta uma vez só; na terceira vez sem resposta clara, passa para o atendente (Dr. Cádes, 29/12/2026)
function insistirPergunta(n, conv, p, grava, antes, em) {
  if (!(em - p.tEm <= 20000)) p.t = (p.t || 0) + 1;
  p.tEm = em;
  if (p.t > 2) return { passo: 'naocompreende', grava, insiste: true };
  return { id: p.q, grava, insiste: true, partes: [...(antes ? emPartes(n.mensagens.find(m => m.id === antes).texto) : ['Certo!']).map(texto => ({ texto })), ...perguntar(n, { ...p, viu: p.q })] };
}
const perfilRepetir = (n, conv) => perguntar(n, { ...conv.noite.perfil, viu: conv.noite.perfil.q });
// nome: primeiro nome do lead, ou '' quando o do perfil não serve
function perfilReceber(n, conv, msg, entendeu, nome = '') {
  const protese = respostaProtese(conv, msg);
  if (protese && !conv.noite?.perfil) conv.noite = { ...(conv.noite || {}), perfil: perfilNovo(conv.wa) };
  const p = perfilEmDia(conv), grava = {};
  if (msg.tipo === 'text' && !msg.botao && require('./madrugada.js').perguntouEnxerto(conv, msg.texto)) return null; // a dúvida vem antes da pergunta em aberto
  if (protese === 'soprotese') return { grava: { implante: 'ja' }, ...jaTem(n, p) };
  if (protese) { // falta saber se é um, mais de um ou a boca toda
    if (p.implante && p.implante !== 'ja') return { grava, ...seguir(n, p) };
    p.q = 'pfimplante';
    return pediuOrcamento(n, p, grava);
  }
  if (qualProtese(conv, msg)) return { id: 'qualprotese', grava, partes: n.passo('qualprotese') };
  if (!p) return null;
  if (p.q === 'pfddd' || p.longe) { // longe: tinha dito que não consegue vir, e pode ter se enganado
    const t = norm(msg.texto), escreveu = msg.tipo === 'text' && !msg.botao, pergunta = /\?/.test(msg.texto || '');
    const v = /^p\|(dfsim|dfnao)$/.exec(msg.botao || '')?.[1] || (escreveu ? lerDdd(tirarOi(t.replace(/\?/g, '').replace(/ +/g, ' ').trim())) : '');
    // Consegue vir: segue como qualquer lead (boasVindas, em api/whatsapp.js, faz a pergunta 1 ou responde o que ele já perguntou)
    if (v === 'dfsim') { p.q = 'pfimplante'; p.t = 0; delete p.longe; return { grava: { ddd: v }, ddd: v, partes: [] }; }
    if (v === 'dfnao' && !pergunta && !p.longe) { p.q = 'fim'; p.longe = true; return { id: 'pfdddnao', grava: { ddd: v }, ddd: v, partes: emPartes(n.mensagens.find(m => m.id === 'pfdddnao').texto).map(texto => ({ texto })) }; }
    if (!p.longe && escreveu && !pergunta && (v === 'mora' || LER.pfimplante(t)) && !p.mora) { // disse onde mora, ou já o que precisa: pergunta de novo se consegue vir
      p.mora = true;
      const [{ interativo }] = perguntar(n, p);
      return { id: 'pfddd', grava, partes: [v === 'mora' ? { interativo: { ...interativo, texto: n.mensagens.find(m => m.id === 'pfdddmora').texto } } : { texto: 'Certo!' }, ...(v === 'mora' ? [] : [{ interativo }])] };
    }
  }
  if (concordou(conv, msg) || noiteOfereceuAjuda(conv) && msg.tipo === 'text' && !msg.botao && noiteSimNao(conv, msg.texto)) return { grava, partes: null }; // 👍 ou "ok" depois de uma resposta: não vale como resposta da pergunta em aberto
  if (msg.botao === 'n|orcamento') { // botão Orçamento das respostas: volta às perguntas ou, se já respondeu, passa o orçamento
    if (!aberto(p)) return p.implante ? { grava, ...orcamentoOuPergunta(n, conv, p) } : null;
    if (p.q === 'pfdados') return insistiu(n, p, grava);
    if (INICIO.includes(p.q)) guardar(p, p.q, 'orcamento', grava);
    return p.q === 'pfimplante' ? pediuOrcamento(n, p, grava) : { grava, ...seguir(n, p) };
  }
  if (msg.botao === 'p|simular') { // botão antigo, tocado bem depois: mostra de novo; dois toques seguidos, não
    const ultima = (conv.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed').pop();
    return { grava, ...(aberto(p) ? seguir(n, p) : p.implante && Date.now() - (ultima?.em || 0) > 60000 ? orcamentoOuPergunta(n, conv, p) : { partes: [] }) };
  }
  const antiga = ANTIGAS.includes(p.q);
  if (antiga && msg.tipo === 'text' && !msg.botao) { // respondeu a pergunta antiga: guarda o que mandou
    const data = nascimentoDe(msg.texto), cidade = acharCidade(msg.texto);
    if (data) p.nascimento = grava.nascimento = data;
    if (cidade) p.cidade = grava.cidade = cidade;
  }
  semAntigas(p);
  const toque = /^p\|(\w+)$/.exec(msg.botao || '')?.[1];
  if (toque === 'orcamento') {
    if (!aberto(p)) return { grava, partes: [] };
    if (INICIO.includes(p.q)) guardar(p, p.q, toque, grava);
    return p.q === 'pfimplante' ? pediuOrcamento(n, p, grava) : { grava, ...seguir(n, p) };
  }
  if (toque) {
    const q = PERGUNTAS[p.q]?.[p.v]?.includes(toque) ? p.q : Object.keys(PERGUNTAS).find(k => PERGUNTAS[k][p.v]?.includes(toque));
    if (!q) return { grava, partes: [] };
    if (toque === 'ja' && aberto(p) && !['pfimplante', ...INICIO].includes(p.q)) return { grava: { implante: 'ja' }, ...jaTem(n, p) };
    if (contradiz(p, toque)) {
      if (!p.reconf) return confirmar(n, p, grava, nome);
      p.q = q; delete p.quantos;
    }
    if (INICIO.includes(p.q) && [p.depois, 'pfimplante'].includes(q)) p.q = q; // perguntou o endereço e depois tocou na pergunta que tinha ficado aberta: segue dali
    const era = p.q;
    guardar(p, q, toque, grava);
    return era === q ? { grava, ...seguir(n, p) } : { grava, partes: [] }; // tocou de novo numa pergunta antiga: corrige a ficha, sem repetir nada
  }
  if (msg.botao === 'n|tenho' || msg.botao === 'n|naotenho') { p.exame = grava.exame = msg.botao === 'n|tenho' ? (p.exame === 'tomo' ? 'tomo' : 'pan') : 'sem'; return { grava, partes: null }; }
  if (msg.botao === 'n|querpedido' && aberto(p)) { p.exame = grava.exame = 'sem'; p.q = 'fim'; return { grava, partes: null }; } // pediu o raio-X no meio das perguntas: o que vem agora são o nome e o nascimento
  if (msg.botao === 'interesse|sim' && aberto(p)) return { id: p.q, grava, partes: [{ texto: 'Que bom!' }, ...perguntar(n, p)] }; // "Tenho interesse", "Quero continuar" do lembrete: volta à pergunta
  if (msg.botao || !aberto(p)) return null;
  if (['image', 'document'].includes(msg.tipo) && p.q === 'pfexame') {
    guardar(p, p.q, 'pan', grava);
    p.foto = true;
    return { grava, partes: null }; // a resposta é a do arquivo, com a próxima pergunta no fim
  }
  if (msg.tipo !== 'text') return null;
  // "Sim" para uma mensagem que chamou de volta ("Posso te mandar a simulação?") não responde à pergunta que tinha ficado aberta (30/12/2026: valeu como "tenho raio-X"). O texto do anúncio, também não
  const chamou = (conv.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed').pop(), falou = norm(msg.texto).replace(/\?/g, ' ').replace(/ +/g, ' ').trim();
  const soSim = SO_SIM.test(falou), anuncio = fraseDoAnuncio(msg.texto) && conv.msgs.filter(m => m.de === 'paciente').length > 1;
  // "Você ainda está aí? Quando pretende fazer?" — "Sim": está aí, e a pergunta volta (Paola, 30/12/2026)
  if (anuncio || soSim && p.q !== 'pfsimular' && (chamou?.passo && !chamou.noite && !chamou.lembrete && !/^pf/.test(chamou.passo) || !LER[p.q](falou) && ROTEIRO.includes(p.q) && !['pfddd', ...INICIO].includes(p.q) && (chamou?.lembrete || chamou?.noite === p.q))) {
    p.sins = (p.sins || 0) + 1;
    if (p.sins < 4) return { id: p.q, grava, partes: [{ texto: 'Que bom!' }, ...perguntar(n, { ...p, viu: p.q })] };
  }
  // Perguntamos o que ele quis dizer e ele respondeu "outra coisa": pode escrever, e isso não conta como não ter entendido
  if (/^((eu|quero|prefiro|e|saber|tenho|uma|de|sobre) )*(outra coisa|outro assunto|duvidas?|outra duvida)$/.test(falou)) { delete p.nc; p.t = 0; return { passo: 'duvida', grava }; }
  if (p.q === 'pfprazo') { const r = receberPrazo(n, conv, p, msg, grava, entendeu); if (r) return r; }
  if (p.q === 'pfdados') { const r = receberDados(n, conv, p, msg, grava); if (r) return r; }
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
  if (!pergunta && !nossaVez && t.length <= 60 && !['pfddd', 'pfimplante', ...INICIO].includes(p.q) && !LER[p.q](semMarca)) {
    // Escreveu outra coisa depois de responder. Quem avisa que está corrigindo ("na verdade são 3") já se explicou
    const corrige = /^\s*n[aã]o\s*,/i.test(msg.texto) || /\b(na verdade|alias|desculpa|desculpe|errei|corrigindo|ops|quero dizer)\b/.test(t);
    if (!p.reconf && !corrige && !/\b(quanto|qto|valor|preco|custa)\b/.test(t) && contradiz(p, LER.pfimplante(semMarca))) return confirmar(n, p, grava, nome);
    const sabia = p.implante, entendido = atrasada(p, msg.texto, grava);
    if (entendido) {
      // Repetiu o que já tinha dito ("queria fazer o protocolo"): não é novidade, a IA responde ao que ele contou
      const insiste = !!sabia && mesma(sabia) === mesma(p.implante) && !grava.exame && !grava.quantos;
      const antes = emPartes(n.mensagens.find(m => m.id === 'pfentendi').texto.replace('{entendido}', entendido));
      const partes = tocar(p) ? antes.map(x => p.v === 'lista' || p.q === 'pfquantos' ? x.replace('aperte um dos botões abaixo', 'escolha uma das opções abaixo') : x) : antes.slice(0, 1);
      return { id: p.q, grava, insiste, partes: [...partes.map(texto => ({ texto })), ...perguntar(n, p)] };
    }
  }
  // Em vez de escolher orçamento ou local, já disse o que precisa ("quero um implante"): vale como resposta da pergunta seguinte
  if (INICIO.includes(p.q) && !LER[p.q](semMarca) && LER.pfimplante(semMarca)) p.q = 'pfimplante';
  if (['pfimplante', ...INICIO].includes(p.q) && !pergunta && !nossaVez && !LER.pfimplante(semMarca) && LER[INICIO.includes(p.q) ? p.q : 'pfinicio'](semMarca)) {
    if (INICIO.includes(p.q)) guardar(p, p.q, 'orcamento', grava);
    return p.q === 'pfimplante' ? pediuOrcamento(n, p, grava) : { grava, ...seguir(n, p) };
  }
  // "Quanto custa o implante?" antes de dizer quantos: mostra as opções, também para quem veio dos R$ 700 (Dr. Cádes, 29/12/2026)
  if (!nossaVez && valorSemQuantidade(conv) === 'so') {
    if (INICIO.includes(p.q)) guardar(p, p.q, 'orcamento', grava);
    const insiste = t.split(' ').length > 5; // frase comprida ("o preço dos dois da frente"): pode já ter dito o que precisa, a IA lê
    if (p.q === 'pfimplante') return { ...pediuOrcamento(n, p, grava), insiste };
    p.orc = true;
    return { id: p.q, grava, insiste, partes: [...emPartes(n.mensagens.find(m => m.id === 'pforcamento').texto).map(texto => ({ texto })), ...perguntar(n, { ...p, viu: p.q })] };
  }
  let valor = LER[p.q](semMarca);
  // Escreveu em pedaços ("Onde fica" e, em seguida, "Sua clínica"): o que veio antes e ainda está sem resposta conta junto (Dr. Cádes, 26/12/2026)
  const antes = noiteSemResposta(conv).slice(0, -1), perguntou = antes.some(m => /\?/.test(m.texto) || noiteEntender(m.texto) && !LER[p.q](norm(m.texto)));
  const outro = pergunta || perguntou || entendeu && !(INICIO.includes(p.q) && valor) && !(grava.cidade && ['regiao', 'local'].includes(entendeu)) && !(['pfimplante', 'pfquantos'].includes(p.q) && ['total', 'socoroa'].includes(entendeu) && valor && !/\b(quanto|qto|valor|preco|custa)\b/.test(t)) && !(p.q === 'pfexame' && ['tenho', 'naotenho'].includes(entendeu));
  if (p.q === 'pfsimular') return !outro && !nossaVez && (valor || antiga && t.length <= 60 || CERTO.test(semMarca) || PULAR.test(t)) ? { grava, ...seguir(n, p) } : { grava, partes: null };
  if (p.q === 'pfexame' && chamou?.lembrete && soSim) valor = 'confirmar'; // "Ainda está aí? Já tem raio-X?": "Sim" pode ser só à primeira
  if (valor === 'confirmar') { // escreveu "raio x": pergunta uma vez se já tem ou se precisa fazer
    if (!p.conf && !pergunta) {
      p.conf = true;
      const tem = /\btomografia\b/.test(t) && !/\b(raio|raios|rx)\b/.test(t) ? 'tomo' : 'pan';
      return { id: 'pfexamequal', grava, partes: [{ interativo: { texto: n.mensagens.find(m => m.id === 'pfexamequal').texto, botoes: [{ id: 'p|' + tem, t: 'Já tenho o exame' }, { id: 'p|sem', t: 'Preciso fazer um' }] } }] };
    }
    valor = '';
  }
  if (p.q === 'pfexame' && pergunta && FALA_DE_PRECO.test(t)) valor = ''; // "quanto custa o raio-X?" não diz se já tem
  if (valor) {
    if (valor === 'alguns') jaDisse(p, semMarca, grava);
    if (valor === 'boca' && p.q === 'pfimplante') { const c = /\b(superior|de cima)\b/.test(t), b = /\b(inferior|de baixo)\b/.test(t); if (c || b) p.arcada = grava.arcada = c && b ? 'superior e inferior' : c ? 'superior' : 'inferior'; }
    guardar(p, p.q, valor, grava);
    return outro && !FALA_DE_PRECO.test(t) ? { grava, partes: null } : { grava, ...seguir(n, p) }; // respondeu e perguntou outra coisa: a resposta sai com a próxima pergunta. O preço vem no fim das perguntas
  }
  if (ult?.noite === 'atendente') return null; // já oferecemos o atendente e ele continuou escrevendo: passa para uma pessoa (noiteFalaDemais)
  const daDuvida = ['recado', 'duvida', 'especialidade', 'sotratamento'].includes(ult?.noite) || noiteOfereceuAjuda(conv);
  if (p.q === 'pfquantos' && PULAR.test(t)) { guardar(p, p.q, 'naosei', grava); return { grava, ...seguir(n, p) }; }
  // Falou de preço, entrada, boleto... antes de responder: a pergunta volta, e o preço só sai no fim (Dr. Cádes, 29/12/2026)
  if (!nossaVez && ROTEIRO.includes(p.q) && FALA_DE_PRECO.test(t) && !foraDoRoteiro(msg.texto) && !noiteValorExame(conv, msg.texto) && !/\b(onde|endereco|quando|horarios?|que dia|demora|funciona|convenio|planos?|garantia)\b/.test(t) && !/\b(exames?|raio|raios|rx|panoramic[oa]|tomografia|radiografia|consulta|avaliacao)\b/.test(t)) return insistirPergunta(n, conv, p, grava, 'pforcamento', msg.em);
  if (!nossaVez && !pergunta && !perguntou && (!entendeu || PRECOS.includes(entendeu)) && !daDuvida && t.length <= 60 && ROTEIRO.includes(p.q) && !foraDoRoteiro(msg.texto) && !(p.q === 'pflocal' && /^(n|nn|nao)\b/.test(semMarca))) return insistirPergunta(n, conv, p, grava, CERTO.test(semMarca) ? '' : 'pfdenovo', msg.em);
  if (outro || antes.length || t.length > 60 || nossaVez || ['recado', 'duvida', 'especialidade', 'sotratamento'].includes(ult?.noite) || noiteOfereceuAjuda(conv)) return null; // pediu para tirar uma dúvida: o que escreveu é a dúvida
  if (p.q === 'pflocal' && /^(n|nn|nao)\b/.test(semMarca)) return null; // não quer: não repete a pergunta, a IA responde
  if (ROTEIRO.includes(p.q)) return null;
  // Pergunta antiga: não deu para entender, pergunta mais uma vez e depois passa para a próxima
  p.t = (p.t || 0) + 1;
  if (p.t > 1 || PULAR.test(t)) { guardar(p, p.q, '', grava); return { grava, ...seguir(n, p) }; }
  if (CERTO.test(semMarca)) return { id: p.q, grava, partes: [{ texto: 'Certo!' }, ...perguntar(n, p)] };
  const aviso = emPartes(n.mensagens.find(m => m.id === 'pfdenovo').texto).map(texto => ({ texto }));
  return { id: p.q, grava, partes: [...aviso, ...perguntar(n, p)] };
}
// "Continuar orçamento" (depois de uma dúvida): volta para a pergunta que ele não respondeu, sem repetir o que já disse (Dr. Cádes, 27/12/2026)
const UM_SO = /\b(preciso|precisando|precisava|quero|queria|falta|fazer|colocar|so)\b.{0,20}\b(um|1) (so )?(implante|dente)\b/, FALA_PRECO = /\b(quanto|qto|valor|preco|custa)\b/;
// Respostas a dúvidas soltas: a pergunta do orçamento é a que veio antes delas
const DE_DUVIDA = ['enxerto', 'enxertoprecisa', 'duvida', 'maisajuda', 'atendente', 'continuar', 'voltou', 'ia', 'local', 'regiao', 'especialidade', 'agenda', 'raiovalor', 'valorde', 'precoestranho', 'naoentendi', 'audio', 'encerrar', 'despedida', 'semint', 'falaratendente', 'confirmatrat', 'tratdois', 'pessoa'];
function continuarOrcamento(n, conv) {
  const p = perfilEmDia(conv), grava = {}, msgs = (conv.msgs || []).filter(m => m.status !== 'failed');
  if (aberto(p)) {
    if (INICIO.includes(p.q)) guardar(p, p.q, 'orcamento', grava);
    if (p.q === 'pfimplante') { // já tinha escrito, no meio de outra mensagem, o que precisa
      const ditos = msgs.filter(m => m.de === 'paciente' && m.tipo === 'text' && !m.botao && !fraseDoAnuncio(m.texto)).map(m => { const t = norm(m.texto).replace(/\?/g, ' ').replace(/ +/g, ' ').trim(), v = LER.pfimplante(t) || (UM_SO.test(t) && !FALA_PRECO.test(t) ? 'um' : ''); return { t, v }; });
      const x = ditos.filter(d => d.v && d.v !== 'ja').pop();
      if (x) { if (x.v === 'alguns') jaDisse(p, x.t.match(/\b(\w+) (implantes|dentes)\b/)?.[0] || '', grava); guardar(p, 'pfimplante', x.v, grava); }
    }
    return p.q === 'pfimplante' ? pediuOrcamento(n, p, grava) : { grava, ...seguir(n, p) };
  }
  const m = msgs.filter(x => x.de === 'clinica' && x.auto && x.noite && x.texto && !x.lembrete && (!x.segue || (x.ids || []).includes('n|pgpix')) && !soOpcoes(x) && !DE_DUVIDA.includes(x.noite)).pop();
  if (!m) return null;
  if (!m.botoes?.length) return { id: m.noite, grava, partes: [{ texto: m.texto }] };
  // Mensagens antigas guardaram só o texto dos botões
  const ids = m.ids || m.botoes.map(t => { const a = Object.keys(n.botoes).find(k => n.botoes[k] === t); return a && 'n|' + a; });
  if (ids.some(x => !x)) return null;
  const itens = ids.map((id, i) => ({ id, t: m.botoes[i] }));
  return { id: m.noite, grava, partes: [{ interativo: { texto: m.texto, ...(m.lista ? { lista: { botao: 'Escolher', itens } } : { botoes: itens }) } }, ...(ids.includes('n|pgpix') && m.noite === 'pfsimulacao' ? [maisOpcoes(n)] : [])] };
}
// O que ele já contou antes das boas-vindas ("quero 3 implantes")
function perfilAntes(p, msgs) {
  const grava = {};
  for (const m of msgs) {
    const t = norm(m.texto).replace(/\?/g, '').trim();
    if (m.anuncio && !BOCA.test(t.replace(/\bprotocolos?\b/g, ' ')) && /\bprotocolos?\b/.test(t)) continue; // só repete o nome do anúncio em que clicou: pode precisar de um implante, então a pergunta sai (Dr. Cádes, 31/12/2026)
    const v = p.q === 'pfimplante' && LER.pfimplante(t); if (v === 'alguns') jaDisse(p, norm(m.texto).match(/\b(\w+) (implantes|dentes)\b/)?.[0] || '', grava); if (v && v !== 'ja') guardar(p, 'pfimplante', v, grava);
  }
  return grava;
}

const PRECOS = ['valor', 'valorunitario', 'total', 'parcelar', 'parcelado', 'semcartao', 'restricao', 'comrestricao', 'semrestricao', 'avalista', 'semavalista', 'possopagar', 'simulacao', 'boleto', 'jurosboleto', 'juroscartao', 'jurosambos', 'entradamaior', 'entradamenor'];
const COM_PERGUNTA = ['retomar', 'valor', 'anuncio', 'total', 'parcelado', 'boleto', 'jurosboleto', 'juroscartao', 'jurosambos', 'entradamenor', 'agenda', 'pagamento', 'local', 'regiao', 'proximos', 'arquivo', 'ia', 'raiovalor', 'fenelonplano'];
const DEPOIS_DO_ROTEIRO = /^(comecar|iavalor|pfsimulacao|ent(cartao|total|valor|vezes|qual|repete|boletonome|boletook)|pg(pix|cartao|boleto|boletook|avalista|posso))$/;
const FECHO = /^(quer saber mais alguma coisa|quer saber o valor parcelado|deseja saber o orcamento completo com o implante todo pronto|vamos dar inicio)\s*\?$/;
// Ajusta uma resposta do atendimento ao que já sabemos do lead. Devolve { id, partes, vistos (a mais), boca } ou null se não muda nada
function perfilResposta(n, conv, id, partes, dia) {
  const p = perfilEmDia(conv);
  if (!p || !partes?.length) return null;
  const ult = String((conv.msgs || []).filter(m => m.de === 'paciente').pop()?.texto || ''), textoDe = x => emPartes(n.mensagens.find(m => m.id === x).texto);
  const quando = t => dia ? t.replace(/\b(d)e manhã/gi, (x, d) => d === 'D' ? 'Em breve' : 'em breve') : t;
  // Boca toda sem o preço do protocolo no quadro: quem prepara é o doutor
  if (!n.valores.protocolo && p.implante === 'boca' && PRECOS.includes(id) && LER.pfimplante(norm(ult).replace(/\?/g, '').trim()) !== 'um' && !/\b(um|1) (implante|dente)\b/.test(norm(ult))) {
    const r = { id: 'pfboca', boca: true, vistos: [], partes: textoDe('pfboca').map(texto => ({ texto: quando(texto) })) };
    if (aberto(p)) r.partes.push(...perguntar(n, p));
    return r;
  }
  // Ainda falta responder uma pergunta do roteiro: nenhum preço e nenhum agendamento antes dela (Dr. Cádes, 29/12/2026)
  const travado = aberto(p) && ROTEIRO.includes(p.q), repete = ditas => ({ id: p.q, vistos: [], partes: [...ditas, ...perguntar(n, { ...p, viu: p.q })] });
  if (travado && (PRECOS.includes(id) || DEPOIS_DO_ROTEIRO.test(id))) {
    if (INICIO.includes(p.q)) p.q = p.depois || 'pfimplante';
    const ditas = id === 'iavalor' ? partes.slice(0, -1).filter(x => x.texto && !/R\$/.test(x.texto)) : [];
    return repete(ditas.length ? ditas : textoDe(id === 'comecar' ? 'pfantes' : 'pforcamento').map(texto => ({ texto })));
  }
  if (travado && id === 'ia') {
    const ditas = partes.filter(x => x.texto && !/R\$|^n[aã]o (compreendi|entendi)/i.test(x.texto));
    if (ditas.length < partes.filter(x => x.texto).length) return repete(ditas.length ? ditas : textoDe('pfantes').map(texto => ({ texto })));
  }
  if (id === 'comecar') { // já sabemos se tem exame: não pergunta de novo
    if (aberto(p)) p.q = 'fim';
    const dia1 = String((conv.msgs || []).filter(m => m.de === 'paciente').pop()?.botao || '') === 'n|diaok' && n.proximoDia;
    if (p.foto && dia1) return { id: 'pfjafoto', vistos: ['comecar', 'tenho'], partes: textoDe('pfjafotodia').map(texto => ({ texto: texto.replace('{dia}', dia1) })) };
    if (p.foto) return { id: 'pfjafoto', vistos: ['comecar', 'tenho'], partes: textoDe('pfjafoto').map(texto => ({ texto })) };
    if (!p.exame) return null;
    if (p.exame !== 'sem') return { id: 'tenho', vistos: ['comecar'], partes: [...(dia1 ? [{ texto: `Ótimo! Anotei a sua preferência: ${dia1}` }] : []), ...textoDe('pftemexame').map(texto => ({ texto: quando(texto) }))] };
    // Não tem: diz por que precisa do raio-X e já oferece o pedido, em uma mensagem (Dr. Cádes, 28/12/2026)
    const oferta = n.passo('agendarpedido');
    return { id: 'agendarpedido', vistos: ['comecar', 'naotenho'], partes: [...(dia1 ? [{ texto: `Ótimo! Anotei a sua preferência: ${dia1}` }] : []), ...(dia1 ? oferta.map(x => x.interativo ? { interativo: { ...x.interativo, texto: x.interativo.texto.replace(/^Ótimo! /, '') } } : x) : oferta)] };
  }
  if (id === 'tenho' && aberto(p)) { // disse que já tem o exame no meio das perguntas: anota e continua de onde estava
    if (!['pan', 'tomo'].includes(p.exame)) p.exame = 'pan';
    if (p.q === 'pfexame') p.q = depoisDoExame(p);
    if (p.q === 'pfsimular') return { vistos: ['tenho'], ...seguir(n, p) };
    return { id: p.q, vistos: ['tenho'], partes: [{ texto: 'Perfeito! Já anotei que você tem o exame' }, ...perguntar(n, p)] };
  }
  if (['pandados', 'semplano', 'complano'].includes(id) && p.nascimento) return { id, vistos: [], partes: partes.map(x => x.texto ? { ...x, texto: x.texto.replace(/ e sua data de nascimento/i, '') } : x) };
  if (!aberto(p) || !COM_PERGUNTA.includes(id) || !travado && (p.n || 0) >= 3) return null;
  // Tocou em Tirar dúvida: depois da resposta não repete a pergunta do orçamento, só oferece mais ajuda
  if (!PRECOS.includes(id) && !['anuncio', 'arquivo', 'local', 'regiao'].includes(id) && (conv.msgs || []).filter(m => m.de === 'paciente' && m.botao).pop()?.botao === 'n|duvida') {
    p.n = (p.n || 0) + 1;
    const fim = partes[partes.length - 1], texto = fim.interativo?.texto || fim.texto || '';
    return { id, vistos: ['maisajuda'], partes: [...partes.slice(0, -1), ...(FECHO.test(norm(texto).replace(/ ?\?/, '?')) ? [] : [{ texto }]), ...n.maisAjuda()] };
  }
  if (INICIO.includes(p.q)) p.q = p.depois || 'pfimplante'; // depois da resposta, a pergunta do roteiro (Dr. Cádes, 29/12/2026)
  p.n = (p.n || 0) + 1;
  if (['valor', 'anuncio', 'total', 'parcelado', 'boleto'].includes(id)) p.preco = true;
  const fim = partes[partes.length - 1], texto = fim.interativo?.texto || fim.texto || '';
  return { id, vistos: [], partes: [...partes.slice(0, -1), ...(FECHO.test(norm(texto).replace(/ ?\?/, '?')) ? [] : [{ texto }]), ...perguntar(n, p)] };
}
// Guarda na ficha do lead e devolve a linha do histórico
function perfilNaFicha(l, grava) {
  const ks = Object.keys(grava).filter(k => grava[k]);
  if (!ks.length) return '';
  const rotulo = k => k === 'nascimento' ? grava[k].split('-').reverse().join('/') : OPCOES[grava[k]]?.r || grava[k];
  const aVista = x => ['pix', 'cartao'].includes(x);
  if (aVista(grava.pagamento) && !aVista(l.perfil?.pagamento) && !l.pixCartaoEm) l.pixCartaoEm = Date.now(); // primeira vez que escolhe Pix ou cartão, também quem trocou o boleto: ver lib/meta-evento.js
  l.perfil = { ...(l.perfil || {}), ...grava };
  if (!l.perfil.quantos) delete l.perfil.quantos;
  if (!l.perfil.arcada || grava.implante && grava.implante !== 'boca') delete l.perfil.arcada;
  if (grava.nascimento && !l.pid) { l.nascimento = grava.nascimento; l.dadosLidos = { ...(l.dadosLidos || {}), nascimento: grava.nascimento, em: Date.now() }; }
  return 'Respondeu: ' + ks.map(k => `${NOMES[k]} ${rotulo(k)}`).join(', ');
}

// O doutor ditou o que o caso precisa (lib/recado.js): segue como se o lead tivesse tocado naquela opção. x = { tipo: 'um', 'mais' ou 'boca', quantos, arcada }.
// Não muda a conversa: devolve o perfil novo, o que vai para a ficha e a próxima pergunta, ou a simulação se já sabemos o resto
function perfilEscolher(n, conv, x) {
  const p = { ...perfilNovo(conv.wa), ...(conv.noite?.perfil || {}), q: 'pfimplante', t: 0, n: 0 }, grava = {};
  for (const k of ['quantos', 'arcada', 'volta', 'longe', 'orc', 'convite', 'depois', 'preco', 'avisouMais', 'viu']) delete p[k];
  if (x.quantos > 1) p.quantos = grava.quantos = String(x.quantos);
  guardar(p, 'pfimplante', x.tipo, grava);
  if (p.q === 'pfexame' && p.exame) p.q = depoisDoExame(p); // já respondeu do exame antes
  grava.arcada = x.arcada || '';
  if (x.arcada) p.arcada = x.arcada;
  const { id, partes } = seguir(n, p);
  return { perfil: p, grava, id, partes };
}
// Pergunta em aberto (ou null). Com n, devolve também o texto e as opções dela, para chamar de novo quem parou aqui
function perfilPendente(p, n) {
  if (!aberto(p)) return null;
  if (!n) return ANTIGAS.includes(p.q) ? 'pfsimular' : p.q;
  const fim = perguntar(n, { ...p, viu: p.q })[0], { texto, ...opcoes } = fim.interativo || { texto: fim.texto };
  return { pergunta: texto, ...opcoes };
}
// A pergunta do roteiro que está aberta, para a IA ler o que a pessoa escreveu: { pergunta, opcoes: [{ id, t }] } ou null
const EXPLICA = { um: 'só 1 implante, 1 dente; quebrou ou falta um dente só', mais: 'mais de um implante, alguns dentes', boca: 'todos os dentes de cima ou de baixo, a boca toda, protocolo, usa dentadura', ja: 'já tem o pino do implante na boca', sem: 'não tem raio-X nem tomografia', pan: 'já tem o raio-X, mesmo antigo, em casa ou guardado em outro lugar', tomo: 'já tem a tomografia', logo: 'tem pressa, quer começar já', ummes: 'nas próximas semanas, em até 1 mês', pesquisa: 'só pesquisando, sem data, depende do dinheiro, ou só daqui a mais de 1 mês', naosei: 'não sabe quantos' };
function perguntaAberta(n, conv) {
  const p = conv?.noite?.perfil;
  if (!perfilTravado(conv) && !(aberto(p) && p.q === 'pfsimular') || ['pfddd', ...INICIO].includes(p.q)) return null;
  if (p.q === 'pfsimular') return { pergunta: 'Quer ver o seu orçamento agora?', opcoes: [{ id: 'simular', t: 'Quer ver o orçamento, o preço ou a simulação' }] };
  return { pergunta: emPartes(n.mensagens.find(m => m.id === p.q).texto).pop(), opcoes: [...PERGUNTAS[p.q][p.v], ...(p.q === 'pfquantos' ? ['boca'] : [])].filter(o => o !== 'duvida').map(o => ({ id: o, t: OPCOES[o].t + (EXPLICA[o] ? ` (${EXPLICA[o]})` : '') })) };
}
module.exports = { perguntaAberta, maisOpcoes, perfilAberto: aberto, perfilTravado, perfilRepetir, perfilEscolher, perfilJuntar, dddFora, continuarOrcamento, valorSemQuantidade, perfilEmDia, perfilPagamento, perfilFechar, cumprimentou, perfilPendente, perfilNovo, perfilReceber, perfilAntes, perfilResposta, perfilNaFicha, perfilAbrir, acharCidade, LER };
