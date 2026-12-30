// Troca as taxas da maquininha no botão Taxas (Financeiro) e, na Tabela de valores, o preço no cartão de quem seguia a taxa antiga de 12x.
// Pedido do Dr. Cádes em 30/12/2026: acabou a promoção da PagBank (Plano Essencial: 5,59% + 2,99% ao mês) e no cartão ele quer receber o valor do Pix.
// Só mexe em taxa e preço de tabela: pagamentos já lançados e orçamentos já feitos guardam os próprios valores e não mudam.
async function trocarTaxas(supa, { debito, credito, outras, de12 }) {
  const guarda = async (l, key, v) => {
    const value = Math.round(v * 100), body = JSON.stringify({ value });
    if (l.has(key)) await supa(`/counters?key=eq.${key}`, { method: 'PATCH', body, prefer: 'return=minimal' });
    else await supa('/counters', { method: 'POST', body: JSON.stringify({ key, value }), prefer: 'return=minimal' });
  };
  const ler = async pre => new Map((await supa(`/counters?select=key,value&key=like.${pre}%25`) || []).map(r => [r.key, Number(r.value) / 100]));
  const taxas = await ler('taxa_'), precos = await ler('preco_');
  const n = { taxasAntes: Object.fromEntries(taxas), precosAntes: Object.fromEntries(precos), precosNovos: {}, ficaram: [] };
  await guarda(taxas, 'taxa_debito', debito);
  for (const [k, v] of Object.entries(credito)) await guarda(taxas, 'taxa_credito_' + k, v);
  for (const [k, v] of Object.entries(outras || {})) await guarda(taxas, 'taxa_outras_' + k, v);
  for (const [key, cartao] of precos) {
    const tipo = key.match(/^preco_(.+)_cartao$/)?.[1], pix = tipo && precos.get(`preco_${tipo}_pix`);
    if (!tipo || !(cartao > 0)) continue;
    // Preço que rendia o do Pix em 12x, com a taxa antiga (folga do arredondamento da parcela): passa a render com a nova
    if (!(pix > 0) || Math.abs(cartao * (1 - de12 / 100) / pix - 1) > 0.012) { n.ficaram.push(tipo); continue; }
    const novo = Math.ceil(pix / (1 - credito[12] / 100) / 12 - 1e-6) * 12;
    await guarda(precos, key, novo); n.precosNovos[tipo] = novo;
  }
  n.taxasDepois = Object.fromEntries(await ler('taxa_'));
  return n;
}
// Um preço só da Tabela de valores: troca se ainda for o que se viu (o doutor pode ter mudado na tela)
async function trocarPreco(supa, { key, de, para }) {
  const r = await supa(`/counters?key=eq.${key}&value=eq.${de * 100}&select=key`, { method: 'PATCH', body: JSON.stringify({ value: para * 100 }), prefer: 'return=representation' });
  return { key, de, para, trocou: (r || []).length };
}
module.exports = { trocarTaxas, trocarPreco };
