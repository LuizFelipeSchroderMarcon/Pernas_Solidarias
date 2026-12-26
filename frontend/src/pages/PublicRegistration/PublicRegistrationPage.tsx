import React, { useState, useEffect } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import {
  Users,
  UserCheck,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Sun,
  Moon,
  Send,
  PlusCircle,
} from 'lucide-react';
import { useTheme } from '../../hooks/useTheme';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { Select } from '../../components/common/Select';
import { Spinner } from '../../components/common/Spinner';
import { SHIRT_SIZE_OPTIONS } from '../../constants/shirtSizes';
import {
  cleanDigits,
  formatCPF,
  formatPhone,
  isValidCPF,
} from '../../utils/formatters';
import {
  selfRegistrationService,
} from '../../services/selfRegistrationService';
import { mensagemDeErro } from '../../services/apiError';
import type {
  PublicSelfRegistrationStatus,
  SelfRegistrationType,
} from '../../types';

function resolveInitialTipo(param: string | null): SelfRegistrationType {
  return param === 'condutor' ? 'condutor' : 'cadeirante';
}

function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export const PublicRegistrationPage: React.FC = () => {
  const { token = '' } = useParams<{ token: string }>();
  const [searchParams] = useSearchParams();
  const { isDark, toggleTheme } = useTheme();

  const initialTipo = resolveInitialTipo(searchParams.get('tipo'));

  const [statusLoading, setStatusLoading] = useState(true);
  const [formStatus, setFormStatus] = useState<PublicSelfRegistrationStatus | null>(null);
  const [statusError, setStatusError] = useState('');

  // Form state
  const [tipo, setTipo] = useState<SelfRegistrationType>(initialTipo);
  const [nome, setNome] = useState('');
  const [cpf, setCpf] = useState('');
  const [telefone, setTelefone] = useState('');
  const [dataNascimento, setDataNascimento] = useState('');
  const [sexo, setSexo] = useState('Masculino');
  const [tamCamisa, setTamCamisa] = useState('M');
  const [possuiCadeiraPropria, setPossuiCadeiraPropria] = useState(false);
  const [lgpdAceito, setLgpdAceito] = useState(false);
  const [website, setWebsite] = useState('');

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [submittedInfo, setSubmittedInfo] = useState<{
    nome: string;
    tipo: SelfRegistrationType;
  } | null>(null);

  useEffect(() => {
    const tipoParam = searchParams.get('tipo');
    if (tipoParam === 'cadeirante' || tipoParam === 'condutor') {
      setTipo(tipoParam);
    }
  }, [searchParams]);

  useEffect(() => {
    let active = true;

    const loadStatus = async () => {
      if (!token) {
        if (active) {
          setFormStatus({ valid: false, active: false, reason: 'INVALID_TOKEN' });
          setStatusLoading(false);
        }
        return;
      }

      try {
        setStatusLoading(true);
        setStatusError('');
        const data = await selfRegistrationService.getPublicStatus(token);
        if (active) {
          setFormStatus(data);
        }
      } catch (err: unknown) {
        if (active) {
          setStatusError(
            mensagemDeErro(err, 'Não foi possível verificar a disponibilidade do formulário.')
          );
        }
      } finally {
        if (active) {
          setStatusLoading(false);
        }
      }
    };

    void loadStatus();
    return () => {
      active = false;
    };
  }, [token]);

  const validate = (): boolean => {
    const errs: Record<string, string> = {};

    const trimmedName = nome.trim();
    if (trimmedName.length < 3) {
      errs.nome = 'Informe seu nome completo (mínimo de 3 caracteres).';
    }

    const digitsCpf = cleanDigits(cpf);
    if (!digitsCpf) {
      errs.cpf = 'O CPF é obrigatório.';
    } else if (!isValidCPF(digitsCpf)) {
      errs.cpf = 'Informe um CPF válido.';
    }

    const digitsPhone = cleanDigits(telefone);
    if (!digitsPhone) {
      errs.telefone = 'O telefone / WhatsApp é obrigatório.';
    } else if (digitsPhone.length < 10 || digitsPhone.length > 11) {
      errs.telefone = 'Informe um telefone válido com DDD (10 ou 11 dígitos).';
    }

    if (!dataNascimento) {
      errs.dataNascimento = 'A data de nascimento é obrigatória.';
    } else if (dataNascimento < '1900-01-01' || dataNascimento > getTodayDateString()) {
      errs.dataNascimento = 'Informe uma data de nascimento válida.';
    }

    if (!sexo) {
      errs.sexo = 'Selecione o sexo.';
    }

    if (!tamCamisa) {
      errs.tamCamisa = 'Selecione o tamanho da camiseta.';
    }

    if (!lgpdAceito) {
      errs.lgpdAceito = 'Você precisa concordar com o uso dos dados para concluir o cadastro.';
    }

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    if (!validate()) return;

    try {
      setIsSubmitting(true);
      await selfRegistrationService.submitPublicRegistration(token, {
        tipo,
        nome: nome.trim(),
        cpf: cleanDigits(cpf),
        telefone: cleanDigits(telefone),
        tam_camisa: tamCamisa,
        data_nascimento: dataNascimento,
        sexo,
        possui_cadeira_propria: tipo === 'cadeirante' ? possuiCadeiraPropria : false,
        lgpd_aceito: lgpdAceito,
        website,
      });

      setSubmittedInfo({ nome: nome.trim(), tipo });
    } catch (err: unknown) {
      setSubmitError(
        mensagemDeErro(err, 'Não foi possível enviar seu cadastro. Tente novamente.')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegisterAnother = () => {
    setSubmittedInfo(null);
    setTipo(initialTipo);
    setNome('');
    setCpf('');
    setTelefone('');
    setDataNascimento('');
    setSexo('Masculino');
    setTamCamisa('M');
    setPossuiCadeiraPropria(false);
    setLgpdAceito(false);
    setWebsite('');
    setFieldErrors({});
    setSubmitError('');
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 flex flex-col items-center justify-center p-4 py-10 transition-colors duration-300">
      <button
        type="button"
        onClick={toggleTheme}
        title={isDark ? 'Ativar modo claro' : 'Ativar modo escuro'}
        aria-label={isDark ? 'Ativar modo claro' : 'Ativar modo escuro'}
        className="fixed top-4 right-4 z-20 flex items-center gap-2 px-3 py-2 rounded-xl border border-[#B9B9B9] dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md text-black dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 shadow-xs transition-all duration-200 cursor-pointer"
      >
        {isDark ? (
          <>
            <Sun className="w-4 h-4 text-amber-400" />
            <span className="hidden sm:inline text-xs font-semibold">Modo Claro</span>
          </>
        ) : (
          <>
            <Moon className="w-4 h-4 text-indigo-600" />
            <span className="hidden sm:inline text-xs font-semibold">Modo Escuro</span>
          </>
        )}
      </button>

      <div className="w-full max-w-2xl relative z-10">
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-10 shadow-lg border border-[#C5C3C3] dark:border-slate-800">
          {/* Header with Logo */}
          <div className="text-center mb-7">
            <div className="inline-flex items-center justify-center mb-3">
              <img
                src="/logo_pernas_solidarias.png"
                alt="Logo Pernas Solidárias"
                className="w-20 h-20 object-contain"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-black dark:text-white tracking-tight">
              Pernas Solidárias
            </h1>
            <p className="text-sm text-[#525252] dark:text-slate-300 mt-1 font-medium">
              Formulário de Cadastro de Participantes
            </p>
          </div>

          {statusLoading ? (
            <Spinner text="Verificando disponibilidade do formulário..." className="py-12" />
          ) : statusError ? (
            <div className="text-center py-8 space-y-3">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                <AlertTriangle className="w-7 h-7" />
              </div>
              <h2 className="text-lg font-bold text-black dark:text-white">
                Erro ao carregar formulário
              </h2>
              <p className="text-sm text-[#525252] dark:text-slate-400 max-w-md mx-auto">
                {statusError}
              </p>
            </div>
          ) : formStatus && !formStatus.active ? (
            <div className="text-center py-8 space-y-3">
              <div
                className={`w-14 h-14 mx-auto rounded-2xl flex items-center justify-center ${
                  formStatus.reason === 'INVALID_TOKEN'
                    ? 'bg-[#F51414]/15 text-[#F51414] dark:text-red-400'
                    : 'bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400'
                }`}
              >
                {formStatus.reason === 'INVALID_TOKEN' ? (
                  <AlertTriangle className="w-7 h-7" />
                ) : (
                  <Lock className="w-7 h-7" />
                )}
              </div>
              <h2 className="text-lg font-bold text-black dark:text-white">
                {formStatus.reason === 'INVALID_TOKEN'
                  ? 'Link ou QR Code inválido'
                  : 'Inscrições temporariamente fechadas'}
              </h2>
              <p className="text-sm text-[#525252] dark:text-slate-400 max-w-md mx-auto">
                {formStatus.reason === 'INVALID_TOKEN'
                  ? 'Este link de autocadastro não é mais válido. Solicite o novo QR Code à coordenação do Pernas Solidárias.'
                  : 'O formulário de autocadastro está pausado no momento. Tente novamente mais tarde ou procure a coordenação do evento.'}
              </p>
            </div>
          ) : submittedInfo ? (
            <div className="text-center py-8 space-y-5">
              <div className="w-16 h-16 mx-auto rounded-full bg-[#22C55E]/20 text-[#166534] dark:text-[#4ADE80] flex items-center justify-center">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <div className="space-y-2">
                <h2 className="text-xl sm:text-2xl font-extrabold text-black dark:text-white">
                  Cadastro enviado!
                </h2>
                <p className="text-sm text-[#525252] dark:text-slate-300 max-w-md mx-auto">
                  Obrigado, <strong className="text-black dark:text-white">{submittedInfo.nome}</strong>!
                  Sua solicitação como{' '}
                  <strong className="text-[#166534] dark:text-[#4ADE80]">
                    {submittedInfo.tipo === 'cadeirante' ? 'Cadeirante' : 'Condutor (Voluntário)'}
                  </strong>{' '}
                  foi recebida e está aguardando aprovação da coordenação.
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-[#15803D]/10 dark:bg-emerald-950/40 border border-[#15803D]/30 dark:border-emerald-700/50 text-xs text-[#166534] dark:text-emerald-300 max-w-md mx-auto">
                Assim que seu cadastro for aprovado, você já estará apto a participar das duplas nos próximos eventos.
              </div>
              <Button
                type="button"
                variant="outline"
                size="md"
                onClick={handleRegisterAnother}
                leftIcon={<PlusCircle className="w-4 h-4" />}
              >
                Cadastrar outra pessoa
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
              {submitError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-[#F51414]/15 border border-[#F51414] text-black dark:text-rose-300 text-xs font-semibold"
                >
                  {submitError}
                </div>
              )}

              {/* Honeypot anti-bot */}
              <div className="sr-only" aria-hidden="true">
                <label htmlFor="website">Deixe este campo em branco</label>
                <input
                  id="website"
                  name="website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                />
              </div>

              {/* Profile Selector */}
              <div className="space-y-2">
                <span className="block text-sm font-semibold text-black dark:text-slate-200">
                  Como você deseja participar? <span className="text-[#FF0000]">*</span>
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setTipo('cadeirante')}
                    className={`flex items-center gap-3 p-4 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                      tipo === 'cadeirante'
                        ? 'border-[#166534] bg-[#15803D]/10 dark:bg-emerald-950/50 dark:border-[#4ADE80]'
                        : 'border-slate-200 dark:border-slate-700 hover:border-[#16A34A]/60'
                    }`}
                  >
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        tipo === 'cadeirante'
                          ? 'bg-[#166534] text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Users className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-black dark:text-white">
                        Cadeirante
                      </p>
                      <p className="text-xs text-[#525252] dark:text-slate-400">
                        Pessoa com deficiência
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTipo('condutor')}
                    className={`flex items-center gap-3 p-4 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                      tipo === 'condutor'
                        ? 'border-[#166534] bg-[#15803D]/10 dark:bg-emerald-950/50 dark:border-[#4ADE80]'
                        : 'border-slate-200 dark:border-slate-700 hover:border-[#16A34A]/60'
                    }`}
                  >
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        tipo === 'condutor'
                          ? 'bg-[#166534] text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <UserCheck className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-black dark:text-white">
                        Condutor (Voluntário)
                      </p>
                      <p className="text-xs text-[#525252] dark:text-slate-400">
                        Corredor voluntário
                      </p>
                    </div>
                  </button>
                </div>
              </div>

              <Input
                label="Nome Completo"
                placeholder="Digite seu nome completo"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                error={fieldErrors.nome}
                required
                disabled={isSubmitting}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="CPF"
                  placeholder="000.000.000-00"
                  inputMode="numeric"
                  value={cpf}
                  onChange={(e) => setCpf(formatCPF(e.target.value))}
                  maxLength={14}
                  error={fieldErrors.cpf}
                  required
                  disabled={isSubmitting}
                />

                <Input
                  label="Telefone / WhatsApp"
                  placeholder="(00) 00000-0000"
                  inputMode="tel"
                  value={telefone}
                  onChange={(e) => setTelefone(formatPhone(e.target.value))}
                  maxLength={15}
                  error={fieldErrors.telefone}
                  required
                  disabled={isSubmitting}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Data de Nascimento"
                  type="date"
                  value={dataNascimento}
                  onChange={(e) => setDataNascimento(e.target.value)}
                  error={fieldErrors.dataNascimento}
                  required
                  disabled={isSubmitting}
                />

                <Select
                  label="Sexo"
                  value={sexo}
                  onChange={(e) => setSexo(e.target.value)}
                  error={fieldErrors.sexo}
                  required
                  disabled={isSubmitting}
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
                error={fieldErrors.tamCamisa}
                required
                disabled={isSubmitting}
                options={SHIRT_SIZE_OPTIONS}
              />

              {tipo === 'cadeirante' && (
                <div className="flex items-start gap-3 p-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40">
                  <input
                    id="publicPossuiCadeira"
                    type="checkbox"
                    className="mt-0.5 w-4 h-4 accent-[#166534] rounded cursor-pointer"
                    checked={possuiCadeiraPropria}
                    onChange={(e) => setPossuiCadeiraPropria(e.target.checked)}
                    disabled={isSubmitting}
                  />
                  <div className="flex flex-col text-left flex-1">
                    <label
                      htmlFor="publicPossuiCadeira"
                      className="text-sm font-semibold text-black dark:text-white cursor-pointer"
                    >
                      Possui cadeira própria?
                    </label>
                    <span className="text-xs text-[#7C7C7C] dark:text-slate-400">
                      Marque caso possua seu próprio equipamento para participar das corridas.
                    </span>
                  </div>
                </div>
              )}

              {/* LGPD Consent */}
              <div className="space-y-1.5">
                <div
                  className={`flex items-start gap-3 p-4 rounded-xl border transition-colors ${
                    fieldErrors.lgpdAceito
                      ? 'border-[#F51414] bg-[#F51414]/5'
                      : 'border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40'
                  }`}
                >
                  <input
                    id="lgpdAceito"
                    type="checkbox"
                    className="mt-0.5 w-4 h-4 accent-[#166534] rounded cursor-pointer"
                    checked={lgpdAceito}
                    onChange={(e) => setLgpdAceito(e.target.checked)}
                    disabled={isSubmitting}
                  />
                  <label
                    htmlFor="lgpdAceito"
                    className="text-xs text-[#525252] dark:text-slate-300 leading-relaxed cursor-pointer"
                  >
                    Autorizo o projeto <strong className="text-black dark:text-white">Pernas Solidárias</strong>{' '}
                    a coletar e utilizar meus dados pessoais exclusivamente para fins de cadastro,
                    organização de eventos e formação de duplas, conforme a LGPD (Lei nº 13.709/2018).{' '}
                    <span className="text-[#FF0000] font-bold">*</span>
                  </label>
                </div>
                {fieldErrors.lgpdAceito && (
                  <p className="text-xs text-[#F51414] font-medium pl-1">
                    {fieldErrors.lgpdAceito}
                  </p>
                )}
              </div>

              <div className="pt-2">
                <Button
                  type="submit"
                  variant="success"
                  size="lg"
                  className="w-full font-bold text-white bg-[#15803D] hover:bg-[#166534] border-[#166534]"
                  isLoading={isSubmitting}
                  disabled={isSubmitting}
                  rightIcon={<Send className="w-4 h-4" />}
                >
                  Enviar Cadastro
                </Button>
              </div>

              <p className="text-xs font-semibold text-[#FF0000]">* Campo Obrigatório</p>
            </form>
          )}
        </div>

        <div className="text-center mt-6">
          <p className="text-xs text-[#7C7C7C] dark:text-slate-400 font-medium">
            Pernas Solidárias • Inclusão e Solidariedade
          </p>
        </div>
      </div>
    </div>
  );
};
