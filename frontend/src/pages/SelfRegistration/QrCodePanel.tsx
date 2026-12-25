import React, { useState, useEffect, useMemo } from 'react';
import QRCode from 'qrcode';
import {
  Copy,
  ExternalLink,
  Printer,
  RefreshCw,
  QrCode,
} from 'lucide-react';
import { Card } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { ToggleSwitch } from '../../components/common/ToggleSwitch';
import { ConfirmDialog } from '../../components/feedback/ConfirmDialog';
import { useToast } from '../../hooks/useToast';
import type { SelfRegistrationConfig } from '../../types';

export interface QrCodePanelProps {
  config: SelfRegistrationConfig;
  isUpdatingConfig: boolean;
  onToggleActive: (nextActive: boolean) => Promise<void>;
  onRegenerateToken: () => Promise<void>;
}

export const QrCodePanel: React.FC<QrCodePanelProps> = ({
  config,
  isUpdatingConfig,
  onToggleActive,
  onRegenerateToken,
}) => {
  const { success, error } = useToast();
  const [origin, setOrigin] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [confirmRegenerateOpen, setConfirmRegenerateOpen] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setOrigin(window.location.origin);
    }
  }, []);

  const registrationUrl = useMemo(() => {
    const basePath = `/cadastro/${config.token}`;
    return origin ? `${origin}${basePath}` : basePath;
  }, [origin, config.token]);

  useEffect(() => {
    let mounted = true;
    const generate = async () => {
      try {
        const url = await QRCode.toDataURL(registrationUrl, {
          width: 320,
          margin: 2,
          color: { dark: '#111827', light: '#FFFFFF' },
        });
        if (mounted) {
          setQrDataUrl(url);
        }
      } catch {
        if (mounted) {
          setQrDataUrl('');
        }
      }
    };

    void generate();
    return () => {
      mounted = false;
    };
  }, [registrationUrl]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(registrationUrl);
      success('Link copiado!', 'O link de autocadastro foi copiado para a área de transferência.');
    } catch {
      error('Falha ao copiar', 'Não foi possível copiar o link automaticamente.');
    }
  };

  const handlePrintPoster = async () => {
    try {
      const highRes = await QRCode.toDataURL(registrationUrl, {
        width: 600,
        margin: 2,
        color: { dark: '#111827', light: '#FFFFFF' },
      });
      const logoUrl = origin ? `${origin}/logo_pernas_solidarias.png` : '/logo_pernas_solidarias.png';
      const printWindow = window.open('', '_blank', 'width=800,height=900');
      if (!printWindow) {
        error('Impressão bloqueada', 'Permita pop-ups neste site para imprimir o cartaz.');
        return;
      }

      const subtitle = 'Cadastro de Cadeirantes e Condutores';
      printWindow.document.open();
      printWindow.document.write(`<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>Cartaz QR Code - Pernas Solidárias</title>
  <style>
    @page { size: A4; margin: 16mm; }
    body {
      font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: 90vh;
      text-align: center;
      color: #111827;
      margin: 0;
    }
    .card {
      border: 4px solid #166534;
      border-radius: 24px;
      padding: 40px 36px;
      max-width: 560px;
      width: 100%;
    }
    .logo { width: 110px; height: 110px; object-fit: contain; margin-bottom: 12px; }
    h1 { font-size: 28px; margin: 8px 0 6px; color: #166534; }
    .subtitle { font-size: 16px; font-weight: 600; color: #374151; margin-bottom: 24px; }
    .qr { width: 320px; height: 320px; border: 2px solid #E5E7EB; border-radius: 16px; padding: 12px; background: #fff; }
    .cta { font-size: 20px; font-weight: 700; margin-top: 24px; color: #111827; }
  </style>
</head>
<body>
  <div class="card">
    <img class="logo" src="${logoUrl}" alt="Pernas Solidárias" />
    <h1>Cadastro de Participantes — Pernas Solidárias</h1>
    <p class="subtitle">${subtitle}</p>
    <img class="qr" src="${highRes}" alt="QR Code de Cadastro" />
    <p class="cta">Aponte a câmera do celular para o QR Code</p>
  </div>
  <script>
    window.onload = function() { window.print(); };
  </script>
</body>
</html>`);
      printWindow.document.close();
    } catch {
      error('Erro ao imprimir', 'Não foi possível preparar o cartaz para impressão.');
    }
  };

  const handleConfirmRegenerate = async () => {
    setConfirmRegenerateOpen(false);
    await onRegenerateToken();
  };

  return (
    <>
      <Card className="p-6">
        <div className="flex flex-col lg:flex-row gap-6 items-start">
          {/* QR Preview */}
          <div className="flex flex-col items-center gap-3 w-full lg:w-auto shrink-0">
            <div className="w-56 h-56 rounded-2xl border-2 border-[#166534]/30 dark:border-emerald-700/60 bg-white p-3 flex items-center justify-center shadow-xs">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="QR Code de autocadastro"
                  className="w-full h-full object-contain"
                />
              ) : (
                <QrCode className="w-16 h-16 text-slate-300" />
              )}
            </div>
            <Badge variant={config.ativo ? 'success' : 'warning'} size="md">
              {config.ativo ? 'Aberto para cadastros' : 'Fechado'}
            </Badge>
          </div>

          {/* Controls */}
          <div className="flex-1 w-full space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 className="text-lg font-bold text-black dark:text-white">
                  Controle do QR Code e Formulário Público
                </h2>
                <p className="text-xs text-[#7C7C7C] dark:text-slate-400 mt-0.5">
                  Compartilhe o QR Code ou o link para que participantes enviem suas solicitações de cadastro.
                </p>
              </div>
              <ToggleSwitch
                checked={config.ativo}
                disabled={isUpdatingConfig}
                onChange={(checked) => {
                  void onToggleActive(checked);
                }}
                label={config.ativo ? 'Formulário Ativo' : 'Formulário Pausado'}
              />
            </div>

            {/* Link display */}
            <div className="space-y-2">
              <span className="block text-xs font-bold uppercase tracking-wider text-[#525252] dark:text-slate-400">
                Link para o formulário público
              </span>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
                <span className="font-mono text-xs text-black dark:text-slate-200 truncate">
                  {registrationUrl}
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleCopyLink}
                  leftIcon={<Copy className="w-3.5 h-3.5" />}
                >
                  Copiar
                </Button>
              </div>
            </div>

            {/* Actions */}
            <div className="flex flex-wrap gap-2.5 pt-1">
              <a
                href={registrationUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 text-xs px-3 py-1.5 rounded-xl font-medium border border-black/50 dark:border-slate-700 bg-white dark:bg-slate-900 text-black dark:text-slate-200 hover:bg-[#16A34A] hover:text-white transition-all"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Abrir Formulário
              </a>

              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={handlePrintPoster}
                leftIcon={<Printer className="w-3.5 h-3.5" />}
              >
                Imprimir Cartaz
              </Button>

              <Button
                type="button"
                variant="danger"
                size="sm"
                disabled={isUpdatingConfig}
                onClick={() => setConfirmRegenerateOpen(true)}
                leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
              >
                Gerar Novo Link
              </Button>
            </div>
          </div>
        </div>
      </Card>

      <ConfirmDialog
        isOpen={confirmRegenerateOpen}
        onClose={() => setConfirmRegenerateOpen(false)}
        onConfirm={handleConfirmRegenerate}
        title="Gerar Novo Link e QR Code"
        message="Ao gerar um novo link, todos os QR Codes e links compartilhados anteriormente deixarão de funcionar imediatamente. Deseja continuar?"
        confirmText="Gerar Novo Link"
        variant="warning"
        isLoading={isUpdatingConfig}
      />
    </>
  );
};
