import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  QrCode,
  Calendar,
  Layers,
  BarChart3,
  History,
  LogOut,
  ChevronLeft,
  Sun,
  Moon,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../hooks/useTheme';

export interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ isOpen, onClose }) => {
  const navigate = useNavigate();
  const { logout, user } = useAuth();
  const { isDark, toggleTheme } = useTheme();

  const handleNavClick = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      onClose();
    }
  };

  const handleLogout = () => {
    onClose();
    logout();
    void navigate('/login', { replace: true, state: null });
  };

  const navItems = [
    { label: 'Início', path: '/', icon: LayoutDashboard },
    { label: 'Participantes', path: '/participantes', icon: Users },
    { label: 'Eventos', path: '/eventos', icon: Calendar },
    { label: 'Formação de Duplas', path: '/duplas', icon: Layers },
    { label: 'Gráficos', path: '/graficos', icon: BarChart3 },
    { label: 'Histórico', path: '/historico', icon: History },
    { label: 'Autocadastro', path: '/autocadastro', icon: QrCode },
  ];

  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && (
        <button
          type="button"
          aria-label="Fechar menu lateral"
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-xs lg:hidden w-full h-full border-none p-0 cursor-default"
          onClick={onClose}
        />
      )}

      {/* Sidebar container */}
      <aside
        className={`fixed top-0 left-0 bottom-0 z-40 w-64 bg-[#15803D] text-white border-r border-[#166534] flex flex-col transition-transform duration-300 ease-in-out ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Aba retrátil na borda divisória (fechar menu) */}
        <button
          onClick={onClose}
          className="absolute -right-3.5 top-6.5 z-50 w-7 h-7 rounded-full bg-[#15803D] hover:bg-[#166534] border border-[#166534] text-white shadow-md flex items-center justify-center transition-all duration-200 cursor-pointer group"
          title="Recolher menu lateral"
          aria-label="Recolher menu lateral"
        >
          <ChevronLeft className="w-4 h-4 transition-transform group-hover:-translate-x-0.5" />
        </button>

        {/* Brand header */}
        <div className="flex items-center px-6 h-20 border-b-2 border-[#166534] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white p-1.5 flex items-center justify-center shadow-xs shrink-0">
              <img
                src="/logo_pernas_solidarias.png"
                alt="Pernas Solidárias"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="flex flex-col">
              <span className="font-extrabold text-base tracking-tight leading-none text-white">
                Pernas Solidárias
              </span>
              <span className="text-[11px] text-white/80 mt-1 font-semibold">
                Gestão de Corridas
              </span>
            </div>
          </div>
        </div>

        {/* Navigation list */}
        <div className="flex-1 px-4 py-6 space-y-1.5 overflow-y-auto">
          <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-white/70 mb-3">
            Menu Principal
          </p>
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                onClick={handleNavClick}
                end={item.path === '/'}
                className={({ isActive }) =>
                  `flex items-center gap-3.5 px-3.5 py-3 rounded-xl text-sm font-semibold transition-all duration-200 ${
                    isActive
                      ? 'bg-[#22C55E] text-white shadow-xs font-bold'
                      : 'text-white/90 hover:bg-[#16A34A] hover:text-white'
                  }`
                }
              >
                <Icon className="w-5 h-5 shrink-0 text-white" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </div>

        {/* User profile, theme toggle & logout footer */}
        <div className="p-4 border-t-2 border-[#166534] bg-[#166534]/50 shrink-0">
          <div className="flex items-center justify-between gap-2.5 p-2 rounded-xl bg-[#166534]">
            <div className="flex items-center gap-2.5 min-w-0 pr-1">
              <div className="w-8 h-8 rounded-full bg-white text-[#15803D] flex items-center justify-center font-bold text-xs shrink-0 shadow-xs">
                {user?.email ? user.email.slice(0, 2).toUpperCase() : 'PS'}
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-xs font-bold text-white truncate" title={user?.email || 'Coordenador'}>
                  {user?.email || 'Coordenador'}
                </span>
                <span className="text-[10px] text-[#86EFAC] font-semibold">Sessão Ativa</span>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={toggleTheme}
                title={isDark ? 'Ativar modo claro' : 'Ativar modo escuro'}
                className="p-2 rounded-lg text-white hover:bg-white/20 transition-colors cursor-pointer"
                aria-label={isDark ? 'Ativar modo claro' : 'Ativar modo escuro'}
              >
                {isDark ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4 text-white" />}
              </button>
              <button
                type="button"
                onClick={handleLogout}
                title="Sair do sistema"
                className="p-2 rounded-lg text-white hover:bg-[#F51414] hover:text-white transition-colors cursor-pointer shrink-0"
                aria-label="Sair"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
};
