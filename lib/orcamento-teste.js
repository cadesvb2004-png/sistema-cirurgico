// Prova do orçamento ditado com falas inventadas (nenhum paciente). GET /api/orcamento?teste=1 roda uma vez por versão das regras;
// depois só devolve o resultado guardado, então abrir o endereço não gasta crédito. Cada item: a fala e, se houver, as correções seguintes.
const { createHash } = require('crypto');
const { ESQUEMA, REGRAS } = require('./orcamento-ia.js');
const CASOS = [
  ['agora eu quero que você faça outro orçamento tá você vai colocar aí para mim 5 implantes na arcada superior levantamento de seio do lado esquerdo uma prótese provisória e você vai colocar também um protocolo inferior tem que incluir as coroas sobre os 5 implantes aí eu quero que você me passe primeiro só da arcada superior depois só da arcada inferior e depois os dois juntos em 12 e 18 vezes no boleto', 'na verdade são 4 implantes e coloca entrada de 3 mil na superior'],
  ['dois implantes nos dentes 14 e 16 só a cirurgia', 'tira o boleto e coloca um enxerto ósseo de 700 reais'],
  ['um implante com coroa e provisório no 21, fecha tudo por mil e seiscentos no pix'],
  ['protocolo superior e inferior com carga imediata'],
  ['três extrações a 150 reais cada e uma prótese removível de 1.200 com entrada de 500 no boleto em 6 vezes'],
  ['seis implantes em cima e levantamento de seio dos dois lados, parcelado no cartão em 6 e 12'],
  ['esse paciente precisa fazer um protocolo superior só que ele quer pagar no boleto as parcelas ficaram boas mas ele não tem o valor da entrada o valor que ele tem é de R$ 1.000 então vai ser um tratamento na modalidade programada ele dá R$ 1.000 de entrada e continua pagando as mesmas parcelas como se tivesse dado os R$ 2.500 de entrada em 12 e 18 vezes no boleto e só pode iniciar o tratamento quando o total de pagamentos atingir R$ 2.500 explica isso no texto', 'na verdade ele consegue dar 1.500 de entrada'],
  ['orçamento com entrada programada protocolo inferior ela vai dar mil e quinhentos de entrada'],
  ['entrada programada de R$ 800 para 4 implantes na arcada superior'],
  ['protocolo superior no boleto em 18 vezes com entrada de 2 mil'],
  ['faz um tratamento programado para esse paciente com entrada de mil reais'],
  ['bom dia tudo bem com você']
];
const versao = modelo => createHash('sha1').update(modelo + REGRAS + JSON.stringify([ESQUEMA, CASOS])).digest('hex').slice(0, 16);
// montar(texto, atual) → { orcamento, usd }. A primeira fala vai sozinha, para as outras reaproveitarem o texto de regras (cache)
async function provar(montar) {
  const um = async falas => {
    const saida = [];
    let atual = null;
    for (const fala of falas) {
      const t0 = Date.now();
      try { const r = await montar(fala, atual); atual = r.orcamento; saida.push({ fala, ms: Date.now() - t0, usd: r.usd, orcamento: r.orcamento }); }
      catch (e) { saida.push({ fala, erro: e.message }); break; }
    }
    return saida;
  };
  const [primeiro, ...resto] = CASOS;
  return [await um(primeiro), ...await Promise.all(resto.map(um))].flat();
}
module.exports = { versao, provar };
