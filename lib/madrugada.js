// Atendimento automático da madrugada: decide o que responder ao lead que chama enquanto ninguém está atendendo.
// Só lógica, sem rede (quem manda é o api/whatsapp.js). Textos em /atendimento-madrugada.json; o que for editado na
// Régua fica em config:marketing.madrugada. Botões chegam como "n|assunto".
// O botão "Atendimento automático" (Conversas) usa o mesmo roteiro a qualquer hora: config:marketing.madrugada.agora = { em }
// guarda quando foi ligado, e só entra quem chamou pela primeira vez depois disso.
// conv.noite = { em, vistos: [assuntos já respondidos] }
const PADRAO = require('../atendimento-madrugada.json');
const { dadosDaConversa } = require('./dados-paciente.js');

const CONHECE = require('../conhecimento-ia.json');

// Valores do quadro "Valores e informações" (Conversas), em config:marketing.madrugada.info = { valores, texto, em }.
// {total} é o pacote completo à vista no Pix. Nos textos entram como {implante} {coroa} {provisorio} {total} {parcela} {totalcartao}: mudou no quadro, muda em todas as respostas.
const reais = v => 'R$ ' + Number(v).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const faixa = (a, b) => a === b ? reais(a) : `de ${reais(a)} a ${reais(b)}`;
// Pacote completo no cartão, de 2x a 12x: a taxa da maquininha vai por cima, para a clínica receber o valor à vista inteiro.
// Cada parcela é arredondada para o real inteiro de cima. A tela faz a mesma conta (mktParcela, no index.html).
const PARCELAS = 12;
const parcelaDe = (avista, n, taxa) => Math.ceil(avista / (1 - taxa / 100) / n - 1e-6);
// Boleto: o 1º implante completo tem um preço e cada um a mais, no mesmo tratamento, outro; a entrada é uma só. O resto vai em
// boletos de real inteiro arredondado para cima, e o total informado é a soma do que ele paga. A tela faz a mesma conta (mktBoleto).
const MAX_IMPLANTES = 10;
// O preço do quadro é para v.boletos (6). Com mais boletos entram os juros ao mês e a tarifa de cada boleto, para o dinheiro valer o mesmo.
function boletoDe(v, q, k, tarifa) {
  const entrada = v.entrada + v.entradaMais * (q - 1), j = v.boletoJuros / 100, base = Math.ceil((v.boleto + v.boletoMais * (q - 1) - entrada) / v.boletos - 1e-6);
  const fator = n => j > 0 ? (1 - Math.pow(1 + j, -n)) / j : n;
  const p = k === v.boletos ? base : Math.ceil((base - tarifa) * fator(v.boletos) / fator(k) + tarifa - 1e-6);
  return { quantos: String(q), entrada: reais(entrada), boletos: `${k} boletos de ${reais(p)}`, totalboleto: reais(entrada + p * k) };
}
function noiteValores(cfg) {
  const v = { ...CONHECE.valores, ...(cfg?.madrugada?.info?.valores || {}) };
  // Para vários implantes o Pix é o valor de 1 vezes a quantidade, sem desconto, e o cartão sai da mesma conta
  const cartao = avista => Object.fromEntries(Object.keys(CONHECE.taxasCartao).map(k => { const p = parcelaDe(avista, k, cfg?.taxasCredito?.[k] ?? CONHECE.taxasCartao[k]); return [k, { parcela: `${k}x de ${reais(p)}`, total: reais(k * p) }]; }));
  const avistaDe = {};
  for (let q = 1; q <= MAX_IMPLANTES; q++) avistaDe[q] = { pix: reais(v.completo * q), cartao: cartao(v.completo * q) };
  const parcelas = avistaDe[1].cartao;
  // porImplantes[quantos][boletos]; quem não pede um número ouve o preço de 6 e, se couber, a parcela do prazo maior
  const tarifa = cfg?.tarifaBoleto ?? CONHECE.taxaBoleto, porImplantes = {};
  for (let q = 1; q <= MAX_IMPLANTES; q++) {
    porImplantes[q] = {};
    for (let k = v.boletos; k <= Math.max(v.boletos, q > 1 ? v.boletosMax : v.boletosMax1); k++) porImplantes[q][k] = boletoDe(v, q, k, tarifa);
  }
  const semPedir = q => { const l = Object.values(porImplantes[q]), m = l[l.length - 1]; return { ...l[0], maisprazo: l.length > 1 ? `Se preferir uma parcela menor, pode ser em até ${m.boletos} (total de ${m.totalboleto})` : '' }; };
  return { ...semPedir(1), semPedir, porImplantes, avistaDe, implante: reais(v.implante), coroa: faixa(v.coroaMin, v.coroaMax), provisorio: faixa(v.provisorioMin, v.provisorioMax), total: reais(v.completo), parcela: parcelas[PARCELAS].parcela, totalcartao: parcelas[PARCELAS].total, parcelas };
}
// Respostas que a clínica ensinou à IA (botão na mensagem, em Conversas): config:marketing.madrugada.ensinadas = [{ id, p, r, em, msg }]
const noiteEnsinadas = cfg => (cfg?.madrugada?.ensinadas || []).filter(x => x?.p && x?.r).slice(-80);
const noiteInformacoes = cfg => String(cfg?.madrugada?.info?.texto ?? CONHECE.informacoes);

