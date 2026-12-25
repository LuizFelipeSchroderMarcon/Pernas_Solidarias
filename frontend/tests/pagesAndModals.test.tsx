import { describe, it, expect, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { LoginPage } from '../src/pages/Auth/LoginPage';
import { MainLayout } from '../src/components/layout/MainLayout';
import { EventModal } from '../src/pages/Events/EventModal';
import { HistoryPage } from '../src/pages/History/HistoryPage';
import { HistoryPairsModal } from '../src/pages/History/HistoryPairsModal';
import { CreatePairModal } from '../src/pages/PairFormation/CreatePairModal';
import { EditPairModal } from '../src/pages/PairFormation/EditPairModal';
import { ParticipantModal } from '../src/pages/Participants/ParticipantModal';
import { DashboardPage } from '../src/pages/Dashboard/DashboardPage';
import { PublicRegistrationPage } from '../src/pages/PublicRegistration/PublicRegistrationPage';
import { SelfRegistrationPage } from '../src/pages/SelfRegistration/SelfRegistrationPage';
import { QrCodePanel } from '../src/pages/SelfRegistration/QrCodePanel';
import { ReviewRegistrationModal } from '../src/pages/SelfRegistration/ReviewRegistrationModal';
import { ThemeProvider } from '../src/context/ThemeContext';
import { ToastProvider } from '../src/context/ToastContext';

// Mocks para hooks e serviços externos
vi.mock('../src/hooks/useAuth', () => ({
  useAuth: () => ({
    user: null,
    login: vi.fn(),
    logout: vi.fn(),
    isAuthenticated: false,
    isLoading: false,
  }),
}));

vi.mock('../src/hooks/useToast', () => ({
  useToast: () => ({
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  }),
}));

vi.mock('../src/hooks/useTheme', () => ({
  useTheme: () => ({
    theme: 'light',
    isDark: false,
    toggleTheme: vi.fn(),
    setTheme: vi.fn(),
  }),
}));

vi.mock('../src/services/eventService', () => ({
  eventService: {
    getEvents: vi.fn().mockResolvedValue([]),
    createEvent: vi.fn(),
    updateEvent: vi.fn(),
  },
}));

vi.mock('../src/services/participantService', () => ({
  participantService: {
    getCadeirantes: vi.fn().mockResolvedValue([]),
    getCondutores: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock('../src/services/pairService', () => ({
  pairService: {
    listByEvent: vi.fn().mockResolvedValue([]),
    createPair: vi.fn(),
    updatePair: vi.fn(),
  },
}));

vi.mock('../src/services/selfRegistrationService', () => ({
  selfRegistrationService: {
    getPublicStatus: vi.fn().mockResolvedValue({ valid: true, active: true, reason: null }),
    submitPublicRegistration: vi.fn(),
    getConfig: vi.fn().mockResolvedValue({ id: 1, ativo: true, token: 'tok123' }),
    updateConfigActive: vi.fn(),
    regenerateToken: vi.fn(),
    getPendingCount: vi.fn().mockResolvedValue(0),
    listRequests: vi.fn().mockResolvedValue([]),
    approveRequest: vi.fn(),
    rejectRequest: vi.fn(),
    deleteRequest: vi.fn(),
  },
}));

describe('Pages and Specialized Modals (SSR Tests)', () => {
  it('deve renderizar a LoginPage com campos de email, senha e botão de entrar', () => {
    const html = renderToString(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    );

    expect(html).toContain('Pernas Solidárias');
    expect(html).toContain('Sistema de Gerenciamento');
    expect(html).toContain('Login:');
    expect(html).toContain('Senha:');
  });

  it('deve renderizar o MainLayout com navegação e área de conteúdo', () => {
    const html = renderToString(
      <MemoryRouter>
        <MainLayout />
      </MemoryRouter>
    );

    expect(html).toContain('Pernas Solidárias');
    expect(html).toContain('Início');
    expect(html).toContain('Participantes');
  });

  it('deve renderizar EventModal em modo de criação', () => {
    const html = renderToString(
      <EventModal
        isOpen={true}
        onClose={() => {}}
        onSuccess={() => {}}
      />
    );

    expect(html).toContain('Novo Evento de Corrida');
    expect(html).toContain('Nome do Evento');
    expect(html).toContain('Cadastrar');
  });

  it('deve renderizar EventModal em modo de edição com dados pré-preenchidos', () => {
    const event = {
      cd_evento: 1,
      nm_evento: 'Corrida de Rua Joinville 2026',
      dt_evento: '2026-12-10T00:00:00.000Z',
    };

    const html = renderToString(
      <EventModal
        isOpen={true}
        onClose={() => {}}
        event={event}
        onSuccess={() => {}}
      />
    );

    expect(html).toContain('Editar Evento');
    expect(html).toContain('Salvar Alterações');
  });

  it('deve renderizar HistoryPage no estado inicial de carregamento', () => {
    const html = renderToString(
      <MemoryRouter>
        <HistoryPage />
      </MemoryRouter>
    );

    expect(html).toContain('Histórico de Participações');
    expect(html).toContain('Filtros de Pesquisa');
    expect(html).toContain('Carregando dados históricos...');
  });

  it('deve renderizar HistoryPairsModal com dados do evento selecionado', () => {
    const html = renderToString(
      <HistoryPairsModal
        isOpen={true}
        onClose={() => {}}
        eventId={10}
        eventName="Maratona Noturna"
        eventDate="2026-05-10"
        onExport={() => {}}
      />
    );

    expect(html).toContain('Duplas de Maratona Noturna');
    expect(html).toContain('Fechar');
  });

  it('deve renderizar CreatePairModal com seletores de cadeirante e condutor', () => {
    const cadeirantes = [
      {
        cd_cadeirante: 1,
        nm_cadeirante: 'Carlos Silva',
        cpf: '12345678901',
        telefone: '47999998888',
        tam_camisa: 'G',
        ativo: true,
        possui_cadeira_propria: true,
      },
    ];

    const condutores = [
      {
        cd_condutor: 2,
        nm_condutor: 'Mariana Souza',
        cpf: '98765432100',
        telefone: '47988887777',
        tam_camisa: 'M',
        ativo: true,
      },
    ];

    const html = renderToString(
      <CreatePairModal
        isOpen={true}
        onClose={() => {}}
        existingPairs={[]}
        cadeirantes={cadeirantes}
        condutores={condutores}
        onAddPair={() => {}}
      />
    );

    expect(html).toContain('Criar Dupla');
    expect(html).toContain('Carlos Silva');
    expect(html).toContain('Mariana Souza');
  });

  it('deve renderizar EditPairModal com a dupla a ser alterada', () => {
    const pair = {
      cd_dupla: 5,
      cd_evento: 1,
      cd_cadeirante: 1,
      cd_condutor: 2,
      cadeirante_nome: 'Carlos Silva',
      condutor_nome: 'Mariana Souza',
    };

    const html = renderToString(
      <EditPairModal
        isOpen={true}
        onClose={() => {}}
        pair={pair}
      />
    );

    expect(html).toContain('Editar Integrantes da Dupla');
    expect(html).toContain('Cadeirante da Dupla');
    expect(html).toContain('Condutor da Dupla');
  });

  it('deve renderizar DashboardPage no estado inicial de carregamento', () => {
    const html = renderToString(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    );

    expect(html).toContain('Carregando dados do painel...');
  });

  it('deve renderizar ThemeProvider e ToastProvider encapsulando nós filhos', () => {
    const htmlTheme = renderToString(
      <ThemeProvider>
        <div id="theme-child">Filho do Tema</div>
      </ThemeProvider>
    );
    expect(htmlTheme).toContain('Filho do Tema');

    const htmlToast = renderToString(
      <ToastProvider>
        <div id="toast-child">Filho do Toast</div>
      </ToastProvider>
    );
    expect(htmlToast).toContain('Filho do Toast');
  });

  it('deve renderizar ParticipantModal com CPF opcional na criação e edição sem CPF', () => {
    const createHtml = renderToString(
      <ParticipantModal
        isOpen={true}
        onClose={() => {}}
        type="cadeirante"
        onSuccess={() => {}}
      />
    );

    expect(createHtml).toContain('Cadastrar Cadeirante');
    expect(createHtml).toContain('id="cpf"');
    expect(createHtml).not.toMatch(/<input[^>]*id="cpf"[^>]*required/);

    const editHtml = renderToString(
      <ParticipantModal
        isOpen={true}
        onClose={() => {}}
        type="condutor"
        participant={{
          cd_condutor: 10,
          nm_condutor: 'Condutor Sem CPF',
          cpf: null,
          telefone: '47999990000',
          tam_camisa: 'M',
          data_nascimento: '1990-01-01',
          sexo: 'Masculino',
          ativo: true,
        }}
        onSuccess={() => {}}
      />
    );

    expect(editHtml).toContain('Editar Condutor');
    expect(editHtml).toContain('Salvar Alterações');
    expect(editHtml).toContain('id="cpf"');
    expect(editHtml).not.toMatch(/<input[^>]*id="cpf"[^>]*required/);
  });

  it('deve renderizar PublicRegistrationPage no estado inicial de verificação', () => {
    const html = renderToString(
      <MemoryRouter initialEntries={['/cadastro/token-teste']}>
        <PublicRegistrationPage />
      </MemoryRouter>
    );

    expect(html).toContain('Pernas Solidárias');
    expect(html).toContain('Formulário de Cadastro de Participantes');
    expect(html).toContain('Verificando disponibilidade do formulário...');
  });

  it('deve renderizar SelfRegistrationPage no estado inicial de carregamento', () => {
    const html = renderToString(
      <MemoryRouter>
        <SelfRegistrationPage />
      </MemoryRouter>
    );

    expect(html).toContain('Autocadastro via QR Code');
    expect(html).toContain('Carregando configurações e solicitações...');
  });

  it('deve renderizar QrCodePanel com controles de link público', () => {
    const html = renderToString(
      <QrCodePanel
        config={{ id: 1, ativo: true, token: 'token-demo' }}
        isUpdatingConfig={false}
        onToggleActive={async () => {}}
        onRegenerateToken={async () => {}}
      />
    );

    expect(html).toContain('Aberto para cadastros');
    expect(html).toContain('Link para o formulário público');
    expect(html).toContain('/cadastro/token-demo');
    expect(html).not.toContain('Baixar PNG');
    expect(html).toContain('Imprimir Cartaz');
  });

  it('deve renderizar ReviewRegistrationModal com dados da solicitação', () => {
    const html = renderToString(
      <ReviewRegistrationModal
        isOpen={true}
        request={{
          cd_solicitacao: 1,
          tipo: 'cadeirante',
          nome: 'Ana Teste',
          cpf: '52998224725',
          telefone: '47999998888',
          tam_camisa: 'M',
          data_nascimento: '1992-04-12',
          sexo: 'Feminino',
          possui_cadeira_propria: true,
          status: 'PENDENTE',
        }}
        isSubmitting={false}
        onClose={() => {}}
        onApprove={async () => {}}
        onReject={() => {}}
      />
    );

    expect(html).toContain('Revisar Solicitação de Cadastro');
    expect(html).toContain('Ana Teste');
    expect(html).toContain('Salvar e Aprovar');
  });
});
