// Lê, na própria conversa do WhatsApp, o nome completo e a data de nascimento que o paciente respondeu.
// Só procura depois que a clínica perguntou, e na dúvida não devolve nada (fica para preencher à mão).
const semAcento = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const norm = s => semAcento(s).toLowerCase().replace(/\s+/g, ' ').trim();

const PERGUNTA = /nome completo|nome inteiro|nome todo|nome e sobrenome|\bseu nome\b|\bnome do paciente\b|nascimento|data de nasc|quando (voce )?nasceu/;
const FALA_DE_PAN = /panoramic|\bpan\b|radiografia|\braio ?-?x\b/;
const PRAZO = 3 * 24 * 3600000; // a resposta vale até 3 dias depois da pergunta

const MESES = { jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12 };
const RE_NUM = /(?<!\d)(\d{1,2})\s*[/\-.,\s]\s*(\d{1,2})\s*[/\-.,\s]\s*(\d{4}|\d{2})(?!\d)/g;
const RE_JUNTO = /(?<!\d)(\d{2})(\d{2})(\d{4})(?!\d)/g;
const RE_MES = /(?<!\d)(\d{1,2})[ºo°]?\s*(?:de\s+|[/\-.]\s*)?(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-z]*\.?\s*(?:de\s+|[/\-.]\s*)?(\d{4}|\d{2})(?!\d)/g;

