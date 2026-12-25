import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SelfRegistrationService } from '../../src/services/selfRegistrationService';
import { AppError } from '../../src/middlewares/errorHandler';

const VALID_TOKEN = '0123456789abcdef0123456789abcdef';
const VALID_CPF = '52998224725';

function makeBasePayload(overrides: Record<string, unknown> = {}) {
  return {
    tipo: 'cadeirante',
    nome: 'Maria da Silva',
    cpf: VALID_CPF,
    telefone: '(47) 99999-8888',
    tam_camisa: 'M',
    data_nascimento: '1995-05-10',
    sexo: 'Feminino',
    possui_cadeira_propria: true,
    lgpd_aceito: true,
    website: '',
    ...overrides,
  };
}

describe('SelfRegistrationService', () => {
  let service: SelfRegistrationService;
  let selfRepo: any;
  let wRepo: any;
  let rRepo: any;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new SelfRegistrationService();
    selfRepo = (service as any).selfRegistrationRepository;
    wRepo = (service as any).wheelchairUserRepository;
    rRepo = (service as any).runnerRepository;

    vi.spyOn(selfRepo, 'getConfig').mockResolvedValue({
      id: 1,
      ativo: true,
      token: VALID_TOKEN,
      updated_by: null,
      updated_at: new Date(),
    });
    vi.spyOn(wRepo, 'findByCpf').mockResolvedValue(null);
    vi.spyOn(rRepo, 'findByCpf').mockResolvedValue(null);
    vi.spyOn(selfRepo, 'findPendingByCpf').mockResolvedValue(null);
  });

  describe('checkPublicStatus', () => {
    it('retorna válido e ativo quando token confere e config está ativa', async () => {
      const status = await service.checkPublicStatus(VALID_TOKEN);
      expect(status).toEqual({ valid: true, active: true, reason: null });
    });

    it('retorna INVALID_TOKEN quando token não confere', async () => {
      const status = await service.checkPublicStatus('token-errado');
      expect(status).toEqual({ valid: false, active: false, reason: 'INVALID_TOKEN' });
    });

    it('retorna INACTIVE quando formulário está pausado', async () => {
      vi.spyOn(selfRepo, 'getConfig').mockResolvedValue({
        id: 1,
        ativo: false,
        token: VALID_TOKEN,
        updated_by: null,
        updated_at: new Date(),
      });

      const status = await service.checkPublicStatus(VALID_TOKEN);
      expect(status).toEqual({ valid: false, active: false, reason: 'INACTIVE' });
    });
  });

  describe('submitPublicRegistration', () => {
    it('rejeita quando honeypot está preenchido', async () => {
      await expect(
        service.submitPublicRegistration(VALID_TOKEN, makeBasePayload({ website: 'http://spam.com' }))
      ).rejects.toThrow(AppError);
    });

    it('retorna 404 para token inválido', async () => {
      await expect(
        service.submitPublicRegistration('invalido', makeBasePayload())
      ).rejects.toMatchObject({ statusCode: 404 });
    });

    it('retorna 403 quando formulário está pausado', async () => {
      vi.spyOn(selfRepo, 'getConfig').mockResolvedValue({
        id: 1,
        ativo: false,
        token: VALID_TOKEN,
        updated_by: null,
        updated_at: new Date(),
      });

      await expect(
        service.submitPublicRegistration(VALID_TOKEN, makeBasePayload())
      ).rejects.toMatchObject({ statusCode: 403 });
    });

    it('exige consentimento LGPD', async () => {
      await expect(
        service.submitPublicRegistration(VALID_TOKEN, makeBasePayload({ lgpd_aceito: false }))
      ).rejects.toThrow('LGPD');
    });

    it('valida CPF obrigatório e dígitos verificadores', async () => {
      await expect(
        service.submitPublicRegistration(VALID_TOKEN, makeBasePayload({ cpf: '12345678901' }))
      ).rejects.toThrow('CPF válido');
    });

    it('valida tamanho de camiseta e data de nascimento', async () => {
      await expect(
        service.submitPublicRegistration(VALID_TOKEN, makeBasePayload({ tam_camisa: 'INVALIDO' }))
      ).rejects.toThrow('tamanho de camiseta');

      await expect(
        service.submitPublicRegistration(VALID_TOKEN, makeBasePayload({ data_nascimento: '2999-01-01' }))
      ).rejects.toThrow('Data de nascimento');
    });

    it('rejeita CPF duplicado em cadeirante, condutor ou solicitação pendente com 409', async () => {
      vi.spyOn(wRepo, 'findByCpf').mockResolvedValueOnce({ cd_cadeirante: 1 });
      await expect(
        service.submitPublicRegistration(VALID_TOKEN, makeBasePayload())
      ).rejects.toMatchObject({ statusCode: 409 });

      vi.spyOn(rRepo, 'findByCpf').mockResolvedValueOnce({ cd_condutor: 2 });
      await expect(
        service.submitPublicRegistration(VALID_TOKEN, makeBasePayload())
      ).rejects.toMatchObject({ statusCode: 409 });

      vi.spyOn(selfRepo, 'findPendingByCpf').mockResolvedValueOnce({ cd_solicitacao: 3 });
      await expect(
        service.submitPublicRegistration(VALID_TOKEN, makeBasePayload())
      ).rejects.toMatchObject({ statusCode: 409 });
    });

    it('trata erro 23505 (corrida) como 409', async () => {
      vi.spyOn(selfRepo, 'create').mockRejectedValueOnce({ code: '23505' });
      await expect(
        service.submitPublicRegistration(VALID_TOKEN, makeBasePayload())
      ).rejects.toMatchObject({ statusCode: 409 });
    });

    it('cria solicitação com sucesso e força possui_cadeira_propria=false para condutor', async () => {
      const createSpy = vi.spyOn(selfRepo, 'create').mockResolvedValue({
        cd_solicitacao: 10,
        tipo: 'condutor',
        nome: 'João Condutor',
        status: 'PENDENTE',
        created_at: new Date(),
      });

      const result = await service.submitPublicRegistration(
        VALID_TOKEN,
        makeBasePayload({
          tipo: 'condutor',
          nome: '  João Condutor  ',
          possui_cadeira_propria: true,
        })
      );

      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          tipo: 'condutor',
          nome: 'João Condutor',
          cpf: VALID_CPF,
          telefone: '47999998888',
          possui_cadeira_propria: false,
        })
      );
      expect(result).toMatchObject({
        cd_solicitacao: 10,
        status: 'PENDENTE',
      });
    });
  });

  describe('operações administrativas', () => {
    it('atualiza ativo e regenera token', async () => {
      const updateSpy = vi.spyOn(selfRepo, 'updateActive').mockResolvedValue({
        id: 1,
        ativo: false,
        token: VALID_TOKEN,
      });
      await service.setActive(false, 7);
      expect(updateSpy).toHaveBeenCalledWith(false, 7);

      const regenSpy = vi.spyOn(selfRepo, 'regenerateToken').mockResolvedValue({
        id: 1,
        ativo: true,
        token: 'novo-token',
      });
      await service.regenerateToken(7);
      expect(regenSpy).toHaveBeenCalledWith(expect.stringMatching(/^[0-9a-f]{32}$/), 7);
    });

    it('aprova solicitação com overrides válidos', async () => {
      const approveSpy = vi
        .spyOn(selfRepo, 'approveAndCreateParticipant')
        .mockResolvedValue({ solicitacao: { cd_solicitacao: 1, status: 'APROVADO' }, participanteId: 5 });

      const res = await service.approveRequest(1, 9, {
        nome: 'Nome Corrigido',
        cpf: '529.982.247-25',
      });

      expect(approveSpy).toHaveBeenCalledWith(1, 9, {
        nome: 'Nome Corrigido',
        cpf: '52998224725',
      });
      expect(res.participanteId).toBe(5);
    });

    it('rejeita solicitação pendente e bloqueia quando já revisada', async () => {
      vi.spyOn(selfRepo, 'findById').mockResolvedValueOnce({
        cd_solicitacao: 2,
        status: 'PENDENTE',
      });
      const rejectSpy = vi.spyOn(selfRepo, 'reject').mockResolvedValue({
        cd_solicitacao: 2,
        status: 'REJEITADO',
      });

      await service.rejectRequest(2, 9, 'Dados incorretos');
      expect(rejectSpy).toHaveBeenCalledWith(2, 9, 'Dados incorretos');

      vi.spyOn(selfRepo, 'findById').mockResolvedValueOnce({
        cd_solicitacao: 3,
        status: 'APROVADO',
      });
      await expect(service.rejectRequest(3, 9, 'Motivo')).rejects.toMatchObject({
        statusCode: 400,
      });
    });

    it('exclui solicitação existente e lança 404 quando não encontrada', async () => {
      vi.spyOn(selfRepo, 'findById').mockResolvedValueOnce(null);
      await expect(service.deleteRequest(99)).rejects.toMatchObject({ statusCode: 404 });

      vi.spyOn(selfRepo, 'findById').mockResolvedValueOnce({ cd_solicitacao: 5 });
      const deleteSpy = vi.spyOn(selfRepo, 'delete').mockResolvedValue(true);
      await service.deleteRequest(5);
      expect(deleteSpy).toHaveBeenCalledWith(5);
    });
  });
});
