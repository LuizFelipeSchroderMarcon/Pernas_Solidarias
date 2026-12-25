import crypto from 'crypto';
import { pool, query } from '../database/connection';
import { AppError } from '../middlewares/errorHandler';
import {
  SelfRegistrationConfig,
  SelfRegistrationRequest,
  SelfRegistrationStatus,
  SelfRegistrationType,
} from '../models/types';

export interface CreateSelfRegistrationData {
  tipo: SelfRegistrationType;
  nome: string;
  cpf: string;
  telefone: string;
  tam_camisa: string;
  data_nascimento: string;
  sexo: string;
  possui_cadeira_propria: boolean;
}

export interface ApproveOverrides {
  tipo?: SelfRegistrationType;
  nome?: string;
  cpf?: string;
  telefone?: string;
  tam_camisa?: string;
  data_nascimento?: string;
  sexo?: string;
  possui_cadeira_propria?: boolean;
}

export class SelfRegistrationRepository {
  async getConfig(): Promise<SelfRegistrationConfig> {
    const existing = await query('SELECT * FROM CONFIG_AUTOCADASTRO WHERE id = 1');
    if (existing.rows[0]) {
      return existing.rows[0];
    }

    const token = crypto.randomBytes(16).toString('hex');
    await query(
      `INSERT INTO CONFIG_AUTOCADASTRO (id, ativo, token)
       VALUES (1, TRUE, $1)
       ON CONFLICT (id) DO NOTHING`,
      [token]
    );

    const created = await query('SELECT * FROM CONFIG_AUTOCADASTRO WHERE id = 1');
    return created.rows[0];
  }

  async updateActive(
    ativo: boolean,
    userId: number | null = null
  ): Promise<SelfRegistrationConfig> {
    await this.getConfig();
    const result = await query(
      `UPDATE CONFIG_AUTOCADASTRO
       SET ativo = $1, updated_by = $2, updated_at = NOW()
       WHERE id = 1
       RETURNING *`,
      [ativo, userId]
    );
    return result.rows[0];
  }

  async regenerateToken(
    token: string,
    userId: number | null = null
  ): Promise<SelfRegistrationConfig> {
    await this.getConfig();
    const result = await query(
      `UPDATE CONFIG_AUTOCADASTRO
       SET token = $1, updated_by = $2, updated_at = NOW()
       WHERE id = 1
       RETURNING *`,
      [token, userId]
    );
    return result.rows[0];
  }

  async findAll(filters?: {
    status?: SelfRegistrationStatus;
    tipo?: SelfRegistrationType;
    search?: string;
  }): Promise<SelfRegistrationRequest[]> {
    let sql = 'SELECT * FROM SOLICITACAO_CADASTRO WHERE 1=1';
    const params: unknown[] = [];

    if (filters?.status) {
      params.push(filters.status);
      sql += ` AND status = $${params.length}`;
    }

    if (filters?.tipo) {
      params.push(filters.tipo);
      sql += ` AND tipo = $${params.length}`;
    }

    if (filters?.search) {
      const pattern = `%${filters.search}%`;
      params.push(pattern);
      const idx = params.length;
      sql += ` AND (nome ILIKE $${idx} OR cpf ILIKE $${idx} OR telefone ILIKE $${idx})`;
    }

    sql += ' ORDER BY created_at DESC, cd_solicitacao DESC';

    const result = await query(sql, params);
    return result.rows;
  }

  async countPending(): Promise<number> {
    const result = await query(
      `SELECT COUNT(*)::int AS total FROM SOLICITACAO_CADASTRO WHERE status = 'PENDENTE'`
    );
    return result.rows[0]?.total ?? 0;
  }

  async findById(id: number): Promise<SelfRegistrationRequest | null> {
    const result = await query(
      'SELECT * FROM SOLICITACAO_CADASTRO WHERE cd_solicitacao = $1',
      [id]
    );
    return result.rows[0] || null;
  }

  async findPendingByCpf(cpf: string): Promise<SelfRegistrationRequest | null> {
    const result = await query(
      `SELECT * FROM SOLICITACAO_CADASTRO
       WHERE cpf = $1 AND status = 'PENDENTE'
       LIMIT 1`,
      [cpf]
    );
    return result.rows[0] || null;
  }

  async create(data: CreateSelfRegistrationData): Promise<SelfRegistrationRequest> {
    const result = await query(
      `INSERT INTO SOLICITACAO_CADASTRO
         (tipo, nome, cpf, telefone, tam_camisa, data_nascimento, sexo, possui_cadeira_propria, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'PENDENTE')
       RETURNING *`,
      [
        data.tipo,
        data.nome,
        data.cpf,
        data.telefone,
        data.tam_camisa,
        data.data_nascimento,
        data.sexo,
        data.possui_cadeira_propria,
      ]
    );
    return result.rows[0];
  }

