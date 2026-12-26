import crypto from 'crypto';
import {
  ApproveOverrides,
  SelfRegistrationRepository,
} from '../repositories/selfRegistrationRepository';
import { WheelchairUserRepository } from '../repositories/wheelchairUserRepository';
import { RunnerRepository } from '../repositories/runnerRepository';
import { AppError } from '../middlewares/errorHandler';
import {
  SelfRegistrationStatus,
  SelfRegistrationType,
} from '../models/types';
import { limparCpf, validarCpf } from '../utils/validarCpf';

const ALLOWED_SHIRT_SIZES = new Set([
  '4',
  '6',
  '8',
  '10',
  '12',
  '14',
  '16',
  'PP',
  'P',
  'M',
  'G',
  'GG',
  'XG',
  'Baby Look M',
  'Baby Look G',
  'P - Unissex',
]);

const ALLOWED_GENDERS = new Set(['Masculino', 'Feminino', 'Outro']);
const ALLOWED_TYPES = new Set<SelfRegistrationType>(['cadeirante', 'condutor']);
const ALLOWED_STATUSES = new Set<SelfRegistrationStatus>([
  'PENDENTE',
  'APROVADO',
  'REJEITADO',
]);

function tokensMatch(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function validateBirthDate(value: string): string {
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    throw new AppError('Data de nascimento inválida. Use o formato AAAA-MM-DD.');
  }

  const [year, month, day] = trimmed.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() + 1 !== month ||
    parsed.getUTCDate() !== day
  ) {
    throw new AppError('Data de nascimento inválida.');
  }

  if (trimmed < '1900-01-01' || trimmed > getTodayIsoDate()) {
    throw new AppError('Data de nascimento deve estar entre 01/01/1900 e a data atual.');
  }

  return trimmed;
}

export interface PublicSubmissionInput {
  tipo?: string;
  nome?: string;
  cpf?: string;
  telefone?: string;
  tam_camisa?: string;
  data_nascimento?: string;
  sexo?: string;
  possui_cadeira_propria?: boolean;
  lgpd_aceito?: boolean;
  website?: string;
}

export interface ApproveRequestInput {
  tipo?: string;
  nome?: string;
  cpf?: string;
  telefone?: string;
  tam_camisa?: string;
  data_nascimento?: string;
  sexo?: string;
  possui_cadeira_propria?: boolean;
}

export class SelfRegistrationService {
  private selfRegistrationRepository: SelfRegistrationRepository;
  private wheelchairUserRepository: WheelchairUserRepository;
  private runnerRepository: RunnerRepository;

  constructor() {
    this.selfRegistrationRepository = new SelfRegistrationRepository();
    this.wheelchairUserRepository = new WheelchairUserRepository();
    this.runnerRepository = new RunnerRepository();
  }

  async checkPublicStatus(token: string) {
    const config = await this.selfRegistrationRepository.getConfig();

    if (!tokensMatch(token, config.token)) {
      return { valid: false, active: false, reason: 'INVALID_TOKEN' as const };
    }

    if (!config.ativo) {
      return { valid: false, active: false, reason: 'INACTIVE' as const };
    }

    return { valid: true, active: true, reason: null };
  }

