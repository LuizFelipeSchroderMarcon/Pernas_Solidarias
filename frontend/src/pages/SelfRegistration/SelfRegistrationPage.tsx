import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Search,
  Check,
  X,
  Eye,
  Trash2,
  Armchair,
  Inbox,
  CheckCircle2,
  XCircle,
  Clock,
  Phone,
} from 'lucide-react';
import { PageHeader } from '../../components/common/PageHeader';
import { Card } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { Select } from '../../components/common/Select';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { Spinner } from '../../components/common/Spinner';
import { EmptyState } from '../../components/common/EmptyState';
import { ConfirmDialog } from '../../components/feedback/ConfirmDialog';
import { QrCodePanel } from './QrCodePanel';
import { ReviewRegistrationModal } from './ReviewRegistrationModal';
import { selfRegistrationService } from '../../services/selfRegistrationService';
import { mensagemDeErro } from '../../services/apiError';
import { formatCPF, formatDate, formatPhone } from '../../utils/formatters';
import { useToast } from '../../hooks/useToast';
import type {
  ApproveSelfRegistrationPayload,
  SelfRegistrationConfig,
  SelfRegistrationRequest,
  SelfRegistrationStatus,
  SelfRegistrationType,
} from '../../types';

type TipoFilter = 'todos' | SelfRegistrationType;

