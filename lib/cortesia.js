// Mensagem de cortesia ("Feliz Ano Novo", "obrigada, Deus abençoe"): entende que a pessoa não voltou a conversar e responde no mesmo tom, uma vez, ou não responde (Dr. Cádes, 31/12/2026).
// Só lógica, sem rede e sem IA. Os textos ficam em /regua-auto.json (votos)
const { NOSSAS } = require('./despedida.js');
const { soCortesia, soGentil } = require('./volta.js');

const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/ +/g, ' ').trim();
const DIA = 24 * 3600000;
// Fala do tratamento, pede ou decide alguma coisa: não é só cortesia, e o atendimento segue como sempre
const ASSUNTO = /\b(implant\w*|protes\w*|protocolo\w*|dentadura\w*|coroas?|dentes?|dentari\w+|enxerto\w*|cirurgi\w*|provisori\w+|valor\w*|precos?|quanto|quantos|custa\w*|parcel\w*|pagar|pagamento\w*|pix|cartao|boletos?|entrada|orcamento\w*|desconto\w*|agend\w+|marcar|remarcar|horario\w*|consulta\w*|avaliacao|exames?|raio|raios|panoramica\w*|tomografia\w*|endereco|onde|local|localizacao|telefone|duvidas?|qual|quais|como|quando|atendem?|quero|queria|gostaria|preciso|pretendo|posso|podemos|consigo|mudei|pensei|resolvi|decidi|continuar|voltar|retomar|interess\w+|dor|dores|doi|doendo|inchad\w*|sangr\w+|me (liga|ligue|chama|chame|manda|mande|envia|envie|passa|passe|explica|explique)|ajuda|ajudar|robo|reclam\w+|golpe)\b/;
// O que parece pedido e é só jeito de falar: "obrigada pelo orçamento", "quero te desejar", "não quero mais", "como sempre", "quando Deus quiser"
const JEITO = [/\b(obrigad[oa]|obg|agradec\w+|grat[oa]|gratidao|valeu)( \w+)? (pel[oa]s?|por)( \w+){1,2}( e (pel[oa]s? )?(atencao|ajuda|orcamento|avaliacao|atendimento))?/g, /\b(quero|queria|gostaria|posso|venho|passo|passando)( so| apenas| aqui)?( de| para| pra)?( te| lhe| vos)? (desejar|agradecer)\b/g, /\bnao (quero|preciso|tenho interesse|estou interessad[oa]|consigo|posso)( mais)?( agora)?\b/g];
const VOTOS = /\b(feliz|felizes|felicidades?|felicitacoes|boas (festas|entradas)|(bom|otimo|excelente|maravilhoso|abencoado|prospero) (natal|ano|final|fim|feriado|domingo|sabado|descanso)|prospero|abencoe|abencoad[oa]s?|fique com deus|deus (te|lhe|os|vos|o|a|ilumine|proteja|cuide)|tudo de (bom|melhor)|muita (paz|saude|luz)|sucesso)\b/;
const assunto = texto => { let t = norm(texto); for (const x of JEITO) t = t.replace(x, ' '); return /\?/.test(texto || '') || ASSUNTO.test(t); };
const legenda = m => m?.tipo === 'text' || ['image', 'video'].includes(m?.tipo) && m.texto && !/^\W*(foto|imagem|v[ií]deo)\W*$/i.test(m.texto) ? String(m.texto || '') : '';
// '': não são votos; 'ano', 'natal', 'festas' ou 'geral': o tom da resposta
function votosDe(m) {
  const texto = m?.botao ? '' : legenda(m), t = norm(texto);
  if (!t || t.length > 400 || !VOTOS.test(t) || assunto(texto)) return '';
  return /\bano (novo|de)\b|\bano\b.*\b(prospero|abencoado|feliz)\b|\b(feliz|bom|prospero|abencoado|otimo) (ano|20\d\d)\b/.test(t) ? 'ano' : /\bnatal\b/.test(t) ? 'natal' : /\bfestas\b/.test(t) ? 'festas' : 'geral';
}
// A nossa última mensagem foi uma despedida (ou a resposta aos votos), sem ninguém da clínica escrever depois
const FIM = [...NOSSAS, 'fimja', 'semint', 'encerrar', 'recusa', 'pantchau', 'votos'];
const despedimos = nossa => !!nossa?.auto && (FIM.includes(nossa.noite) || FIM.includes(nossa.passo));
// O que fazer com o que ele escreveu: { votos } responde no mesmo tom; { calado } não responde; { avisa } também não, mas o celular da clínica toca; null: não é o caso, e o atendimento segue.
// antes: as mensagens válidas anteriores a esta. perdido: a etapa dele é Perdido
function cortesia(antes, msg, perdido) {
  if (!msg || msg.botao || msg.tipo === 'reaction') return null;
  const i = antes.map(m => m.de).lastIndexOf('clinica'), nossa = antes[i], fim = despedimos(nossa), tom = votosDe(msg);
  if (!nossa) return null;
  if (tom) {
    const ja = antes.slice(i + 1).some(votosDe) || antes.some(m => m.passo === 'votos' && msg.em - m.em < DIA);
    return ja ? { calado: true } : nossa.auto ? { votos: tom } : perdido ? { calado: true, avisa: true } : null; // uma pessoa da clínica está na conversa: quem responde é ela
  }
  if (!fim || msg.em - nossa.em > DIA) return null;
  if (soCortesia(msg)) return { calado: true };
  if (perdido && ['image', 'video', 'audio', 'document'].includes(msg.tipo) && !assunto(legenda(msg))) return { calado: true, avisa: true }; // o automático não sabe o que é: quem vê é a clínica
  if (msg.tipo !== 'text' || assunto(msg.texto)) return null;
  const t = norm(msg.texto);
  if (soGentil(msg) && (msg.em - nossa.em < 30 * 60000 || !/^(bom dia|boa (tarde|noite))\b/.test(t))) return { calado: true };
  if (/^(oi+e?|ola|opa|bom dia|boa (tarde|noite)|sim|s|alo)\b/.test(t)) return null; // chamou de novo
  return perdido ? { calado: true, avisa: true } : null;
}
// Encerrou: o automático desliga nesta conversa (o botão fica vermelho). saiu: foi ele que encerrou, e não o doutor que desligou; se ele voltar com um pedido, liga de novo
function desligar(conv, em) { if (!conv.noite?.manual) conv.noite = { vistos: [], ...(conv.noite || {}), em: conv.noite?.em || em, manual: em, saiu: em }; }
// Chegou mensagem de quem encerrou: tira a trava para ler; devolve a hora em que ela foi posta
function religar(conv) {
  const { manual, saiu, ...noite } = conv.noite || {};
  if (!saiu) return 0;
  conv.noite = manual && manual !== saiu ? { ...noite, manual } : noite;
  return manual === saiu ? saiu : 0;
}
module.exports = { cortesia, votosDe, despedimos, desligar, religar };