  async approveAndCreateParticipant(
    id: number,
    reviewerId: number | null,
    overrides?: ApproveOverrides
  ): Promise<{ solicitacao: SelfRegistrationRequest; participanteId: number }> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const lockResult = await client.query(
        'SELECT * FROM SOLICITACAO_CADASTRO WHERE cd_solicitacao = $1 FOR UPDATE',
        [id]
      );
      const current: SelfRegistrationRequest | undefined = lockResult.rows[0];

      if (!current) {
        throw new AppError('Solicitação não encontrada.', 404);
      }

      if (current.status !== 'PENDENTE') {
        throw new AppError('Apenas solicitações pendentes podem ser aprovadas.', 400);
      }

      const finalTipo: SelfRegistrationType = overrides?.tipo ?? current.tipo;
      const finalNome = overrides?.nome ?? current.nome;
      const finalCpf = overrides?.cpf ?? current.cpf;
      const finalTelefone = overrides?.telefone ?? current.telefone;
      const finalTamCamisa = overrides?.tam_camisa ?? current.tam_camisa;
      const finalDataNascimento = overrides?.data_nascimento ?? current.data_nascimento;
      const finalSexo = overrides?.sexo ?? current.sexo;
      const finalCadeiraPropria =
        finalTipo === 'cadeirante'
          ? (overrides?.possui_cadeira_propria ?? current.possui_cadeira_propria)
          : false;

      const existingCad = await client.query(
        'SELECT cd_cadeirante FROM CADEIRANTE WHERE cpf = $1 LIMIT 1',
        [finalCpf]
      );
      if (existingCad.rows[0]) {
        throw new AppError('Este CPF já está cadastrado para um cadeirante.', 409);
      }

      const existingCond = await client.query(
        'SELECT cd_condutor FROM CONDUTOR WHERE cpf = $1 LIMIT 1',
        [finalCpf]
      );
      if (existingCond.rows[0]) {
        throw new AppError('Este CPF já está cadastrado para um condutor.', 409);
      }

      let participanteId: number;
      if (finalTipo === 'cadeirante') {
        const insertCad = await client.query(
          `INSERT INTO CADEIRANTE
             (nm_cadeirante, cpf, telefone, tam_camisa, data_nascimento, sexo, possui_cadeira_propria, ativo)
           VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE)
           RETURNING cd_cadeirante`,
          [
            finalNome,
            finalCpf,
            finalTelefone,
            finalTamCamisa,
            finalDataNascimento,
            finalSexo,
            finalCadeiraPropria,
          ]
        );
        participanteId = insertCad.rows[0].cd_cadeirante;
      } else {
        const insertCond = await client.query(
          `INSERT INTO CONDUTOR
             (nm_condutor, cpf, telefone, tam_camisa, data_nascimento, sexo, ativo)
           VALUES ($1, $2, $3, $4, $5, $6, TRUE)
           RETURNING cd_condutor`,
          [finalNome, finalCpf, finalTelefone, finalTamCamisa, finalDataNascimento, finalSexo]
        );
        participanteId = insertCond.rows[0].cd_condutor;
      }

      const updated = await client.query(
        `UPDATE SOLICITACAO_CADASTRO
         SET tipo = $1,
             nome = $2,
             cpf = $3,
             telefone = $4,
             tam_camisa = $5,
             data_nascimento = $6,
             sexo = $7,
             possui_cadeira_propria = $8,
             status = 'APROVADO',
             motivo_rejeicao = NULL,
             cd_participante_gerado = $9,
             revisado_por = $10,
             revisado_em = NOW()
         WHERE cd_solicitacao = $11
         RETURNING *`,
        [
          finalTipo,
          finalNome,
          finalCpf,
          finalTelefone,
          finalTamCamisa,
          finalDataNascimento,
          finalSexo,
          finalCadeiraPropria,
          participanteId,
          reviewerId,
          id,
        ]
      );

      await client.query('COMMIT');
      return {
        solicitacao: updated.rows[0],
        participanteId,
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async reject(
    id: number,
    reviewerId: number | null,
    motivo: string | null
  ): Promise<SelfRegistrationRequest | null> {
    const result = await query(
      `UPDATE SOLICITACAO_CADASTRO
       SET status = 'REJEITADO',
           motivo_rejeicao = $1,
           revisado_por = $2,
           revisado_em = NOW()
       WHERE cd_solicitacao = $3 AND status = 'PENDENTE'
       RETURNING *`,
      [motivo, reviewerId, id]
    );
    return result.rows[0] || null;
  }

  async delete(id: number): Promise<boolean> {
    const result = await query(
      'DELETE FROM SOLICITACAO_CADASTRO WHERE cd_solicitacao = $1',
      [id]
    );
    return (result.rowCount ?? 0) > 0;
  }
}
