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
module.exports = { semSaida, semSaidaAgora };
