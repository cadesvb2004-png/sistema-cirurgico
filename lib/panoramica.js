// Panorâmica: lugar provisório no próximo dia do doutor e lembretes para quem recebeu o pedido. Só lógica, sem rede.
// Vaga = { d: dia do atendimento, p: período, prazo: último dia para o exame chegar }. O lead guarda em l.reserva.
// Quem tocou em Agora não: panDepoisEm diz o dia de chamar de novo (Dr. Cádes, 27/12/2026).
// Botões chegam como "pan|2026-12-28", "pan|outro", "pan|feito" e "pan|naofiz". Brasília é sempre UTC-3.
// Linha auto:pan:<numero> = { pan: passo, wa, leadId, pedido, em, dia }; passos: perguntar, dia, assinar
// (pedido pelo plano, esperando a assinatura do doutor) e falta (mandou só o nome ou só o nascimento).
const { retornoNumero, retornoFrase, doDoutor } = require('./retorno.js');
const FUSO = 3 * 3600000, H = 3600000, DIA = 24 * H, JANELA = DIA - 5 * 60000;
const PRAZO_DIAS = 2; // o exame precisa chegar até 2 dias antes do atendimento
const SEMANA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const PERIODO = { manha: 'pela manhã', tarde: 'à tarde', dia: 'manhã ou tarde', noite: 'à noite' };
// Feriados nacionais de data fixa: a Fenelon pode estar fechada
const FERIADOS = ['12-25', '01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20'];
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
// Fecham o atendimento depois do pedido: Falar com o doutor (escreve a dúvida e o doutor responde) ou só se despedir (continua em PAN solicitada, sem perguntar motivo)
const PAN_FIM = [{ id: 'pan|duvida', t: 'Falar com o doutor' }, { id: 'pan|tchau', t: 'Encerrar atendimento' }];
const PAN_FEITO = [{ id: 'pan|feito', t: 'Já fiz' }, { id: 'pan|naofiz', t: 'Ainda não' }];

