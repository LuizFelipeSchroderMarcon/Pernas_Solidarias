import { api, publicApi } from './api';
import type {
  ApproveSelfRegistrationPayload,
  PublicSelfRegistrationPayload,
  PublicSelfRegistrationStatus,
  SelfRegistrationConfig,
  SelfRegistrationRequest,
  SelfRegistrationStatus,
  SelfRegistrationType,
} from '../types';

export interface PublicSubmissionResult {
  cd_solicitacao: number;
  tipo: SelfRegistrationType;
  nome: string;
  status: SelfRegistrationStatus;
  created_at?: string | Date;
}

export const selfRegistrationService = {
  // Public endpoints (no auth)
  async getPublicStatus(token: string): Promise<PublicSelfRegistrationStatus> {
    const response = await publicApi.get(
      `/public/self-registration/${encodeURIComponent(token)}/status`
    );
    return response.data.data;
  },

  async submitPublicRegistration(
    token: string,
    payload: PublicSelfRegistrationPayload
  ): Promise<{ message: string; data: PublicSubmissionResult }> {
    const response = await publicApi.post(
      `/public/self-registration/${encodeURIComponent(token)}`,
      payload
    );
    return response.data;
  },

  // Admin endpoints (authenticated)
  async getConfig(): Promise<SelfRegistrationConfig> {
    const response = await api.get('/self-registrations/config');
    return response.data.data;
  },

  async updateConfigActive(ativo: boolean): Promise<SelfRegistrationConfig> {
    const response = await api.patch('/self-registrations/config', { ativo });
    return response.data.data;
  },

  async regenerateToken(): Promise<SelfRegistrationConfig> {
    const response = await api.post('/self-registrations/config/regenerate-token');
    return response.data.data;
  },

  async getPendingCount(): Promise<number> {
    const response = await api.get('/self-registrations/pending-count');
    return response.data.data?.count ?? 0;
  },

  async listRequests(filters?: {
    status?: SelfRegistrationStatus;
    tipo?: SelfRegistrationType;
    search?: string;
  }): Promise<SelfRegistrationRequest[]> {
    const params: Record<string, string> = {};
    if (filters?.status) params.status = filters.status;
    if (filters?.tipo) params.tipo = filters.tipo;
    if (filters?.search) params.search = filters.search;

    const response = await api.get('/self-registrations', { params });
    return response.data.data;
  },

  async approveRequest(
    id: number,
    overrides?: ApproveSelfRegistrationPayload
  ): Promise<{ solicitacao: SelfRegistrationRequest; participanteId: number }> {
    const response = await api.post(`/self-registrations/${id}/approve`, overrides ?? {});
    return response.data.data;
  },

  async rejectRequest(
    id: number,
    motivo_rejeicao?: string
  ): Promise<SelfRegistrationRequest> {
    const response = await api.post(`/self-registrations/${id}/reject`, {
      motivo_rejeicao,
    });
    return response.data.data;
  },

  async deleteRequest(id: number): Promise<void> {
    await api.delete(`/self-registrations/${id}`);
  },
};