export const SelfRegistrationPage: React.FC = () => {
  const { success, error } = useToast();

  const [config, setConfig] = useState<SelfRegistrationConfig | null>(null);
  const [requests, setRequests] = useState<SelfRegistrationRequest[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdatingConfig, setIsUpdatingConfig] = useState(false);

  const [activeTab, setActiveTab] = useState<SelfRegistrationStatus>('PENDENTE');
  const [searchTerm, setSearchTerm] = useState('');
  const [tipoFilter, setTipoFilter] = useState<TipoFilter>('todos');

  // Review / Reject / Delete modals
  const [reviewingRequest, setReviewingRequest] = useState<SelfRegistrationRequest | null>(null);
  const [isActionLoading, setIsActionLoading] = useState(false);

  const [rejectingRequest, setRejectingRequest] = useState<SelfRegistrationRequest | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const [deletingId, setDeletingId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    try {
      setIsLoading(true);
      const [cfg, reqs] = await Promise.all([
        selfRegistrationService.getConfig(),
        selfRegistrationService.listRequests(),
      ]);
      setConfig(cfg);
      setRequests(reqs);
    } catch (err: unknown) {
      error('Erro ao carregar', mensagemDeErro(err, 'Não foi possível carregar os dados de autocadastro.'));
    } finally {
      setIsLoading(false);
    }
  }, [error]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const counts = useMemo(() => {
    let pendente = 0;
    let aprovado = 0;
    let rejeitado = 0;
    for (const item of requests) {
      if (item.status === 'PENDENTE') pendente += 1;
      else if (item.status === 'APROVADO') aprovado += 1;
      else if (item.status === 'REJEITADO') rejeitado += 1;
    }
    return { pendente, aprovado, rejeitado };
  }, [requests]);

  const filteredRequests = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    const queryDigits = query.replace(/\D/g, '');

    return requests.filter((item) => {
      if (item.status !== activeTab) return false;
      if (tipoFilter !== 'todos' && item.tipo !== tipoFilter) return false;
      if (!query) return true;

      const matchName = item.nome.toLowerCase().includes(query);
      const matchCpf = queryDigits.length > 0 && item.cpf.includes(queryDigits);
      const matchPhone = queryDigits.length > 0 && item.telefone.includes(queryDigits);
      return matchName || matchCpf || matchPhone;
    });
  }, [requests, activeTab, tipoFilter, searchTerm]);

  const handleToggleActive = async (nextActive: boolean) => {
    try {
      setIsUpdatingConfig(true);
      const updated = await selfRegistrationService.updateConfigActive(nextActive);
      setConfig(updated);
      success(
        nextActive ? 'Formulário aberto!' : 'Formulário pausado!',
        nextActive
          ? 'Novos cadastros via QR Code estão liberados.'
          : 'O formulário público foi pausado temporariamente.'
      );
    } catch (err: unknown) {
      error('Erro ao atualizar', mensagemDeErro(err, 'Não foi possível alterar o status do formulário.'));
    } finally {
      setIsUpdatingConfig(false);
    }
  };

  const handleRegenerateToken = async () => {
    try {
      setIsUpdatingConfig(true);
      const updated = await selfRegistrationService.regenerateToken();
      setConfig(updated);
      success('Novo link gerado!', 'O QR Code anterior foi invalidado.');
    } catch (err: unknown) {
      error('Erro ao gerar link', mensagemDeErro(err, 'Não foi possível gerar um novo link.'));
    } finally {
      setIsUpdatingConfig(false);
    }
  };

  const handleApprove = async (id: number, overrides?: ApproveSelfRegistrationPayload) => {
    try {
      setIsActionLoading(true);
      const result = await selfRegistrationService.approveRequest(id, overrides);
      setRequests((prev) =>
        prev.map((item) => (item.cd_solicitacao === id ? result.solicitacao : item))
      );
      setReviewingRequest(null);
      success(
        'Solicitação aprovada!',
        `${result.solicitacao.nome} foi cadastrado como ${
          result.solicitacao.tipo === 'cadeirante' ? 'cadeirante' : 'condutor'
        }.`
      );
    } catch (err: unknown) {
      error('Falha ao aprovar', mensagemDeErro(err, 'Não foi possível aprovar a solicitação.'));
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleOpenReject = (item: SelfRegistrationRequest) => {
    setReviewingRequest(null);
    setRejectingRequest(item);
    setRejectReason('');
  };

  const handleConfirmReject = async () => {
    if (!rejectingRequest) return;
    try {
      setIsActionLoading(true);
      const updated = await selfRegistrationService.rejectRequest(
        rejectingRequest.cd_solicitacao,
        rejectReason
      );
      setRequests((prev) =>
        prev.map((item) =>
          item.cd_solicitacao === rejectingRequest.cd_solicitacao ? updated : item
        )
      );
      setRejectingRequest(null);
      setRejectReason('');
      success('Solicitação rejeitada', 'O registro foi movido para a aba Rejeitados.');
    } catch (err: unknown) {
      error('Falha ao rejeitar', mensagemDeErro(err, 'Não foi possível rejeitar a solicitação.'));
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingId) return;
    try {
      setIsActionLoading(true);
      await selfRegistrationService.deleteRequest(deletingId);
      setRequests((prev) => prev.filter((item) => item.cd_solicitacao !== deletingId));
      setDeletingId(null);
      success('Removido', 'Solicitação removida com sucesso.');
    } catch (err: unknown) {
      error('Falha ao remover', mensagemDeErro(err, 'Não foi possível excluir a solicitação.'));
    } finally {
      setIsActionLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Autocadastro via QR Code"
        description="Gerencie o QR Code público e aprove ou rejeite solicitações enviadas pelos participantes."
      />

      {isLoading ? (
        <Spinner text="Carregando configurações e solicitações..." className="py-12" />
      ) : (
        <>
          {config && (
            <QrCodePanel
              config={config}
              isUpdatingConfig={isUpdatingConfig}
              onToggleActive={handleToggleActive}
              onRegenerateToken={handleRegenerateToken}
            />
          )}

          {/* Status Tabs */}
          <div className="flex flex-wrap items-center gap-2 border-b border-[#B9B9B9] dark:border-slate-800 pb-px">
            <button
              type="button"
              onClick={() => setActiveTab('PENDENTE')}
              className={`flex items-center gap-2 px-5 py-3 text-sm font-bold border-b-2 transition-all cursor-pointer ${
                activeTab === 'PENDENTE'
                  ? 'border-[#166534] text-[#166534] dark:text-[#4ADE80] dark:border-[#4ADE80] bg-[#15803D]/15 dark:bg-[#15803D]/30 rounded-t-xl'
                  : 'border-transparent text-[#525252] dark:text-slate-400 hover:text-black dark:hover:text-white'
              }`}
            >
              <Clock className="w-4 h-4" />
              <span>Pendentes ({counts.pendente})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('APROVADO')}
              className={`flex items-center gap-2 px-5 py-3 text-sm font-bold border-b-2 transition-all cursor-pointer ${
                activeTab === 'APROVADO'
                  ? 'border-[#166534] text-[#166534] dark:text-[#4ADE80] dark:border-[#4ADE80] bg-[#15803D]/15 dark:bg-[#15803D]/30 rounded-t-xl'
                  : 'border-transparent text-[#525252] dark:text-slate-400 hover:text-black dark:hover:text-white'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Aprovados ({counts.aprovado})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('REJEITADO')}
              className={`flex items-center gap-2 px-5 py-3 text-sm font-bold border-b-2 transition-all cursor-pointer ${
                activeTab === 'REJEITADO'
                  ? 'border-[#166534] text-[#166534] dark:text-[#4ADE80] dark:border-[#4ADE80] bg-[#15803D]/15 dark:bg-[#15803D]/30 rounded-t-xl'
                  : 'border-transparent text-[#525252] dark:text-slate-400 hover:text-black dark:hover:text-white'
              }`}
            >
              <XCircle className="w-4 h-4" />
              <span>Rejeitados ({counts.rejeitado})</span>
            </button>
          </div>

          {/* Search & Type Filter */}
          <Card className="p-4">
            <div className="flex flex-col md:flex-row items-center gap-4">
              <div className="flex-1 w-full">
                <Input
                  placeholder="Buscar por nome, CPF ou telefone..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  leftIcon={<Search className="w-4 h-4 text-slate-400" />}
                  className="bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700"
                />
              </div>

              <div className="w-full md:w-52">
                <Select
                  aria-label="Filtrar por perfil"
                  value={tipoFilter}
                  onChange={(e) => setTipoFilter(e.target.value as TipoFilter)}
                  options={[
                    { value: 'todos', label: 'Todos os Perfis' },
                    { value: 'cadeirante', label: 'Cadeirante' },
                    { value: 'condutor', label: 'Condutor' },
                  ]}
                />
              </div>
            </div>
          </Card>

          {/* Table */}
          <Card className="p-0 overflow-hidden">
            {filteredRequests.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm text-black dark:text-slate-100">
                  <thead className="bg-slate-100/90 dark:bg-slate-800 text-xs uppercase tracking-wider text-slate-800 dark:text-slate-200 font-bold border-b border-slate-200 dark:border-slate-700">
                    <tr>
                      <th className="px-6 py-4">Nome</th>
                      <th className="px-6 py-4">Perfil</th>
                      <th className="px-6 py-4">CPF</th>
                      <th className="px-6 py-4">Telefone</th>
                      <th className="px-6 py-4">Camiseta</th>
                      <th className="px-6 py-4">Enviado em</th>
                      {activeTab !== 'PENDENTE' && (
                        <th className="px-6 py-4">
                          {activeTab === 'REJEITADO' ? 'Motivo' : 'Status'}
                        </th>
                      )}
                      <th className="px-6 py-4 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {filteredRequests.map((item) => (
                      <tr
                        key={item.cd_solicitacao}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                      >
                        <td className="px-6 py-4 font-bold text-black dark:text-white">
                          {item.nome}
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge
                              variant={item.tipo === 'cadeirante' ? 'primary' : 'info'}
                              size="sm"
                            >
                              {item.tipo === 'cadeirante' ? 'Cadeirante' : 'Condutor'}
                            </Badge>
                            {item.tipo === 'cadeirante' && item.possui_cadeira_propria && (
                              <Badge variant="success" size="sm" className="gap-1">
                                <Armchair className="w-3 h-3" /> Própria
                              </Badge>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-4 font-mono text-xs font-medium">
                          {formatCPF(item.cpf)}
                        </td>
                        <td className="px-6 py-4">
                          <a
                            href={`tel:${item.telefone}`}
                            className="inline-flex items-center gap-1.5 font-mono text-xs font-medium hover:text-[#166534] dark:hover:text-[#4ADE80] hover:underline"
                          >
                            <Phone className="w-3.5 h-3.5 text-[#166534] dark:text-[#4ADE80]" />
                            <span>{formatPhone(item.telefone)}</span>
                          </a>
                        </td>
                        <td className="px-6 py-4">
                          <Badge variant="neutral" size="sm">
                            {item.tam_camisa}
                          </Badge>
                        </td>
                        <td className="px-6 py-4 text-xs text-[#525252] dark:text-slate-400">
                          {formatDate(item.created_at)}
                        </td>
                        {activeTab !== 'PENDENTE' && (
                          <td className="px-6 py-4 text-xs">
                            {activeTab === 'REJEITADO' ? (
                              <span className="text-[#525252] dark:text-slate-400">
                                {item.motivo_rejeicao || 'Não informado'}
                              </span>
                            ) : (
                              <Badge variant="success" size="sm">
                                Aprovado
                              </Badge>
                            )}
                          </td>
                        )}
                        <td className="px-6 py-4 text-right">
                          {activeTab === 'PENDENTE' ? (
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                type="button"
                                variant="success"
                                size="sm"
                                disabled={isActionLoading}
                                onClick={() => void handleApprove(item.cd_solicitacao)}
                                leftIcon={<Check className="w-3.5 h-3.5" />}
                              >
                                Aprovar
                              </Button>
                              <button
                                type="button"
                                onClick={() => setReviewingRequest(item)}
                                className="p-1.5 text-[#525252] dark:text-slate-400 hover:text-[#166534] dark:hover:text-[#4ADE80] rounded-lg hover:bg-[#16A34A]/20 transition-colors cursor-pointer"
                                title="Revisar e editar antes de aprovar"
                                aria-label="Revisar"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenReject(item)}
                                className="p-1.5 text-[#525252] dark:text-slate-400 hover:text-[#F51414] dark:hover:text-red-400 rounded-lg hover:bg-[#F51414]/15 transition-colors cursor-pointer"
                                title="Rejeitar solicitação"
                                aria-label="Rejeitar"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setDeletingId(item.cd_solicitacao)}
                              className="p-1.5 text-[#525252] dark:text-slate-400 hover:text-[#F51414] dark:hover:text-red-400 rounded-lg hover:bg-[#F51414]/15 transition-colors cursor-pointer"
                              title="Excluir solicitação"
                              aria-label="Excluir"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState
                icon={<Inbox className="w-8 h-8" />}
                title={
                  activeTab === 'PENDENTE'
                    ? 'Nenhuma solicitação pendente'
                    : activeTab === 'APROVADO'
                    ? 'Nenhuma solicitação aprovada'
                    : 'Nenhuma solicitação rejeitada'
                }
                description={
                  activeTab === 'PENDENTE'
                    ? 'Quando alguém se cadastrar pelo QR Code, a solicitação aparecerá aqui para aprovação.'
                    : 'Nenhum registro encontrado para os filtros atuais.'
                }
              />
            )}
          </Card>
        </>
      )}

      {/* Review Modal */}
      <ReviewRegistrationModal
        isOpen={Boolean(reviewingRequest)}
        request={reviewingRequest}
        isSubmitting={isActionLoading}
        onClose={() => setReviewingRequest(null)}
        onApprove={handleApprove}
        onReject={handleOpenReject}
      />

      {/* Reject Modal */}
      <Modal
        isOpen={Boolean(rejectingRequest)}
        onClose={() => setRejectingRequest(null)}
        title="Rejeitar Solicitação"
        subtitle={rejectingRequest ? `Participante: ${rejectingRequest.nome}` : undefined}
        maxWidth="md"
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setRejectingRequest(null)}
              disabled={isActionLoading}
            >
              Cancelar
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={handleConfirmReject}
              isLoading={isActionLoading}
            >
              Confirmar Rejeição
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-[#525252] dark:text-slate-300">
            Deseja rejeitar esta solicitação de cadastro? Você pode informar um motivo opcional para registro interno.
          </p>
          <div className="space-y-1.5">
            <label
              htmlFor="rejectReason"
              className="block text-sm font-semibold text-black dark:text-slate-200"
            >
              Motivo da rejeição (opcional)
            </label>
            <textarea
              id="rejectReason"
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Ex.: Dados incompletos ou CPF incorreto"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-black dark:text-white focus:outline-none focus:ring-2 focus:ring-[#166534]"
            />
          </div>
        </div>
      </Modal>

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={deletingId !== null}
        onClose={() => setDeletingId(null)}
        onConfirm={handleConfirmDelete}
        title="Excluir Solicitação"
        message="Tem certeza que deseja excluir este registro de solicitação? Esta ação não afeta participantes já aprovados."
        confirmText="Excluir"
        variant="danger"
        isLoading={isActionLoading}
      />
    </div>
  );
};
