// Follow-up dos leads (Dr. Cádes, 01/01/2027): quem ele deve responder ou ligar, e em que ordem. Só lógica, sem rede: vale na tela (window.Follow) e no servidor (require).
// l.acao = { t: 'ligar' | 'zap', em, id, desde, texto?, avisa?, saiu?, parou? }: a próxima ação marcada depois de uma ligação. id: a tarefa:<id> que avisa o celular ou manda o WhatsApp.
// l.follow = [{ em, f, a }]: o histórico. f: o que a pessoa falou; a: a ação escolhida.
(function (raiz, f) { const no = typeof module === 'object' && module.exports, x = f(no ? require('./fases.js') : raiz.Fases); if (no) module.exports = x; else raiz.Follow = x; })(typeof self !== 'undefined' ? self : this, function (Fases) {
  const H = 3600000, DIA = 24 * H, dia = t => Math.floor((t - 3 * H) / DIA); // dia do calendário em Brasília
  const GRUPOS = [
    { id: 'esp', nome: 'Esperando sua resposta', sub: 'responder primeiro' },
    { id: 'hoje', nome: 'Marcados para hoje', sub: 'hoje e atrasados' },
    { id: 'excelente', nome: 'Excelentes', sub: 'ligar antes dos bons' },
    { id: 'bom', nome: 'Bons', sub: '1 mês primeiro, só pesquisando depois' },
    { id: 'out', nome: 'Outros para retomar', sub: 'ainda sem qualidade' },
    { id: 'prox', nome: 'Próximas ações', sub: '' }
  ];
  // A ação deixa de valer se depois dela o lead agendou, veio, faltou, fechou ou foi para Perdido
  function acaoDe(l, conv) {
    const a = l?.acao;
    if (!a) return null;
    const fase = Fases.faseDe(l, conv);
    if (l.optout || ['perdido', 'fechou', 'agendado'].includes(fase) || ['compareceu', 'faltou'].includes(fase) && (l.etapaEm || 0) > (a.desde || 0)) return null;
    return a.saiu && (conv?.ultimaRecebidaEm || 0) > a.saiu ? null : a; // respondeu ao WhatsApp marcado: cumprida
  }
  // Escreveu depois de a ação ser marcada, e o doutor ainda não falou com a pessoa: sobe para o alto, mesmo se o automático respondeu. "Ok, obrigado" não conta
  const SO_OK = /^(ok|okay|ta|bom|certo|beleza|blz|muito|obrigad[oa]|obg|valeu|sim|amem|de nada|dia|boa|tarde|noite|igualmente|combinado|perfeito|otimo|tudo bem|voce|vc|tambem|pra|para|doutor|dr|[^a-z0-9])+$/;
  function escreveu(l, conv) {
    const msgs = (conv?.msgs || []).filter(m => m.status !== 'failed' && !m.apagada && !['reaction', 'sticker'].includes(m.tipo));
    const desde = Math.max(l.acao.saiu || l.acao.desde || 0, l.vezEm || 0, ...msgs.filter(m => m.de === 'clinica' && !m.auto).map(m => m.em));
    return msgs.find(m => m.de === 'paciente' && m.em > desde && !(m.tipo === 'text' && SO_OK.test(String(m.texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase())))?.em || 0;
  }
  // Quando a pessoa volta para a lista: no dia marcado ou, se o WhatsApp saiu e ela não respondeu, 1 dia depois dele
  const acaoDia = a => a.saiu ? a.saiu + DIA : a.em;
  // tarefas: lembretes gravados na conversa (Gravar tarefa) desta pessoa. null: não entra na lista. ordem: menor primeiro dentro do grupo
  function followDe(l, conv, agora = Date.now(), tarefas = []) {
    if (!l || l.optout) return null;
    const v = Fases.vezDe(l, conv, agora), a = acaoDe(l, conv), no = em => dia(em) <= dia(agora) ? 'hoje' : 'prox';
    if (v && v.ordem <= 3) return { grupo: 'esp', ordem: v.ordem, desde: v.desde, v };
    if (l.acao && !['perdido', 'fechou', 'agendado'].includes(Fases.faseDe(l, conv))) { const em = escreveu(l, conv); if (em) return { grupo: 'esp', ordem: 1, desde: em, v: { ordem: 1, motivo: l.acao.saiu ? 'Respondeu ao WhatsApp marcado' : 'Escreveu antes do dia marcado', desde: em } }; }
    if (a) return { grupo: no(acaoDia(a)), ordem: 0, desde: acaoDia(a), a };
    const t = tarefas.filter(x => x.id !== l.acao?.id).sort((x, y) => x.em - y.em)[0];
    if (t) return { grupo: no(t.em), ordem: 0, desde: t.em, t };
    const fase = Fases.faseDe(l, conv), q = Fases.qualidadeDe(l, conv);
    const ligar = ['novo', 'valor', 'conversando'].includes(fase) && !l.pid && !l.voltou && !(l.retorno?.em > agora && !l.retorno.avisado) && Fases.viuValor(l, conv);
    if (!v && !ligar) return null;
    if (q) return q.id === 'ruim' ? null : { grupo: q.id, ordem: q.ordem, desde: -(conv?.ultimaRecebidaEm || 0), v }; // dentro da mesma ordem, quem falou por último
    return v ? { grupo: 'out', ordem: v.ordem, desde: v.desde, v } : null;
  }
  return { GRUPOS, dia, acaoDe, acaoDia, followDe };
});
