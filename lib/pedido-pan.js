// Pedido de panorâmica em PDF feito no servidor, com o mesmo desenho do que a tela gera (fluxoPedidoPanHtml, no index.html).
// O desenho fica pronto em pedido-pan.json: a folha em JPEG, sem os dados do paciente, a letra e o lugar de cada dado, em pontos.
// Mudou o pedido na tela (endereço, CRO, unidades ou preço da Fenelon): rode "node lib/pedido-pan-molde.js" para refazer o molde.
const PAN = require('./pedido-pan.json'), TOMO = { ...PAN, ...require('./pedido-tomo.json') }; // tomografia da maxila total: a mesma letra, outra folha
const ARCADAS = { ...PAN, ...require('./pedido-tomo-arcadas.json') }; // tomografia da maxila e da mandíbula total
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const latin = s => String(s || '').normalize('NFC').replace(/[^\x20-\x7e\xa0-\xff]/g, '');
const largura = (t, tam) => [...t].reduce((s, c) => s + (PAN.larguras[c.charCodeAt(0) - 32] || 500), 0) * tam / 1000;

function pedidoPan({ nome, nascimento, fone }, agora = Date.now(), MOLDE = PAN) {
  const [a, m, d] = new Date(agora - 3 * 3600000).toISOString().slice(0, 10).split('-');
  const dados = { nome: latin(nome), nascimento: String(nascimento).split('-').reverse().join('/'), fone: latin(fone), data: `${d}/${m}/${a}`, extenso: `${Number(d)} de ${MESES[m - 1]} de ${a}.` };
  let texto = `q ${MOLDE.img.w} 0 0 ${MOLDE.img.h} ${MOLDE.img.x} ${MOLDE.img.y} cm /I Do Q\nBT\n`;
  for (const [k, c] of Object.entries(MOLDE.campos)) {
    const t = dados[k], tam = c.max ? Math.min(c.tam, c.tam * c.max / largura(t, c.tam)) : c.tam; // nome comprido: letra menor
    texto += `/F ${tam.toFixed(2)} Tf ${c.cor} rg 1 0 0 1 ${(c.direita ? c.x - largura(t, tam) : c.x).toFixed(2)} ${c.y} Tm (${t.replace(/[\\()]/g, '\\$&')}) Tj\n`;
  }
  texto += 'ET';
  const F = MOLDE.fonte, img = Buffer.from(MOLDE.img.jpeg, 'base64'), letra = Buffer.from(F.dados, 'base64');
  const fluxo = (cab, b) => [`<< ${cab} /Length ${b.length} >>\nstream\n`, b, '\nendstream'];
  const objs = [
    ['<< /Type /Catalog /Pages 2 0 R >>'],
    ['<< /Type /Pages /Kids [3 0 R] /Count 1 >>'],
    ['<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Contents 4 0 R /Resources << /XObject << /I 5 0 R >> /Font << /F 6 0 R >> >> >>'],
    fluxo('', Buffer.from(texto, 'latin1')),
    fluxo(`/Type /XObject /Subtype /Image /Width ${MOLDE.img.px} /Height ${MOLDE.img.py} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`, img),
    [`<< /Type /Font /Subtype /TrueType /BaseFont /Montserrat /Encoding /WinAnsiEncoding /FirstChar 32 /LastChar 255 /Widths [${MOLDE.larguras.join(' ')}] /FontDescriptor 7 0 R >>`],
    [`<< /Type /FontDescriptor /FontName /Montserrat /Flags 32 /FontBBox [${F.caixa.join(' ')}] /ItalicAngle 0 /Ascent ${F.sobe} /Descent ${F.desce} /CapHeight 700 /StemV 80 /FontFile2 8 0 R >>`],
    fluxo(`/Filter /FlateDecode /Length1 ${F.tamanho}`, letra)
  ];
  const partes = [], pos = [];
  let n = 0;
  const por = x => { const b = Buffer.isBuffer(x) ? x : Buffer.from(x, 'latin1'); partes.push(b); n += b.length; };
  por('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');
  objs.forEach((o, i) => { pos.push(n); por(`${i + 1} 0 obj\n`); o.forEach(por); por('\nendobj\n'); });
  const xref = n;
  por(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${pos.map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return Buffer.concat(partes);
}
// O mesmo nome de arquivo e a mesma legenda que a tela usa (é por eles que os lembretes reconhecem o pedido)
const pedidoPanNome = nome => `Pedido de panoramica - ${nome}.pdf`.replace(/[\\/:*?"<>|]/g, '');

const pedidoTomo = (d, agora = Date.now()) => pedidoPan(d, agora, d.arcadas ? ARCADAS : TOMO);
const pedidoTomoNome = (nome, arcadas) => `Pedido de tomografia superior${arcadas ? ' e inferior' : ''} - ${nome}.pdf`.replace(/[\\/:*?"<>|]/g, '');

module.exports = { pedidoTomo, pedidoTomoNome, pedidoPan, pedidoPanNome };
