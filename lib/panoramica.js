// Panorâmica: lugar provisório no próximo dia do doutor e lembretes para quem recebeu o pedido. Só lógica, sem rede.
// Vaga = { d: dia do atendimento, p: período, prazo: último dia para o exame chegar }. O lead guarda em l.reserva.
// Botões chegam como "pan|2026-12-28", "pan|outro", "pan|feito" e "pan|naofiz". Brasília é sempre UTC-3.
// Linha auto:pan:<numero> = { pan: passo, wa, leadId, pedido, em, dia }; passos: perguntar, dia, feito, limite, assinar
// (pedido pelo plano, esperando a assinatura do doutor) e falta (mandou só o nome ou só o nascimento).
const FUSO = 3 * 3600000, H = 3600000, DIA = 24 * H, JANELA = DIA - 5 * 60000;
const PRAZO_DIAS = 2; // o exame precisa chegar até 2 dias antes do atendimento
const SEMANA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const PERIODO = { manha: 'pela manhã', tarde: 'à tarde', dia: 'manhã ou tarde', noite: 'à noite' };
// Vésperas e feriados nacionais de data fixa: não são sugeridos como dia de fazer o exame
const SEM_EXAME = ['12-24', '12-25', '12-31', '01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20'];
const hojeEm = t => new Date(t - FUSO).toISOString().slice(0, 10);
const horaEm = t => new Date(t - FUSO).getUTCHours();
const as = (d, hora) => Date.parse(d + 'T00:00:00Z') + FUSO + hora * H; // instante das "hora" h do dia d em Brasília
const mais = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * DIA).toISOString().slice(0, 10);
const semana = d => new Date(d + 'T12:00:00Z').getUTCDay();
const ddmm = d => `${Number(d.slice(8))}/${Number(d.slice(5, 7))}`;
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9/ ]+/g, ' ').replace(/\s+/g, ' ').trim();

// Primeiro dia da agenda em que ainda dá tempo de o exame chegar no prazo, ou null
function panVaga(agenda, agora = Date.now()) {
  const hoje = hojeEm(agora);
  const x = (agenda || []).filter(a => /^\d{4}-\d{2}-\d{2}$/.test(a?.d) && PERIODO[a.p] && mais(a.d, -PRAZO_DIAS) >= hoje).sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0)[0];
  return x ? { d: x.d, p: x.p, prazo: mais(x.d, -PRAZO_DIAS) } : null;
}
const panVagaVale = (r, agora = Date.now()) => !!r?.prazo && r.prazo >= hojeEm(agora);
const panDia = d => `${SEMANA[semana(d)]}, ${ddmm(d)}`;
const panMarcas = v => v ? { diavaga: `${panDia(v.d)}, ${PERIODO[v.p]}`, prazoexame: panDia(v.prazo) } : {};
// Preenche {diavaga}, {prazoexame} e {diaexame}. A parte que fala de um dado que não existe sai inteira
function panTexto(texto, vaga, dia) {
  const y = { ...panMarcas(vaga), ...(dia ? { diaexame: dia } : {}) };
  return String(texto || '').split(/\n\s*\n/).filter(p => [...p.matchAll(/\{(diavaga|prazoexame|diaexame)\}/g)].every(m => y[m[1]]))
    .map(p => p.replace(/\{(diavaga|prazoexame|diaexame)\}/g, (m, k) => y[k])).join('\n\n');
}
// Hoje (até as 15h) e os próximos dias úteis ou sábados, dentro do prazo: dois dias e "Outro dia"
function panBotoesDia(agora, vaga, semHoje) {
  const hoje = hojeEm(agora), dias = [];
  for (let i = semHoje || horaEm(agora) >= 15 ? 1 : 0; i < 10 && dias.length < 2; i++) {
    const d = mais(hoje, i);
    if (vaga && d > vaga.prazo) break;
    if (semana(d) && !SEM_EXAME.includes(d.slice(5))) dias.push({ id: 'pan|' + d, t: i === 0 ? 'Hoje' : i === 1 ? 'Amanhã' : `${SEMANA[semana(d)].replace('-feira', '').replace(/^./, c => c.toUpperCase())}, ${ddmm(d)}` });
  }
  return [...dias, { id: 'pan|outro', t: 'Outro dia' }];
}
const PAN_FEITO = [{ id: 'pan|feito', t: 'Já fiz' }, { id: 'pan|naofiz', t: 'Ainda não' }];