// "Que dia você pretende ir até a Fenelon?" é de resposta livre: lê o que ele escreveu, sem IA. Devolve { dia } (um dia certo),
// { volta, quando } (sem dia certo, mas com época: "semana que vem"), { duvida } (fala de dia de um jeito que a regra não entende) ou null
const NOMES = SEMANA.map(norm).map(x => x.replace(' feira', ''));
function panDiaEscrito(texto, agora) {
  const hoje = hojeEm(agora), t = norm(texto).replace(/\b([2-6]) ?a? feira\b/g, (m, n) => NOMES[n - 1]);
  if (/ ou /.test(t)) { // "hoje ou amanhã": vale o último, para não cobrar antes da hora
    const dias = t.split(' ou ').map(x => panDiaEscrito(x, agora)?.dia);
    if (dias.every(Boolean)) return { dia: dias.filter(d => !FERIADOS.includes(d.slice(5))).sort().pop() || dias[0] };
  }
  const citados = NOMES.filter(x => new RegExp(`\\b${x}\\b`).test(t)), proxima = /\b(semana que vem|proxima semana|outra semana|semana proxima)\b/.test(t);
  const depoisDeAmanha = /\bdepois de amanha\b/.test(t), data = retornoNumero(t, hoje), numero = /^(?:dia |no dia )?(\d{1,2})$/.exec(t)?.[1];
  const ehHoje = /\bhoje\b/.test(t) || numero && Number(numero) === Number(hoje.slice(8)) || new RegExp(`\\bdia ${Number(hoje.slice(8))}\\b`).test(t);
  const frase = retornoFrase(t, hoje), algum = citados.length || proxima || depoisDeAmanha || data || numero || ehHoje || frase || /\b((fim|final) de semana|amanha|dia \d{1,2}|\d{1,2}\/\d{1,2})\b/.test(t);
  if (!algum) return null;
  const amanha = !depoisDeAmanha && /\bamanha\b/.test(t);
  if (t.length > 70 || citados.length > 1 || [citados.length > 0, depoisDeAmanha, amanha, ehHoje].filter(Boolean).length > 1 || /\b(nao|nem|antes|entre|sem ser|menos|exceto)\b/.test(t) || citados.length && /\bdepois d[eoa]\b/.test(t)) return { duvida: true };
  if (/\b(tenho que|tem que|preciso|vou|deixa eu|falta) (ver|olhar|saber|conferir|confirmar|falar|perguntar)\b|\b(depende|dependendo|talvez|nao sei|se der|trabalh\w*)\b/.test(t)) return { duvida: true }; // "tenho que ver trabalho amanhã": falou de um dia, mas não marcou
  if (depoisDeAmanha) return { dia: mais(hoje, 2) };
  if (amanha) return { dia: mais(hoje, 1) };
  if (data) return { dia: data };
  if (ehHoje) return { dia: hoje };
  if (numero) { const d = retornoNumero('dia ' + numero, hoje); return d ? { dia: d } : { duvida: true }; }
  if (/\b(fim|final) de semana\b/.test(t)) return { volta: mais(hoje, (8 - semana(hoje)) % 7 || 7), quando: 'no fim de semana' };
  if (citados.length) {
    const s = NOMES.indexOf(citados[0]);
    return { dia: proxima ? mais(hoje, ((8 - semana(hoje)) % 7 || 7) + (s + 6) % 7) : mais(hoje, (s - semana(hoje) + 7) % 7 || 7) };
  }
  if (proxima) return { volta: mais(hoje, 7), quando: 'semana que vem' };
  if (/\b(daqui|em) (a )?\d{1,2} dias\b/.test(t) && frase) return { dia: frase };
  if (frase) return { volta: frase, quando: /natal/.test(t) ? 'depois do Natal' : /ano novo|virada|reveillon|festas/.test(t) ? 'depois do Ano Novo' : /mes/.test(t) ? 'mês que vem' : /\bem ([a-z]+)\b/.exec(t)?.[0] || 'nesse dia' };
  return { duvida: true };
}
const PERGUNTA_DIA = ['panoutro', 'pannaofiz', 'panferiado'], PERGUNTA_FEZ = ['panfeito', 'panlimite', 'e2'], SO_DIA = ['panquando', 'pandia', 'pandepois', 'panhoje', 'e4', 'e6'];
const FEZ = /\b(ja (fiz|fui|tirei|mandei|enviei)|acabei de fazer|fiz (sim|hoje|ontem|a|o))\b|^(ja|fiz)$/;
const PRA_PESSOA = /\b(dor|doi|doendo|inchad\w*|inchaco|sangr\w*|gravida|remedios?|febre|desist\w*|cancel\w*|reclam\w*|ja tenho|nao quero( mais)?|nao vou (mais|fazer|querer)|(nao tenho|sem) (mais )?interesse)\b/;
const PERGUNTOU = /\?|^(onde|aonde|qual|quais|quanto|quantos|como|que horas?|quem|tem|aceita|precisa|pode)\b|\b(quanto (custa|e|fica|ta)|qual (o|a|e)|que horas|onde (e|fica))\b/;
const comFeriado = x => x?.dia && FERIADOS.includes(x.dia.slice(5)) ? { feriado: x.dia } : x;
const panFechou = m => m?.de === 'clinica' && (m.botoes || []).some(b => ['Falar com o doutor', 'Tirar dúvida'].includes(b));
// A última mensagem nossa foi do sistema perguntando do exame: a resposta é dele também quando a clínica assumiu a conversa
const panPerguntou = conv => { const m = (conv.msgs || []).filter(x => x.de === 'clinica' && x.status !== 'failed').pop(); return !!m?.auto && [...PERGUNTA_DIA, ...PERGUNTA_FEZ, 'e4', 'e6'].includes(m.passo); };
// O que esta mensagem escolhe: { pergunta } (vai escrever uma dúvida), { tchau }, { dia }, { volta, quando }, { depois } (sem data), { feriado }, { outro }, { feito }, { naofiz },
// { duvida } (a IA lê) ou null (vai para uma pessoa)
function panEscolha(conv, msg, vaga, agora) {
  const b = /^pan\|(\S+)$/.exec(msg.botao || '')?.[1];
  if (b) {
    if (b === 'duvida') return { pergunta: true };
    if (b === 'tchau') return { tchau: true };
    if (['outro', 'feito', 'naofiz'].includes(b)) return { [b]: true };
    return /^\d{4}-\d{2}-\d{2}$/.test(b) ? b >= hojeEm(agora) ? { dia: b } : { naofiz: true } : null; // tocou num dia que já passou: pergunta de novo
  }
  const t = norm(msg.texto);
  if (msg.botao === 'chamar|panoramica') return /nao/.test(t) ? { naofiz: true } : { feito: true }; // botões do modelo "Você conseguiu fazer a panorâmica?"
  const ult = (conv.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed').pop(), fim = panFechou(ult), passo = fim ? 'panquando' : ult?.noite === 'panpedido' ? 'pandia' : ult?.passo === 'panquando' && /dia você/i.test(ult.texto || '') ? 'panoutro' : ult?.passo; // o convite, e o texto antigo, perguntam o dia
  if (msg.tipo !== 'text' || !(PERGUNTA_DIA.includes(passo) || PERGUNTA_FEZ.includes(passo) || SO_DIA.includes(passo)) || PRA_PESSOA.test(t)) return null;
  const x = comFeriado(panDiaEscrito(msg.texto, agora)), perguntou = PERGUNTOU.test(String(msg.texto).includes('?') ? t + ' ?' : t);
  if (x?.dia && vaga && x.dia > vaga.prazo) return null;
  if (fim && /^((nao|n)( so isso| obrigad[oa]| tenho( mais)?( duvidas?)?| precisa)*|(era )?so isso( mesmo)?|encerrar( (o )?atendimento)?|pode encerrar)( obrigad[oa])?$/.test(t)) return { tchau: true };
  if (fim && /^(sim|s|tenho( sim)?|quero( sim)?|(quero )?tirar( uma)? duvida|tenho( uma)? duvidas?|sim tenho( uma)?( duvidas?)?)$/.test(t)) return { pergunta: true };
  if (passo === 'panquando' && /\b(atende\w*|abre\w*|funciona\w*|voces?|vcs?|doutor|consulta)\b/.test(t)) return null; // é uma dúvida, e não o dia do exame
  if (passo === 'panquando') return FEZ.test(t) && !/\bnao\b/.test(t) ? { feito: true } : x && !perguntou ? x : null; // não perguntamos nada: só vale se ele falar de um dia por conta própria
  if (['e4', 'e6'].includes(passo) && FEZ.test(t) && !/\bnao\b/.test(t) && !perguntou) return { feito: true };
  if (passo === 'e6' && !x && /^(sim|s|vou|quero|ainda vou|pretendo)( sim| fazer| ainda| o exame)*$/.test(t)) return { naofiz: true }; // "Você ainda vai fazer o exame?"
  if (SO_DIA.includes(passo)) return x && !x.duvida && !perguntou ? x : null; // já combinado: só muda se ele disser outro dia
  if (perguntou) return x ? { duvida: true } : null;
  if (FEZ.test(t) && !/\bnao\b/.test(t)) return { feito: true };
  if (PERGUNTA_FEZ.includes(passo)) {
    if (/\b(mandar|enviar|mando|envio)\b/.test(t)) return null; // já fez e vai mandar o exame
    if (/^(sim|s|consegui|deu certo)\b/.test(t) && !x) return { feito: true };
    if (/^(ainda )?(nao|n)( ainda| consegui| fiz| deu)*$/.test(t)) return { naofiz: true };
    const resto = t.replace(/^(ainda )?nao( ainda| consegui| fiz| deu)*\b/, '').trim(), y = resto !== t && comFeriado(panDiaEscrito(resto, agora));
    if (y) return y;
  }
  return x || (t.length > 120 ? { duvida: true } : { depois: true });
}
// O dia que a IA leu, conferido
const panDaIA = (r, agora) => r?.acao === 'dia' ? /^\d{4}-\d{2}-\d{2}$/.test(r.dia || '') && r.dia >= hojeEm(agora) && r.dia <= mais(hojeEm(agora), 180) ? comFeriado({ dia: r.dia }) : { depois: true }
  : r?.acao === 'semana' ? { volta: mais(hojeEm(agora), 7), quando: 'semana que vem' } : ['depois', 'feito'].includes(r?.acao) ? { [r.acao]: true } : null;
// Lembrete do dia combinado. Hoje: pergunta às 18h, ou na manhã seguinte se ele escreveu já de noite. Outro dia: às 9h, ou um pouco antes se as 24 h da Meta acabarem logo cedo
function panQuandoLembrar(dia, agora) {
  if (dia === hojeEm(agora)) { const em = Math.max(as(dia, 18), agora + 2 * H); return { pan: 'feito', em: em > as(dia, 21) ? as(mais(dia, 1), 9) : em }; }
  const nove = as(dia, 9), fim = agora + JANELA - 10 * 60000;
  return { pan: 'dia', em: fim < nove && fim >= as(dia, 7) ? fim : nove };
}
const PAN_DIAS = 3;
// Não quis o pedido agora: 3 dias depois, às 9h, perguntamos se já pode ser feito. Fora do prazo grátis da Meta ou em feriado, o dia mais perto que serve
const PAN_DEPOIS = 'Você ficou de nos pedir a panorâmica. Estou entrando em contato hoje para saber se já posso fazer o pedido, ou se você já fez o exame';
function panDepoisEm(agora, gratis) {
  const dias = [PAN_DIAS, 4, 2, 1].map(n => mais(hojeEm(agora), n)).filter(d => !FERIADOS.includes(d.slice(5))).map(d => as(d, 9));
  return dias.find(gratis) || dias[0];
}
// Escreveu "encerrar" depois do Agora não: vale como o botão
const panEncerra = (conv, msg) => msg?.tipo === 'text' && !msg.botao && (conv.msgs || []).filter(m => m.de === 'clinica' && m.status !== 'failed').pop()?.noite === 'depois' && /^(quero |pode )?encerrar?( o)?( atendimento)?$/.test(norm(msg.texto));

const CORTESIA = /^(ok|okay|ta|ta bom|ta certo|certo|combinado|beleza|blz|sim|pode ser|obrigad[oa]|muito obrigad[oa]|ok obrigad[oa]|valeu|)$/;
// O que fazer com uma linha agora: { fim }, { espera }, { manda }, { modelo } (passou das 24 h: sai o modelo aprovado, na janela grátis),
// { adia } (o "oi" da manhã não pode mais sair: pergunta às 18h) ou { avisa } (a clínica chama, porque o automático não pode ou não deve)
function panDecidir(st, conv, l, agora, a) {
  if (!conv || !l || l.optout) return { fim: true };
  if (st.pan === 'assinar') return l.pan?.enviadoEm || ['perdido', 'pan_solicitada'].includes(l.etapa) ? { fim: true } : agora < st.em ? { espera: true } : { avisa: true };
  if (l.etapa !== 'pan_solicitada') return st.pan === 'perguntar' && ['novo', 'sem_resposta', 'conversa', 'manual', 'atendente', 'contatar', 'negociacao', 'qualificado', 'fora_perfil', 'perdido'].includes(l.etapa) && agora - st.pedido < 10 * 60000 ? { espera: true } : { fim: true }; // a tela muda a etapa logo depois do envio
  if (l.voltou && st.pan !== 'perguntar') return { fim: true }; // voltou de Perdido: sem lembretes
  const depois = (conv.msgs || []).filter(m => m.em > st.pedido && m.status !== 'failed');
  if (depois.some(m => m.de === 'paciente' && ['image', 'document'].includes(m.tipo) && !m.naoExame)) return { fim: true }; // o exame deve ter chegado
  if (['feito', 'limite'].includes(st.pan)) return { fim: true }; // quem pergunta se fez é a régua 4 (lib/seguir.js; Dr. Cádes, 29/12/2026)
  if (agora < st.em) return { espera: true };
  if ((conv.noite?.manual || doDoutor(conv, l)) && st.pan !== 'perguntar') return { avisa: true }; // o doutor desligou o automático nesta conversa: só o celular da clínica avisa
  const conversou = depois.some(m => m.de === 'clinica' ? !m.auto : !m.botao && !['reaction', 'sticker'].includes(m.tipo) && !CORTESIA.test(norm(m.texto)));
  if (st.pan === 'perguntar') return agora - (conv.ultimaRecebidaEm || 0) > JANELA ? { pula: true } : { manda: true };
  // Combinou um dia com o sistema: a pergunta sai mesmo que ele tenha escrito depois, menos se uma pessoa está falando com ele agora
  const combinou = st.dia || st.combinou;
  if (combinou ? depois.some(m => m.de === 'clinica' && !m.auto && agora - m.em < DIA / 2) : conversou) return { avisa: true };
  if (agora - (conv.ultimaRecebidaEm || 0) <= JANELA) return { manda: true };
  if (!combinou && !st.modelo || !(conv.gratisAte > agora + 10 * 60000 || a?.retorno?.pago)) return { avisa: true };
  if (st.pan === 'dia') return { adia: true };
  return (a?.semModelo || []).includes(hojeEm(agora)) || horaEm(agora) < (a?.modeloDesde || 0) ? { espera: true } : { modelo: true };
}
// O pedido (panorâmica, tomografia ou as duas) saiu pela tela do sistema: pelo nome do arquivo ou pela legenda.
// O assinado que só troca um pedido já enviado não conta: as mensagens seguintes já saíram no primeiro
const panPedido = b => !!b?.documento && !/no lugar do anterior/i.test(b.texto || '') && (/pedido de (panor[aâ]mica|tomografia)/i.test(b.documento.nome || '') || /pedido de (radiografia panor[aâ]mica|tomografia)/i.test(b.texto || ''));

module.exports = { PAN_DEPOIS, panDepoisEm, panEncerra, PAN_FIM, panFechou, panVaga, panVagaVale, panDia, panMarcas, panTexto, PAN_FEITO, panDiaEscrito, panPerguntou, panEscolha, panDaIA, panQuandoLembrar, panDecidir, panPedido };
