import { RunnerRepository } from '../repositories/runnerRepository';
import { WheelchairUserRepository } from '../repositories/wheelchairUserRepository';
import { AppError } from '../middlewares/errorHandler';

export class RunnerService {
  private runnerRepository: RunnerRepository;
  private wheelchairUserRepository: WheelchairUserRepository;

  constructor() {
    this.runnerRepository = new RunnerRepository();
    this.wheelchairUserRepository = new WheelchairUserRepository();
  }

  async listAll(active?: boolean, search?: string) {
    return this.runnerRepository.findAll(active, search);
  }

  async getById(id: number) {
    const runner = await this.runnerRepository.findById(id);
    if (!runner) {
      throw new AppError('Condutor não encontrado.', 404);
    }
    return runner;
  }

  private async normalizeAndValidateCpf(
    cpf?: string | null,
    excludeId?: number
  ): Promise<string | null> {
    const trimmedCpf = typeof cpf === 'string' ? cpf.trim() : '';
    if (trimmedCpf.length === 0) {
      return null;
    }

    const cleanCpf = trimmedCpf.replace(/\D/g, '');
    if (cleanCpf.length !== 11) {
      throw new AppError('CPF deve conter exatamente 11 dígitos.');
    }

    const existingCondutor = await this.runnerRepository.findByCpf(cleanCpf);
    if (existingCondutor && existingCondutor.cd_condutor !== excludeId) {
      throw new AppError(
        excludeId !== undefined
          ? 'CPF já utilizado por outro condutor.'
          : 'Este CPF já está cadastrado para outro condutor.',
        409
      );
    }

    const existingCadeirante = await this.wheelchairUserRepository.findByCpf(cleanCpf);
    if (existingCadeirante) {
      throw new AppError(
        'Este CPF já está cadastrado para um cadeirante. O CPF deve ser único para todos os participantes.',
        409
      );
    }

    return cleanCpf;
  }

  async create(data: {
    nm_condutor: string;
    cpf?: string | null;
    telefone: string;
    tam_camisa: string;
    data_nascimento?: string | Date;
    sexo?: string;
    ativo?: boolean;
  }) {
    if (
      !data.nm_condutor ||
      !data.telefone ||
      !data.tam_camisa ||
      !data.data_nascimento ||
      !data.sexo
    ) {
      throw new AppError('Todos os campos obrigatórios devem ser preenchidos.');
    }

    const normalizedCpf = await this.normalizeAndValidateCpf(data.cpf);

    return this.runnerRepository.create({
      ...data,
      cpf: normalizedCpf,
    });
  }

  async update(
    id: number,
    data: {
      nm_condutor: string;
      cpf?: string | null;
      telefone: string;
      tam_camisa: string;
      data_nascimento?: string | Date;
      sexo?: string;
      ativo: boolean;
    }
  ) {
    await this.getById(id);

    if (
      !data.nm_condutor ||
      !data.telefone ||
      !data.tam_camisa ||
      !data.data_nascimento ||
      !data.sexo
    ) {
      throw new AppError('Todos os campos obrigatórios devem ser preenchidos.');
    }

    const normalizedCpf = await this.normalizeAndValidateCpf(data.cpf, id);

    return this.runnerRepository.update(id, {
      ...data,
      cpf: normalizedCpf,
    });
  }

  async toggleStatus(id: number) {
    await this.getById(id);
    return this.runnerRepository.toggleStatus(id);
  }

  async delete(id: number) {
    await this.getById(id);
    const hasHistory = await this.runnerRepository.hasPairs(id);
    if (hasHistory) {
      throw new AppError(
        'Não é possível excluir o condutor pois existem históricos de duplas vinculadas. Recomenda-se inativar o cadastro.',
        400
      );
    }
    return this.runnerRepository.delete(id);
  }
}

export { RunnerService as CondutorService };
