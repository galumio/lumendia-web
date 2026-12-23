import { INSTRUCCIONES_SISTEMA, armarMensaje } from './prompt.js';

export class ErrorGemini extends Error {
  constructor(codigo) { super(codigo); this.codigo = codigo; }
}
export async function pedirLectura(tirada, env, { fetchImpl = fetch } = {}) {
  if (!env.GEMINI_API_KEY || !/^[a-zA-Z0-9._-]+$/.test(env.GEMINI_MODEL || '')) throw new ErrorGemini('invalida');
  const body = {
    systemInstruction: { parts: [{ text: INSTRUCCIONES_SISTEMA }] },
    contents: [{ role: 'user', parts: [{ text: armarMensaje(tirada) }] }],
    generationConfig: {
      temperature: 0.8, maxOutputTokens: 2048,
      ...(env.GEMINI_MODEL.startsWith('gemini-3') ? { thinkingConfig: { thinkingLevel: 'LOW' } } : {})
    }
  };
  try {
    const r = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${env.GEMINI_MODEL}:generateContent`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      body: JSON.stringify(body), signal: AbortSignal.timeout(12000)
    });
    if (!r.ok) throw new ErrorGemini(r.status === 429 ? 'http_429' : r.status >= 500 ? 'http_5xx' : 'invalida');
    const data = await r.json(), candidato = data.candidates?.[0];
    if (data.promptFeedback?.blockReason || ['SAFETY', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'SPII', 'RECITATION'].includes(candidato?.finishReason)) throw new ErrorGemini('bloqueo');
    if (!candidato) throw new ErrorGemini('vacia');
    if (candidato.finishReason !== 'STOP') throw new ErrorGemini('invalida');
    const texto = (candidato.content?.parts ?? []).filter(p => !p.thought && typeof p.text === 'string').map(p => p.text).join('').trim();
    if (!texto) throw new ErrorGemini('vacia');
    return texto;
  } catch (error) {
    if (error instanceof ErrorGemini) throw error;
    throw new ErrorGemini(['TimeoutError', 'AbortError'].includes(error?.name) ? 'timeout' : 'invalida');
  }
}
