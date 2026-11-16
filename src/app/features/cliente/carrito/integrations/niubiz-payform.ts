type CampoTarjeta = { promise?: Promise<unknown> };

interface Payform {
  setConfiguration(config: Record<string, string>): void;
  createElement(tipo: string, opciones: object, contenedor: string): Promise<CampoTarjeta>;
  createToken(campos: Promise<CampoTarjeta>[], titular: { name: string; lastName: string; email: string; alias: string }):
    Promise<{ transactionToken?: string }>;
}

declare global {
  interface Window { payform?: Payform; }
}

const sandboxAssets = 'https://pocpaymentserve.s3.amazonaws.com';
let carga: Promise<Payform> | undefined;

export function cargarPayform(): Promise<Payform> {
  if (window.payform) return Promise.resolve(window.payform);
  carga ??= new Promise<Payform>((resolve, reject) => {
    const script = document.createElement('script');
    const fallar = () => {
      clearTimeout(limite);
      script.remove();
      reject(new Error('No se pudo cargar Payform'));
    };
    const limite = setTimeout(fallar, 10_000);
    script.src = sandboxAssets + '/payform.min.js';
    script.id = 'niubiz-payform';
    script.onload = () => {
      if (!window.payform) return fallar();
      clearTimeout(limite);
      resolve(window.payform);
    };
    script.onerror = fallar;
    // Los iframes traen sus estilos. La hoja externa modifica también el documento anfitrión.
    document.head.append(script);
  }).catch(error => {
    carga = undefined;
    throw error;
  });
  return carga;
}

export function liberarPayform() {
  document.getElementById('niubiz-payform')?.remove();
  delete window.payform;
  carga = undefined;
}

export async function montarCamposNiubiz(payform: Payform, sesion: {
  sessionKey: string; merchantId: string; purchaseNumber: string; amount: number;
}): Promise<Promise<CampoTarjeta>[]> {
  payform.setConfiguration({
    sessionkey: sesion.sessionKey,
    merchantid: sesion.merchantId,
    purchasenumber: sesion.purchaseNumber,
    amount: sesion.amount.toFixed(2),
    channel: 'web',
    currency: 'PEN',
    language: 'es',
    font: 'https://fonts.googleapis.com/css?family=Poppins:400,500&display=swap'
  });
  const style = {
    base: { color: '#231b17', fontFamily: "'Poppins', sans-serif", fontSize: '16px', fontWeight: 400,
      fontSmoothing: 'antialiased', placeholder: { color: '#62564e' }, autofill: { color: '#231b17' } },
    invalid: { color: '#D00019', '::placeholder': { color: '#D00019' } }
  };
  const campos = [
    payform.createElement('card-number', { style, placeholder: '0000 0000 0000 0000' }, 'niubiz-numero'),
    payform.createElement('card-expiry', { style, placeholder: 'MM/AA' }, 'niubiz-vencimiento'),
    payform.createElement('card-cvc', { style, placeholder: 'CVV' }, 'niubiz-cvv')
  ];
  await Promise.all(campos.map(async campo => {
    const elemento = await campo;
    await elemento.promise;
  }));
  for (const id of ['niubiz-numero', 'niubiz-vencimiento', 'niubiz-cvv']) {
    const iframe = document.getElementById(id)?.querySelector('iframe');
    if (iframe) {
      iframe.style.display = 'block';
      iframe.style.maxWidth = '100%';
      iframe.style.border = '0';
    }
  }
  return campos;
}
