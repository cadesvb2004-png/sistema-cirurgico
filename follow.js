// Follow-up dos leads (Dr. Cádes, 01/01/2027): quem ele deve responder ou ligar, e em que ordem. Só lógica, sem rede: vale na tela (window.Follow) e no servidor (require).
// l.acao = { t: 'ligar' | 'zap', em, id, desde, texto?, avisa?, saiu?, parou? }: a próxima ação marcada depois de uma ligação. id: a tarefa:<id> que avisa o celular ou manda o WhatsApp.
// l.ligar = { quer: 'sim' | 'mensagem' | 'nao', periodo?, dia?, em, leve? }: o que respondeu ao convite para a ligação (lib/ligacao.js). leve: quando o doutor mandou a mensagem leve a quem não quer contato.
// l.follow = [{ em, f, c?, a? }]: o histórico. f: o que a pessoa falou; c: por onde, 'lig' ou 'zap'; a: a ação escolhida.
(function (raiz, f) { const no = typeof module === 'object' && module.exports, x = f(no ? require('./fases.js') : raiz.Fases); if (no) module.exports = x; else raiz.Follow = x; })(typeof self !== 'undefined' ? self : this, function (Fases) {
  const H = 3600000, DIA = 24 * H, dia = t => Math.floor((t - 3 * H) / DIA); // dia do calendário em Brasília
  const GRUPOS = [
    { id: 'lig', nome: 'Aceitaram a ligação', sub: 'ligar no período escolhido' },
    { id: 'esp', nome: 'Esperando sua resposta', sub: 'responder primeiro' },
    { id: 'msg', nome: 'Querem mensagem sua', sub: 'escrever, não ligar' },
    { id: 'hoje', nome: 'Marcados para hoje', sub: 'hoje e atrasados' },
    { id: 'excelente', nome: 'Excelentes', sub: 'ligar antes dos bons' },
    { id: 'bom', nome: 'Bons', sub: '1 mês primeiro, só pesquisando depois' },
    { id: 'out', nome: 'Outros para retomar', sub: 'ainda sem qualidade' },
    { id: 'prox', nome: 'Próximas ações', sub: '' },
    { id: 'nao', nome: 'Não querem contato', sub: '' }
  ];
  const FORA = ['perdido', 'fechou', 'agendado', 'compareceu', 'faltou'];
  const vale = (l, conv) => !l.optout && !(FORA.includes(Fases.faseDe(l, conv)) && Math.max(l.etapaEm || 0, l.faseMao?.em || 0) > (l.acao?.desde || 0));
  // A ação deixa de valer se depois dela o lead agendou, veio, faltou, fechou ou foi para Perdido
  function acaoDe(l, conv) {
    const a = l?.acao;
    if (!a) return null;
    if (!vale(l, conv) || a.saiu && l.pid) return null; // mensagem a paciente cadastrado não vira cobrança de resposta: se responder, sobe por escreveu()
    return a.saiu && (conv?.ultimaRecebidaEm || 0) > a.saiu ? null : a; // respondeu ao WhatsApp marcado: cumprida
  }
  // Escreveu depois de a ação ser marcada, e o doutor ainda não falou com a pessoa: sobe para o alto, mesmo se o automático respondeu. "Ok, obrigado" não conta
  const SO_OK = /^(ok|okay|ta|bom|certo|beleza|blz|muito|obrigad[oa]|obg|valeu|sim|amem|de nada|dia|boa|tarde|noite|igualmente|combinado|perfeito|otimo|tudo bem|voce|vc|tambem|pra|para|doutor|dr|[^a-z0-9])+$/;
  const falas = conv => (conv?.msgs || []).filter(m => m.status !== 'failed' && !m.apagada && !['reaction', 'sticker'].includes(m.tipo));
  const cortes = m => m.tipo === 'text' && SO_OK.test(String(m.texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase());
  // Os horários do convite, iguais aos de lib/ligacao.js
  const PERIODOS = { manha: { nome: 'de manhã', de: 9, ate: 12 }, almoco: { nome: 'no horário do almoço', de: 12, ate: 14 }, tarde: { nome: 'à tarde ou à noite', de: 14, ate: 20 } };
  const LEVE = 2; // dias até a mensagem leve aparecer pronta para quem não quer contato
  // O convite ainda vale? "Sim" e "mensagem": até o doutor atender (anotar, tocar em Feito ou, para mensagem, escrever). "Não": até a pessoa voltar a escrever
  function ligarDe(l, conv) {
    const g = l?.ligar;
    if (!g?.quer || l.pid || l.optout || (l.acao?.desde || 0) > g.em || FORA.includes(Fases.faseDe(l, conv))) return null;
    const msgs = falas(conv);
    if (g.quer === 'nao') return msgs.some(m => m.de === 'paciente' && m.em > g.em + 1000 && !cortes(m)) || Fases.qualidadeDe(l, conv)?.id === 'ruim' ? null : g;
    if ((l.vezEm || 0) > g.em || g.quer === 'mensagem' && msgs.some(m => m.de === 'clinica' && !m.auto && m.em > g.em)) return null;
    return g;
  }
  const ligarEm = g => g.dia ? Date.parse(`${g.dia}T${String(PERIODOS[g.periodo]?.de || 9).padStart(2, '0')}:00:00-03:00`) : g.em;
  const levePronta = (g, agora = Date.now()) => g?.quer === 'nao' && !g.leve && dia(agora) - dia(g.em) >= LEVE;
  function escreveu(l, conv) {
    const msgs = falas(conv);
    const desde = Math.max(l.acao.saiu || l.acao.desde || 0, l.vezEm || 0, ...msgs.filter(m => m.de === 'clinica' && !m.auto).map(m => m.em));
    return msgs.find(m => m.de === 'paciente' && m.em > desde && !cortes(m))?.em || 0;
  }
  // Quando a pessoa volta para a lista: no dia marcado ou, se o WhatsApp saiu e ela não respondeu, 1 dia depois dele
  const acaoDia = a => a.saiu ? a.saiu + DIA : a.em;
  // tarefas: lembretes gravados na conversa (Gravar tarefa) desta pessoa. null: não entra na lista. ordem: menor primeiro dentro do grupo
  function followDe(l, conv, agora = Date.now(), tarefas = []) {
    if (!l || l.optout) return null;
    const v = Fases.vezDe(l, conv, agora), a = acaoDe(l, conv), no = em => dia(em) <= dia(agora) ? 'hoje' : 'prox';
    // Quem respondeu ao convite para a ligação. Se depois dele a pessoa escreveu uma dúvida, quem prefere mensagem passa a esperar resposta
    const g = ligarDe(l, conv), depois = g && falas(conv).filter(m => m.de === 'paciente' && m.em > g.em + 1000 && !cortes(m)).pop();
    if (g?.quer === 'sim') return { grupo: dia(ligarEm(g)) <= dia(agora) ? 'lig' : 'prox', ordem: 0, desde: ligarEm(g), g };
    if (g?.quer === 'nao') return { grupo: 'nao', ordem: 0, desde: g.em, g };
    if (g && !depois) return { grupo: 'msg', ordem: 0, desde: g.em, g };
    if (v && v.ordem <= 3) return { grupo: 'esp', ordem: v.ordem, desde: v.desde, v };
    if (l.acao && vale(l, conv)) { const em = escreveu(l, conv); if (em) return { grupo: 'esp', ordem: 1, desde: em, v: { ordem: 1, motivo: l.acao.saiu ? 'Respondeu ao WhatsApp marcado' : 'Escreveu antes do dia marcado', desde: em } }; }
    if (a) return { grupo: no(acaoDia(a)), ordem: 0, desde: acaoDia(a), a };
    const t = tarefas.filter(x => x.id !== l.acao?.id).sort((x, y) => x.em - y.em)[0];
    if (t) return { grupo: no(t.em), ordem: 0, desde: t.em, t };
    const fase = Fases.faseDe(l, conv), q = Fases.qualidadeDe(l, conv);
    const ligar = ['novo', 'conversando'].includes(fase) && !l.pid && !l.voltou && !(l.retorno?.em > agora && !l.retorno.avisado) && Fases.temOrcamento(l, conv);
    if (!v && !ligar) return null;
    if (q) return q.id === 'ruim' ? null : { grupo: q.id, ordem: q.ordem, desde: -(conv?.ultimaRecebidaEm || 0), v }; // dentro da mesma ordem, quem falou por último
    return v ? { grupo: 'out', ordem: v.ordem, desde: v.desde, v } : null;
  }
  return { GRUPOS, PERIODOS, dia, ligarDe, levePronta, acaoDe, acaoDia, followDe };
});