  async submitPublicRegistration(token: string, data: PublicSubmissionInput) {
    if (typeof data.website === 'string' && data.website.trim().length > 0) {
      throw new AppError('Solicitação inválida.', 400);
    }

    const config = await this.selfRegistrationRepository.getConfig();
    if (!tokensMatch(token, config.token)) {
      throw new AppError('Link de cadastro inválido ou expirado.', 404);
    }

    if (!config.ativo) {
      throw new AppError('O formulário de autocadastro está temporariamente fechado.', 403);
    }

    if (data.lgpd_aceito !== true) {
      throw new AppError('É necessário aceitar o termo de consentimento de dados (LGPD).');
    }

    if (!data.tipo || !ALLOWED_TYPES.has(data.tipo as SelfRegistrationType)) {
      throw new AppError('Selecione um tipo de participação válido (cadeirante ou condutor).');
    }
    const tipo = data.tipo as SelfRegistrationType;

    const nome = typeof data.nome === 'string' ? data.nome.trim() : '';
    if (nome.length < 3 || nome.length > 255) {
      throw new AppError('O nome completo deve ter entre 3 e 255 caracteres.');
    }

    const cpfRaw = typeof data.cpf === 'string' ? data.cpf : '';
    const cleanCpf = limparCpf(cpfRaw);
    if (!validarCpf(cleanCpf)) {
      throw new AppError('Informe um CPF válido com 11 dígitos.');
    }

    const telefoneRaw = typeof data.telefone === 'string' ? data.telefone : '';
    const cleanTelefone = telefoneRaw.replace(/\D/g, '');
    if (cleanTelefone.length < 10 || cleanTelefone.length > 11) {
      throw new AppError('Informe um telefone/WhatsApp válido com DDD (10 ou 11 dígitos).');
    }

    const tamCamisa = typeof data.tam_camisa === 'string' ? data.tam_camisa.trim() : '';
    if (!ALLOWED_SHIRT_SIZES.has(tamCamisa)) {
      throw new AppError('Selecione um tamanho de camiseta válido.');
    }

    if (!data.data_nascimento || typeof data.data_nascimento !== 'string') {
      throw new AppError('A data de nascimento é obrigatória.');
    }
    const dataNascimento = validateBirthDate(data.data_nascimento);

    const sexo = typeof data.sexo === 'string' ? data.sexo.trim() : '';
    if (!ALLOWED_GENDERS.has(sexo)) {
      throw new AppError('Selecione uma opção de sexo válida.');
    }

    const possuiCadeiraPropria =
      tipo === 'cadeirante' ? Boolean(data.possui_cadeira_propria) : false;

    const [existingCad, existingCond, existingPending] = await Promise.all([
      this.wheelchairUserRepository.findByCpf(cleanCpf),
      this.runnerRepository.findByCpf(cleanCpf),
      this.selfRegistrationRepository.findPendingByCpf(cleanCpf),
    ]);

    if (existingCad || existingCond || existingPending) {
      throw new AppError(
        'Já existe um cadastro ou solicitação pendente com este CPF.',
        409
      );
    }

    try {
      const created = await this.selfRegistrationRepository.create({
        tipo,
        nome,
        cpf: cleanCpf,
        telefone: cleanTelefone,
        tam_camisa: tamCamisa,
        data_nascimento: dataNascimento,
        sexo,
        possui_cadeira_propria: possuiCadeiraPropria,
      });

      return {
        cd_solicitacao: created.cd_solicitacao,
        tipo: created.tipo,
        nome: created.nome,
        status: created.status,
        created_at: created.created_at,
      };
    } catch (error) {
      if ((error as { code?: string })?.code === '23505') {
        throw new AppError(
          'Já existe um cadastro ou solicitação pendente com este CPF.',
          409
        );
      }
      throw error;
    }
  }

  async getConfig() {
    return this.selfRegistrationRepository.getConfig();
  }

  async setActive(ativo: boolean, userId?: number) {
    if (typeof ativo !== 'boolean') {
      throw new AppError('O campo ativo deve ser um valor booleano.');
    }
    return this.selfRegistrationRepository.updateActive(ativo, userId ?? null);
  }

  async regenerateToken(userId?: number) {
    const newToken = crypto.randomBytes(16).toString('hex');
    return this.selfRegistrationRepository.regenerateToken(newToken, userId ?? null);
  }

  async listRequests(filters?: { status?: string; tipo?: string; search?: string }) {
    let status: SelfRegistrationStatus | undefined;
    if (filters?.status) {
      if (!ALLOWED_STATUSES.has(filters.status as SelfRegistrationStatus)) {
        throw new AppError('Filtro de status inválido.');
      }
      status = filters.status as SelfRegistrationStatus;
    }

    let tipo: SelfRegistrationType | undefined;
    if (filters?.tipo) {
      if (!ALLOWED_TYPES.has(filters.tipo as SelfRegistrationType)) {
        throw new AppError('Filtro de tipo inválido.');
      }
      tipo = filters.tipo as SelfRegistrationType;
    }

    const search = filters?.search?.trim() || undefined;
    return this.selfRegistrationRepository.findAll({ status, tipo, search });
  }

