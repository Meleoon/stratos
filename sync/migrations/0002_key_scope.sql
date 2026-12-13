-- Clés d'accès : 'read' (Dashboard, lecture seule) ou 'poids' (envoi du poids depuis un Raccourci iPhone, écriture seule).
ALTER TABLE keys ADD COLUMN scope TEXT NOT NULL DEFAULT 'read';
