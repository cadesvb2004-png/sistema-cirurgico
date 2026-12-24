// "Estou viajando, dia 26 eu retorno": lê a data que o lead disse, para o sistema chamar de novo nesse dia. Só lógica, sem rede.
// Dias em 'aaaa-mm-dd', no horário de Brasília. Quem lê a frase inteira é a IA (desfecho "depois"); estas regras conferem a data
// dela e cuidam das conversas em que uma pessoa da clínica já entrou, onde a IA não responde.
const DIA = 24 * 3600000, MAXIMO = 180;
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9$?/]+/g, ' ').replace(/\s+/g, ' ').trim();
const diaDe = t => new Date(t - 3 * 3600000).toISOString().slice(0, 10);
const somar = (dia, n) => new Date(Date.parse(dia + 'T12:00:00Z') + n * DIA).toISOString().slice(0, 10);
const distancia = (de, ate) => Math.round((Date.parse(ate + 'T12:00:00Z') - Date.parse(de + 'T12:00:00Z')) / DIA);
const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const SEMANA = { domingo: 0, segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6 };
// O dia existe? E cai depois de hoje, até 180 dias?
const montar = (a, m, d) => { const x = `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, t = Date.parse(x + 'T12:00:00Z'); return !isNaN(t) && new Date(t).toISOString().slice(0, 10) === x ? x : ''; };
const serve = (hoje, x) => { const n = x ? distancia(hoje, x) : 0; return n > 0 && n <= MAXIMO; };
// A data escrita com número, ou ''. Duas datas na mesma frase: não escolhe
function retornoNumero(texto, hoje) {
  const t = norm(texto), [ano, mes, dia] = hoje.split('-').map(Number), achou = new Set();
  const re = /\b(depois )?(?:(?:do|de|no) )?(?:dia )?(\d{1,2})(?:\/| de )(\d{1,2}|janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b|\b(depois )?(?:(?:do|de|no) )?dia (\d{1,2})\b(?! ?(?:\/|de (?:jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)))/g;
  for (const m of t.matchAll(re)) {
    const d = Number(m[2] || m[5]), depois = !!(m[1] || m[4]);
    let x = '';
    if (m[3]) {
      const qual = /^\d/.test(m[3]) ? Number(m[3]) : MESES.indexOf(m[3]) + 1;
      x = montar(ano, qual, d);
      if (x && x < hoje) x = montar(ano + 1, qual, d);
    } else { // só o dia: o próximo que ainda não passou
      x = d > dia || d === dia ? montar(ano, mes, d) : montar(mes === 12 ? ano + 1 : ano, mes === 12 ? 1 : mes + 1, d);
    }
    if (x && depois) x = somar(x, 1);
    if (serve(hoje, x)) achou.add(x);
  }
  return achou.size === 1 ? [...achou][0] : '';
}
// Outras formas de dizer quando volta
function retornoFrase(texto, hoje) {
  const t = norm(texto), [ano, mes] = hoje.split('-').map(Number), ds = new Date(hoje + 'T12:00:00Z').getUTCDay();
  let x = retornoNumero(t, hoje);
  if (x) return x;
  if (/\b(depois|apos|passar) (d?o )?natal\b/.test(t)) x = montar(ano, 12, 26);
  else if (/\b(depois|apos|passar) (d?[oa]s? )?(ano novo|virada|reveillon|festas)\b/.test(t)) x = montar(ano + (mes === 12 ? 1 : 0), 1, 2);
  else if (/\b(semana que vem|proxima semana|outra semana)\b/.test(t)) x = somar(hoje, (8 - ds) % 7 || 7);
  else if (/\b(mes que vem|proximo mes|mes proximo)\b/.test(t)) x = montar(mes === 12 ? ano + 1 : ano, mes === 12 ? 1 : mes + 1, 2);
  else if (/\b(daqui|em) (a )?(\d{1,2}) dias\b/.test(t)) x = somar(hoje, Number(/\b(?:daqui|em) (?:a )?(\d{1,2}) dias\b/.exec(t)[1]));
  else {
    const s = /\b(domingo|segunda|terca|quarta|quinta|sexta|sabado)\b/.exec(t), m = new RegExp(`\\bem (${MESES.join('|')})\\b`).exec(t);
    if (s) x = somar(hoje, (SEMANA[s[1]] - ds + 7) % 7 || 7);
    else if (m) { const q = MESES.indexOf(m[1]) + 1; x = montar(q <= mes ? ano + 1 : ano, q, 2); }
  }
  return serve(hoje, x) ? x : '';
}
// Disse que fala com a gente num dia certo? Só vale com as duas coisas na frase: que volta ou chama depois, e quando. Pergunta não conta
const DEIXOU = /\b(viaj\w*|viagem|ferias|volto|voltando|volta|retorn\w*|chego|chegar|te (falo|aviso|chamo|procuro|ligo|mando)|(falo|falar) com (voce|vc|voces|vcs)|procuro (voce|vc|voces|vcs)|entr\w+ em contato|ligar|me (chama|chame|liga|ligue|procura|procure)|so (posso|consigo|vou)|estarei|agende|agendar?)\b/;
const retornoDito = (texto, agora) => { const t = norm(texto); return t.length <= 220 && !/\?/.test(t) && DEIXOU.test(t) ? retornoFrase(texto, diaDe(agora)) : ''; };
// A data que a IA leu (ou ''), conferida com a que está escrita na mensagem, que vale mais
function retornoConferir(daIA, texto, agora) {
  const hoje = diaDe(agora), x = retornoNumero(texto, hoje);
  return x || (/^\d{4}-\d{2}-\d{2}$/.test(daIA || '') && serve(hoje, daIA) ? daIA : '');
}
const retornoEm = dia => Date.parse(dia + 'T09:00:00-03:00');
// Como sai a mensagem no dia: 'livre' (até 24 h da última mensagem dele), 'modelo' (na janela grátis do anúncio, ou pago se a clínica
// ligou), 'aviso' (só o celular da clínica) ou null (ainda não é hora)
function retornoComo(l, conv, a, agora, hora) {
  const r = l.retorno, h = hora(agora);
  if (!r || r.avisado || r.em > agora || l.optout || l.pid || l.etapa === 'perdido' || h < 8 || h >= 20) return null;
  if (!conv || conv.noite?.manual) return 'aviso'; // manual: o doutor desligou o automático nesta conversa
  if ((conv.msgs || []).some(m => m.de === 'clinica' && !m.auto && m.status !== 'failed' && agora - m.em < DIA / 2)) return 'aviso'; // uma pessoa da clínica está falando com ele agora
  if (agora - (conv.ultimaRecebidaEm || 0) < DIA - 5 * 60000) return 'livre';
  if ((a.semModelo || []).includes(diaDe(agora))) return null; // Natal: sai no dia seguinte
  return conv.gratisAte > agora + 10 * 60000 || a.retorno.pago ? 'modelo' : 'aviso';
}
module.exports = { diaDe, retornoNumero, retornoFrase, retornoDito, retornoConferir, retornoEm, retornoComo };
