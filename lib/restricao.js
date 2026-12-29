// Restrição no nome, sem cartão e sem avalista: quando o lead já disse as três coisas, em qualquer ordem e vindo de qualquer anúncio,
// a conversa termina com a despedida (texto "encerrar") e ele vai para Perdido (Dr. Cádes, 25/12/2026). Só lógica, sem rede.
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9?]+/g, ' ').replace(/\s+/g, ' ').trim();
const NAO = '\\b(nao (tenho|teria|possuo|consigo|uso|tem|arrumo)|sem|nem)( \\w+){0,4}? ', TENHO = '\\b(tenho|consegui|arrumei|possuo|achei)( \\w+){0,3}? ';
const SOLTO = /^(nao|n|nn|nao tenho|tenho nao|infelizmente nao|nenhum|nenhuma)$/, SIM = /^(sim|s|ss|tenho|tenho sim|sim tenho|infelizmente sim)$/;
// Vale sempre a última vez que ele falou de cada coisa. sim/nao: botões; nega/tem: o que ele escreve; perguntas: as nossas que respondem "sim" ou "não"
const ITENS = {
  restricao: { sim: ['n|comrestricao'], nao: ['n|semrestricao'], nega: /\b(nao (tenho|ha|possuo|tem)|sem)( \w+){0,3} restric\w+|\bnome( \w+)? limpo\b|\bnao (estou|to|esta|ta)( \w+){0,2} (negativad|suj)/,
    tem: /\b(tenho|possuo|ha|tem)( \w+){0,3} restric\w+|\bcom restric\w+|\bnome( \w+){0,2} (sujo|negativado|restrito)\b|\bnegativad[oa]\b|\b(serasa|spc)\b/, perguntas: ['semcartao', 'restricao', 'pgboleto'] },
  cartao: { sim: ['n|pgcartao'], nao: ['n|semcartao'], nega: new RegExp(NAO + 'cart(ao|oes)\\b'), tem: new RegExp(TENHO + 'cart(ao|oes)\\b'), perguntas: [] },
  avalista: { sim: ['n|avalista', 'n|pgavalista'], nao: ['n|semavalista'], nega: new RegExp(NAO + '(avalista|fiador)\\b|\\bninguem( \\w+){0,5} (avalista|fiador)\\b'), tem: new RegExp(TENHO + '(avalista|fiador)\\b'), perguntas: ['comrestricao'] }
};
// Pode pagar à vista: não está sem saída
const PAGA = /\b(pix|a vista|dinheiro)\b/, NEGA_PAGA = /\bnao\b.{0,30}\b(pix|a vista|dinheiro)\b|\b(sem|nem) (o |no )?(pix|dinheiro)\b/;
function semSaida(msgs) {
  const e = {};
  let nossa = '', paga = false;
  for (const m of msgs || []) {
    if (m.de === 'clinica') { if (m.status !== 'failed' && m.noite) nossa = m.noite; continue; }
    const t = m.botao ? '' : norm(m.texto);
    for (const [k, x] of Object.entries(ITENS)) {
      const responde = x.perguntas.includes(nossa);
      if (x.nao.includes(m.botao) || t && (x.nega.test(t) || responde && SOLTO.test(t))) e[k] = false;
      else if (x.sim.includes(m.botao) || t && (x.tem.test(t) || responde && SIM.test(t))) e[k] = true;
    }
    if (['n|possopagar', 'n|pgposso', 'n|pgpix'].includes(m.botao) || PAGA.test(t) && !NEGA_PAGA.test(t) && !/\?/.test(t)) paga = true;
  }
  return !paga && e.restricao === true && e.cartao === false && e.avalista === false;
}
// Acabou de dizer o que faltava
const semSaidaAgora = (conv, msg) => ['text', 'interactive', 'button'].includes(msg?.tipo) && semSaida(conv.msgs) && !semSaida(conv.msgs.filter(m => m !== msg));
// Etiqueta "Nome sujo, sem avalista" (Dr. Cádes, 27/12/2026): true quando a última coisa que ele disse é que tem restrição e não tem avalista,
// false quando disse que o nome está limpo ou que tem avalista, null quando não falou das duas coisas. Vale também a pergunta que a clínica escreveu à mão
const AVAL_NAO = /\b(avalista|fiador)( \w+)? (nao (tenho|consigo|tem|acho)|(ta |esta |e )?dificil)\b/;
function nomeSujoDe(conv, l) {
  const e = {};
  let nossa = '';
  for (const m of conv?.msgs || []) {
    if (m.de === 'clinica') {
      if (m.status === 'failed') continue;
      const t = norm(m.texto), a = /\b(avalista|fiador)\b/.test(t), r = /\brestric\w+|\bnome( \w+)? (sujo|limpo|negativado)\b/.test(t);
      nossa = m.noite || (!t.includes('?') || a === r ? '' : a ? 'comrestricao' : 'restricao');
      continue;
    }
    const t = m.botao ? '' : norm(m.texto);
    if (/\?/.test(t) && t.length < 60 && !/\b(tenho|estou|to|sou|meu|minha)\b/.test(t)) continue; // "consulta spc?", "precisa de avalista?"
    for (const k of ['restricao', 'avalista']) {
      const x = ITENS[k], responde = x.perguntas.includes(nossa);
      if (x.nao.includes(m.botao) || t && (x.nega.test(t) || k === 'avalista' && AVAL_NAO.test(t) || responde && SOLTO.test(t))) e[k] = false;
      else if (x.sim.includes(m.botao) || t && (x.tem.test(t) || responde && SIM.test(t))) e[k] = true;
    }
    if (m.botao === 'n|semavalista') e.restricao = true; // só pergunta do avalista quem disse que tem restrição
  }
  if (e.avalista === true || e.restricao === false) return false;
  if (e.avalista === false && e.restricao === true) return true;
  return l?.perfil?.nome === 'semavalista' || /nome sujo.*avalista/i.test(l?.motivoPerda || '') ? true : null; // a IA entendeu, ou o doutor anotou no motivo
}
// Marca ou tira a etiqueta quando o que ele disse mudou. Tirada à mão (false), só volta se ele disser de novo. msg: a mensagem que acabou de chegar
function marcarNomeSujo(l, conv, msg) {
  const agora = nomeSujoDe(conv, l), antes = msg ? nomeSujoDe({ msgs: conv.msgs.filter(m => m !== msg) }, {}) : null;
  if (agora === null || agora === !!l.nomeSujo || !(msg && agora !== antes || l.nomeSujo === undefined && agora)) return '';
  l.nomeSujo = agora;
  return agora ? 'Etiqueta: nome sujo, sem avalista' : 'Saiu a etiqueta de nome sujo: disse que tem avalista ou que o nome está limpo';
}
// Pode pagar sem o boleto (Pix, dinheiro ou cartão, dele ou de outra pessoa)? Vale a última coisa que ele disse; null: não falou disso
const PODE = ['n|possopagar', 'n|pgposso', 'n|pgpix', 'n|pgcartao'], NAO_PODE = ['n|naoposso', 'n|semavalista', 'n|pgboleto'];
function podePagarDe(conv) {
  let nossa = '', pode = null;
  for (const m of conv?.msgs || []) {
    if (m.de === 'clinica') { if (m.status !== 'failed' && m.noite && !m.lembrete) nossa = m.noite; continue; }
    if (m.botao) { if (PODE.includes(m.botao)) pode = true; else if (NAO_PODE.includes(m.botao)) pode = false; continue; }
    const t = norm(m.texto), responde = ['semavalista', 'encerrar'].includes(nossa);
    if (!t || /\?/.test(t)) continue;
    if (NEGA_PAGA.test(t) || ITENS.cartao.nega.test(t) || responde && (SOLTO.test(t) || /^nao (posso|consigo)\b/.test(t))) pode = false;
    if (PAGA.test(t) && !NEGA_PAGA.test(t) || ITENS.cartao.tem.test(t) && !ITENS.cartao.nega.test(t) || responde && (SIM.test(t) || /^(sim )?(posso|consigo)\b/.test(t) || /^((no|pelo|com|o) )*cartao\b/.test(t))) pode = true;
  }
  return pode;
}
// Nome sujo, sem avalista e sem Pix ou cartão: o sistema não marca "Chamar primeiro" nem "Entrar em contato"; só a clínica, à mão (Dr. Cádes, 28/12/2026).
// l.podePagar é atualizado a cada mensagem dele (lib/sinais.js)
const semComoPagar = l => l?.nomeSujo === true && !(l.podePagar ?? ['pix', 'cartao'].includes(l.perfil?.pagamento));
// Quem deixou para depois só entra sozinho em "Entrar em contato" com um destes sinais: já tem exame, quer fazer o quanto antes ou em até 1 mês, ou pediu o raio-X (Dr. Cádes, 28/12/2026)
const podeContatar = l => !semComoPagar(l) && !!(l.temExame || ['logo', 'ummes'].includes(l.perfil?.prazo) || l.pediuExame || l.pan?.enviadoEm);
module.exports = { ITENS, podeContatar, podePagarDe, semComoPagar, nomeSujoDe, marcarNomeSujo, semSaida, semSaidaAgora };
