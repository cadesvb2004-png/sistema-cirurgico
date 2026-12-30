// Orçamento ditado: a IA só transforma a fala do doutor numa lista de procedimentos e pedidos de pagamento.
// Preço nenhum sai daqui: quem faz as contas é o /orcamento-conta.js, com os valores do sistema. Só lógica, sem rede.
const { TIPOS } = require('../orcamento-conta.js');

const int = { type: 'integer' }, txt = { type: 'string' }, num = { type: 'number' };
const obj = properties => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties });
const ESQUEMA = obj({
  opcoes: { type: 'array', items: obj({
    titulo: txt,
    junta: { type: 'array', items: int },
    itens: { type: 'array', items: obj({ tipo: { type: 'string', enum: Object.keys(TIPOS) }, qtd: int, nome: txt, local: txt, valor: num, valor_por: { type: 'string', enum: ['nao_disse', 'cada', 'total'] }, texto: txt }) },
    total_pix: num,
    entrada: num,
    programado: { type: 'boolean' },
    minimo: num,
    boletos: { type: 'array', items: int },
    cartao: { type: 'array', items: int },
    formas: { type: 'array', items: { type: 'string', enum: ['pix', 'cartao', 'boleto'] } },
    observacao: txt
  }) },
  trato: { type: 'string', enum: ['nao_disse', 'senhor', 'senhora'] },
  duvida: txt
});