// Data possível de nascimento (de 12 a 110 anos) em AAAA-MM-DD, ou null
function dataValida(d, m, a, agora) {
  const hoje = new Date(agora);
  if (String(a).length === 2) a = Number(a) + (Number(a) > hoje.getUTCFullYear() % 100 ? 1900 : 2000);
  d = Number(d); m = Number(m); a = Number(a);
  const t = new Date(Date.UTC(a, m - 1, d));
  if (t.getUTCFullYear() !== a || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null;
  const idade = (hoje - t) / (365.25 * 24 * 3600000);
  return idade >= 12 && idade <= 110 ? t.toISOString().slice(0, 10) : null;
}
// Tira as datas do texto (sem acento, minúsculo) e devolve o que sobrou
function separarDatas(texto, agora) {
  texto = String(texto).replace(/\b(\d{1,2})[/.-](\d{2})((?:19|20)\d{2})\b|\b(\d{2})(\d{2})[/.-]((?:19|20)\d{2})\b/g, (m, a, b, c, d, e, f) => a ? `${a}/${b}/${c}` : `${d}/${e}/${f}`) // "10/051970"
    .replace(/\b(\d{1,2})\s*(?:d[aeio]|fe|se)\s*(\d{1,2})\s*(?:d[aeio]|fe|se)\s*((?:19|20)\d{2})\b/g, '$1/$2/$3'); // "10 de 02 de 1970"
  const datas = [];
  let resto = texto;
  const tirar = (re, ler) => { resto = resto.replace(re, (tudo, ...g) => { const v = ler(g); if (!v) return tudo; if (!datas.includes(v)) datas.push(v); return ' | '; }); };
  tirar(RE_MES, g => dataValida(g[0], MESES[g[1]], g[2], agora));
  tirar(RE_NUM, g => dataValida(g[0], g[1], g[2], agora));
  tirar(RE_JUNTO, g => dataValida(g[0], g[1], g[2], agora));
  return { datas, resto };
}
// Todas as outras formas de escrever a data (Dr. Cádes, 27/12/2026): "quinze do doze de oitenta", "15 | 12 | 1980", "1980-12-15", "151280", "15 de desembro 1.980"
const UNID = { um: 1, primeiro: 1, dois: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9 };
const DEZ = { dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezasseis: 16, dezessete: 17, dezoito: 18, dezenove: 19 };
const DEZENA = { vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90 };
const PALAVRA = { ...UNID, ...DEZ, ...DEZENA }, ALT = o => Object.keys(o).sort((a, b) => b.length - a.length).join('|');
const ATE99 = `(?:(?:${ALT(DEZENA)})(?: e (?:${ALT(UNID)}))?|${ALT(DEZ)}|${ALT(UNID)})`;
const RE_EXTENSO = new RegExp(`\\b(?:(mil novecentos|dois mil)(?:(?: e)? (${ATE99}))?|(${ATE99}))\\b`, 'g');
const somar = t => String(t || '').split(/ e | /).reduce((a, x) => a + (PALAVRA[x] || 0), 0);
const emNumeros = t => t.replace(RE_EXTENSO, (m, seculo, resto, so, onde, tudo) =>
  m === 'dez' && /\d\s*(de\s*)?$/.test(tudo.slice(0, onde)) ? m // "15 dez 1980": aqui dez é dezembro
    : String(seculo ? (seculo === 'dois mil' ? 2000 : 1900) + somar(resto) : somar(so)));
const ENTRE = '(?:[^0-9a-z]|\\b(?:d[aeiou]|dia|mes|ano|e|em)\\b){1,12}';
const RE_SOLTO = new RegExp(`(?<!\\d)(\\d{1,2})${ENTRE}(\\d{1,2})${ENTRE}(\\d{4}|\\d{2})(?!\\d)`, 'g');
const RE_ANO_ANTES = /(?<!\d)((?:19|20)\d{2})\s*[/\-.\s]\s*(\d{1,2})\s*[/\-.\s]\s*(\d{1,2})(?!\d)/g;
const RE_MES_ANTES = /\b(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-z]*\s+(?:dia\s+)?(\d{1,2})(?:\s*,|\s+de|\s+)\s*(\d{4})(?!\d)/g;
function datasSoltas(texto, agora) {
  if (/r\$|\breais\b|\d ?x\b|\bvezes\b/.test(texto)) return { datas: [], resto: texto };
  const t = emNumeros(texto.replace(/\s+/g, ' ')).replace(/\b(?:desembro|dezenbro|dezembo)\b/g, 'dezembro').replace(/\b(?:otubro|outobro)\b/g, 'outubro').replace(/\bhagosto\b/g, 'agosto')
    .replace(/([/.\-]\d{2,3})o\b/g, '$10').replace(/([/.\-])o(\d)/g, '$10$2').replace(/\bo(\d[/.\-])/g, '0$1').replace(/\b[li](\d[/.\-])/g, '1$1')
    .replace(/(\d)[ºª°]/g, '$1').replace(/\b1o\b/g, '1').replace(/(\d)([a-z])/g, '$1 $2').replace(/([a-z])(\d)/g, '$1 $2').replace(/(?<=[a-z ,/.\-])(1\.9|2\.0)(\d{2})(?!\d)/g, (m, a, b) => a.replace('.', '') + b);
  const certo = separarDatas(t, agora);
  if (certo.datas.length) return certo;
  const datas = [];
  let resto = t;
  const tirar = (re, ler) => { if (!datas.length) resto = resto.replace(re, (tudo, ...g) => { const v = ler(g); if (!v) return tudo; if (!datas.includes(v)) datas.push(v); return ' | '; }); };
  tirar(RE_ANO_ANTES, g => dataValida(g[2], g[1], g[0], agora));
  tirar(RE_MES_ANTES, g => dataValida(g[1], MESES[g[0]], g[2], agora));
  if (t.replace(/\D/g, '').length <= 8) {
    tirar(RE_SOLTO, g => dataValida(g[0], g[1], g[2], agora) || (Number(g[1]) > 12 ? dataValida(g[1], g[0], g[2], agora) : null)); // mês antes do dia: "12/27/1988"
    tirar(/(?<!\d)(\d{2})(\d{2})(\d{2})(?!\d)/g, g => dataValida(g[0], g[1], g[2], agora));
  }
  return { datas, resto };
}
// Letra no lugar de número ("l5/12/1980"): sem isto o dia sairia 5
const letraNaData = t => /\b[li]\d\s*[/.\-]/.test(t);
function lerDatas(texto, agora) {
  const t = semAcento(texto).toLowerCase(), certo = letraNaData(t) ? { datas: [] } : separarDatas(t, agora);
  if (certo.datas.length) return certo;
  const solto = datasSoltas(t, agora);
  return solto.datas.length ? { ...solto, solta: true } : { datas: [], resto: t };
}

const LIGA = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'del', 'di', 'du', 'van', 'von']);
// Palavras de conversa: se aparecerem no trecho, ele não é um nome
const NAO_NOME = new Set(('a o as os ao aos um uma uns umas eu ele ela voce vc vcs tu nos meu minha meus minhas seu sua no na nos nas em com sem por para pra pro que quem qual quais quando quanto quanta quantos ' +
  'como onde porque pq se mas ou ja mais menos muito muita bem mal aqui ai la agora hoje ontem amanha depois antes dia semana mes ano anos hora horas manha tarde noite boa bom oi ola opa sim nao ok certo ' +
  'claro obrigado obrigada valeu brigado brigada favor quero queria gostaria posso pode poderia fazer faz faco feito ver vou vai vamos ir esta estou tenho tem ter ser sou era foi e fica ficar ' +
  'preco valor valores custa parcela parcelar cartao boleto pix entrada dinheiro implante implantes dente dentes dentista clinica consultorio endereco local boca toda todas todo todos arcada panoramica pan radiografia raio exame tomografia avaliacao ' +
  'consulta agendar marcar horario nome completo data nascimento nasci nascido nascida telefone cpf rg email aguardando aguardo momento minuto espera so isso esse essa este mesmo mesma tudo tambem ainda sei saber acho ' +
  'deus taguatinga ceilandia samambaia sobradinho planaltina brasilia goias norte sul leste oeste mae pai filho filha esposa esposo marido mulher irmao irma doutor doutora dr dra gostei interessado interessada interesse perfeito beleza combinado entendi blz tb sabado sabados segunda terca quarta quinta sexta feira feriado feriados semana funciona funcionam atende atendem atendimento abre abrem aberto aberta fecha fecham aceita aceitam cobra faze demora doi custo vaga vagas unidade unidades perto longe aonde fenelon plano convenio desconto particular desculpa segue sera seria').split(' '));

