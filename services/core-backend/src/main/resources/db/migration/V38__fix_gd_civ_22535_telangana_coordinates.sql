-- Corrects Pune coordinates accidentally seeded on GD-CIV-22535 and its linked work order GP-PIP-2026-089 in V37
-- to the actual Rajanna Sircilla, Telangana location (18.4865, 78.7652).
-- Guarded so only rows still holding the Pune coordinates are updated.

UPDATE civic.citizen_grievances
SET latitude = 18.4865000,
    longitude = 78.7652000,
    updated_at = NOW()
WHERE ticket_id = 'GD-CIV-22535'
  AND latitude = 18.5204300
  AND longitude = 73.8567400;

UPDATE civic.panchayat_work_orders
SET coordinates = '18.48650 N, 78.76520 E',
    updated_at = NOW()
WHERE order_id = 'GP-PIP-2026-089'
  AND ticket_id = 'GD-CIV-22535'
  AND (coordinates LIKE '18.52043%' OR coordinates LIKE '%73.85674%');
