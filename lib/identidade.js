// Perguntou o nome ou o CRO do dentista (Dr. Cádes, 25/12/2026): o automático não responde nada, desliga nesta conversa e avisa o doutor.
const QUEM = '(dentista|doutora?|dra?|medic[oa]|profissional|especialista|implantodontista|cirurgiao|responsavel( tecnico)?)';
const CRO = /\bc\.? ?r\.? ?o\b|\bconselho (regional|de odontologia)|\bregistro (profissional|(n?[oa] |d[oa] )?(conselho|dentista|doutor))/;
const NOME = [
  new RegExp(`\\bnome( completo)? (d[oae]s?|desse|deste) (\\w+ )?${QUEM}\\b`),
  new RegExp(`\\b(quem|qual)( que)? (e|eh|seria|sera|vai ser|sao)( mesmo)? (o|a|os|as|esse|este|seu)? ?${QUEM}\\b`),
  new RegExp(`\\bcomo (e que )?(se )?chama (o|a|esse|este) ${QUEM}\\b|\\b(o|a|esse|este) ${QUEM} (se )?chama( como)?\\b|\\bcomo (o|a) ${QUEM} se chama\\b`),
  new RegExp(`\\b(qual|que|com qual|com que) ${QUEM} (que )?(vai|faz|fara|atende|realiza|coloca|e que|opera)`),
  /\bquem (e )?(que )?(vai |ira )?(faz|fazer|fara|realiza|realizar|atende|atender|opera|operar|coloca|colocar) (o|os|a|as|esse|esses|essa|este|meu|meus|minha|ai|la|na|no)\b|\bquem (e que )?(vai|ira) (mexer|cuidar|me operar|me atender|tratar)\b/,
  /\b(qual|como|diz|fala|me)( e| eh)?( o| que e o)? (seu|teu) nome\b|^(o )?(seu|teu) nome\b|\bcomo (voce|vc|o senhor|a senhora) se chama\b/,
  /\bnome e (o )?c\.?r\.?o\b/, /\bcades\b/,
];
// 'nome', 'cro', 'nome e cro' ou ''
function perguntouIdentidade(texto) {
  const t = String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[?!,;:]+/g, ' ').replace(/\s+/g, ' ').trim();
  return [NOME.some(r => r.test(t)) && 'nome', CRO.test(t) && 'CRO'].filter(Boolean).join(' e ');
}
// Perguntou a sala, o andar ou o endereço completo do consultório (Dr. Cádes, 27/12/2026): essa informação ainda não existe nos textos, quem responde é uma pessoa.
// jaTem: já recebeu a mensagem do endereço (Liberty Mall). Sem ela, só a pergunta da sala ou do andar conta
const jaTemEndereco = conv => (conv.msgs || []).some(m => m.de === 'clinica' && m.status !== 'failed' && /liberty mall/i.test(m.texto || ''));
const PERGUNTA = /\b(qual|quais|que|numero|n|onde|saber|informa\w*|diz(er)?|fala|passa|manda|envia|falta|e no|fica)\b/, DO_EXAME = /\b(fenelon|exames?|raios?|rx|panoramica|radiografia)\b/;
const SALA = /\b(salas?|andar|terreo|torre|conjunto)\b|\bbloco\b(?! (osseo|cirurgico))/, NAO_SALA = /\bsalas? de (aula|espera|cirurgia|estar|jantar|reuniao)\b|\b(posso|podia|consigo|conseguir|consegue|vou|vai|poder|pra|para|depois de|sem|voltar a|volto a|dificuldade de|dor ao|ao) andar\b/;
const COMPLETO = /\b(endereco|localizacao|local) (mais )?(complet[oa]|cert[oa]|certinh[oa]|exat[oa]|detalhad[oa]|corret[oa])\b|\bcomplemento\b|\bcep\b|\b(qual|nome da) (e a )?(rua|quadra|avenida)\b/, ENDERECO = /\bendereco\b/;
function perguntouSala(conv, texto) {
  const cru = String(texto || ''), t = cru.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[?!.,;:]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t || t.length > 300 || DO_EXAME.test(t)) return false;
  const pergunta = /\?/.test(cru) || PERGUNTA.test(t) || t.length <= 25, jaTem = jaTemEndereco(conv);
  if (SALA.test(t) && !NAO_SALA.test(t) && pergunta) return true;
  if (!jaTem) return false;
  // "Me passa o endereço" logo depois de receber o endereço: quer o completo
  return COMPLETO.test(t) || ENDERECO.test(t) && pergunta && !/\b(outro|outros|outra|meu|seu e?mail)\b/.test(t) && (conv.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed').slice(-6).some(m => /liberty mall/i.test(m.texto || ''));
}
module.exports = { perguntouIdentidade, perguntouSala, jaTemEndereco };