const LUGARES = new Set(['aguas claras', 'santa maria', 'sao sebastiao', 'riacho fundo', 'vicente pires', 'recanto das emas', 'nucleo bandeirante', 'jardim botanico', 'aguas lindas', 'santo antonio', 'cidade ocidental']);

// Um trecho vira nome quando tem de 2 a 8 palavras só de letras, sem palavra de conversa
function comoNome(trecho) {
  const t = trecho.replace(/[.!:"“”*_()]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t || LUGARES.has(t) || !/^[a-z][a-z' -]+$/.test(t)) return null;
  const p = t.split(' ');
  if (p.length < 2 || p.length > 8) return null;
  if (p.some(x => NAO_NOME.has(x) && !LIGA.has(x))) return null;
  if (LIGA.has(p[0]) || LIGA.has(p[p.length - 1])) return null;
  if (p.filter(x => !LIGA.has(x) && x.replace(/[^a-z]/g, '').length >= 2).length < 2) return null;
  if (p.some(x => /(.)\1\1/.test(x))) return null; // kkkk, simmm
  return t.toUpperCase();
}
const APRESENTA = /(?:^|\b)(?:(?:o |e o )?(?:meu |seu )?nome(?: completo| dela| dele)?(?: e| eh)?|(?:eu )?me chamo|(?:eu )?sou (?:o|a)|(?:ela|ele) se chama|paciente)\s*[:\-]?\s+/;
function acharNome(resto) {
  // Rótulos de data, CPF e números viram separador
  const t = resto.replace(/\b(?:no )?dia\s*\|/g, ' | ').replace(/(?:\be )?(?:\ba )?(?:\bminha )?(?:\bdata de nasc[a-z]*|\bnascimento|\bnasc\b|\bdn\b|(?:\beu )?\bnasci(?:do|da)?)(?:\s+(?:e|em|no dia|dia))?\s*[:.\-]?/g, ' | ')
    .replace(/\b(?:cpf|rg)\b[^|\n,;]*/g, ' | ').replace(/[\d][\d.\-/() ]*(?: anos)?/g, ' | ');
  const nomes = [];
  let rotulo = false; // veio com "meu nome é", "me chamo"...
  const ok = n => { if (n && !nomes.includes(n)) nomes.push(n); return !!n; };
  for (const parte of t.split(/[|\n,;?]|\s-\s|\.\s/)) {
    const s = parte.replace(/\s+/g, ' ').trim();
    const limpo = s.replace(/^e\s+/, '').replace(/^(?:(?:oi|ola|opa|sim|ok|claro|certo|bom dia|boa tarde|boa noite|pode ser|segue)\s*[!.]*\s+)+/, '');
    const m = limpo.match(APRESENTA);
    if (m) rotulo = ok(comoNome(limpo.slice(m.index + m[0].length))) || rotulo;
    else ok(comoNome(limpo));
  }
  return { nomes, rotulo };
}

// No atendimento automático, só as respostas da panorâmica que pedem os dados valem como pergunta
const pedeNoAutomatico = m => m.de === 'clinica' && ['naotenho', 'pandados', 'semplano', 'complano', 'faltanome', 'faltanasc', 'nascerrado'].includes(m.noite) && m.status !== 'failed' && PERGUNTA.test(norm(m.texto));
// Quem já tem exame dá os dados para receber o orçamento (lib/perfil.js): são lidos do mesmo jeito, mas não é pedido de panorâmica
const pedeNoOrcamento = m => m.de === 'clinica' && /^pfdados/.test(m.noite || '') && m.status !== 'failed';
const pediuDados = msgs => (msgs || []).some(pedeNoAutomatico);

// msgs: mensagens da conversa, da mais antiga para a mais nova.
// Devolve null quando a clínica não perguntou; senão { pan, nome, nascimento } (cada um só quando não há dúvida).
function dadosDaConversa(msgs, agora = Date.now()) {
  const l = (msgs || []).filter(m => agora - m.em < PRAZO);
  const doExame = m => pedeNoAutomatico(m) || (m.de === 'clinica' && !m.auto && !m.passo && m.status !== 'failed' && PERGUNTA.test(norm(m.texto)));
  const pergunta = m => doExame(m) || pedeNoOrcamento(m);
  const ini = l.findIndex(pergunta);
  if (ini < 0) return null;
  const perguntouNome = l.some(m => pergunta(m) && /nome/.test(norm(m.texto)));
  let nome = '', nascimento = '', pedacos = [];
  for (const m of l.slice(ini + 1)) {
    if (m.de !== 'paciente' || m.tipo !== 'text' || !m.texto || m.texto.length > 300) continue;
    const { datas, resto, solta } = lerDatas(m.texto, agora);
    // Duas datas ou dois nomes na mesma mensagem: não dá para saber qual é a do paciente
    if (datas.length === 1 && !(solta && nascimento)) nascimento = datas[0];
    // Mandou a data em pedaços: "15/12" e depois "1980"
    pedacos = /\banos?\b|\bidade\b/i.test(m.texto) && !datas.length ? pedacos : datas.length || m.texto.length > 25 || !/\d|^\D{3,12}$/.test(m.texto) ? [] : [...pedacos, m.texto].slice(-3);
    for (let i = 0; !nascimento && i < pedacos.length - 1; i++) {
      const p = pedacos.slice(i), ano = x => /^\D*(19|20)\d{2}\D*$/.test(x); // o ano pode vir antes: "1980" e depois "15.12"
      const j = lerDatas([...p.filter(x => !ano(x)), ...p.filter(ano)].join(' '), agora).datas;
      if (j.length === 1) nascimento = j[0];
    }
    if (!perguntouNome) continue;
    // Nome escrito sozinho vale só o primeiro; com a data junto ou "meu nome é", troca o anterior (paciente corrigindo)
    const { nomes, rotulo } = acharNome(resto);
    if (/\?/.test(m.texto) && !rotulo && !datas.length) continue; // é uma pergunta, não o nome
    if (nomes.length === 1 && (rotulo || datas.length === 1 || !nome)) nome = nomes[0];
  }
  return { pan: l.some(doExame) && l.some(m => FALA_DE_PAN.test(norm(m.texto))), nome, nascimento };
}
// Data de nascimento completa numa mensagem só, ou '' (duas datas, ou só a idade, não servem)
const nascimentoDe = (texto, agora = Date.now()) => { const { datas } = lerDatas(texto, agora); return datas.length === 1 ? datas[0] : ''; };
// Tentou escrever a data de nascimento e não dá para ler ("10/051/970", "1970", "54 anos"). Telefone, CPF, dinheiro e horário não contam
function dataErrada(texto, agora = Date.now()) {
  const t = norm(texto), n = t.replace(/\D/g, '').length;
  if (!n || t.length > 120 || nascimentoDe(texto, agora) || /\?|r\$|\breais\b|\bmil\b|\d ?:\d\d|\d ?(h|hs|hrs?|horas?|x|vezes|dentes?|implantes?)\b/.test(t)) return false;
  return /\b(jan(eiro)?|fev(ereiro)?|mar(co)?|abr(il)?|maio?|jun(ho)?|jul(ho)?|ago(sto)?|set(embro)?|out(ubro)?|nov(embro)?|dez(embro)?)\b/.test(t) || /\b\d{2} anos\b|\bnasci/.test(t) || /\d\s*[/.\-]\s*\d/.test(t) && n < 10 || n >= 4 && n <= 9;
}
const nomeServe = nome => !!comoNome(norm(nome)); // o que já foi lido como nome ainda passa nas regras de hoje?
module.exports = { nomeServe, dadosDaConversa, pediuDados, nascimentoDe, dataErrada };
