// Lê exames laboratoriais (PDF, foto ou print) com o Claude e devolve os valores
// já nas unidades da tabela da pré-cirúrgica. A chave fica só na Vercel
// (variável de ambiente ANTHROPIC_API_KEY), nunca no navegador.
import Anthropic from '@anthropic-ai/sdk';

const TIPOS_IMAGEM = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const LIMITE_BASE64 = 4_000_000; // a Vercel aceita até ~4,5 MB por requisição

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Use POST.' });

  // Só aceita chamadas vindas do próprio sistema
  const origem = req.headers.origin || req.headers.referer || '';
  const host = req.headers['x-forwarded-host'] || req.headers.host || '';
  if (origem && host && !origem.includes(host)) return res.status(403).json({ erro: 'Origem não permitida.' });

  if (!process.env.ANTHROPIC_API_KEY) {
    return res.status(503).json({ erro: 'SEM_CHAVE', mensagem: 'A chave da API do Claude ainda não foi configurada na Vercel (ANTHROPIC_API_KEY).' });
  }

  const { arquivos, exames } = req.body || {};
  if (!Array.isArray(arquivos) || !arquivos.length) return res.status(400).json({ erro: 'Nenhum arquivo enviado.' });
  if (!Array.isArray(exames) || !exames.length) return res.status(400).json({ erro: 'Lista de exames ausente.' });
  const total = arquivos.reduce((s, a) => s + String(a.data || '').length, 0);
  if (total > LIMITE_BASE64) return res.status(413).json({ erro: 'Arquivos muito grandes. Envie um print ou foto menor.' });

  const blocos = [];
  for (const a of arquivos) {
    if (a.tipo === 'application/pdf') {
      blocos.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: a.data } });
    } else if (TIPOS_IMAGEM.includes(a.tipo)) {
      blocos.push({ type: 'image', source: { type: 'base64', media_type: a.tipo, data: a.data } });
    } else {
      return res.status(400).json({ erro: `Tipo de arquivo não suportado: ${a.tipo}` });
    }
  }

  const ids = exames.map(e => e.id);
  const listaExames = exames
    .map(e => `- ${e.id}: ${e.nome}${e.unidade ? ` (unidade da tabela: ${e.unidade})` : ''}${e.opcoes ? ` (responder exatamente: ${e.opcoes.join(' ou ')})` : ''}`)
    .join('\n');

  blocos.push({
    type: 'text',
    text: `Estes arquivos são resultados de exames laboratoriais de um paciente, que serão usados na avaliação pré-cirúrgica para implante dentário. Podem vir de qualquer laboratório, como PDF, print de tela ou foto de celular.

Extraia os resultados e preencha os exames desta tabela:
${listaExames}

Regras:
- Use só valores que estejam escritos no documento. Se um exame não aparece, não o inclua. Nunca invente nem estime.
- Converta para a unidade da tabela. Exemplos: plaquetas 250.000/mm³ = 250; leucócitos 7.500/mm³ = 7.5; se o laudo der a contagem absoluta de neutrófilos e também o percentual, use o percentual.
- "valor" é um número com ponto decimal (ex.: "13.5"), sem unidade. Para exames qualitativos use exatamente o texto pedido.
- Em "TP / Tempo Protrombina" use o tempo em segundos; o INR vai em "inr".
- "dataColeta": data da coleta no formato AAAA-MM-DD, ou "" se não houver.
- "nomePaciente": o nome do paciente como está no laudo, ou "".
- "outros": exames do documento que não estão na tabela (nome, valor com unidade e referência do laboratório). Deixe vazio se não houver.
- "observacao": uma frase curta, em português, se algo estiver ilegível ou duvidoso; senão "".`
  });

  const schema = {
    type: 'object',
    additionalProperties: false,
    required: ['dataColeta', 'nomePaciente', 'exames', 'outros', 'observacao'],
    properties: {
      dataColeta: { type: 'string' },
      nomePaciente: { type: 'string' },
      exames: {
        type: 'array',
        items: {
          type: 'object', additionalProperties: false, required: ['id', 'valor'],
          properties: { id: { type: 'string', enum: ids }, valor: { type: 'string' } }
        }
      },
      outros: {
        type: 'array',
        items: {
          type: 'object', additionalProperties: false, required: ['nome', 'valor', 'referencia'],
          properties: { nome: { type: 'string' }, valor: { type: 'string' }, referencia: { type: 'string' } }
        }
      },
      observacao: { type: 'string' }
    }
  };

  try {
    const client = new Anthropic();
    const resposta = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema } },
      messages: [{ role: 'user', content: blocos }]
    });

    if (resposta.stop_reason === 'refusal') {
      return res.status(422).json({ erro: 'A leitura automática foi recusada para este arquivo. Preencha os valores manualmente.' });
    }
    if (resposta.stop_reason === 'max_tokens') {
      return res.status(422).json({ erro: 'O documento é longo demais para ler de uma vez. Envie só as páginas com os resultados.' });
    }
    const texto = resposta.content.filter(b => b.type === 'text').map(b => b.text).join('');
    const dados = JSON.parse(texto);
    return res.status(200).json(dados);
  } catch (err) {
    const status = err?.status;
    if (status === 401) return res.status(502).json({ erro: 'A chave da API do Claude é inválida. Confira ANTHROPIC_API_KEY na Vercel.' });
    if (status === 400 && /credit|balance/i.test(err?.message || '')) return res.status(502).json({ erro: 'A conta da API do Claude está sem créditos.' });
    if (status === 429 || status === 529) return res.status(503).json({ erro: 'O serviço está ocupado. Tente de novo em alguns segundos.' });
    console.error('ler-exames', status, err?.message);
    return res.status(500).json({ erro: 'Não foi possível ler o exame agora. Tente de novo ou preencha manualmente.' });
  }
}