  async getPendingCount() {
    return this.selfRegistrationRepository.countPending();
  }

  private validateOverrides(input?: ApproveRequestInput): ApproveOverrides | undefined {
    if (!input) return undefined;

    const overrides: ApproveOverrides = {};

    if (input.tipo !== undefined) {
      if (!ALLOWED_TYPES.has(input.tipo as SelfRegistrationType)) {
        throw new AppError('Tipo de participação inválido.');
      }
      overrides.tipo = input.tipo as SelfRegistrationType;
    }

    if (input.nome !== undefined) {
      const nome = input.nome.trim();
      if (nome.length < 3 || nome.length > 255) {
        throw new AppError('O nome completo deve ter entre 3 e 255 caracteres.');
      }
      overrides.nome = nome;
    }

    if (input.cpf !== undefined) {
      const cleanCpf = limparCpf(input.cpf);
      if (!validarCpf(cleanCpf)) {
        throw new AppError('Informe um CPF válido com 11 dígitos.');
      }
      overrides.cpf = cleanCpf;
    }

    if (input.telefone !== undefined) {
      const cleanTelefone = input.telefone.replace(/\D/g, '');
      if (cleanTelefone.length < 10 || cleanTelefone.length > 11) {
        throw new AppError('Informe um telefone/WhatsApp válido com DDD (10 ou 11 dígitos).');
      }
      overrides.telefone = cleanTelefone;
    }

    if (input.tam_camisa !== undefined) {
      const tamCamisa = input.tam_camisa.trim();
      if (!ALLOWED_SHIRT_SIZES.has(tamCamisa)) {
        throw new AppError('Selecione um tamanho de camiseta válido.');
      }
      overrides.tam_camisa = tamCamisa;
    }

    if (input.data_nascimento !== undefined) {
      overrides.data_nascimento = validateBirthDate(input.data_nascimento);
    }

    if (input.sexo !== undefined) {
      const sexo = input.sexo.trim();
      if (!ALLOWED_GENDERS.has(sexo)) {
        throw new AppError('Selecione uma opção de sexo válida.');
      }
      overrides.sexo = sexo;
    }

    if (input.possui_cadeira_propria !== undefined) {
      overrides.possui_cadeira_propria = Boolean(input.possui_cadeira_propria);
    }

    return Object.keys(overrides).length > 0 ? overrides : undefined;
  }

  async approveRequest(id: number, reviewerId?: number, input?: ApproveRequestInput) {
    if (!Number.isInteger(id) || id <= 0) {
      throw new AppError('ID da solicitação inválido.');
    }

    const overrides = this.validateOverrides(input);
    return this.selfRegistrationRepository.approveAndCreateParticipant(
      id,
      reviewerId ?? null,
      overrides
    );
  }

  async rejectRequest(id: number, reviewerId?: number, motivo?: string) {
    if (!Number.isInteger(id) || id <= 0) {
      throw new AppError('ID da solicitação inválido.');
    }

    const existing = await this.selfRegistrationRepository.findById(id);
    if (!existing) {
      throw new AppError('Solicitação não encontrada.', 404);
    }

    if (existing.status !== 'PENDENTE') {
      throw new AppError('Apenas solicitações pendentes podem ser rejeitadas.', 400);
    }

    const motivoLimpo =
      typeof motivo === 'string' && motivo.trim().length > 0 ? motivo.trim() : null;

    const updated = await this.selfRegistrationRepository.reject(
      id,
      reviewerId ?? null,
      motivoLimpo
    );
    if (!updated) {
      throw new AppError('Não foi possível rejeitar a solicitação.', 400);
    }

    return updated;
  }

  async deleteRequest(id: number) {
    if (!Number.isInteger(id) || id <= 0) {
      throw new AppError('ID da solicitação inválido.');
    }

    const existing = await this.selfRegistrationRepository.findById(id);
    if (!existing) {
      throw new AppError('Solicitação não encontrada.', 404);
    }

    return this.selfRegistrationRepository.delete(id);
  }
}
