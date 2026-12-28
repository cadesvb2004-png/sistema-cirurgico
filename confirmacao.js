// Confirmação da avaliação que o paciente recebe no WhatsApp assim que o horário é marcado na agenda (Dr. Cádes, 28/12/2026).
// Só os textos, sem rede: a tela (index.html) e o servidor (api/whatsapp.js) usam os mesmos.
(function (raiz, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else raiz.Confirmacao = f(); })(typeof self !== 'undefined' ? self : this, function () {
  const SEMANA = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
  const LOCAL = '📍 *Edifício Liberty Mall*\nTorre A, sala 523\nComecinho da Asa Norte, em frente ao HRAN\n\nComo chegar: https://maps.google.com/?q=Liberty+Mall+Asa+Norte+Brasilia';
  const DOUTOR = 'Quem vai te atender é o *Dr. Cádes Viana*, especialista em implantes, CRO-DF 9547, com mais de 18 anos de experiência com implantes\n\nSiga o doutor no Instagram e veja casos de pacientes que fizeram tratamento com ele:\nhttps://www.instagram.com/drcadesviana';
  const primeiro = n => { const p = String(n || '').trim().split(/\s+/)[0] || ''; return p.charAt(0).toUpperCase() + p.slice(1).toLowerCase(); };
  // Só avaliação ativa, com dia e hora que ainda não passaram (horário de Brasília)
  const vale = (a, agora = Date.now()) => !!a && a.tipo === 'avaliacao' && ['nao_confirmado', 'confirmado1', 'confirmado2'].includes(a.status) && !!a.data && !!a.hora && Date.parse(`${a.data}T${a.hora}:00-03:00`) > agora;
  // mudou: o horário foi trocado e ele já conhece o doutor, então vai só a primeira mensagem
  function partes(a, mudou) {
    const [ano, mes, dia] = a.data.split('-'), nome = primeiro(a.nome);
    const um = `Olá${nome ? ', ' + nome : ''}! Sua avaliação gratuita ${mudou ? 'mudou de horário' : 'está agendada'} ✅\n\n📅 *${SEMANA[new Date(a.data + 'T12:00:00Z').getUTCDay()]}, ${dia}/${mes}/${ano}*\n🕘 *${a.hora}*\n\n${LOCAL}`;
    return mudou ? [um] : [um, DOUTOR];
  }
  return { vale, partes };
});
