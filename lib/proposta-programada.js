// Proposta de tratamento programado para uma pessoa só, na hora que o Dr. Cádes marcou (28/12/2026, 1h51): fecha com uma entrada menor, os primeiros
// boletos completam os R$ 2.500,00 da entrada do protocolo e só então é a cirurgia. Não vale para o atendimento automático.
// Só lógica, sem rede. conferir() devolve apenas sim, não e contagens: o resultado aparece em um endereço aberto, então nada da conversa sai daqui.
const limpo = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const DIA = 24 * 3600000;
const dela = conv => (conv?.msgs || []).filter(m => m.de === 'paciente' && m.tipo !== 'reaction');
const daClinica = conv => (conv?.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed');
const MIL = /\b1\.?000\b|\bmil\b/, PARCELA = /\b499\b/;
const disseMil = conv => dela(conv).some(m => m.em > Date.now() - 3 * DIA && MIL.test(limpo(m.texto)));
const iniciais = (l, conv) => [l.nome, l.dadosLidos?.nome, conv?.nome].some(x => /^m\S+ (.* )?s\S+/.test(limpo(x).trim()));
function conferir(conv, l, envio) {
  const v = conv.noite?.vistos || [], textos = dela(conv).map(m => limpo(m.texto)), botoes = dela(conv).map(m => m.botao || ''), tudo = textos.join(' | '), nossas = daClinica(conv).map(m => limpo(m.texto)).join(' | ');
  return {
    etapa: l.etapa, paciente: !!l.pid, naoQuerMensagem: !!l.optout, automaticoParado: !!conv.noite?.manual,
    protocolo: conv.noite?.c === 't' || l.perfil?.implante === 'boca' || /protocolo/.test(tudo + nossas),
    duasArcadas: /\b(duas|2) arcadas\b|\b(em )?cima e (em )?baixo\b|\bsuperior e (a )?inferior\b/.test(tudo),
    mil: MIL.test(tudo), parcela499: PARCELA.test(tudo),
    perguntouRestricao: v.some(x => ['restricao', 'pgboleto', 'entboletonome', 'caropartesnome'].includes(x)) || /restricao no seu nome|nome (limpo|sujo)/.test(nossas),
    semRestricao: botoes.some(b => /semrestricao/.test(b)), comRestricao: !!l.nomeSujo || botoes.some(b => /comrestricao/.test(b)),
    avalista: botoes.some(b => /\|avalista$/.test(b)) ? 'tem' : botoes.some(b => /semavalista/.test(b)) ? 'nao tem' : /avalista/.test(tudo + nossas) ? 'foi falado' : 'nao foi visto',
    propostaJaEnviada: /tratamento programado/.test(nossas),
    abertaNoEnvio: envio - (conv.ultimaRecebidaEm || 0) < DIA - 5 * 60000, gratisNoEnvio: (conv.gratisAte || 0) > envio, ultimaDela: Math.round((Date.now() - (conv.ultimaRecebidaEm || 0)) / 3600000 * 10) / 10 + ' h'
  };
}
module.exports = { disseMil, iniciais, conferir };
