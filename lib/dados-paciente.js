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
  texto = String(texto).replace(/\b(\d{1,2})\s*(?:d[aeio]|fe|se)\s*(\d{1,2})\s*(?:d[aeio]|fe|se)\s*((?:19|20)\d{2})\b/g, '$1/$2/$3'); // "10 de 02 de 1970"
  const datas = [];
  let resto = texto;
  const tirar = (re, ler) => { resto = resto.replace(re, (tudo, ...g) => { const v = ler(g); if (!v) return tudo; if (!datas.includes(v)) datas.push(v); return ' | '; }); };
  tirar(RE_MES, g => dataValida(g[0], MESES[g[1]], g[2], agora));
  tirar(RE_NUM, g => dataValida(g[0], g[1], g[2], agora));
  tirar(RE_JUNTO, g => dataValida(g[0], g[1], g[2], agora));
  return { datas, resto };
}

const LIGA = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'del', 'di', 'du', 'van', 'von']);
// Palavras de conversa: se aparecerem no trecho, ele não é um nome
const NAO_NOME = new Set(('a o as os ao aos um uma uns umas eu ele ela voce vc vcs tu nos meu minha meus minhas seu sua no na nos nas em com sem por para pra pro que quem qual quais quando quanto quanta quantos ' +
  'como onde porque pq se mas ou ja mais menos muito muita bem mal aqui ai la agora hoje ontem amanha depois antes dia semana mes ano anos hora horas manha tarde noite boa bom oi ola opa sim nao ok certo ' +
  'claro obrigado obrigada valeu brigado brigada favor quero queria gostaria posso pode poderia fazer faz faco feito ver vou vai vamos ir esta estou tenho tem ter ser sou era foi e fica ficar ' +
  'preco valor valores custa parcela parcelar cartao boleto pix entrada dinheiro implante implantes dente dentes dentista clinica consultorio endereco local panoramica pan radiografia raio exame tomografia avaliacao ' +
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
  const t = resto.replace(/(?:\be )?(?:\ba )?(?:\bminha )?(?:\bdata de nasc[a-z]*|\bnascimento|\bnasc\b|\bdn\b|(?:\beu )?\bnasci(?:do|da)?)(?:\s+(?:e|em|no dia|dia))?\s*[:.\-]?/g, ' | ')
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
const pedeNoAutomatico = m => m.de === 'clinica' && ['naotenho', 'semplano', 'complano', 'faltanome', 'faltanasc'].includes(m.noite) && m.status !== 'failed' && PERGUNTA.test(norm(m.texto));
const pediuDados = msgs => (msgs || []).some(pedeNoAutomatico);

// msgs: mensagens da conversa, da mais antiga para a mais nova.
// Devolve null quando a clínica não perguntou; senão { pan, nome, nascimento } (cada um só quando não há dúvida).
function dadosDaConversa(msgs, agora = Date.now()) {
  const l = (msgs || []).filter(m => agora - m.em < PRAZO);
  const pergunta = m => pedeNoAutomatico(m) || (m.de === 'clinica' && !m.auto && !m.passo && m.status !== 'failed' && PERGUNTA.test(norm(m.texto)));
  const ini = l.findIndex(pergunta);
  if (ini < 0) return null;
  const perguntouNome = l.some(m => pergunta(m) && /nome/.test(norm(m.texto)));
  let nome = '', nascimento = '';
  for (const m of l.slice(ini + 1)) {
    if (m.de !== 'paciente' || m.tipo !== 'text' || !m.texto || m.texto.length > 300) continue;
    const { datas, resto } = separarDatas(semAcento(m.texto).toLowerCase(), agora);
    // Duas datas ou dois nomes na mesma mensagem: não dá para saber qual é a do paciente
    if (datas.length === 1) nascimento = datas[0];
    if (!perguntouNome) continue;
    // Nome escrito sozinho vale só o primeiro; com a data junto ou "meu nome é", troca o anterior (paciente corrigindo)
    const { nomes, rotulo } = acharNome(resto);
    if (/\?/.test(m.texto) && !rotulo && !datas.length) continue; // é uma pergunta, não o nome
    if (nomes.length === 1 && (rotulo || datas.length === 1 || !nome)) nome = nomes[0];
  }
  return { pan: l.some(m => FALA_DE_PAN.test(norm(m.texto))), nome, nascimento };
}
// Data de nascimento completa numa mensagem só, ou '' (duas datas, ou só a idade, não servem)
const nascimentoDe = (texto, agora = Date.now()) => { const { datas } = separarDatas(semAcento(texto).toLowerCase().replace(/\b(\d{1,2})[/.-](\d{2})((?:19|20)\d{2})\b|\b(\d{2})(\d{2})[/.-]((?:19|20)\d{2})\b/g, (m, a, b, c, d, e, f) => a ? `${a}/${b}/${c}` : `${d}/${e}/${f}`), agora); return datas.length === 1 ? datas[0] : ''; };
const nomeServe = nome => !!comoNome(norm(nome)); // o que já foi lido como nome ainda passa nas regras de hoje?
module.exports = { nomeServe, dadosDaConversa, pediuDados, nascimentoDe };
