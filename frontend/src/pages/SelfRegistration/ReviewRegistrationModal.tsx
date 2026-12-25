import React, { useState, useEffect } from 'react';
import { Modal } from '../../components/common/Modal';
import { Input } from '../../components/common/Input';
import { Select } from '../../components/common/Select';
import { Button } from '../../components/common/Button';
import { SHIRT_SIZE_OPTIONS } from '../../constants/shirtSizes';
import {
  cleanDigits,
  formatCPF,
  formatPhone,
  isValidCPF,
  toInputDateFormat,
} from '../../utils/formatters';
import type {
  ApproveSelfRegistrationPayload,
  SelfRegistrationRequest,
  SelfRegistrationType,
} from '../../types';

export interface ReviewRegistrationModalProps {
  isOpen: boolean;
  request: SelfRegistrationRequest | null;
  isSubmitting: boolean;
  onClose: () => void;
  onApprove: (id: number, overrides: ApproveSelfRegistrationPayload) => Promise<void>;
  onReject: (request: SelfRegistrationRequest) => void;
}

export const ReviewRegistrationModal: React.FC<ReviewRegistrationModalProps> = ({
  isOpen,
  request,
  isSubmitting,
  onClose,
  onApprove,
  onReject,
}) => {
  const [tipo, setTipo] = useState<SelfRegistrationType>(request?.tipo ?? 'cadeirante');
  const [nome, setNome] = useState(request?.nome ?? '');
  const [cpf, setCpf] = useState(request ? formatCPF(request.cpf) : '');
  const [telefone, setTelefone] = useState(request ? formatPhone(request.telefone) : '');
  const [dataNascimento, setDataNascimento] = useState(
    request ? toInputDateFormat(request.data_nascimento) : ''
  );
  const [sexo, setSexo] = useState(request?.sexo || 'Masculino');
  const [tamCamisa, setTamCamisa] = useState(request?.tam_camisa || 'M');
  const [possuiCadeiraPropria, setPossuiCadeiraPropria] = useState(
    Boolean(request?.possui_cadeira_propria)
  );
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (request) {
      setTipo(request.tipo);
      setNome(request.nome);
      setCpf(formatCPF(request.cpf));
      setTelefone(formatPhone(request.telefone));
      setDataNascimento(toInputDateFormat(request.data_nascimento));
      setSexo(request.sexo || 'Masculino');
      setTamCamisa(request.tam_camisa || 'M');
      setPossuiCadeiraPropria(Boolean(request.possui_cadeira_propria));
      setErrors({});
    }
  }, [request, isOpen]);

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (nome.trim().length < 3) errs.nome = 'O nome completo deve ter ao menos 3 caracteres.';

    const rawCpf = cleanDigits(cpf);
    if (!isValidCPF(rawCpf)) errs.cpf = 'Informe um CPF válido.';

    const rawPhone = cleanDigits(telefone);
    if (rawPhone.length < 10 || rawPhone.length > 11) {
      errs.telefone = 'Informe um telefone válido com DDD.';
    }

    if (!dataNascimento) errs.dataNascimento = 'A data de nascimento é obrigatória.';
    if (!sexo) errs.sexo = 'Selecione o sexo.';
    if (!tamCamisa) errs.tamCamisa = 'Selecione o tamanho da camiseta.';

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSaveAndApprove = async () => {
    if (!request || !validate()) return;

    await onApprove(request.cd_solicitacao, {
      tipo,
      nome: nome.trim(),
      cpf: cleanDigits(cpf),
      telefone: cleanDigits(telefone),
      data_nascimento: dataNascimento,
      sexo,
      tam_camisa: tamCamisa,
      possui_cadeira_propria: tipo === 'cadeirante' ? possuiCadeiraPropria : false,
    });
  };

  return (
    <Modal
      isOpen={isOpen && Boolean(request)}
      onClose={onClose}
      title="Revisar Solicitação de Cadastro"
      subtitle="Confira e corrija os dados antes de aprovar o participante"
      maxWidth="xl"
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          {request && (
            <Button
              variant="danger"
              size="sm"
              onClick={() => onReject(request)}
              disabled={isSubmitting}
            >
              Rejeitar
            </Button>
          )}
          <Button
            variant="primary"
            size="sm"
            onClick={handleSaveAndApprove}
            isLoading={isSubmitting}
          >
            Salvar e Aprovar
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Select
          label="Perfil"
          value={tipo}
          onChange={(e) => setTipo(e.target.value as SelfRegistrationType)}
          required
          options={[
            { value: 'cadeirante', label: 'Cadeirante' },
            { value: 'condutor', label: 'Condutor (Voluntário)' },
          ]}
        />

        <Input
          label="Nome Completo"
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          error={errors.nome}
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="CPF"
            value={cpf}
            onChange={(e) => setCpf(formatCPF(e.target.value))}
            maxLength={14}
            error={errors.cpf}
            required
          />

          <Input
            label="Telefone / WhatsApp"
            value={telefone}
            onChange={(e) => setTelefone(formatPhone(e.target.value))}
            maxLength={15}
            error={errors.telefone}
            required
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Data de Nascimento"
            type="date"
            value={dataNascimento}
            onChange={(e) => setDataNascimento(e.target.value)}
            error={errors.dataNascimento}
            required
          />

          <Select
            label="Sexo"
            value={sexo}
            onChange={(e) => setSexo(e.target.value)}
            error={errors.sexo}
            required
            options={[
              { value: 'Masculino', label: 'Masculino' },
              { value: 'Feminino', label: 'Feminino' },
              { value: 'Outro', label: 'Outro' },
            ]}
          />
        </div>

        <Select
          label="Tamanho de Camiseta"
          value={tamCamisa}
          onChange={(e) => setTamCamisa(e.target.value)}
          error={errors.tamCamisa}
          required
          options={SHIRT_SIZE_OPTIONS}
        />

        {tipo === 'cadeirante' && (
          <div className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-300 dark:border-slate-700">
            <input
              id="reviewPossuiCadeira"
              type="checkbox"
              className="w-4 h-4 accent-[#166534] rounded cursor-pointer"
              checked={possuiCadeiraPropria}
              onChange={(e) => setPossuiCadeiraPropria(e.target.checked)}
            />
            <label
              htmlFor="reviewPossuiCadeira"
              className="text-sm font-semibold text-black dark:text-white cursor-pointer"
            >
              Possui cadeira própria?
            </label>
          </div>
        )}
      </div>
    </Modal>
  );
};
