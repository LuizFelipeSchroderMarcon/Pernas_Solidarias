import { Request, Response, NextFunction } from 'express';
import { SelfRegistrationService } from '../services/selfRegistrationService';
import { AppError } from '../middlewares/errorHandler';

const selfRegistrationService = new SelfRegistrationService();

function parseId(raw: string): number {
  const id = Number.parseInt(raw, 10);
  if (Number.isNaN(id) || id <= 0) {
    throw new AppError('ID inválido.', 400);
  }
  return id;
}

export class SelfRegistrationController {
  async publicStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const token = req.params.token as string;
      const data = await selfRegistrationService.checkPublicStatus(token);
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  }

  async publicSubmit(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const token = req.params.token as string;
      const data = await selfRegistrationService.submitPublicRegistration(token, req.body || {});
      res.status(201).json({
        message: 'Cadastro enviado com sucesso! Aguarde a aprovação da coordenação.',
        data,
      });
    } catch (error) {
      next(error);
    }
  }

  async getConfig(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await selfRegistrationService.getConfig();
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  }

  async updateConfig(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await selfRegistrationService.setActive(
        req.body?.ativo,
        req.user?.userId
      );
      res.status(200).json({
        message: data.ativo
          ? 'Formulário de autocadastro aberto com sucesso!'
          : 'Formulário de autocadastro pausado com sucesso!',
        data,
      });
    } catch (error) {
      next(error);
    }
  }

  async regenerateToken(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await selfRegistrationService.regenerateToken(req.user?.userId);
      res.status(200).json({
        message: 'Novo link/QR Code gerado com sucesso! O link anterior foi invalidado.',
        data,
      });
    } catch (error) {
      next(error);
    }
  }

  async pendingCount(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const count = await selfRegistrationService.getPendingCount();
      res.status(200).json({ data: { count } });
    } catch (error) {
      next(error);
    }
  }

  async index(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { status, tipo, search } = req.query;
      const data = await selfRegistrationService.listRequests({
        status: typeof status === 'string' && status ? status : undefined,
        tipo: typeof tipo === 'string' && tipo ? tipo : undefined,
        search: typeof search === 'string' && search ? search : undefined,
      });
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  }

  async approve(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = parseId(req.params.id as string);
      const data = await selfRegistrationService.approveRequest(
        id,
        req.user?.userId,
        req.body && Object.keys(req.body).length > 0 ? req.body : undefined
      );
      res.status(200).json({
        message: 'Solicitação aprovada e participante cadastrado com sucesso!',
        data,
      });
    } catch (error) {
      next(error);
    }
  }

  async reject(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = parseId(req.params.id as string);
      const data = await selfRegistrationService.rejectRequest(
        id,
        req.user?.userId,
        req.body?.motivo_rejeicao
      );
      res.status(200).json({
        message: 'Solicitação rejeitada com sucesso.',
        data,
      });
    } catch (error) {
      next(error);
    }
  }

  async delete(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = parseId(req.params.id as string);
      await selfRegistrationService.deleteRequest(id);
      res.status(200).json({
        message: 'Solicitação removida com sucesso.',
      });
    } catch (error) {
      next(error);
    }
  }
}
