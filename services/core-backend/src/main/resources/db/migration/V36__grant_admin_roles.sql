-- Ensure administrator and ai_operator roles are assigned to admin@platform.local
INSERT INTO identity.user_roles (user_id, role_id)
SELECT u.id, r.id
FROM identity.users u
CROSS JOIN identity.roles r
WHERE u.email = 'admin@platform.local'
  AND r.name IN ('ADMINISTRATOR', 'AI_OPERATOR')
ON CONFLICT DO NOTHING;

