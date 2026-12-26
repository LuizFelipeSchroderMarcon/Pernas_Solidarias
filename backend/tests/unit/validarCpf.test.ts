import { describe, it, expect } from 'vitest';
import { limparCpf, validarCpf } from '../../src/utils/validarCpf';

describe('Utilitário validarCpf', () => {
  it('limpa caracteres não numéricos do CPF', () => {
    expect(limparCpf('529.982.247-25')).toBe('52998224725');
    expect(limparCpf('111 222 333 44')).toBe('11122233344');
  });

  it('aceita CPFs válidos com e sem formatação', () => {
    expect(validarCpf('52998224725')).toBe(true);
    expect(validarCpf('529.982.247-25')).toBe(true);
    expect(validarCpf('11144477735')).toBe(true);
    expect(validarCpf('12345678909')).toBe(true);
  });

  it('rejeita CPFs com dígitos verificadores inválidos', () => {
    expect(validarCpf('52998224724')).toBe(false);
    expect(validarCpf('52998224715')).toBe(false);
    expect(validarCpf('12345678901')).toBe(false);
  });

  it('rejeita sequências com todos os dígitos iguais', () => {
    expect(validarCpf('00000000000')).toBe(false);
    expect(validarCpf('11111111111')).toBe(false);
    expect(validarCpf('999.999.999-99')).toBe(false);
  });

  it('rejeita CPFs com comprimento incorreto', () => {
    expect(validarCpf('')).toBe(false);
    expect(validarCpf('12345')).toBe(false);
    expect(validarCpf('529982247250')).toBe(false);
  });
});
