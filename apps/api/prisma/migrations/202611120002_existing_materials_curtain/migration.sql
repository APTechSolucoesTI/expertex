-- Classificação inicial solicitada para os materiais já cadastrados.
UPDATE "materials"
SET "usage" = 'CURTAIN', "updated_at" = CURRENT_TIMESTAMP
WHERE "usage" <> 'CURTAIN';
