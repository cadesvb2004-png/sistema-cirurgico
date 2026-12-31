// Bloquear contato, pela ficha do lead (Dr. Cádes, 30/12/2026). A linha bloq:<número> é quem manda: enquanto ela existe, nada que a pessoa
// escreve entra no sistema (nem aviso, nem lead novo, mesmo com a conversa apagada) e nada sai para ela, automático ou à mão.
// A Meta só deixa bloquear no WhatsApp quem escreveu nas últimas 24 horas. Para os outros, o bloqueio de lá é feito na próxima mensagem que a pessoa mandar.
const MOTIVO = 'Contato bloqueado';
const digitos = f => String(f || '').replace(/\D/g, '');
// O mesmo celular aparece com e sem o 9: a chave usa o DDD e os 8 últimos números
function bloqChave(f) {
  let d = digitos(f);
  if (d.length === 10 || d.length === 11) d = '55' + d;
  return 'bloq:' + (/^55\d{10,11}$/.test(d) ? d.slice(0, 4) + d.slice(-8) : d);
}

module.exports = ({ supa, ler, gravar, atualizarConv, leadsDoFone, setEtapa, hist, semLembretes, naoLidasApagar, avisarTelas, graphUrl, token, erroMeta }) => {
  const bloqueado = wa => ler(bloqChave(wa));
  // Bloqueia ou desbloqueia no WhatsApp. Devolve '' se deu certo ou o motivo
  async function naMeta(wa, bloquear) {
    try {
      const r = await fetch(graphUrl, { method: bloquear ? 'POST' : 'DELETE', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(15000),
        body: JSON.stringify({ messaging_product: 'whatsapp', block_users: [{ user: '+' + digitos(wa) }] }) });
      const j = await r.json().catch(() => ({})), b = j.block_users || j.error?.error_data?.block_users || {};
      if ((bloquear ? b.added_users : b.removed_users)?.length) return '';
      const e = b.failed_users?.[0]?.errors?.[0];
      return erroMeta(e ? { error: e } : j, r.status);
    } catch (e) { return e.message; }
  }
  // Chegou mensagem de quem está bloqueado aqui: descarta e, se ainda faltava, bloqueia no WhatsApp (agora ele escreveu há menos de 24 horas)
  async function descartar(wa) {
    const x = await bloqueado(wa);
    if (!x) return false;
    if (!x.meta && Date.now() - (x.tentou || 0) > 60000) {
      const erro = await naMeta(wa, true);
      if (await bloqueado(wa)) await gravar(bloqChave(wa), { ...x, wa: digitos(wa), meta: !erro, erro, tentou: Date.now() }, x.em); // pode ter sido desbloqueado nesse meio tempo
      else if (!erro) await naMeta(wa, false);
      if (erro) console.error('bloquear', erro);
    }
    return true;
  }
  async function trocar({ leadId, wa, bloquear }) {
    const l0 = leadId && await ler(`lead:${leadId}`);
    if (!l0) throw new Error('Lead não encontrado');
    let num = digitos(wa || l0.wa || l0.fone);
    if (num.length === 10 || num.length === 11) num = '55' + num;
    if (num.length < 10) throw new Error('Este lead está sem WhatsApp');
    const chave = bloqChave(num), antes = await ler(chave), agora = Date.now();
    let meta = !!antes?.meta, erro = '';
    if (bloquear) {
      if (!antes) await gravar(chave, { wa: num, leadId, em: agora, meta: false, tentou: agora }, agora); // primeiro aqui: já vale, mesmo que a Meta recuse
      if (!meta) { erro = await naMeta(num, true); meta = !erro; await gravar(chave, { wa: num, leadId, em: antes?.em || agora, meta, erro, tentou: Date.now() }, antes?.em || agora); }
      await semLembretes(num);
    } else if (antes) {
      if (antes.meta) { erro = await naMeta(antes.wa || num, false); if (erro) throw new Error('O WhatsApp não desbloqueou: ' + erro); }
      await supa(`/images?key=eq.${encodeURIComponent(chave)}`, { method: 'DELETE' });
      meta = false;
    }
    // A mesma pessoa pode ter mais de um lead
    const ids = [...new Set([leadId, ...(await leadsDoFone(num)).filter(x => bloqChave(x.wa || x.fone) === chave).map(x => x.id)])], leads = [];
    for (const id of ids) {
      const l = await ler(`lead:${id}`);
      if (!l) continue;
      if (bloquear && !l.bloqueado) {
        l.bloqueado = { em: agora, ...(l.optout ? { optout: true } : {}) };
        l.optout = l.optout || new Date(agora).toISOString(); // é o que já para régua, lembretes, tarefas, "Sua vez" e avisos à Meta
        // Sai do funil para Perdido e volta para onde estava ao desbloquear. Paciente e quem tem avaliação marcada ficam onde estão
        if (!l.pid && !['agendado', 'confirmado', 'faltou', 'pensando', 'fechou', 'perdido'].includes(l.etapa)) {
          const { etapa, etapaEm, etapasMais, regua, motivoPerda, arquivadoEm, voltou } = l;
          l.bloqueado.antes = { etapa, etapaEm, etapasMais, regua, motivoPerda, arquivadoEm, voltou };
          l.motivoPerda = MOTIVO;
          setEtapa(l, 'perdido', 'Contato bloqueado');
          l.arquivadoEm = l.etapaEm;
        } else hist(l, 'Contato bloqueado');
      } else if (!bloquear && l.bloqueado) {
        const { optout, antes: era } = l.bloqueado;
        delete l.bloqueado;
        if (!optout) delete l.optout;
        if (era && l.etapa === 'perdido' && l.motivoPerda === MOTIVO) Object.assign(l, { etapasMais: undefined, motivoPerda: undefined, arquivadoEm: undefined }, era);
        hist(l, 'Contato desbloqueado');
      }
      await gravar(`lead:${l.id}`, l, l.criadoEmMs);
      leads.push(l);
    }
    const ck = [...new Set([num, ...leads.map(l => digitos(l.wa)).filter(Boolean)])];
    for (const w of ck) await atualizarConv(`wa:conv:${w}`, c => { if (!!c.bloqueado === !!bloquear) return false; if (bloquear) { c.bloqueado = agora; c.naoLidas = 0; } else delete c.bloqueado; });
    if (bloquear) await naoLidasApagar(num, agora).catch(e => console.error('nao lida', e.message));
    await avisarTelas(ck);
    return { bloqueado: !!bloquear, meta, erro, leads };
  }
  return { bloqueado, descartar, trocar };
};
module.exports.bloqChave = bloqChave;
