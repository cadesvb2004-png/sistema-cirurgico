// Correção automática enquanto digita (pedido do Dr. Cádes, 26/12/2026): acentos, letra faltando, sobrando ou trocada.
// Vale nos campos com data-corrige. Tudo no aparelho, sem custo: a lista de palavras fica em /vendor/palavras-pt.txt
// (15 mil mais usadas, da mais para a menos usada; na 2ª linha as demais, cada uma com o nº de letras iguais às da anterior, a partir do "0").
// Fontes da lista: dicionário VERO pt-BR (LGPL/MPL) e frequências do wordfreq (CC BY-SA).
// Aprende com ele (26/12/2026): palavra que o Dr. Cádes desfaz passa a ficar como está; palavra que ele conserta à mão passa a ser trocada sozinha.
// O que aprendeu fica no banco (images, chave config:corretor), igual em todos os aparelhos, e aparece em "+" > "Palavras do corretor".
// Corrige ao terminar a palavra (espaço, ponto, Enter). Apagar logo depois de uma correção traz de volta o que foi digitado, e a palavra não é mais mexida.
(function (raiz) {
  const sem = w => w.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  // Palavras da clínica: contam como muito usadas na hora de escolher a correção
  const DA_CASA = 'senhor senhora doutor implante implantes prótese próteses panorâmica orçamento orçamentos cirurgia clínica consulta consultório tomografia boleto boletos entrada parcela parcelas cartão crédito débito dentista dente dentes provisória provisório definitiva coroa coroas avaliação agendar agendamento agenda horário endereço enxerto osso protocolo arcada exame exames procedimento tratamento valor valores pagamento desconto amanhã segunda terça quarta quinta sexta sábado consegue obrigado obrigada disponível confirmar mensagem pergunta dúvida ósseo óssea gengiva implantodontia implantodontista osteointegração periimplantite bruxismo endodontia ortodontia titânio pino pinos extração extrações maxilar mandíbula radiografia'.split(' ');
  const FIXAS = { concerteza: 'com certeza', porisso: 'por isso', derrepente: 'de repente', derepente: 'de repente', apartir: 'a partir', encima: 'em cima', menas: 'menos', seje: 'seja', esteje: 'esteja', oque: 'o que', 'àpartir': 'a partir', excessao: 'exceção', ancioso: 'ansioso', anciosa: 'ansiosa', quizer: 'quiser', quizesse: 'quisesse', fasso: 'faço', fassa: 'faça', cades: 'Cádes', joao: 'João', brasilia: 'Brasília', goiania: 'Goiânia', ceilandia: 'Ceilândia', guara: 'Guará', luziania: 'Luziânia', valparaiso: 'Valparaíso',
    la: 'lá', ja: 'já', so: 'só', ai: 'aí', ta: 'tá', ola: 'olá', ne: 'né', ate: 'até', ha: 'há', senho: 'senhor', raiox: 'raio-X', whatsap: 'WhatsApp', whatsapp: 'WhatsApp', watsap: 'WhatsApp', pix: 'Pix' };
  // Palavras que só a vizinha explica: [anterior, palavra, certa] e [anterior, palavra terminada agora, anterior certa]
  const PELA_ANTERIOR = [
    [/^(voc[eê]s?|ele|ela|senhora?|sr|sra|doutora?|dr|dra|n[aã]o|j[aá]|como|quem|onde|aqui|ainda|paciente|tudo|tamb[eé]m|quanto|isso|s[oó]|agenda|consulta|valor|exame)$/, 'esta', 'está'],
    [/^(n[aã]o|qual|quem|onde|quanto|quando|que|isso|aqui|como|valor|s[oó]|tamb[eé]m)$/, 'e', 'é'],
    [/^(n[aã]o|que|eles|elas|voc[eê]s|quanto)$/, 'da', 'dá'],
    [/^(muito|bem|mais)$/, 'facil', 'fácil']];
  const PELA_SEGUINTE = [
    ['esta', /^(bem|certo|certa|ok|bom|boa|pronto|pronta|em|com|sem|no|na|tudo|marcado|marcada|confirmado|confirmada|agendado|agendada|dispon[ií]vel|inclu[ií]d[oa]|\p{L}+ndo)$/u, 'está'],
    ['da', /^(para|pra|certo)$/, 'dá'],
    ['e', /^(necess[aá]rio|poss[ií]vel|importante|gr[aá]tis)$/, 'é'],
    ['nos', /^([a-zç]+[aei]mos|somos)$/, 'nós'],
    ['as', /^\d{1,2}(h|hs|hrs|h\d\d|:\d\d)$/, 'às'],
    ['a', /^(vista|tarde|noite)$/, null]];

  // "vou manda", "posso agenda": falta o r do fim
  const PEDE_R = /^(vou|vamos|vai|posso|podemos|pode|consigo|consegue|conseguimos)$/, NAO_R = /^(para|esta|este|sobre|parte|nada|tira)$/;

  const rank = new Map(), acento = new Map(), melhor = new Map(); // palavra → posição; sem acento → palavra com acento; sem acento → palavra mais usada
  let topo = [], recusadas = new Set(), nomes = new Set(), pronto = null, sabe = { manter: [], trocar: {} };

  function montar(txt) {
    const [a, b] = txt.trim().split('\n'), lista = a.split(' ');
    let p = '';
    for (const x of b.split(' ')) { p = p.slice(0, x.charCodeAt(0) - 48) + x.slice(1); lista.push(p); }
    const casa = new Set(DA_CASA);
    lista.forEach((w, i) => { const m = w.toLowerCase(); if (!rank.has(m)) rank.set(m, casa.has(w) ? Math.min(i, 250) + 1 : i < 15000 ? i + 1 : 60000); });
    for (const w of [...DA_CASA, ...lista]) {
      const u = sem(w.toLowerCase());
      if (!melhor.has(u) || (rank.get(w.toLowerCase()) < rank.get(melhor.get(u).toLowerCase()))) melhor.set(u, w);
      if (w !== u && !rank.has(u) && !acento.has(u)) acento.set(u, w);
    }
    topo = [...melhor.keys()].filter(u => u.length > 5 && rank.get(melhor.get(u).toLowerCase()) <= 9000);
  }
  const TECLAS = ['qwertyuiop', 'asdfghjklc', 'zxcvbnm'];
  const vizinhas = (a, b) => TECLAS.some((l, i) => { const x = l.indexOf(a); if (x < 0) return false; return [i - 1, i, i + 1].some(k => TECLAS[k] && Math.abs(TECLAS[k].indexOf(b) - x) <= 1 && TECLAS[k].includes(b)); });
  const SOM = ['sz', 'sc', 'cz', 'sx', 'gj', 'ei', 'ou', 'mn', 'lu', 'kc', 'kq', 'cq', 'vw', 'iy', 'xz'];
  const parecidas = (a, b) => SOM.some(s => s.includes(a) && s.includes(b));
  // Todas as palavras a um deslize de distância, com o peso de cada deslize
  function perto(u) {
    const r = new Map(), por = (x, peso) => { const w = melhor.get(x); if (w && x !== u && (r.get(x) || 0) < peso) r.set(x, peso); };
    for (let i = 0; i <= u.length; i++) {
      const ini = i === 0 ? 0.15 : 1, a = u.slice(0, i), d = u.slice(i);
      if (d) por(a + d.slice(1), ini * (d[0] === u[i - 1] ? 2 : vizinhas(d[0], u[i - 1] || '') || vizinhas(d[0], d[1] || '') ? 0.8 : 0.35));
      if (d.length > 1 && d[0] !== d[1]) por(a + d[1] + d[0] + d.slice(2), i ? 1.6 : 0.8);
      for (let k = 97; k < 123; k++) {
        const c = String.fromCharCode(k);
        por(a + c + d, i === 0 ? 0.25 : c === u[i - 1] || c === d[0] ? 1.5 : 1);
        if (d && c !== d[0]) por(a + c + d.slice(1), ini * (parecidas(c, d[0]) ? 1.2 : vizinhas(c, d[0]) ? 0.7 : 0.12));
      }
    }
    for (const [de, para] of [['ss', 'c'], ['c', 'ss'], ['x', 'ch'], ['ch', 'x'], ['s', 'sc'], ['x', 'ss'], ['ss', 'x'], ['ao', 'am'], ['am', 'ao'], ['qu', 'c'], ['k', 'qu'], ['oes', 'ao']])
      for (let i = u.indexOf(de); i >= 0; i = u.indexOf(de, i + 1)) por(u.slice(0, i) + para + u.slice(i + de.length), 1.2);
    return r;
  }
  // Distância contando troca de vizinhas como um deslize; desiste ao passar de 2
  function dist(a, b) {
    let p2, p = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const l = [i]; let min = i;
      for (let j = 1; j <= b.length; j++) {
        l[j] = Math.min(p[j] + 1, l[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) l[j] = Math.min(l[j], p2[j - 2] + 1);
        if (l[j] < min) min = l[j];
      }
      if (min > 2) return 3;
      p2 = p; p = l;
    }
    return p[b.length];
  }
  const nota = (u, peso) => peso / (rank.get(melhor.get(u).toLowerCase()) + 40);
  function erroDeDigitacao(u) {
    const n = u.length;
    if (n < 4 || /(.)\1\1/.test(u) || /^(k+|(rs)+r?|h?(ah|eh|ha|he|hu)+a?)$/.test(u) || !/[aeiou]/.test(u)) return null;
    let c = [...perto(u)].map(([x, p]) => [x, nota(x, p)]).sort((a, b) => b[1] - a[1]);
    const limite = n === 4 ? 1 / 1500 : n === 5 ? 1 / 6000 : 1 / 25000, folga = n === 4 ? 3 : n === 5 ? 1.8 : 1.4;
    if (c.length) { if (c[0][1] >= limite && (!c[1] || c[0][1] >= c[1][1] * folga)) return melhor.get(c[0][0]); if (c[0][1] >= limite) return null; }
    for (let i = 1; i < n; i++) { // duas palavras grudadas: "porfavor", "bomdia"
      const a = melhor.get(u.slice(0, i)), b = melhor.get(u.slice(i));
      if (a && b && (i > 1 || /^[aeo]$/.test(a)) && n - i > 2 && rank.get(a.toLowerCase()) <= 400 && rank.get(b.toLowerCase()) <= 500) return a + ' ' + b;
    }
    if (n < 7) return null;
    c = topo.filter(x => Math.abs(x.length - n) <= 2 && x[0] === u[0] && dist(u, x) === 2).map(x => [x, nota(x, 1)]).sort((a, b) => b[1] - a[1]);
    return c.length && c[0][1] >= 1 / 9000 && (!c[1] || c[0][1] >= c[1][1] * 2) ? melhor.get(c[0][0]) : null;
  }
  // A palavra certa, ou a mesma se não há o que corrigir. "meio" = não está no começo da frase
  function palavra(w, meio) {
    const m = w.toLowerCase();
    if (!rank.size || recusadas.has(m) || sabe.manter.includes(m) || nomes.has(sem(m))) return w;
    const toda = w.length > 1 && w === w.toUpperCase();
    let c = Object.hasOwn(sabe.trocar, m) ? sabe.trocar[m] : Object.hasOwn(FIXAS, m) ? FIXAS[m] : rank.has(m) ? null : acento.get(m) || (m !== sem(m) && melhor.get(sem(m)));
    if (!c && !rank.has(m)) {
      if (meio && w[0] !== m[0] && !toda) return w; // nome próprio no meio da frase
      c = erroDeDigitacao(sem(m));
    }
    if (!c) return w;
    return toda ? c.toUpperCase() : w[0] !== m[0] ? c[0].toUpperCase() + c.slice(1) : c;
  }
  const LETRA = '\\p{L}\\p{M}', FIM = new RegExp(`(^|[\\s("'“‘*_~/,.!?;:…])([${LETRA}]+)$`, 'u'), HORA = /(^|\s)(\d{1,2}(?:h\w*|:\d\d))$/;
  // Corrige a última palavra do texto que vem antes do cursor. Devolve { de, texto } (trecho trocado) ou null
  function fim(antes) {
    const h = antes.match(HORA), f = h || antes.match(FIM);
    if (!f || /[@/]\S*$|https?:\S*$|www\.\S*$/.test(antes) || /\S[.]$/.test(antes.slice(0, antes.length - f[2].length))) return null;
    const ini = antes.length - f[2].length, atras = antes.slice(0, ini), meio = !/(^|\n|[.!?…]\s*)["'“‘(*_~]*$/.test(atras);
    let nova = h ? f[2] : palavra(f[2], meio), de = ini, texto = nova;
    const v = atras.match(new RegExp(`(^|[^${LETRA}])([${LETRA}]+) $`, 'u')), ant = v?.[2].toLowerCase();
    if (ant) {
      const r = !h && PELA_ANTERIOR.find(([p, x]) => x === nova.toLowerCase() && p.test(ant));
      if (r && !recusadas.has(r[1])) texto = nova = nova[0] === nova[0].toLowerCase() ? r[2] : r[2][0].toUpperCase() + r[2].slice(1);
      if (!h && PEDE_R.test(ant) && /^\p{L}{3,}[aei]$/u.test(nova) && !NAO_R.test(nova) && !recusadas.has(nova) && (rank.get(nova + 'r') || 1e9) <= 9000) texto = nova += 'r';
      const s = PELA_SEGUINTE.find(([x, p]) => x === ant && p.test(nova.toLowerCase()));
      if (s && !recusadas.has(s[0]) && s[2]) { de = ini - v[2].length - 1; texto = (v[2][0] === ant[0] ? s[2] : s[2][0].toUpperCase() + s[2].slice(1)) + ' ' + nova; }
      if (s && s[2] === null && /\b(pagamento|valor|pre[cç]o|pix|boa|paga[r]?|desconto)\s+a $/i.test(atras) && nova === 'vista') { de = ini - 2; texto = 'à vista'; }
    }
    return texto === antes.slice(de) ? null : { de, texto };
  }
  // Um texto inteiro, como se tivesse sido digitado (usado nos testes)
  function tudo(t) { let s = ''; for (const c of t + ' ') { if (!/[\p{L}\p{M}\d:-]/u.test(c)) { const r = fim(s); if (r) s = s.slice(0, r.de) + r.texto; } s += c; } return s.slice(0, -1); }

  // O que dá para aprender com "ele digitou de e deixou para" (null = nada). Palavra que existe não vira outra: o certo depende da frase
  function licao(de, para) {
    const a = de.toLowerCase(), b = para.toLowerCase(), u = sem(a), v = sem(b);
    if (a === b) return palavra(a, true).toLowerCase() !== a || recusadas.has(a) && !sabe.manter.includes(a) && !rank.has(a) ? { manter: a } : null;
    if (a.length < 3 || rank.has(a) || nomes.has(u) || dist(u, v) > (u.length < 6 ? 1 : 2)) return null;
    recusadas.delete(a);
    const antes = palavra(a, true);
    return antes.toLowerCase() === b || palavra(b, true).toLowerCase() !== b ? null : { trocar: a, por: para !== b && !rank.has(b) ? para : b };
  }
  const api = raiz.Corretor = { montar, palavra, fim, tudo, conhecer: l => { nomes = new Set(l.flatMap(n => sem(String(n || '').toLowerCase()).split(/[^a-z]+/)).filter(Boolean)); } };
  if (typeof document === 'undefined') return;

  api.carregar = () => pronto ||= fetch('/vendor/palavras-pt.txt').then(r => { if (!r.ok) throw new Error('lista ' + r.status); return r.text(); }).then(montar).catch(e => { console.error('corretor', e.message); pronto = null; });
  function aplicar(t, ate) {
    const r = fim(t.value.slice(0, ate));
    if (!r) return;
    const antes = t.value.slice(r.de, ate), cur = t.selectionStart + r.texto.length - antes.length;
    t.setRangeText(r.texto, r.de, ate, 'preserve');
    t.setSelectionRange(cur, cur);
    t._corrigiu = { de: r.de, antes, texto: r.texto, cur, valor: t.value };
  }
  // Antes de enviar: a última palavra ainda não teve espaço depois dela
  api.terminar = t => { if (t?.matches?.('[data-corrige]') && rank.size) { anotar(t, t.value.length, () => aplicar(t, t.value.length)); aprender(t); } };
  // ---------- Aprender ----------
  const CHAVE = 'config:corretor', palavras = s => s.match(/[\p{L}\p{M}]+/gu) || [];
  const ler = async () => { const d = (await supaFetch(`/images?select=data&key=eq.${encodeURIComponent(CHAVE)}&limit=1`))?.[0]?.data, x = typeof d === 'string' ? JSON.parse(d) : d; return { manter: x?.manter || [], trocar: x?.trocar || {} }; };
  let lidoEm = 0, fila = Promise.resolve();
  api.lerAprendidas = async () => { if (Date.now() - lidoEm < 300000) return; lidoEm = Date.now(); try { sabe = await ler(); } catch (e) { lidoEm = 0; console.error('corretor', e.message); } };
  // Relê o banco antes de gravar: o outro aparelho pode ter aprendido algo
  api.mudar = f => fila = fila.catch(() => {}).then(async () => {
    const x = await ler(); f(x);
    const pref = 'resolution=merge-duplicates,return=minimal';
    await supaFetch('/images', { method: 'POST', body: JSON.stringify({ key: CHAVE, data: JSON.stringify(x), created_at: Date.now() }), headers: { Prefer: pref }, prefer: pref });
    sabe = x; lidoEm = Date.now();
  });
  // Guarda, por posição no texto, o que ele digitou (de) e como ficou (fica); o que mudar depois disso é correção dele
  function conferir(t, menos = -1) {
    const W = palavras(t.value), L = t._digitou || [];
    L.forEach((x, i) => { if (x && i !== menos && W[i] && W[i] !== x.fica) { (t._pares ||= new Map()).set(x.de, W[i]); x.fica = W[i]; } });
  }
  function anotar(t, ate, corrigir) {
    const L = t._digitou ||= [], i = palavras(t.value.slice(0, ate)).length - 1, de = palavras(t.value.slice(0, ate)).pop();
    const temLetra = /[\p{L}\p{M}]$/u.test(t.value.slice(0, ate)), fimDoTexto = !t.value.slice(ate).trim().replace(/^[,.!?;:)…]+$/, '');
    if (!temLetra) return corrigir();
    conferir(t, i);
    const velha = L[i], n = palavras(t.value).length;
    corrigir();
    const W = palavras(t.value);
    L.forEach((x, k) => { if (x && W[k]) x.fica = W[k]; });
    if (velha && velha.de !== de && W.length === n) (t._pares ||= new Map()).set(velha.de, W[i]);
    if (fimDoTexto) L.length = i;
    if (W.length === n) L[i] = { de, fica: W[i] }; else for (let k = i; k < i + W.length - n + 1; k++) L[k] = null;
  }
  // Na hora de enviar: aprende com o que ele mudou e avisa
  function aprender(t) {
    conferir(t);
    const novas = [...(t._pares || [])].map(([de, para]) => licao(de, para)).filter(Boolean);
    t._digitou = []; t._pares = null;
    if (!novas.length) return;
    api.mudar(x => novas.forEach(n => {
      if (n.manter) { delete x.trocar[n.manter]; if (!x.manter.includes(n.manter)) x.manter.push(n.manter); }
      else { x.manter = x.manter.filter(w => w !== n.trocar); x.trocar[n.trocar] = n.por; }
    })).then(() => toast('Corretor aprendeu: ' + novas.map(n => n.manter ? `"${n.manter}" fica assim` : `"${n.trocar}" vira "${n.por}"`).join(', ')))
      .catch(e => console.error('corretor', e.message));
  }
  // Janela "Palavras do corretor": ver, ensinar e apagar
  const lista = () => {
    const lin = (tipo, w, txt) => `<div style="display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--border);"><div style="flex:1;min-width:0;overflow-wrap:anywhere;">${txt}</div><button data-apagar="${tipo}" data-w="${escapeHtml(w)}" style="background:none;border:1px solid var(--border);color:var(--text-dim);padding:8px 12px;cursor:pointer;">Apagar</button></div>`;
    const a = Object.entries(sabe.trocar).sort((x, y) => x[0].localeCompare(y[0])).map(([w, c]) => lin('trocar', w, `${escapeHtml(w)} → <b>${escapeHtml(c)}</b>`)), b = [...sabe.manter].sort((x, y) => x.localeCompare(y)).map(w => lin('manter', w, `<b>${escapeHtml(w)}</b> fica como está`));
    return [...a, ...b].join('') || '<div class="form-hint">Ele ainda não aprendeu nenhuma palavra.</div>';
  };
  api.janela = async () => {
    finOverlay('corretorOv', 'Palavras do corretor', `<div data-keep-case>
      <div class="form-hint" style="margin-bottom:12px;">Ele aprende sozinho quando você conserta ou desfaz uma palavra antes de enviar. Aqui você também pode ensinar.</div>
      <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px;align-items:end;">
        <div><label class="form-label">Se eu escrever</label><input class="form-input" id="corrDe" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="vc" style="font-size:16px;"></div>
        <div><label class="form-label">Trocar por</label><input class="form-input" id="corrPor" autocapitalize="off" placeholder="você" style="font-size:16px;"></div>
      </div>
      <div class="form-hint" id="corrAviso" style="margin:8px 0 12px;">Para ele nunca mexer em uma palavra, deixe o segundo campo vazio.</div>
      <div id="corrLista">Carregando...</div></div>`, `<button id="corrEnsinar" style="${PF_BTN_PRI}">Ensinar</button>`);
    const q = id => document.getElementById(id), ov = q('corretorOv'), aviso = (m, ruim) => { if (q('corrAviso')) { q('corrAviso').textContent = m; q('corrAviso').style.color = ruim ? '#c0392b' : ''; } };
    const cancelar = [...ov.querySelectorAll('button')].find(b => b.textContent === 'Cancelar'); if (cancelar) cancelar.textContent = 'Fechar';
    const mostrar = () => { if (q('corrLista')) q('corrLista').innerHTML = lista(); };
    const gravar = async (f, ok) => { try { await api.mudar(f); mostrar(); aviso(ok); return true; } catch (e) { aviso('Não gravou: ' + e.message, true); } };
    ov.addEventListener('click', async e => {
      const b = e.target.closest('button');
      if (b?.dataset.apagar) { b.disabled = true; const w = b.dataset.w; recusadas.delete(w); if (!await gravar(x => { if (b.dataset.apagar === 'manter') x.manter = x.manter.filter(y => y !== w); else delete x.trocar[w]; }, `Apaguei "${w}".`)) b.disabled = false; }
      if (b?.id !== 'corrEnsinar') return;
      const de = q('corrDe').value.trim().toLowerCase(), por = q('corrPor').value.trim();
      if (!/^[\p{L}\p{M}]+$/u.test(de)) return aviso('No primeiro campo vai uma palavra só, sem espaço nem número.', true);
      b.disabled = true;
      const nada = !por || por.toLowerCase() === de; recusadas.delete(de);
      if (await gravar(x => { delete x.trocar[de]; x.manter = x.manter.filter(y => y !== de); if (nada) x.manter.push(de); else x.trocar[de] = por; }, nada ? `Aprendi: "${de}" fica como está.` : `Aprendi: "${de}" vira "${por}".`)) { q('corrDe').value = q('corrPor').value = ''; }
      b.disabled = false;
    });
    try { sabe = await ler(); lidoEm = Date.now(); mostrar(); } catch (e) { if (q('corrLista')) q('corrLista').textContent = 'Não consegui carregar: ' + e.message; }
  };
  const campo = e => e.target?.matches?.('textarea[data-corrige]') && e.target;
  document.addEventListener('focusin', e => { if (campo(e)) { api.carregar(); api.lerAprendidas(); } });
  document.addEventListener('beforeinput', e => {
    const t = campo(e), k = t && t._corrigiu;
    if (!k || e.inputType !== 'deleteContentBackward' || t.value !== k.valor || t.selectionStart !== k.cur || t.selectionEnd !== k.cur) return;
    e.preventDefault();
    t.setRangeText(k.antes, k.de, k.de + k.texto.length, 'preserve');
    const p = k.cur - k.texto.length + k.antes.length;
    t.setSelectionRange(p, p);
    k.antes.toLowerCase().split(' ').forEach(w => recusadas.add(w));
    t._corrigiu = null;
    if (palavras(k.antes).length === 1) { // desfez: fica como ele digitou, a não ser que ele ainda mude a palavra antes de enviar
      const i = palavras(t.value.slice(0, k.de + k.antes.length)).length - 1;
      (t._digitou ||= [])[i] = { de: k.antes, fica: k.antes }; (t._pares ||= new Map()).set(k.antes, k.antes);
    }
    t.dispatchEvent(new Event('input', { bubbles: true }));
  });
  document.addEventListener('input', e => {
    const t = campo(e);
    if (t && !t.value) { t._digitou = []; t._pares = null; }
    if (!t || !rank.size || e.isComposing || !/^insert(Text|LineBreak|CompositionText)$/.test(e.inputType || '')) return;
    const p = t.selectionStart;
    if (p !== t.selectionEnd || !p || !/[\s,.!?;:)…]/.test(t.value[p - 1]) || (t.value[p - 1] === ':' && /\d:$/.test(t.value.slice(0, p)))) return;
    anotar(t, p - 1, () => aplicar(t, p - 1));
  });
})(typeof window === 'undefined' ? globalThis : window);
