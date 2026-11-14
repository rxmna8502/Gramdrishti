-- Schema and persistence for GramDristi Frontline Citizen Grievances, Field Linemen, and Panchayat Work Orders.
CREATE SCHEMA IF NOT EXISTS civic;

-- Certified field technicians and linemen
CREATE TABLE civic.field_linemen (
    id UUID PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    role VARCHAR(100) NOT NULL,
    phone VARCHAR(20) NOT NULL,
    jurisdiction_village VARCHAR(180) NOT NULL,
    active_ticket_count INTEGER NOT NULL DEFAULT 0,
    is_available BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL
);

-- Citizen frontline grievances
CREATE TABLE civic.citizen_grievances (
    id UUID PRIMARY KEY,
    ticket_id VARCHAR(30) NOT NULL UNIQUE,
    citizen_name VARCHAR(120) NOT NULL,
    citizen_phone VARCHAR(20) NOT NULL,
    village VARCHAR(180) NOT NULL,
    ward VARCHAR(80),
    district VARCHAR(120) NOT NULL,
    category VARCHAR(50) NOT NULL,
    asset_tag VARCHAR(50) NOT NULL,
    infra_title VARCHAR(220) NOT NULL,
    scheme VARCHAR(180) NOT NULL,
    description TEXT NOT NULL,
    latitude DECIMAL(10, 7),
    longitude DECIMAL(10, 7),
    gps_accuracy INTEGER,
    photo_url TEXT,
    voice_url TEXT,
    stage INTEGER NOT NULL DEFAULT 1,
    status VARCHAR(40) NOT NULL,
    priority VARCHAR(30) NOT NULL DEFAULT 'Normal',
    ai_root_cause TEXT,
    affected_population INTEGER DEFAULT 0,
    recommended_scheme VARCHAR(180),
    assigned_lineman_id UUID REFERENCES civic.field_linemen(id),
    lineman_assigned_at TIMESTAMP WITH TIME ZONE,
    lineman_eta_hours INTEGER,
    last_sms_sent TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    version INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX idx_grievance_ticket ON civic.citizen_grievances(ticket_id);
CREATE INDEX idx_grievance_phone ON civic.citizen_grievances(citizen_phone);
CREATE INDEX idx_grievance_status ON civic.citizen_grievances(status);
CREATE INDEX idx_grievance_asset ON civic.citizen_grievances(asset_tag);

-- Official Gram Panchayat engineering work orders
CREATE TABLE civic.panchayat_work_orders (
    id UUID PRIMARY KEY,
    order_id VARCHAR(40) NOT NULL UNIQUE,
    grievance_id UUID NOT NULL REFERENCES civic.citizen_grievances(id),
    ticket_id VARCHAR(30) NOT NULL,
    asset_id VARCHAR(50) NOT NULL,
    infra_type VARCHAR(120) NOT NULL,
    scheme VARCHAR(180) NOT NULL,
    village VARCHAR(180) NOT NULL,
    district VARCHAR(120) NOT NULL,
    coordinates VARCHAR(80),
    complainant_name VARCHAR(120) NOT NULL,
    complainant_phone VARCHAR(20) NOT NULL,
    root_cause TEXT NOT NULL,
    assigned_contractor VARCHAR(180) NOT NULL,
    contractor_phone VARCHAR(20) NOT NULL,
    sla_hours INTEGER NOT NULL DEFAULT 48,
    date_issued TIMESTAMP WITH TIME ZONE NOT NULL,
    approved_by VARCHAR(180) NOT NULL,
    budget_breakdown_json TEXT NOT NULL,
    total_budget DECIMAL(12, 2) NOT NULL,
    status VARCHAR(40) NOT NULL DEFAULT 'ISSUED',
    verification_qr_text TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    version INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX idx_work_order_order_id ON civic.panchayat_work_orders(order_id);
CREATE INDEX idx_work_order_ticket_id ON civic.panchayat_work_orders(ticket_id);

-- Seed Baseline Field Linemen
INSERT INTO civic.field_linemen (id, name, role, phone, jurisdiction_village, active_ticket_count, is_available, created_at, updated_at)
VALUES 
    ('11111111-2222-3333-4444-555555555501', 'Ramesh Naik', 'Junior Field Electrical Engineer', '+91 94401 23456', 'Pipri Gram Panchayat', 1, true, NOW(), NOW()),
    ('11111111-2222-3333-4444-555555555502', 'Mohan Krishna', 'Substation Assistant Engineer', '+91 98480 11223', 'Vemulawada Rural', 1, true, NOW(), NOW()),
    ('11111111-2222-3333-4444-555555555503', 'Anil Kumar', 'Irrigation Section Officer', '+91 99490 88776', 'Rampur Panchayat', 0, true, NOW(), NOW());

-- Seed Baseline Citizen Grievances
INSERT INTO civic.citizen_grievances (
    id, ticket_id, citizen_name, citizen_phone, village, ward, district, category, asset_tag, infra_title, scheme,
    description, latitude, longitude, gps_accuracy, stage, status, priority, ai_root_cause, affected_population,
    recommended_scheme, assigned_lineman_id, lineman_assigned_at, lineman_eta_hours, last_sms_sent, created_at, updated_at, version
) VALUES 
    (
        '22222222-3333-4444-5555-666666666601',
        'GD-CIV-22535',
        'Ramana',
        '9182586145',
        'Pipri Gram Panchayat',
        'Ward 03',
        'Rajanna Sircilla',
        'water',
        'BW-704',
        'Dual-Pump Borewell Standpost',
        'Jal Jeevan Mission (JJM)',
        'Borewell pump motor burned out after severe line voltage fluctuation. Drinking water supply cut off for 400+ residents.',
        18.5204300,
        73.8567400,
        8,
        3,
        'dispatched',
        'High',
        'Phase unbalance on 11kV agricultural feeder caused thermal overload trip and secondary coil burnout.',
        420,
        'Jal Jeevan Mission (JJM) - Emergency Repair Fund',
        '11111111-2222-3333-4444-555555555501',
        NOW() - INTERVAL '4 hours',
        3,
        '03 Nov 2026, 20:23 IST (via Android Gateway)',
        NOW() - INTERVAL '1 day',
        NOW(),
        0
    ),
    (
        '22222222-3333-4444-5555-666666666602',
        'GD-CIV-58291',
        'Suresh Reddy',
        '9876543210',
        'Vemulawada Rural',
        'North Feeder Zone',
        'Rajanna Sircilla',
        'energy',
        'TX-102',
        '25 kVA Distribution Transformer',
        'PM-KUSUM Feeder Solarization',
        'Transformer leaking dielectric oil and smoking during afternoon pump cycle. Entire agricultural feeder tripped.',
        18.4682100,
        78.8681200,
        12,
        4,
        'work_order_issued',
        'Emergency',
        'Concurrent motor inductive startup surges exceeded rated 25 kVA thermal dissipation limits.',
        680,
        'PM-KUSUM Feeder Solarization & TSNPDCL O&M Fund',
        '11111111-2222-3333-4444-555555555502',
        NOW() - INTERVAL '1 day',
        1,
        '03 Nov 2026, 16:35 IST',
        NOW() - INTERVAL '2 days',
        NOW(),
        0
    ),
    (
        '22222222-3333-4444-5555-666666666603',
        'GD-CIV-10943',
        'Lakshmi Bai',
        '9988776655',
        'Rampur Panchayat',
        'Ayacut Distributary',
        'Jagtial',
        'irrigation',
        'SG-405',
        'Canal Distributary Sluice Gate #04',
        'State Irrigation Ayacut Fund',
        'Sluice gate spindle stuck due to silt and weed block. Tail-end paddy crops dying from water starvation.',
        18.6145200,
        78.7912300,
        6,
        5,
        'resolved',
        'Normal',
        'Monsoon silt accumulation around gear mechanism without scheduled desiltation.',
        290,
        'MGNREGS Minor Irrigation Desiltation Window',
        '11111111-2222-3333-4444-555555555503',
        NOW() - INTERVAL '3 days',
        0,
        '02 Nov 2026, 17:10 IST',
        NOW() - INTERVAL '5 days',
        NOW(),
        0
    );

-- Seed Baseline Work Orders
INSERT INTO civic.panchayat_work_orders (
    id, order_id, grievance_id, ticket_id, asset_id, infra_type, scheme, village, district, coordinates,
    complainant_name, complainant_phone, root_cause, assigned_contractor, contractor_phone, sla_hours,
    date_issued, approved_by, budget_breakdown_json, total_budget, status, verification_qr_text, created_at, updated_at, version
) VALUES
    (
        '33333333-4444-5555-6666-777777777701',
        'GP-PIP-2026-089',
        '22222222-3333-4444-5555-666666666601',
        'GD-CIV-22535',
        'BW-704',
        'Drinking Water & Sanitation',
        'Jal Jeevan Mission (JJM) - Emergency Repair Fund',
        'Pipri Gram Panchayat, Ward 03',
        'Rajanna Sircilla',
        '18.52043 N, 73.85674 E',
        'Ramana',
        '+91 9182586145',
        'Phase unbalance on 11kV agricultural feeder caused thermal overload trip and secondary coil burnout.',
        'Ramesh Naik (Field Electrical Engg)',
        '+91 94401 23456',
        48,
        NOW() - INTERVAL '3 hours',
        'K. Venkateshwar Rao (Panchayat Secretary)',
        '[{"item":"Submersible Motor Rewinding / Replacement","cost":7500},{"item":"Phase Starter Control Panel Relays & Capacitors","cost":3200},{"item":"Certified Electrical Lineman Labor (2 technicians)","cost":2500},{"item":"Water Quality Chlorination Test & Disinfection","cost":1000}]',
        14200.00,
        'ISSUED',
        'GRAMDRISTI-WO:GP-PIP-2026-089|TICKET:GD-CIV-22535|ASSET:BW-704|AMT:14200',
        NOW() - INTERVAL '3 hours',
        NOW(),
        0
    );
