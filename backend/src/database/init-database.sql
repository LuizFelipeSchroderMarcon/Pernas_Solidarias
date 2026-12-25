CREATE TABLE IF NOT EXISTS "USER" (
    cd_user SERIAL PRIMARY KEY,
    email VARCHAR(150) NOT NULL UNIQUE,
    senha VARCHAR(255) NOT NULL,
    tentativas_falhas INT NOT NULL DEFAULT 0,
    bloqueado_ate TIMESTAMPTZ NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS EVENTO (
    cd_evento SERIAL PRIMARY KEY,
    nm_evento VARCHAR(255) NOT NULL,
    dt_evento DATE NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS CADEIRANTE (
    cd_cadeirante SERIAL PRIMARY KEY,
    nm_cadeirante VARCHAR(255) NOT NULL,
    cpf CHAR(11) NULL UNIQUE,
    telefone VARCHAR(20) NOT NULL,
    tam_camisa VARCHAR(30) NOT NULL,
    data_nascimento DATE,
    sexo VARCHAR(20),
    possui_cadeira_propria BOOLEAN NOT NULL DEFAULT FALSE,
    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS CONDUTOR (
    cd_condutor SERIAL PRIMARY KEY,
    nm_condutor VARCHAR(255) NOT NULL,
    cpf CHAR(11) NULL UNIQUE,
    telefone VARCHAR(20) NOT NULL,
    tam_camisa VARCHAR(30) NOT NULL,
    data_nascimento DATE,
    sexo VARCHAR(20),
    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS DUPLA (
    cd_dupla SERIAL PRIMARY KEY,
    cd_evento INT NOT NULL REFERENCES EVENTO(cd_evento) ON DELETE CASCADE,
    cd_cadeirante INT NOT NULL REFERENCES CADEIRANTE(cd_cadeirante) ON DELETE RESTRICT,
    cd_condutor INT NOT NULL REFERENCES CONDUTOR(cd_condutor) ON DELETE RESTRICT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    CONSTRAINT unq_dupla_evento_cadeirante UNIQUE (cd_evento, cd_cadeirante),
    CONSTRAINT unq_dupla_evento_condutor UNIQUE (cd_evento, cd_condutor)
);

CREATE INDEX IF NOT EXISTS idx_dupla_evento ON public.DUPLA(cd_evento);
CREATE INDEX IF NOT EXISTS idx_dupla_cadeirante ON public.DUPLA(cd_cadeirante);
CREATE INDEX IF NOT EXISTS idx_dupla_condutor ON public.DUPLA(cd_condutor);

-- Migrações idempotentes para bancos pré-existentes
ALTER TABLE CADEIRANTE ALTER COLUMN tam_camisa TYPE VARCHAR(30);
ALTER TABLE CONDUTOR ALTER COLUMN tam_camisa TYPE VARCHAR(30);
ALTER TABLE CADEIRANTE ADD COLUMN IF NOT EXISTS data_nascimento DATE;
ALTER TABLE CADEIRANTE ADD COLUMN IF NOT EXISTS sexo VARCHAR(20);
ALTER TABLE CONDUTOR ADD COLUMN IF NOT EXISTS data_nascimento DATE;
ALTER TABLE CONDUTOR ADD COLUMN IF NOT EXISTS sexo VARCHAR(20);
ALTER TABLE "USER" ADD COLUMN IF NOT EXISTS tentativas_falhas INT NOT NULL DEFAULT 0;
ALTER TABLE "USER" ADD COLUMN IF NOT EXISTS bloqueado_ate TIMESTAMPTZ NULL;
ALTER TABLE CADEIRANTE ALTER COLUMN cpf DROP NOT NULL;
ALTER TABLE CONDUTOR ALTER COLUMN cpf DROP NOT NULL;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'USER'
          AND column_name = 'bloqueado_ate'
          AND data_type = 'timestamp without time zone'
    ) THEN
        ALTER TABLE "USER"
        ALTER COLUMN bloqueado_ate TYPE TIMESTAMPTZ
        USING bloqueado_ate AT TIME ZONE current_setting('TIMEZONE');
    END IF;
END $$;

-- Triggers para validação de unicidade de CPF entre Cadeirantes e Condutores
CREATE OR REPLACE FUNCTION check_cpf_cross_table_cadeirante()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.cpf IS NOT NULL AND EXISTS (SELECT 1 FROM CONDUTOR WHERE cpf = NEW.cpf) THEN
        RAISE EXCEPTION 'CPF já cadastrado para um condutor.';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_check_cpf_cadeirante ON CADEIRANTE;
CREATE TRIGGER trg_check_cpf_cadeirante
BEFORE INSERT OR UPDATE OF cpf ON CADEIRANTE
FOR EACH ROW EXECUTE FUNCTION check_cpf_cross_table_cadeirante();

CREATE OR REPLACE FUNCTION check_cpf_cross_table_condutor()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.cpf IS NOT NULL AND EXISTS (SELECT 1 FROM CADEIRANTE WHERE cpf = NEW.cpf) THEN
        RAISE EXCEPTION 'CPF já cadastrado para um cadeirante.';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_check_cpf_condutor ON CONDUTOR;
CREATE TRIGGER trg_check_cpf_condutor
BEFORE INSERT OR UPDATE OF cpf ON CONDUTOR
FOR EACH ROW EXECUTE FUNCTION check_cpf_cross_table_condutor();

-- Tabelas de Autocadastro via QR Code e Fila de Aprovação
CREATE TABLE IF NOT EXISTS CONFIG_AUTOCADASTRO (
    id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    token VARCHAR(64) NOT NULL,
    updated_by INT NULL REFERENCES "USER"(cd_user) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS SOLICITACAO_CADASTRO (
    cd_solicitacao SERIAL PRIMARY KEY,
    tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('cadeirante', 'condutor')),
    nome VARCHAR(255) NOT NULL,
    cpf CHAR(11) NOT NULL,
    telefone VARCHAR(20) NOT NULL,
    tam_camisa VARCHAR(30) NOT NULL,
    data_nascimento DATE NOT NULL,
    sexo VARCHAR(20) NOT NULL,
    possui_cadeira_propria BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDENTE' CHECK (status IN ('PENDENTE', 'APROVADO', 'REJEITADO')),
    motivo_rejeicao TEXT NULL,
    cd_participante_gerado INT NULL,
    revisado_por INT NULL REFERENCES "USER"(cd_user) ON DELETE SET NULL,
    revisado_em TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_solicitacao_status ON public.SOLICITACAO_CADASTRO(status);
CREATE INDEX IF NOT EXISTS idx_solicitacao_created_at ON public.SOLICITACAO_CADASTRO(created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_solicitacao_cpf_pendente
    ON public.SOLICITACAO_CADASTRO(cpf)
    WHERE status = 'PENDENTE';