const ASSUNTOS = ['valor', 'pagamento', 'local', 'como'];
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9$?]+/g, ' ').trim();

function noiteCfg(cfg) {
  const c = cfg?.madrugada || {}, t = c.textos || {}, v = noiteValores(cfg);
  const preencher = (x, y = v) => x.replace(/\{(implante|coroa|provisorio|total|parcela|totalcartao|quantos|entrada|boletos|totalboleto|maisprazo|pixvarios|cartaovarios)\}/g, (_, k) => y[k] ?? v[k]);
  return { ...PADRAO, ligado: !!(c.ligado ?? PADRAO.ligado), agoraEm: Number(c.agora?.em) || 0, valores: v, informacoes: noiteInformacoes(cfg), ensinadas: noiteEnsinadas(cfg).map(x => ({ p: x.p, r: preencher(x.r) })), mensagens: PADRAO.mensagens.map(m => ({ ...m, texto: preencher(t[m.id] || m.texto) })),
    // Texto do boleto para q implantes em k boletos (0 = não pediu um número); null se a clínica não faz
    boletoTexto: (q, k) => {
      const b = !v.porImplantes[q] ? null : k ? v.porImplantes[q][k] && { ...v.porImplantes[q][k], maisprazo: '' } : v.semPedir(q), id = q > 1 ? 'boletovarios' : 'boleto';
      return b ? preencher(t[id] || PADRAO.mensagens.find(m => m.id === id).texto, { ...b, pixvarios: v.avistaDe[q].pix, cartaovarios: v.avistaDe[q].cartao[PARCELAS].parcela }) : null;
    } };
}
const noiteNaHora = (n, hora) => hora >= n.ini && hora < n.fim;

// Alguém da clínica já escreveu para este lead: a conversa é de uma pessoa
const noiteAssumida = conv => (conv.msgs || []).some(m => m.de === 'clinica' && !m.auto && m.status !== 'failed');
const noiteAtende = (conv, l) => !l.optout && !l.pid && ['novo', 'sem_resposta', 'conversa'].includes(l.etapa) && !noiteAssumida(conv);

// Outra cidade ou região do DF e entorno, ou pergunta por outra unidade: só atendemos na Asa Norte
const REGIOES = /\b(aguas claras|taguatinga|taguaparque|ceilandia|samambaia|gama|guara|sobradinho|planaltina|santa maria|sao sebastiao|paranoa|itapoa|riacho fundo|recanto( das emas)?|nucleo bandeirante|candangolandia|vicente pires|arniqueiras?|sudoeste|octogonal|cruzeiro|lago (sul|norte)|jardim botanico|brazlandia|estrutural|park way|fercal|sol nascente|varjao|asa sul|valparaiso|luziania|cidade ocidental|aguas lindas|santo antonio do descoberto|cristalina|formosa|goiania|goias|entorno|outr[oa]s? (unidades?|enderecos?|cidades?|regiao))\b/;

