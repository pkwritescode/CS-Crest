-- Enforce tamper-evident immutability on audit_logs (FR-ADM-03)
-- Pure SQL / SQLite triggers preventing UPDATE or DELETE on audit_logs

CREATE TRIGGER IF NOT EXISTS trg_audit_logs_no_update
BEFORE UPDATE ON audit_logs
BEGIN
    SELECT RAISE(ABORT, 'audit_logs is append-only and cannot be modified');
END;

CREATE TRIGGER IF NOT EXISTS trg_audit_logs_no_delete
BEFORE DELETE ON audit_logs
BEGIN
    SELECT RAISE(ABORT, 'audit_logs is append-only and cannot be deleted');
END;