// Dia escrito com as próprias palavras ("na segunda", "dia 28", "amanhã"), ou null
function panDiaEscrito(texto, agora) {
  const t = norm(texto), hoje = hojeEm(agora);
  if (!t || t.length > 60 || /\b(nao|sem|depois|antes|ou|entre|semana|mes)\b/.test(t)) return null;
  if (/\bhoje\b/.test(t)) return hoje;
  if (/\bamanha\b/.test(t)) return mais(hoje, 1);
  const m = /\b(?:dia )?(\d{1,2})\/(\d{1,2})\b/.exec(t) || /\bdia (\d{1,2})\b/.exec(t);
  if (m) for (let i = 0; i < 60; i++) { const d = mais(hoje, i); if (Number(d.slice(8)) === Number(m[1]) && (!m[2] || Number(d.slice(5, 7)) === Number(m[2]))) return d; }
  if (m) return null;
  const s = SEMANA.map(norm).map(x => x.replace(' feira', '')).findIndex(x => new RegExp(`\\b${x}\\b`).test(t));
  return s < 0 ? null : mais(hoje, (s - semana(hoje) + 7) % 7 || 7);
}
// O que esta mensagem escolhe: { dia }, { outro }, { feito }, { naofiz } ou null (vai para uma pessoa)
function panEscolha(conv, msg, vaga, agora) {
  const b = /^pan\|(\S+)$/.exec(msg.botao || '')?.[1];
  if (b) {
    if (['outro', 'feito', 'naofiz'].includes(b)) return { [b]: true };
    return /^\d{4}-\d{2}-\d{2}$/.test(b) ? b >= hojeEm(agora) ? { dia: b } : { naofiz: true } : null; // tocou num dia que já passou: pergunta de novo
  }
  const ult = (conv.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed').pop();
  if (msg.tipo !== 'text' || !['panquando', 'panoutro', 'pannaofiz'].includes(ult?.passo)) return null;
  const dia = panDiaEscrito(msg.texto, agora);
  return dia && !SEM_EXAME.includes(dia.slice(5)) && !(vaga && dia > vaga.prazo) ? { dia } : null;
}
// Lembrete do dia combinado. Hoje: pergunta às 18h. Outro dia: às 9h, ou um pouco antes se as 24 h da Meta acabarem logo cedo
function panQuandoLembrar(dia, agora) {
  if (dia === hojeEm(agora)) return { pan: 'feito', em: Math.max(as(dia, 18), agora + 2 * H) };
  const nove = as(dia, 9), fim = agora + JANELA - 10 * 60000;
  return { pan: 'dia', em: fim < nove && fim >= as(dia, 7) ? fim : nove };
}
// Véspera do prazo, às 9h. Sem vaga marcada, 3 dias depois
const panQuandoLimite = (vaga, agora) => Math.max(vaga ? as(mais(vaga.prazo, -1), 9) : as(mais(hojeEm(agora), 3), 9), agora + 12 * H);

const CORTESIA = /^(ok|okay|ta|ta bom|ta certo|certo|combinado|beleza|blz|sim|pode ser|obrigad[oa]|muito obrigad[oa]|ok obrigad[oa]|valeu|)$/;
// O que fazer com uma linha agora: { fim }, { espera }, { manda } ou { avisa } (a clínica chama, porque o automático não pode ou não deve)
function panDecidir(st, conv, l, agora) {
  if (!conv || !l || l.optout) return { fim: true };
  if (st.pan === 'assinar') return l.pan?.enviadoEm || ['perdido', 'pan_solicitada'].includes(l.etapa) ? { fim: true } : agora < st.em ? { espera: true } : { avisa: true };
  if (l.etapa !== 'pan_solicitada') return st.pan === 'perguntar' && ['novo', 'sem_resposta', 'conversa', 'qualificado', 'fora_perfil', 'perdido'].includes(l.etapa) && agora - st.pedido < 10 * 60000 ? { espera: true } : { fim: true }; // a tela muda a etapa logo depois do envio
  const depois = (conv.msgs || []).filter(m => m.em > st.pedido && m.status !== 'failed');
  if (depois.some(m => m.de === 'paciente' && ['image', 'document'].includes(m.tipo))) return { fim: true }; // o exame deve ter chegado
  if (agora < st.em) return { espera: true };
  const conversou = depois.some(m => m.de === 'clinica' ? !m.auto : !m.botao && !['reaction', 'sticker'].includes(m.tipo) && !CORTESIA.test(norm(m.texto)));
  if (st.pan === 'perguntar') return conversou || agora - (conv.ultimaRecebidaEm || 0) > JANELA ? { pula: true } : { manda: true };
  return conversou || agora - (conv.ultimaRecebidaEm || 0) > JANELA ? { avisa: true } : { manda: true };
}
// O pedido saiu pela tela do sistema: pelo nome do arquivo ou pela legenda
const panPedido = b => !!b?.documento && (/pedido de panor[aâ]mica/i.test(b.documento.nome || '') || /pedido de radiografia panor[aâ]mica/i.test(b.texto || ''));

module.exports = { panVaga, panVagaVale, panDia, panMarcas, panTexto, panBotoesDia, PAN_FEITO, panDiaEscrito, panEscolha, panQuandoLembrar, panQuandoLimite, panDecidir, panPedido };
