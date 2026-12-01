import {describe, expect, it} from 'vitest';
import {binFromCard, canRetry, tokenBinMatches} from './payway';

describe('BIN de tarjeta', () => {
  it('toma solo los 6 primeros dígitos y ignora espacios', () => {
    expect(binFromCard('5860 5700 0000 0008')).toBe('586057');
  });

  it('acepta el BIN del token de 6 u 8 dígitos si empieza igual', () => {
    expect(tokenBinMatches('586057', '58605700')).toBe(true);
    expect(tokenBinMatches('586057', '586057')).toBe(true);
    expect(tokenBinMatches('586057', 58605700)).toBe(true);
  });

  it('bloquea si el BIN del token no coincide o tiene formato inesperado', () => {
    expect(tokenBinMatches('586057', '589657')).toBe(false);
    expect(tokenBinMatches('586057', '5860570')).toBe(false);
    expect(tokenBinMatches('586057', undefined)).toBe(false);
    expect(tokenBinMatches('58605', '58605700')).toBe(false);
  });
});

describe('reintento', () => {
  const bin400 = {status: 'request_error', httpStatus: 400, paymentId: null, diagnostic: {fields: [{param: 'bin', code: 'invalid_param'}]}};
  it('solo tras un error de validación del BIN sin operación de pago', () => {
    expect(canRetry(bin400)).toBe(true);
    expect(canRetry({...bin400, paymentId: '123'})).toBe(false);
    expect(canRetry({...bin400, status: 'sandbox_approved'})).toBe(false);
    expect(canRetry(null)).toBe(false);
  });
});