// Assunto de uma mensagem digitada, ou null. Preço de exame não é o preço do implante: vai para uma pessoa
function noiteEntender(texto) {
  const t = norm(texto);
  if (/\b(pedido|solicitacao|requisicao|guia|encaminhamento)\b.*\b(panoramica|raio|rx|radiografia|exame)\b/.test(t)) return 'naotenho'; // quer o pedido do exame
  if (/\bja (tenho|fiz|tirei)\b.*\b(panoramica|raio|rx|radiografia|tomografia|exame)\b/.test(t)) return 'tenho';
  if (!t || /\b(protocolo|panoramica|exame|exames|raio|tomografia|radiografia)\b/.test(t)) return null;
  // Preço para vários dentes: só a IA faz a conta; pelas regras vai para uma pessoa, para não sair o preço de um
  if (/\b([2-9]|1\d|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|varios|todos( os)?) (dentes|implantes)\b/.test(t) && /\b(quanto|valor|preco|total|boleto|cartao|parcel\w*)\b/.test(t)) return null;
  if (/\bboletos?\b/.test(t) && /\b(quanto|quantas|quantos|valor|total|entrada|vezes|\d+ ?x)\b/.test(t)) return 'boleto';
  if (/\b(parcel\w*|cartao|dividir|dividido|\d+ ?x|vezes)\b/.test(t) && /\b(quanto|quantas|valor|total|complet[oa]|tudo)\b/.test(t) && !/\bboleto\b/.test(t)) return 'parcelado';
  if (/\b(total|final|complet[oa]|pront[oa]|acabad[oa])\b/.test(t) && /\b(valor|valores|preco|precos|quanto|custa|custo|700|implante|dente)\b/.test(t)) return 'total';
  if (/\b(quanto|valor|preco)\b/.test(t) && /\b(com (a |o )?(coroa|provisorio|dente)|tudo)\b/.test(t)) return 'total'; // "quanto fica com a coroa?"
  if (/\b(parcel\w*|cartao|boleto|pix|entrada|avalista|restricao|negativad\w+|formas? de pag\w*|pagamentos?|dividir|divide)\b/.test(t)) return 'pagamento';
  if (/\bprovisori[oa]s?\b/.test(t)) return 'provisorio';
  if (/\b(coroas?|protese|dente (de cima|por cima|em cima))\b/.test(t)) return 'coroa';
  if (/\b(valor|valores|preco|precos|quanto (custa|e|fica|sai|ta|esta|cobra\w*)|quantos? reais|custo|700)\b/.test(t)) return 'valor';
  if (REGIOES.test(t)) return 'regiao';
  if (/\b(atende\w*|clinica|consultorio|unidade|ficam?) (em|no|na|perto)\b/.test(t)) return 'local';
  if (/\b(aonde|(fica|e|seria) onde|local|localizacao|localizado|endereco|lugar|(a?onde|qual cidade) (e|fica|voces?|vcs?|atende\w*|esta\w*))\b/.test(t)) return 'local';
  if (/\b(como (e|que|funciona|faz|seria)|funciona\w*|passo a passo|procedimento)\b/.test(t)) return 'como';
  if (/\b(quero|gostaria de|vamos) (comecar|agendar|marcar|fazer)\b/.test(t)) return 'comecar';
  return null;
}
// O lead só quer informação: de dia, com o botão ligado, não precisa tocar o celular
const noiteInforma = id => [...ASSUNTOS, 'total', 'parcelado', 'boleto', 'boletovarios', 'provisorio', 'coroa', 'regiao', 'inicio'].includes(id);
const DESPEDIDA = /^(ok|okay|ta|ta bom|certo|beleza|blz|nao|nao obrigad[oa]|obrigad[oa]|muito obrigad[oa]|valeu|tchau|so isso|por enquanto nao|ate amanha)$/;

const SIM = /^(sim|s|ss|sim sim|claro|com certeza|quero|vamos|pode ser|bora|isso|tenho|ja tenho|sim tenho|tenho sim|sim ja tenho)$/;
const noiteDespedida = texto => DESPEDIDA.test(norm(texto).replace(/\?/g, ''));

