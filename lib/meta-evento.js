// Aviso à Meta de que um contato vindo de anúncio avançou no atendimento (Dr. Cádes, 30/12/2026): viu o preço e escolheu, pela primeira vez, pagar
// no Pix ou no cartão. Boleto não conta; quem troca o boleto por Pix ou cartão conta na hora da troca (Dr. Cádes, 30/12/2026, 0h39). A regra é igual para todos: exame, restrição, avalista e tratamento não entram aqui, porque a Meta não aceita
// eventos escolhidos por saúde ou crédito. Vai só o código do clique no anúncio, a conta do WhatsApp e a hora: sem nome, telefone, forma de pagamento ou valor.
// Uma vez por clique, até 7 dias depois dele. Liga e desliga em regua-auto.json, metaEvento.ligado. Só lógica, sem rede.
const crypto = require('crypto');
const { viuPreco } = require('./tratamento.js');
const SETE_DIAS = 7 * 86400000;
// O clique mais novo; de quem só clicou uma vez, o que abriu a ficha
const cliqueDe = l => l?.clique?.ctwaClid ? { id: l.clique.ctwaClid, em: l.clique.em || 0 } : l?.anuncio?.ctwaClid ? { id: l.anuncio.ctwaClid, em: l.criadoEmMs || 0 } : null;
const cliqueChave = id => 'meta:evento:' + crypto.createHash('sha256').update(String(id)).digest('hex').slice(0, 24);
// O que enviar, ou null. l.pixCartaoEm vem de perfilNaFicha (lib/perfil.js)
function metaEvento(l, conv, waba, agora) {
  const c = cliqueDe(l), em = l?.pixCartaoEm;
  if (!em || !c || l.optout || em < c.em || em - c.em > SETE_DIAS || agora - em > 86400000) return null;
  if (/\bteste\b/i.test(`${l.nome || ''} ${conv?.nome || ''}`) || !conv || !viuPreco(conv)) return null;
  return { chave: cliqueChave(c.id), corpo: { data: [{ event_name: 'LeadSubmitted', event_time: Math.floor(em / 1000), action_source: 'business_messaging', messaging_channel: 'whatsapp', user_data: { whatsapp_business_account_id: String(waba), ctwa_clid: c.id } }] } };
}
module.exports = { metaEvento };
