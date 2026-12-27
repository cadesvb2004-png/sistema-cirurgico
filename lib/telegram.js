// Aviso de lead novo pelo Telegram: lá cada conversa pode ter um som próprio, que toca com o iPhone bloqueado (Dr. Cádes, 27/12/2026).
// O token do robô fica só na Vercel (TELEGRAM_TOKEN). A mensagem vai sem nome nem telefone do lead, porque passa por outra empresa.
// Linha telegram:aviso = { codigo, codigoEm, chat }; chat = a conversa do doutor com o robô
const CHAVE = 'telegram:aviso', VALE = 30 * 60000;
module.exports = ({ ler, gravar }) => {
  const token = () => (process.env.TELEGRAM_TOKEN || '').trim();
  async function chamar(metodo, corpo = {}) {
    // O endereço leva o token: nenhum erro daqui pode mostrar o endereço
    const r = await fetch(`https://api.telegram.org/bot${token()}/${metodo}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo), signal: AbortSignal.timeout(8000) }).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (!j?.ok) throw new Error(r?.status === 401 || r?.status === 404 ? 'O Telegram não aceitou o token do robô' : 'O Telegram não respondeu');
    return j.result;
  }
  const mandar = (chat, texto) => chamar('sendMessage', { chat_id: chat, text: texto });
  // Lead novo ou teste. Nunca atrapalha os outros avisos
  async function avisar(texto) {
    if (!token()) return false;
    try {
      const x = await ler(CHAVE);
      if (!x?.chat) return false;
      await mandar(x.chat, texto);
      return true;
    } catch (e) { console.error('telegram', e.message); return false; }
  }
  // Pedidos da janela do sino: ver, conferir (procura o código que ele mandou ao robô) e desligar
  async function pedido(acao, som) {
    if (!token()) return { falta: true };
    const x = await ler(CHAVE) || {}, agora = Date.now();
    if (acao === 'desligar') { await gravar(CHAVE, {}); return { ligado: false }; }
    if (acao === 'conferir') {
      if (!x.codigo || agora - x.codigoEm > VALE) return { erro: 'O código venceu. Feche esta janela e abra de novo.' };
      const achou = (await chamar('getUpdates', { allowed_updates: ['message'] })).map(u => u.message).find(m => m?.chat?.type === 'private' && String(m.text || '').replace(/\D/g, '') === x.codigo);
      if (!achou) return { erro: 'Ainda não achei. No Telegram, toque em Iniciar na conversa com o robô (ou mande o código) e tente de novo.' };
      await gravar(CHAVE, { chat: achou.chat.id });
      await chamar('sendAudio', { chat_id: achou.chat.id, audio: som, title: 'Caixa registradora', caption: 'Pronto, está ligado! Este é o som para usar nesta conversa.' })
        .catch(() => mandar(achou.chat.id, 'Pronto, está ligado!'));
      return { ligado: true };
    }
    if (x.chat) return { ligado: true };
    const robo = (await chamar('getMe')).username;
    const novo = x.codigo && agora - x.codigoEm < VALE / 2 ? x : { codigo: String(require('crypto').randomInt(100000, 1000000)), codigoEm: agora };
    if (novo !== x) await gravar(CHAVE, novo);
    return { ligado: false, robo, codigo: novo.codigo };
  }
  // Só diz se o token está na Vercel, se o Telegram aceita e se já tem uma conversa ligada
  const conferir = async () => ({ token: !!token(), robo: !!token() && await chamar('getMe').then(() => true, e => e.message), ligado: !!(await ler(CHAVE))?.chat });
  return { avisar, pedido, conferir };
};