// O que responder à última mensagem do paciente: id da mensagem, ou null para não mandar nada
function noiteDecidir(conv, msg) {
  const clinica = (conv.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed');
  if (!clinica.length) return conv.noite?.espera && Date.now() - conv.noite.em < 120000 ? null : 'inicio'; // espera: as boas-vindas ainda vão sair
  const vistos = conv.noite?.vistos || [], toque = /^n\|(\w+)$/.exec(msg.botao || '');
  if (toque) return PADRAO.botoes[toque[1]] ? toque[1] : null;
  const ult = clinica[clinica.length - 1];
  if (ult.segue && Date.now() - ult.em < 15000) { // escreveu no meio das nossas mensagens: só responde se for outro assunto, a última já traz a pergunta
    const a = msg.tipo === 'text' ? noiteEntender(msg.texto) : null;
    return a && !vistos.includes(a) ? a : null;
  }
  if (['reaction', 'sticker'].includes(msg.tipo)) return null;
  if (['image', 'document'].includes(msg.tipo)) return vistos.includes('arquivo') ? null : 'arquivo';
  if (msg.tipo === 'audio') return vistos.includes('audio') ? null : 'audio';
  if (msg.tipo === 'text') {
    if (vistos.includes('naotenho')) {
      const d = dadosDaConversa(conv.msgs) || {};
      if (d.nome && d.nascimento) { if (!vistos.includes('dados')) return 'dados'; }
      else if (d.nome || d.nascimento) return null; // mandou um dos dois: o outro costuma vir em seguida
    }
    // Respondeu digitando a uma pergunta nossa que tinha botões
    const t = norm(msg.texto);
    if (ult.noite === 'como' && SIM.test(t) && !vistos.includes('comecar')) return 'comecar';
    if (ult.noite === 'comecar' && SIM.test(t)) return 'tenho';
    if (ult.noite === 'comecar' && /^(nao|ainda nao|nao tenho|nao tenho ainda|ainda nao tenho|tenho nao)$/.test(t)) return 'naotenho';
    if (noiteDespedida(msg.texto)) return null;
    const a = noiteEntender(msg.texto);
    if (a && !vistos.includes(a)) return a;
  }
  // A dúvida dele já está anotada, ou já dissemos que respondemos de manhã: não repete
  return vistos.includes('duvida') || vistos.includes('naoentendi') ? null : 'naoentendi';
}

// O que ele escreveu com as próprias palavras antes das boas-vindas (a frase pronta do anúncio e um "oi" não contam)
const noiteEscreveuAntes = conv => (conv.msgs || []).filter(m => m.de === 'paciente' && m.tipo === 'text' && !/^((ola|oi)? ?vi o anuncio do implante e quero saber mais|oi+|ola|bom dia|boa tarde|boa noite|tudo bem\??)$/.test(norm(m.texto)));
// Já chegou perguntando: assunto da última pergunta que as regras entendem, para responder junto com as boas-vindas
const noitePrimeira = conv => noiteEscreveuAntes(conv).map(m => noiteEntender(m.texto)).filter(Boolean).pop() || null;

// Cada linha em branco separa uma mensagem do WhatsApp
const emPartes = texto => String(texto || '').split(/\n\s*\n/).map(x => x.trim()).filter(Boolean);
// Mensagens prontas para o enviar(), em ordem: até 3 botões na última, sem os assuntos que ele já viu
// dia: fora da madrugada "de manhã" vira "em breve"
function noiteMensagem(n, id, vistos, dia, outroTexto) {
  const m = { ...n.mensagens.find(x => x.id === id), ...(outroTexto ? { texto: outroTexto } : {}) };
  const visto = [...vistos, id], falta = lista => lista.filter(a => !visto.includes(a));
  let op = [];
  if (m.assuntos && m.opcoes && falta(m.opcoes).length) op = falta(m.opcoes); // leva primeiro aos detalhes deste assunto
  else if (m.assuntos) {
    const resta = falta(m.assuntos), fechou = visto.includes('tenho') || visto.includes('naotenho');
    op = fechou ? resta.slice(0, 3) : resta.length ? [...resta.slice(0, 2), 'comecar'] : ['comecar', 'duvida'];
  } else if (id === 'naoentendi' || id === 'audio') {
    op = [...falta(m.opcoes), ...falta(ASSUNTOS.filter(a => !m.opcoes.includes(a)))].slice(0, 3);
    if (!op.length && id === 'audio') op = ['duvida']; // o texto fala em botões
  }
  else op = m.opcoes || [];
  if (m.agendarPrimeiro && op.includes('comecar')) op = ['comecar', ...op.filter(a => a !== 'comecar')];
  let texto = m.texto.replace(/\{mapa\}/g, '').trim();
  if (dia) texto = texto.replace(/\b(d)e manhã/gi, (t, d) => d === 'D' ? 'Em breve' : 'em breve');
  if (id === 'naoentendi' && !op.length) texto = texto.split('\n')[0]; // sem assunto para oferecer, só avisa que recebeu
  const partes = emPartes(texto).map(x => ({ texto: x }));
  if (op.length) partes.push({ interativo: { texto: partes.pop().texto, botoes: op.map(a => ({ id: 'n|' + a, t: n.botoes[a] })) } });
  return partes;
}

module.exports = { noiteCfg, noiteNaHora, noiteAssumida, noiteAtende, noiteEntender, noiteDecidir, noiteMensagem, noiteInforma, noiteDespedida, noiteEscreveuAntes, noitePrimeira, emPartes };
