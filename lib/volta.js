// Lembrete "manhã, tarde ou noite": o lead toca no período e o sistema volta a chamar nesse período. Só lógica, sem rede.
// Botões chegam como "volta|manha". Textos em /regua-auto.json (a.volta). Brasília é sempre UTC-3.
const FUSO = 3 * 3600000, DIA = 24 * 3600000, H = 3600000;
const PERIODOS = {
  manha: { ini: 9, fim: 12, nome: 'de manhã' },
  tarde: { ini: 14, fim: 18, nome: 'à tarde' },
  noite: { ini: 19, fim: 22, nome: 'à noite' },
};
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
const INTERESSE = { 'tenho interesse': 'interesse|sim', 'quero continuar': 'interesse|sim', 'nao tenho interesse': 'interesse|nao' };
// Id do botão a partir do que está escrito nele
const voltaId = titulo => { const p = norm(titulo); return PERIODOS[p] ? 'volta|' + p : INTERESSE[p] || null; };
// Já disse que não tem interesse e só agradeceu ou reagiu: continua em Perdido, sem tocar o celular
const CORTESIA = /^(ok|okay|ta|ta bom|ta certo|certo|beleza|blz|obrigad[oa]|muito obrigad[oa]|ok obrigad[oa]|valeu|de nada|igualmente|)$/;
const soCortesia = msg => msg.tipo === 'reaction' || msg.tipo === 'sticker' || (msg.tipo === 'text' && CORTESIA.test(norm(msg.texto)) && !/[?\d]/.test(msg.texto || ''));

// Só foi gentil ("Ótimo, pra você e os seus", "Tudo bem kkk"): não muda o que estava combinado
const GENTIL = new Set('ok okay ta tá bom boa bem tudo certo certinho beleza blz joia perfeito otimo otima maravilha combinado legal entendi obrigado obrigada obg brigado brigada muito valeu agradeco gratidao grato grata de nada igualmente tambem tbm pra para pro voce vc voces vcs e a o as os seus sua seu suas familia todos toda equipe boas festas feliz ano novo natal viagem dia tarde noite semana descanso com deus fique fica amem abencoe te aguardo sim que por doutor dr abraco abracos chuva bencaos'.split(' '));
const soGentil = m => soCortesia(m) || m.tipo === 'text' && !m.botao && !/[?\d]/.test(m.texto || '') && norm(m.texto).split(' ').every(p => GENTIL.has(p) || /^(k+|(ha)+|(he)+|rs+)$/.test(p));

// Período escolhido nesta mensagem, ou null. Escrever "de tarde" logo depois da pergunta vale como o toque
function voltaEscolha(conv, msg) {
  const ult = (conv.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed').pop();
  if (!ult || !ult.auto) return null; // uma pessoa já está na conversa
  const b = /^volta\|(\w+)$/.exec(msg.botao || '');
  if (b) return PERIODOS[b[1]] ? b[1] : null;
  if (msg.tipo !== 'text') return null;
  const antes = conv.msgs.filter(m => m !== msg), ultPac = antes.map(m => m.de).lastIndexOf('paciente');
  if (!antes.slice(ultPac + 1).some(m => (m.botoes || []).some(b => PERIODOS[norm(b)]))) return null; // a pergunta não foi feita agora
  const t = /^(?:(?:de|pela|na|a) )?(manha|tarde|noite)$/.exec(norm(msg.texto));
  return t ? t[1] : null;
}
// Quando chamar: o próximo começo do período. Se ele já está no período, 1 hora depois (se ainda couber)
// Fica sempre a menos de 24 h do toque, então a mensagem é grátis
function voltaQuando(p, agora) {
  const { ini, fim, nome } = PERIODOS[p], l = agora - FUSO, dia = Math.floor(l / DIA) * DIA, em = h => dia + h * H + FUSO;
  if (agora < em(ini)) return { em: em(ini), quando: 'hoje ' + nome };
  if (agora + H <= em(fim)) return { em: agora + H, quando: 'daqui a pouco' };
  return { em: em(ini) + DIA, quando: 'amanhã ' + nome };
}
const CURTA = /^(ok|okay|ta|ta bom|ta certo|certo|combinado|beleza|blz|sim|pode ser|obrigad[oa]|muito obrigad[oa]|valeu)$/;
// O que fazer agora: { fim }, { espera } ou { manda }
function voltaDecidir(st, conv, agora) {
  if (!conv) return { fim: 'conversa apagada' };
  const depois = (conv.msgs || []).filter(m => m.em > st.pedido && m.status !== 'failed');
  if (depois.some(m => m.de === 'clinica' && !m.auto)) return { fim: 'uma pessoa assumiu' };
  if (depois.some(m => m.de === 'paciente' && !m.botao && m.tipo !== 'reaction' && !CURTA.test(norm(m.texto)))) return { fim: 'já voltou a conversar' };
  if (agora - (conv.ultimaRecebidaEm || st.pedido) > DIA - 5 * 60000) return { fim: 'passou das 24 h' };
  return agora >= st.em ? { manda: true } : { espera: true };
}
module.exports = { PERIODOS, voltaId, soCortesia, soGentil, voltaEscolha, voltaQuando, voltaDecidir };
