import {cleanup, fireEvent, render, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import Payment from './Payment';

const ORDER = '11111111-1111-4111-8111-111111111111';
let posted: any;

function mockServer() {
  posted = null;
  vi.stubGlobal('fetch', async (url: string, opts?: RequestInit) => {
    if (url.endsWith('action=config')) return Response.json({endpoint: 'https://sandbox.example.test', publicKey: 'unit-public'});
    if (url.endsWith('action=status')) return Response.json({payment: null});
    posted = JSON.parse(String(opts?.body));
    return Response.json({status: 'sandbox_approved', message: 'Prueba aprobada por Payway. No es una venta real.'});
  });
}

function mockSdk(tokenBin: string) {
  (window as any).Decidir = class {
    setPublishableKey() {}
    setTimeout() {}
    createToken(_form: unknown, cb: (status: number, r: unknown) => void) {
      void cb(201, {id: 'unit-token-123', bin: tokenBin});
    }
  };
}

async function fillAndPay() {
  const form = await waitFor(() => {
    const f = document.querySelector('#payment-form') as HTMLFormElement;
    expect(f.hidden).toBe(false);
    return f;
  });
  fireEvent.change(form.querySelector('#card-number')!, {target: {value: '5860570000000008'}});
  fireEvent.submit(form);
  return form;
}

describe('página de pago (sandbox)', () => {
  beforeEach(mockServer);
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    delete (window as any).Decidir;
  });

  it('envía solo orderId, token y 6 dígitos; nunca el número de tarjeta', async () => {
    mockSdk('58605700');
    render(<Payment orderId={ORDER} />);
    await fillAndPay();
    await waitFor(() => expect(document.querySelector('#result')!.textContent).toContain('Prueba aprobada'));
    expect(Object.keys(posted).sort()).toEqual(['bin', 'orderId', 'token']);
    expect(posted.bin).toBe('586057');
    expect(JSON.stringify(posted)).not.toContain('0000000008');
  });

  it('bloquea el pago si el BIN del token no coincide con la tarjeta', async () => {
    mockSdk('589657');
    render(<Payment orderId={ORDER} />);
    const form = await fillAndPay();
    await waitFor(() => expect(document.querySelector('#result')!.textContent).toMatch(/no coincide/));
    expect(posted).toBeNull();
    expect((form.querySelector('#card-number') as HTMLInputElement).value).toBe('');
  });

  it('acepta la tarjeta escrita o pegada con espacios y la deja en dígitos', async () => {
    mockSdk('58605700');
    render(<Payment orderId={ORDER} />);
    const form = await waitFor(() => {
      const f = document.querySelector('#payment-form') as HTMLFormElement;
      expect(f.hidden).toBe(false);
      return f;
    });
    const card = form.querySelector('#card-number') as HTMLInputElement;
    fireEvent.input(card, {target: {value: '5860 5700 0000 0008'}});
    expect(card.value).toBe('5860570000000008');
    expect(card.validity.patternMismatch).toBe(false);
    fireEvent.input(card, {target: {value: '5860-5700-0000-0008'}});
    expect(card.value).toBe('5860570000000008');
    fireEvent.submit(form);
    await waitFor(() => expect(document.querySelector('#result')!.textContent).toContain('Prueba aprobada'));
    expect(posted.bin).toBe('586057');
    expect(JSON.stringify(posted)).not.toContain('0000000008');
  });

  it('rechaza un identificador de pedido inválido sin llamar al servidor', async () => {
    mockSdk('58605700');
    render(<Payment orderId="no-es-un-pedido" />);
    await waitFor(() => expect(document.querySelector('#result')!.textContent).toMatch(/registrá un pedido/));
    expect(posted).toBeNull();
  });
});
