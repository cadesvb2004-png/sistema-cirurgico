// Atendimento automático: o lead estava interessado, recebeu uma resposta e parou. O sistema puxa a conversa de novo.
// Aqui fica só a lógica, sem rede: quando chamar, em que ponto a conversa parou, os botões e o texto reserva.
// Quem escreve a mensagem é a IA (iaRetomar, em lib/ia.js), lendo a conversa; o texto reserva sai se ela falhar.
// Regras em /regua-auto.json, a.sumiu = { ligado, min: [30], madrugada, manha, maximoPorDia, textos }.
// A contagem começa a cada resposta automática e acaba quando ele responde ou uma pessoa da clínica escreve.
// min: espera antes de cada chamada, em minutos. A de 18 horas depois saiu em 29/12/2026: do 2º dia em diante valem as 4 réguas (lib/seguir.js); se ele responder e parar de novo, volta ao primeiro tempo.
// maximoPorDia: no máximo 2 chamadas em 24 horas, some quantas vezes ele parar. Insistir mais faz a pessoa bloquear o número (Dr. Cádes, 25/12/2026).
// orcamento: logo depois da simulação do orçamento, 3 minutos e mais 7. Sem resposta, mais nada (Dr. Cádes, 25/12/2026).
// local: recebeu o endereço e não respondeu mais nada: em até 5 minutos (a tarefa roda de minuto em minuto) (Dr. Cádes, 25/12/2026).
// precisa: não respondeu o que precisa (PRECISA): também em até 5 minutos.
// preco: recebeu um valor (Pix, cartão, boleto...) e sumiu: em até 5 minutos. Sem resposta, mais nada (Dr. Cádes, 25/12/2026).
// madrugada: quantas chamadas saem também de madrugada (ele acabou de escrever, está acordado); as outras esperam as a.sumiu.manha.
const { soCoroa, noiteAssumida, noiteMensagem, noiteDados, noiteQuanto, noiteQual, noiteFalta, soCortes, emPartes } = require('./madrugada.js');
const { perfilPendente, perfilEmDia } = require('./perfil.js');
const { caroPendente } = require('./caro.js');
const { voltaId } = require('./volta.js');
const { ligacaoAcabou, ligacaoPendente } = require('./ligacao.js');
const { recusaDita } = require('./retorno.js');

// Última resposta automática -> em que ponto parou. Fora da lista (pessoa, socoroa, arquivo, dados, pfboca...), a vez é da clínica ou a conversa acabou
const PONTO = {
  ...Object.fromEntries(['valor', 'valorunitario', 'anuncio', 'total', 'totalvarios', 'parcelado', 'parceladovarios', 'boleto', 'boletovarios', 'jurosboleto', 'prazoboleto', 'prazoimediata', 'prazoprotese', 'juroscartao', 'jurosambos', 'entradamenor', 'possopagar', 'pagamento', 'local', 'regiao', 'como', 'agenda', 'ia', 'voltou', 'audio', 'sotoque', 'fenelonhora', 'fenelonlocal', 'fenelonplano', 'pffim', 'pfsimulacao', 'enxerto', 'enxertoprecisa', 'recado'].map(k => [k, 'info'])),
  ...Object.fromEntries(['parcelar', 'semcartao', 'restricao', 'comrestricao', 'avalista', 'entradamaior', 'comecar', 'naotenho', 'agendarpedido', 'pedir', 'qual', 'caro', 'caropartes', 'caropartesnome', 'caropartessemboleto', 'caropartes2', 'caropartesparcelado', 'caropartesboleto', 'caropartesboleto2', 'caropartescartao1', 'caropartescartao2', 'caropartesfuturo', 'caroforma', 'caroencerrar', 'carovalores', 'carotemfoto', 'carofoto', 'caromais', 'caroentrada', 'caroentradaok', 'caroparcela', 'caroconfirma', 'caromaisvezes', 'caromaisvezesnao', 'pgpix', 'pgcartao', 'pgboleto', 'pgboletook', 'pgavalista', 'pgposso', 'proximos', 'agendaoutro', 'qualprotese', 'precoestranho', 'entqual', 'entcartao', 'enttotal', 'entvalor', 'entvezes', 'entrepete', 'entboletonome', 'entboletook', 'confirmatrat', 'pesqoutro', 'pesqsim', 'pesqnao', 'pesqsemfoto', 'lighora'].map(k => [k, 'pergunta'])),
  ...Object.fromEntries(['pandados', 'semplano', 'complano', 'faltanome', 'faltanasc', 'nascerrado'].map(k => [k, 'dados'])),
  naoexame: 'exame', fotoboca: 'exame', duvida: 'duvida'
};
const validas = conv => (conv?.msgs || []).filter(m => m.status !== 'failed' && m.tipo !== 'reaction');