const REGRAS = `Você ajuda um dentista implantodontista a montar orçamentos. Ele dita, em português falado, quais são os procedimentos, e você devolve a lista organizada. O texto vem de reconhecimento de voz: pode ter erros, repetições e frases quebradas. Entenda o que ele quis dizer.

VOCÊ NÃO FAZ CONTA E NÃO INVENTA PREÇO. O sistema tem os preços e calcula tudo. Só escreva um valor que ele disse com todas as letras.

PROCEDIMENTOS ("tipo"):
${Object.entries(TIPOS).map(([k, t]) => `- ${k}: ${t.ia}`).join('\n')}

COMO PREENCHER:
- opcoes: um orçamento por opção pedida. "Me passa só a superior, depois só a inferior, depois os dois juntos" são 3 opções. Se ele não pediu separado, faça 1 opção só, com tudo.
- titulo: curto, como "Arcada superior", "Arcada inferior", "Arcada superior + arcada inferior". Com 1 opção só, use "Tratamento completo" se nada melhor couber.
- junta: só na opção que é a soma de outras: os números delas, contando de 1 (ex.: [1, 2]), com "itens" vazio. Nas outras, [].
- itens: um por procedimento. qtd é a quantidade (implantes, lados do seio, arcadas do protocolo, dentes). Na dúvida, 1.
- IMPLANTE, PROVISÓRIO E COROA formam um item só: implantes com provisório e coroa são "implante_completo"; com provisório e sem coroa, "implante_provisorio"; só a cirurgia, "implante_cirurgia". Nunca ponha a coroa ou o provisório desses implantes como item separado. Se ele fala só "5 implantes", sem dizer se tem coroa, use "implante_completo" e diga em "duvida" que considerou com provisório e coroa.
- "Coroas sobre 5 implantes" junto com "5 implantes" é o mesmo item, com qtd 5.
- PROTOCOLO: a prótese provisória e as extrações já fazem parte. Sem falar em carga imediata, use "protocolo". Se ele pedir em duas etapas (ou em partes), faça 2 opções: "1ª etapa" com protocolo_cirurgia e "2ª etapa" com protocolo_definitiva; se pedir só uma das etapas, só ela.
- nome: só em "outro": o nome do procedimento, começando com letra minúscula (ex.: "enxerto ósseo"). Se ele estiver na lista de procedimentos já guardados, copie o nome igual. Nos demais tipos, "".
- local: onde, já com a preposição, em letra minúscula: "na arcada superior", "do lado esquerdo", "nos dentes 14 e 16". Vazio se ele não disse.
- valor: só se ele disse o preço desse procedimento, em reais (850, 1500). 0 se não disse. valor_por: "cada" se é o preço de uma unidade, "total" se é o preço do item todo, "nao_disse" se não falou.
- texto: sempre "", a não ser que o item já venha com um texto no orçamento atual e a correção não mude esse item: aí copie igual.
- total_pix: só se ele fechou um preço à vista para a opção inteira ("fecha tudo em 10 mil"). 0 se não.
- entrada: só se ele disse o valor da entrada do boleto. 0 se não.
- programado: true só quando ele fala em "tratamento programado", "entrada programada", "modalidade programada", "forma programada", ou explica a mesma ideia: o paciente dá uma entrada menor, segue pagando os boletos, e o tratamento só começa quando o que ele pagou chegar a um valor mínimo. false nos outros casos: entrada menor sozinha não é tratamento programado.
  Com programado true: "entrada" é o que o paciente vai dar agora (ex.: 1000), nunca o mínimo; "minimo" é o valor que os pagamentos precisam atingir para começar (ex.: 2500), só se ele disse; e "formas" é só ["boleto"], a não ser que ele peça também Pix ou cartão. Protocolo programado é "protocolo", nunca carga imediata, a não ser que ele diga. A explicação para o paciente o sistema já escreve: não ponha nada em "observacao" sobre isso.
  Ele costuma contar a história do paciente antes ("as parcelas ficaram boas, mas ele não tem a entrada") e citar um orçamento anterior: aproveite só o tratamento e os pedidos. Se ele não disse qual é o tratamento, devolva "opcoes" vazio e peça o tratamento em "duvida".
- trato: como chamar o paciente, só pelo que ELE falou neste ditado: "senhor" se disse "o paciente", "esse paciente", "ele", "o senhor"; "senhora" se disse "a paciente", "essa paciente", "ela", "a senhora"; "nao_disse" se não deu para saber. Nunca adivinhe pelo nome.
- minimo: 0 quando programado é false ou quando ele não disse o valor.
- boletos: em quantos boletos ele pediu, um número por opção de prazo ("12 e 18 vezes" → [12, 18]). [] se não disse.
- cartao: em quantas vezes no cartão ele pediu. [] se não disse. Vezes sem dizer a forma de pagamento: ponha em boletos e diga em "duvida".
- formas: as formas de pagamento que vão no orçamento. O padrão é sempre ["pix", "cartao", "boleto"]; tire uma só se ele pedir para tirar ou disser que é só outra. Pedir um número de boletos não tira as outras.
- Pedidos de pagamento sem dizer de qual opção valem para todas as opções.
- observacao: só um aviso que ele mandou escrever para o paciente, em frase completa. "" se não.
- duvida: uma frase curta para o dentista quando algo ficou ambíguo ou não deu para entender, dizendo o que você considerou. "" se está tudo claro. Não pergunte preço: o sistema já cobra o que falta.

CORREÇÃO: quando vier um ORÇAMENTO ATUAL e uma CORREÇÃO, devolva o orçamento inteiro de novo, mudando só o que ele pediu e copiando todo o resto igual, inclusive os valores.
Se o texto não fala de orçamento, devolva "opcoes" vazio (ou o orçamento atual sem mudança) e explique em "duvida".`;

const lista = (x, max) => (Array.isArray(x) ? x : []).slice(0, max);
const frase = (x, max) => String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const reais = x => { const n = Math.round(Number(x) * 100) / 100; return n > 0 && n < 1e6 ? n : 0; };
const vezes = x => [...new Set(lista(x, 6).map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= 36))].sort((a, b) => a - b);

