// @ts-check
// Busca o link da prévia de 30 s de uma faixa no Deezer.
// A API do Deezer não libera CORS, só JSONP, e JSONP executa o script do Deezer na página.
// Para isolar isso do site, o JSONP roda num iframe com sandbox sem allow-same-origin (origem opaca):
// o script do Deezer não alcança cookies, localStorage nem o DOM do site. Só o link volta, e é conferido aqui.
import { URL_API_DEEZER } from '../contrato.js';

const TIMEOUT_MS = 8000;
const RE_LINK_PREVIA = /^https:\/\/[a-z0-9-]+\.dzcdn\.net\/[^\s"'<>]+$/;

const HTML_ISOLADO = `<!doctype html><meta charset="utf-8"><script>
addEventListener('message', function (e) {
  var d = e.data || {};
  if (d.tipo !== 'previa' || !/^[0-9]{1,15}$/.test(String(d.id)) || !/^[0-9]{1,9}$/.test(String(d.pedido))) return;
  var nome = 'r' + d.pedido;
  var s = document.createElement('script');
  var fim = function (dados) {
    try { delete window[nome]; } catch (x) { window[nome] = undefined; }
    s.remove();
    parent.postMessage({ tipo: 'previa', pedido: d.pedido, dados: dados }, '*');
  };
  window[nome] = function (r) {
    if (r && r.error) fim({ erro: Number(r.error.code) || 0 });
    else fim(r ? { preview: String(r.preview || ''), readable: r.readable !== false } : null);
  };
  s.onerror = function () { fim(null); };
  s.src = '${URL_API_DEEZER}/track/' + d.id + '?output=jsonp&callback=' + nome;
  document.head.appendChild(s);
});
parent.postMessage({ tipo: 'pronto' }, '*');
<\/script>`;

/** @type {Promise<HTMLIFrameElement> | null} */
let iframePronto = null;
let proximoPedido = 1;
/** @type {Map<number, (dados: any) => void>} */
const pendentes = new Map();

function iframeIsolado() {
  if (iframePronto) return iframePronto;
  iframePronto = new Promise((resolve, reject) => {
    const iframe = document.createElement('iframe');
    iframe.setAttribute('sandbox', 'allow-scripts');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.tabIndex = -1;
    iframe.title = 'Busca de prévias do Deezer';
    iframe.style.cssText = 'position:absolute;width:0;height:0;border:0;visibility:hidden';
    const timer = window.setTimeout(() => {
      iframePronto = null;
      iframe.remove();
      reject(new Error('iframe de prévias não respondeu'));
    }, TIMEOUT_MS);
    window.addEventListener('message', (e) => {
      if (e.source !== iframe.contentWindow) return;
      const d = e.data || {};
      if (d.tipo === 'pronto') {
        window.clearTimeout(timer);
        resolve(iframe);
      } else if (d.tipo === 'previa' && pendentes.has(d.pedido)) {
        const concluir = pendentes.get(d.pedido);
        pendentes.delete(d.pedido);
        concluir?.(d.dados && typeof d.dados === 'object' ? d.dados : null);
      }
    });
    iframe.srcdoc = HTML_ISOLADO;
    document.body.appendChild(iframe);
  });
  return iframePronto;
}

// Código 800 do Deezer = a faixa não existe mais: é "sem prévia", não falha de rede.
const ERRO_SEM_DADOS = 800;

/**
 * Link de prévia (que expira) de uma faixa.
 * - { preview: '', readable: false }: o Deezer respondeu e não há prévia;
 * - null: a busca falhou (rede, tempo, cota) e vale tentar de novo.
 * @param {number} deezerId
 * @returns {Promise<{ preview: string, readable: boolean } | null>}
 */
export async function buscarPrevia(deezerId) {
  if (!Number.isSafeInteger(deezerId) || deezerId <= 0) return null;
  const iframe = await iframeIsolado();
  const pedido = proximoPedido++;
  const dados = await new Promise((resolve) => {
    const timer = window.setTimeout(() => {
      pendentes.delete(pedido);
      resolve(null);
    }, TIMEOUT_MS);
    pendentes.set(pedido, (/** @type {any} */ r) => {
      window.clearTimeout(timer);
      resolve(r);
    });
    iframe.contentWindow?.postMessage({ tipo: 'previa', id: deezerId, pedido }, '*');
  });
  if (!dados) return null;
  if ('erro' in dados) return dados.erro === ERRO_SEM_DADOS ? { preview: '', readable: false } : null;
  if (!dados.preview || dados.readable === false) return { preview: '', readable: false };
  if (!RE_LINK_PREVIA.test(dados.preview)) return null;
  return { preview: dados.preview, readable: true };
}
