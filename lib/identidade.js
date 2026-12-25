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
module.exports = { perguntouIdentidade };