// Agradeceu ou disse só "ok" ("Obrigado!"): não diz se quer continuar. conv.noite.nada: a IA leu e também achou que não pede resposta
const soAgradeceu = (conv, m) => m?.de === 'paciente' && (m.tipo === 'text' && !m.botao && soCortes(conv, m.texto, conv.msgs.slice(0, conv.msgs.indexOf(m)).filter(x => x.de === 'clinica' && x.status !== 'failed' && !x.lembrete)) || conv.noite?.nada === m.id);
// { ponto, id, falta } de onde ele parou, ou null quando não cabe chamar
// Régua nova (lib/roteiro-novo.js): parou numa pergunta, ou viu o preço e não tocou em mais nada. A abertura é da régua de quem nunca respondeu
function novaOnde(conv) {
  const nv = conv.noite.nova, passo = nv.q === 'abre' ? '' : require('./roteiro-novo.js').novaPasso(nv), msgs = validas(conv).filter(m => !m.lembrete);
  let ult = msgs.pop();
  while (passo === 'preco' && soAgradeceu(conv, ult)) ult = msgs.pop(); // viu o preço e só agradeceu: a conversa não para aí
  return !passo || ult?.de !== 'clinica' || !ult.auto || ult.segue ? null : passo === 'preco' ? conv.noite.liga ? { ponto: 'pergunta', id: 'lighora' } : { ponto: 'info', id: 'pfsimulacao' } : { ponto: 'pergunta', id: 'pfnova' };
}
function sumiuOnde(conv) {
  if (!conv || conv.filtro || noiteAssumida(conv) || soCoroa(conv) || ligacaoAcabou(conv)) return null; // já respondeu ao convite da ligação: nenhum lembrete
  if (conv.noite?.nova?.q) { const m = validas(conv).filter(x => x.de === 'paciente').pop(); return m && ['fim', 'agora'].includes(recusaDita(conv, m)) ? null : novaOnde(conv); }
  const deleUlt = validas(conv).filter(m => m.de === 'paciente').pop();
  if (deleUlt && ['fim', 'agora'].includes(recusaDita(conv, deleUlt))) return null; // recusou ou se despediu: nenhum lembrete (Dr. Cádes, 30/12/2026)
  const msgs = validas(conv), semChamadas = msgs.filter(m => !m.lembrete), ult = semChamadas[semChamadas.length - 1];
  if (soAgradeceu(conv, ult)) {
    let antes = msgs.slice(0, msgs.indexOf(ult));
    while (soAgradeceu(conv, antes[antes.length - 1])) antes = antes.slice(0, -1);
    const onde = sumiuOnde({ ...conv, msgs: antes });
    if (!onde || /^pf/.test(onde.id) && onde.ponto === 'pergunta' || !['info', 'pergunta'].includes(onde.ponto) || ['qual', 'semavalista'].includes(onde.id)) return onde;
    // Recebeu o orçamento e só agradeceu: a conversa nunca para aí (Dr. Cádes, 29/12/2026). Se esta pergunta já saiu porque ele tinha ficado mudo, vai a versão curta, com os
    // mesmos botões; se já tinha agradecido antes, mais nada
    const obrigado = /obr?ig|obg|valeu|vlw|agradec|grat[oai]/i.test(ult.texto || ''), ja = antes.slice(antes.map(m => m.de).lastIndexOf('paciente') + 1).filter(m => m.noite === 'continuar').pop();
    return !ja ? { ponto: 'pergunta', id: 'continuar', obrigado } : ja.alvo !== 'continuar' ? { ponto: 'pergunta', id: 'continuar', obrigado, curta: true } : null;
  }
  if (!ult || ult.de !== 'clinica' || !ult.noite || ult.segue) return null;
  // Só recebeu as boas-vindas e nunca falou nada: é da régua de quem nunca respondeu
  const primeira = msgs.find(m => m.de === 'clinica');
  const falou = msgs.some(m => m.de === 'paciente' && m.em > primeira.em) || msgs.some(m => m.noite && !/^pf/.test(m.noite));
  if (!falou) return null;
  // Perguntou algo que serve para a Fenelon e para o consultório e a resposta foi outra coisa: responde logo
  const i = msgs.map(m => m.de).lastIndexOf('paciente'), dele = msgs[i];
  if (dele?.tipo === 'text' && msgs.slice(i + 1).every(m => m.lembrete || ['faltanome', 'faltanasc', 'nascerrado'].includes(m.noite)) && noiteQual({ msgs: msgs.slice(0, i) }, dele.texto) === 'qual') return { ponto: 'pergunta', id: 'qual', ja: true };
  // Nome sujo e sem avalista: se já perguntamos do Pix ou do cartão de terceiros, não insiste (vai para Perdido); senão, pergunta
  if (ult.noite === 'semavalista') return { ponto: msgs.slice(msgs.map(m => m.de).lastIndexOf('paciente') + 1).some(m => (m.botoes || []).some(b => /encerrar|não consigo/i.test(b))) ? 'perder' : 'pergunta', id: 'semavalista' };
  // Disse que não tem interesse: espera o motivo, ou a resposta à nossa tentativa, sem lembretes; depois vai para Perdido
  if (['caro', 'caropartes', 'caropartesnome', 'precoestranho'].includes(ult.noite) && conv.noite?.motivo) return { ponto: 'perder', id: 'contorno' }; // tinha tocado em "Não tenho interesse" por causa do preço
  if (ult.noite === 'analisou') return { ponto: 'perder', id: 'analisou' }; // não respondeu à mensagem de 24 horas: Perdido e a régua do 3º e do 6º dia (Dr. Cádes, 27/12/2026)
  if (['motivo', 'contorno'].includes(ult.noite)) return { ponto: 'perder', id: ult.noite };
  const q = perfilPendente(perfilEmDia(conv));
  if (q && (ult.noite === q || ['pfnasc', 'pfcidade'].includes(ult.noite) || /^pfdados/.test(ult.noite) || PONTO[ult.noite] === 'info')) return { ponto: 'pergunta', id: q };
  const ponto = PONTO[ult.noite];
  if (!ponto) return null;
  const pendente = ponto === 'info' ? noiteFalta(conv) : [];
  if (pendente.length) return { ponto: 'dados', id: ult.noite, falta: pendente.map(x => x.replace(/^(seu|sua) /, '')) }; // respondemos uma pergunta, mas os dados do pedido ainda faltam
  if (ponto !== 'dados') return { ponto, id: ult.noite };
  const d = noiteDados(conv) || {}, semNasc = !d.nascimento && !conv.noite?.perfil?.nascimento;
  const falta = [!d.nome && 'nome completo', semNasc && 'data de nascimento'].filter(Boolean);
  return falta.length ? { ponto, id: ult.noite, falta } : null;
}
// Acabou de receber a simulação do orçamento e não respondeu nada (quem já mandou o exame espera o doutor: segue os tempos normais)
const noOrcamento = (conv, onde) => onde.id === 'pfsimulacao' && !conv.noite?.perfil?.foto;
// A última resposta foi um valor
const VALORES = ['valor', 'valorunitario', 'anuncio', 'total', 'totalvarios', 'parcelado', 'parceladovarios', 'boleto', 'boletovarios', 'jurosboleto', 'juroscartao', 'jurosambos', 'possopagar', 'pfsimulacao'];
const noPreco = onde => onde.ponto === 'info' && VALORES.includes(onde.id);
// Parou numa pergunta sobre o que ele precisa: um, mais de um, boca toda, já tem, quantos, exame, completo ou só a prótese (Dr. Cádes, 25/12/2026)
const PRECISA = ['pfddd', 'pfinicio', 'pfimplante', 'pfmais', 'pfquantos', 'pfja', 'pfexame', 'pfexamequal', 'pfprazo', 'pfdados', 'pfnova', 'qualprotese', 'pesqoutro', 'pesqsim', 'pesqnao', 'pesqsemfoto'];
// Parou numa pergunta da negociação do preço (lib/caro.js): um lembrete só, "você ainda está aí?" [Continuar | Encerrar]; sem resposta em
// a.sumiu.negociacao minutos, vai para Perdido (Dr. Cádes, 25/12/2026). Fora daqui: quem já disse a condição (carofim), quem ficou de mandar o outro orçamento e as duas etapas
const NEGOCIA = ['caro', 'carovalores', 'carotemfoto', 'caroforma', 'caromais', 'caroentrada', 'caroentradaok', 'caroparcela', 'caroconfirma', 'caromaisvezes', 'caromaisvezesnao'];
// Já perguntamos se quer continuar (agradeceu e parou) ou o que achou do preço (tocou em Encerrar): se não responder, não recebe mais nada.
// Vale também para quem já recebeu todas as chamadas. O automático continua ligado, e em 1 hora a etapa passa para "Não respondeu";
// se ele escrever, volta para "Em conversa" (Dr. Cádes, 25/12/2026)
// A de quem ficou mudo depois do orçamento (alvo diferente de 'continuar') não é a última: 2 horas depois ainda sai a outra
const ULTIMA = ['continuar', 'caroencerrar'], foiUltima = m => ULTIMA.includes(m.noite) && !(m.noite === 'continuar' && m.lembrete && m.alvo !== 'continuar');
// Escreveu nesta madrugada e parou: recebe os lembretes nos tempos normais, sem esperar a manhã. O de quem escreveu ontem, o de 18 horas
// e o da mesma pergunta já lembrada hoje continuam esperando as a.sumiu.manha (Dr. Cádes, 28/12/2026)
const daMadrugada = (conv, agora, hora) => { const em = conv?.ultimaRecebidaEm || 0; return agora - em < 8 * 3600000 && hora(agora) < 8 && hora(em) < 8; };
// { fim }, { espera }, { perder }, { calar } ou { vez, onde }. na(t) diz se está no horário de envio; hora(t), a hora de Brasília
function sumiuDecidir(st, conv, a, agora, na, hora) {
  const s = a.sumiu, onde = s?.ligado ? sumiuOnde(conv) : null;
  if (!onde) return { fim: true };
  const msgs = validas(conv), ult = msgs[msgs.length - 1], depois = msgs.slice(msgs.map(m => m.de).lastIndexOf('paciente') + 1);
  const calar = () => agora < ult.em + (s.calar || 60) * 60000 ? { espera: true } : { calar: true, onde };
  if (msgs.filter(m => m.de === 'clinica').pop()?.noite === 'caroencerrar') return calar(); // encerrou: nenhum lembrete, nem se só agradecer (Dr. Cádes, 25/12/2026)
  // Achou caro e ouviu a comparação com as outras clínicas: já tem os botões, e cobrar resposta não faz sentido. Nada mais hoje; amanhã segue a régua (Dr. Cádes, 29/12/2026)
  if (onde.ponto !== 'perder' && conv.noite?.caro?.cmp && conv.noite.caro.p === 'caro' && msgs.filter(m => m.de === 'clinica').pop()?.noite === 'caro') return calar();
  // Recebeu o orçamento e não respondeu: em 5 minutos, "Você quer continuar com o atendimento?" [Falar com o doutor | Só pesquisando] (Dr. Cádes, 31/12/2026); 2 horas depois, a última
  const orc = !!s.orcamento && (noOrcamento(conv, onde) || noPreco(onde) && depoisDoPreco(conv, onde) && !conv.noite?.perfil?.foto), rapidas = orc ? 1 : 0; // a primeira não espera a manhã nem conta no limite do dia
  const acabou = () => !orc ? calar() : agora < ult.em + (s.calar || 60) * 60000 ? { espera: true } : { perder: true, orc: true, onde };
  const chamou = depois.some(m => m.lembrete || foiUltima(m));
  if (onde.id === 'analisou') return agora < ult.em + (s.calar || 60) * 60000 ? { espera: true } : { perder: true, orc: true, onde }; // sai perto das 24 horas: vale mesmo depois delas
  if (agora - (conv.ultimaRecebidaEm || 0) > 24 * 3600000 - 5 * 60000) return chamou && onde.ponto !== 'perder' ? orc ? { perder: true, orc: true, onde } : { calar: true, onde } : { fim: true };
  if (onde.ja) return { vez: 0, onde, ultima: false };
  if (onde.ponto === 'perder') return agora < ult.em + (onde.id === 'semavalista' ? s.perder || 10 : s.motivo || 60) * 60000 ? { espera: true } : { perder: true, onde };
  if (depois.some(foiUltima)) return calar();
  // Agradeceu: é resposta ao que ele escreveu, e não insistência. Sai logo, a qualquer hora, e não conta no limite do dia
  if (onde.id === 'continuar') return agora < Math.max(ult.em, st.tentou || 0) + (onde.obrigado ? s.agradeceu || 1 : s.orcamento?.[0] || 3) * 60000 ? { espera: true } : { vez: 0, onde, ultima: false };
  const vez = new Set(depois.filter(m => m.lembrete).map(m => m.lembrete)).size;
  const hoje = msgs.filter(m => m.lembrete && !m.segue && agora - m.em < 24 * 3600000).length;
  const repete = !vez && msgs.some(m => m.lembrete && m.alvo === onde.id && agora - m.em < 24 * 3600000); // já lembramos desta mesma pergunta hoje: não chama de novo em poucos minutos (Dr. Cádes, 26/12/2026)
  const min = onde.id === 'carofoto' ? s.carofoto || [60] : orc ? s.orcamento : s.local && ['local', 'pflocal'].includes(onde.id) && ['local', 'regiao'].includes(msgs.filter(m => m.de === 'clinica' && !m.lembrete).pop()?.noite) ? s.local : s.preco && noPreco(onde) ? s.preco : s.precisa && PRECISA.includes(onde.id) ? s.precisa : s.min; // esperando o outro orçamento: um lembrete depois de 1 hora e mais nada
  if (vez && NEGOCIA.includes(onde.id)) return agora < ult.em + (s.negociacao || 60) * 60000 ? { espera: true } : { perder: true, negocia: true, ja: vez, cheio: hoje >= (s.maximoPorDia || 2), onde };
  if (vez >= min.length || vez >= rapidas && hoje >= (s.maximoPorDia || 2) + (orc ? rapidas : 0)) return vez ? acabou() : { fim: true };
  if (repete) return calar(); // hoje já perguntamos isto: amanhã segue a régua (lib/seguir.js)
  if (agora < Math.max(ult.em, st.tentou || 0) + min[vez] * 60000) return { espera: true };
  if (vez >= Math.max(rapidas, s.madrugada || 0) && !daMadrugada(conv, agora, hora) && (!na(agora) || hora(agora) < (s.manha || 0))) return { espera: true };
  return { vez, onde, ultima: onde.id !== 'carofoto' && vez === min.length - 1 };
}
// Só ouviu a explicação dos R$ 700: o próximo passo é ver o implante completo
const so700 = (conv, onde) => ['valor', 'valorunitario'].includes(onde.id) && !(conv.noite?.vistos || []).some(x => ['pfsimulacao', 'total', 'parcelado', 'boleto', 'possopagar', 'anuncio'].includes(x));
// Parou numa informação e já tinha recebido algum preço do automático
function depoisDoPreco(conv, onde) {
  const v = conv.noite?.vistos || [];
  if (so700(conv, onde)) return false;
  return onde.ponto === 'info' && !['tenho', 'naotenho', 'pedir', 'pandados'].some(x => v.includes(x)) && (conv.msgs || []).some(m => m.de === 'clinica' && m.auto && m.status !== 'failed' && /R\$/.test(m.texto || ''));
}
// 1º lembrete: sobre a última pergunta sem resposta. 2º, 2 horas depois: se ficou com dúvida ou dificuldade (Dr. Cádes, 29/12/2026, 21h37). Fora: quem parou
// no orçamento, que tem o texto dele na régua 2, e quem ficou de mandar a foto do outro orçamento
const deAjuda = (conv, onde, vez) => vez === 1 && !onde.ja && onde.id !== 'carofoto' && !depoisDoPreco(conv, onde);
const AJUDA = [{ id: 'interesse|sim', t: 'Quero continuar' }, { id: 'n|duvida', t: 'Falar com o doutor' }, { id: 'interesse|nao', t: 'Não tenho interesse' }];
// A nossa última mensagem foi essa e ele respondeu só "sim" ou "não", escrito: é sobre a dúvida, e não sobre a pergunta de antes. O "não" volta para onde ele parou
function sumiuAjudaResposta(conv, msg) {
  if (msg?.tipo !== 'text' || msg.botao) return null;
  const m = validas(conv).filter(x => x.de === 'clinica').pop(), t = String(msg.texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (m?.ajuda !== true) return null;
  return /^(s|ss|sim|tenho|fiquei|sim (tenho|fiquei)|tenho sim|fiquei sim|(tenho |sim )?(uma )?duvidas?)$/.test(t) ? 'n|duvida' : /^(n|nn|nao|nao (tenho|fiquei)|nenhuma|sem duvidas?|nao tenho (duvidas?|nenhuma)|quero continuar|continuar)$/.test(t) ? 'interesse|sim' : null;
}
// O que vai junto da mensagem: { pergunta: texto da pergunta em aberto, opcoes: botões ou lista }
function sumiuAnexo(conv, n, onde, ultima, dia, vez) {
  if (deAjuda(conv, onde, vez)) return { pergunta: '', opcoes: { botoes: AJUDA } };
  if (conv.noite?.nova?.q) return require('./roteiro-novo.js').novaPendente(n, conv);
  let pergunta = '', opcoes = {};
  if (onde.id === 'lighora') ({ texto: pergunta, ...opcoes } = ligacaoPendente(n, conv).interativo);
  else if (/^pf/.test(onde.id) && onde.ponto === 'pergunta') ({ pergunta, ...opcoes } = perfilPendente(conv.noite.perfil, n));
  else if (onde.id === 'confirmatrat') ({ texto: pergunta, ...opcoes } = conv.noite?.trat ? require('./tratamento.js').tratPergunta(n, conv.noite.trat, true).interativo : { texto: '' });
  else if (/^caro/.test(onde.id)) { const x = caroPendente(conv, n); pergunta = x.pergunta; opcoes = x.botoes.length ? { botoes: x.botoes } : {};
    // Continuar repete a pergunta com os botões dela; por isso ela só vai junto quando a resposta é escrita
    if (NEGOCIA.includes(onde.id)) { if (x.botoes.length) pergunta = ''; opcoes = { botoes: [{ id: 'caro|continuar', t: 'Continuar' }, { id: 'caro|encerrar', t: 'Encerrar' }] }; } }
  else if (['info', 'pergunta'].includes(onde.ponto)) {
    // Os mesmos botões que a resposta teria agora: os assuntos que ele ainda não viu, e o próximo passo
    const id = n.mensagens.some(m => m.id === onde.id && (m.opcoes || m.assuntos)) ? onde.id : 'local';
    const fim = onde.id === 'entradamaior' ? {} : noiteMensagem(n, id, conv.noite?.vistos || [], dia, noiteQuanto(conv)).pop() || {};
    opcoes = { botoes: fim.interativo?.botoes || [] };
    if (onde.ponto === 'pergunta') pergunta = fim.interativo?.texto?.replace(/^Ótimo! (?=O Dr\.)/, '') || emPartes(n.mensagens.find(m => m.id === onde.id).texto).pop();
    else if (!opcoes.botoes.length) opcoes = { botoes: [{ id: 'n|duvida', t: n.botoes.duvida }] };
  } else if (onde.ponto === 'exame') opcoes = { botoes: [{ id: 'n|tenho', t: 'Já tenho' }, { id: 'n|naotenho', t: 'Não tenho o exame' }] };
  // Já recebeu o preço e parou: a mesma mensagem de quem agradece, com os mesmos botões (Dr. Cádes, 29/12/2026). Quem já está no pedido do exame segue com os botões do assunto
  if (!vez && depoisDoPreco(conv, onde)) { const x = noiteMensagem(n, 'continuar', [], dia).pop().interativo; return { pergunta: x.texto, opcoes: { botoes: x.botoes } }; }
  if (depoisDoPreco(conv, onde)) opcoes = { botoes: [['duvida', 'Falar com o doutor'], ['temorc', 'Já tenho orçamento'], ['pesqfim', 'Encerrar atendimento']].map(([a, t]) => ({ id: 'n|' + a, t })) };
  if (ultima && !opcoes.lista && !(opcoes.botoes || []).some(b => ['n|fimja', 'n|pesqfim', 'caro|encerrar'].includes(b.id))) {
    const t = 'Não tenho interesse', b = opcoes.botoes || [];
    if (onde.ponto !== 'pergunta' || b.length < 3) opcoes = { botoes: [...b.slice(0, 2), { id: voltaId(t), t }] };
  }
  return { pergunta, opcoes };
}
// Primeiro nome para usar na mensagem, ou '' quando o perfil do WhatsApp não parece um nome
const TITULOS = /^(dr|dra|sr|sra|srta|prof|profa|professor|professora|dona|seu|pastor|pastora|pr|irmao|irma|tia|tio|vo)$/, ABREVIADOS = { fco: 'Francisco', fca: 'Francisca', ma: 'Maria', mª: 'Maria', jse: 'José' };
const NAO_NOME = /^(deus|jesus|cristo|amor|vida|fe|paz|mae|pai|mamae|papai|familia|loja|casa|bar|auto|oficina|salao|studio|estudio|barbearia|mercado|motorista|uber|vendas|venda|contato|whatsapp|user|usuario|cliente|gratidao|quadros?|artes?|moda|modas|lanches|pizzaria|restaurante|construtora|construcoes|reformas|pinturas?|gesso|moveis|marcenaria|vidracaria|grafica|servicos|eletrica|refrigeracao|transportes?|fretes?|distribuidora|celulares|informatica|estetica|beleza|clinica|escola|igreja|ministerio|advocacia|imobiliaria|minha|meu|meus|so|eu|tudo|sem|nada|o|a|os|as|de|da|do|com|em|rei|princesa|gata|gato|flor|anjo|bebe|zap|novo|nova|pix)$/;
function sumiuNome(nome) {
  if (/@|\d{3}|www|https?/i.test(String(nome || ''))) return '';
  const limpo = x => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const p = String(nome || '').split(/[\s_.,|/-]+/).map(x => x.replace(/[^\p{L}ª']/gu, '')).filter(Boolean).filter((x, i) => !(i === 0 && TITULOS.test(limpo(x))))[0] || '', k = limpo(p);
  if (ABREVIADOS[k]) return ABREVIADOS[k];
  if (k.length < 3 || k.length > 14 || !/[aeiouy]/.test(k) || NAO_NOME.test(k) || TITULOS.test(k) || /(.)\1\1/.test(k)) return '';
  return p[0].toUpperCase() + p.slice(1).toLowerCase();
}
// Troca {nome}; sem nome, tira a vírgula que sobra e acerta a maiúscula
function sumiuComNome(texto, nome) {
  if (nome) return texto.replace(/\{nome\}/g, nome);
  const t = texto.replace(/^\s*\{nome\}\s*[,!.:]*\s*/, '').replace(/,?\s*\{nome\}/g, '').trim();
  return t ? t[0].toUpperCase() + t.slice(1) : t;
}
// Parou numa pergunta com botões das perguntas iniciais: repete só a pergunta, curta, sem passar pela IA (ela perguntava também se ficou dúvida)
const CURTAS = { pfexame: 'Você já tem um raio-X da boca toda ou uma tomografia?' };
const sumiuPergunta = (a, onde, vez, pergunta) => onde.ponto === 'pergunta' && /^(pf|pesq)/.test(onde.id) && !onde.ja ? sumiuReserva(a, onde, vez, CURTAS[onde.id] || pergunta.split('\n').pop()) : null;
// Texto reserva, para quando a IA falhar
function sumiuReserva(a, onde, vez, pergunta, conv) {
  const l = conv && depoisDoPreco(conv, onde) ? a.sumiu.textos.depoispreco : a.sumiu.textos[onde.ponto] || a.sumiu.textos.info;
  return emPartes((l[vez] || a.sumiu.textos.fim).replace(/\{falta\}/g, (onde.falta || []).join(' e sua ')).replace(/\{pergunta\}/g, pergunta));
}
// Pedido da panorâmica, parou no nome ou na data de nascimento: pode estar com receio de golpe. A primeira chamada explica para que serve o dado (null: não é o caso)
function sumiuParaQue(a, onde, vez, pergunta, conv) {
  if (conv?.noite?.nova?.q && onde.id === 'pfsimulacao') return emPartes(a.sumiu.textos.depoispreco[vez] || a.sumiu.textos.depoispreco[1]);
  const jaFoi = t => (conv?.msgs || []).some(m => m.lembrete && String(m.texto || '').includes(t)); // não repete a mesma pergunta: a IA escreve de outro jeito
  if (conv && deAjuda(conv, onde, vez)) return emPartes(a.sumiu.textos.ajuda);
  const ultMsg = conv && validas(conv).filter(m => m.de === 'clinica' && !m.lembrete).pop();
  if (!vez && ['local', 'pflocal'].includes(onde.id) && ['local', 'regiao'].includes(ultMsg?.noite) || !vez && onde.id === 'regiao') return emPartes(a.sumiu.textos.local);
  if (!vez && conv && so700(conv, onde)) return emPartes(a.sumiu.textos.completo);
  if (!vez && conv && depoisDoPreco(conv, onde) && pergunta && !(conv.msgs || []).some(m => m.noite === 'continuar' && m.status !== 'failed')) return emPartes(pergunta);
  if (!vez && conv && depoisDoPreco(conv, onde) && !jaFoi(a.sumiu.textos.depoispreco[0].replace(/^\{nome\},? */, ''))) return emPartes(a.sumiu.textos.depoispreco[0]);
  if (vez === 1 && conv && depoisDoPreco(conv, onde)) return emPartes(a.sumiu.textos.depoispreco[1]);
  if (onde.id === 'carofoto') return emPartes(a.sumiu.textos.carofoto[vez]);
  if (/^caro/.test(onde.id)) return [sumiuReserva(a, onde, vez, pergunta).join(' ')]; // uma mensagem só
  const t = a.sumiu.textos.paraque;
  return !vez && t && onde.ponto === 'dados' ? emPartes(t) : null;
}
module.exports = { daMadrugada, sumiuPergunta, sumiuOnde, sumiuDecidir, sumiuAnexo, sumiuNome, sumiuComNome, sumiuReserva, sumiuParaQue, deAjuda, sumiuAjudaResposta };