// Deixa só o que o sistema conhece (vale para a resposta da IA e para o orçamento que volta da tela)
function limpar(o) {
  const brutas = lista(o?.opcoes, 6);
  return {
    opcoes: brutas.map((p, i) => {
      const junta = [...new Set(lista(p?.junta, 6).map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= brutas.length && n !== i + 1 && !lista(brutas[n - 1]?.junta, 6).length))];
      const formas = ['pix', 'cartao', 'boleto'].filter(f => lista(p?.formas, 3).includes(f));
      return { titulo: frase(p?.titulo, 80) || `Orçamento ${i + 1}`, junta,
        itens: lista(p?.itens, 20).filter(x => TIPOS[x?.tipo]).map(x => ({ tipo: x.tipo, qtd: Math.min(32, Math.max(1, Math.round(Number(x.qtd)) || 1)), nome: frase(x.nome, 80), local: frase(x.local, 100),
          valor: reais(x.valor), valor_por: reais(x.valor) ? (x.valor_por === 'cada' ? 'cada' : 'total') : 'nao_disse', texto: frase(x.texto, 400) })),
        total_pix: reais(p?.total_pix), entrada: reais(p?.entrada), programado: p?.programado === true, minimo: p?.programado === true ? reais(p.minimo) : 0, boletos: vezes(p?.boletos), cartao: vezes(p?.cartao).filter(n => n <= 18), formas: formas.length ? formas : ['pix', 'cartao', 'boleto'], observacao: frase(p?.observacao, 300) };
    }).filter(p => p.itens.length || p.junta.length),
    trato: ['senhor', 'senhora'].includes(o?.trato) ? o.trato : '',
    duvida: frase(o?.duvida, 300)
  };
}

// Trava: valor que não aparece no que foi ditado nem no orçamento que estava na tela é apagado, e o sistema pergunta o preço
const POR_EXTENSO = /\b(mil|cem|cento|duzentos|trezentos|quatrocentos|quinhentos|seiscentos|setecentos|oitocentos|novecentos|cinquenta|sessenta|setenta|oitenta|noventa|vinte|trinta|quarenta)\b/i;
function conferirValores(o, texto, atual) {
  if (POR_EXTENSO.test(texto)) return o;
  const ditos = new Set((String(texto).match(/\d[\d.,]*/g) || []).map(x => Number(x.replace(/[.,]+$/, '').replace(/\.(?=\d{3})/g, '').replace(',', '.'))));
  for (const p of atual?.opcoes || []) [p.total_pix, p.entrada, p.minimo, ...p.itens.map(i => i.valor)].forEach(v => ditos.add(v));
  let tirou = false;
  const ok = v => { if (!v || ditos.has(v)) return v; tirou = true; return 0; };
  for (const p of o.opcoes) {
    p.total_pix = ok(p.total_pix); p.entrada = ok(p.entrada); p.minimo = ok(p.minimo);
    for (const i of p.itens) { i.valor = ok(i.valor); if (!i.valor) i.valor_por = 'nao_disse'; }
  }
  if (tirou) o.duvida = frase(`${o.duvida} Um valor que você não ditou foi retirado.`, 300);
  return o;
}

function pedido({ modelo, texto, atual, guardados }) {
  const nomes = lista(guardados, 40).map(x => frase(x, 80)).filter(Boolean);
  const partes = [];
  if (nomes.length) partes.push(`PROCEDIMENTOS JÁ GUARDADOS (tipo "outro"): ${nomes.join('; ')}`);
  if (atual) partes.push(`ORÇAMENTO ATUAL:\n${JSON.stringify({ opcoes: atual.opcoes })}`, `CORREÇÃO DITADA:\n${texto}`);
  else partes.push(`DITADO:\n${texto}`);
  return { model: modelo, max_tokens: 8000, output_config: { effort: 'medium', format: { type: 'json_schema', schema: ESQUEMA } },
    system: [{ type: 'text', text: REGRAS, cache_control: { type: 'ephemeral' } }], messages: [{ role: 'user', content: partes.join('\n\n') }] };
}

module.exports = { ESQUEMA, REGRAS, limpar, conferirValores, pedido };
