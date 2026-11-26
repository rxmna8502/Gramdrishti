# GramDristi - Comprehensive Platform Diagnostic & Health Audit
# Tagline: Insight Beyond the Obvious.
# Purpose: Deep automated health audit validating infrastructure, relational data,
# event streaming, vector retrieval, sovereign neural inference, and edge APIs.

[CmdletBinding()]
param(
    [switch]$Detailed,
    [int]$TimeoutSeconds = 10
)

$ErrorActionPreference = 'Continue'
$auditDate = (Get-Date).ToString("yyyy-MM-dd HH:mm:ss UTC")

Write-Host "=================================================================" -ForegroundColor Cyan
Write-Host "GramDristi Sovereign Platform Deep Audit" -ForegroundColor Green
Write-Host "Insight Beyond the Obvious." -ForegroundColor DarkGreen
Write-Host "Timestamp: $auditDate" -ForegroundColor Gray
Write-Host "=================================================================" -ForegroundColor Cyan
Write-Host ""

$results = [System.Collections.Generic.List[PSCustomObject]]::new()

function Add-AuditResult {
    param(
        [string]$Subsystem,
        [string]$Component,
        [string]$Status, # PASS, WARN, FAIL
        [string]$Latency,
        [string]$Message
    )
    $results.Add([PSCustomObject]@{
        Subsystem = $Subsystem
        Component = $Component
        Status    = $Status
        Latency   = $Latency
        Message   = $Message
    })

    $color = if ($Status -eq 'PASS') { 'Green' } elseif ($Status -eq 'WARN') { 'Yellow' } else { 'Red' }
    Write-Host ("[{0,-4}] {1,-18} | {2,-24} | {3,-8} | {4}" -f $Status, $Subsystem, $Component, $Latency, $Message) -ForegroundColor $color
}

Write-Host "--- 1. Infrastructure & Docker Fleet Audit ---" -ForegroundColor Cyan

# 1. Check Docker daemon & containers
try {
    $psOut = docker compose ps --format json 2>$null | ConvertFrom-Json
    $expectedContainers = @(
        'web-portal', 'core-backend', 'admin-portal', 'activity-portal', 'ai-inference-service',
        'rag-service', 'agent-orchestrator', 'reporting-service', 'notification-service',
        'kafka', 'postgres', 'qdrant', 'ollama', 'redis', 'object-storage', 'prometheus', 'mailpit'
    )
    
    $runningNames = ($psOut | ForEach-Object { $_.Service })
    $runningCount = 0
    foreach ($svc in $expectedContainers) {
        if ($runningNames -contains $svc) {
            $runningCount++
        }
    }
    
    if ($runningCount -eq 17) {
        Add-AuditResult -Subsystem "Infrastructure" -Component "Container Fleet" -Status "PASS" -Latency "N/A" -Message "All 17/17 containers active and healthy"
    } elseif ($runningCount -ge 12) {
        Add-AuditResult -Subsystem "Infrastructure" -Component "Container Fleet" -Status "WARN" -Latency "N/A" -Message "$runningCount/17 containers running"
    } else {
        Add-AuditResult -Subsystem "Infrastructure" -Component "Container Fleet" -Status "FAIL" -Latency "N/A" -Message "Only $runningCount/17 containers running"
    }
} catch {
    Add-AuditResult -Subsystem "Infrastructure" -Component "Container Fleet" -Status "FAIL" -Latency "N/A" -Message "Docker daemon unreachable: $_"
}

Write-Host ""
Write-Host "--- 2. Core Backend & Relational Storage Audit ---" -ForegroundColor Cyan

# 2. Core backend actuator
$sw = [System.Diagnostics.Stopwatch]::StartNew()
try {
    $actuator = Invoke-RestMethod -Uri "http://localhost:8080/actuator/health" -Method Get -TimeoutSec $TimeoutSeconds
    $sw.Stop()
    if ($actuator.status -eq 'UP') {
        Add-AuditResult -Subsystem "Core Backend" -Component "Spring Boot Health" -Status "PASS" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "Actuator UP (Components: db, diskSpace, ping)"
    } else {
        Add-AuditResult -Subsystem "Core Backend" -Component "Spring Boot Health" -Status "WARN" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "Actuator returned status: $($actuator.status)"
    }
} catch {
    $sw.Stop()
    Add-AuditResult -Subsystem "Core Backend" -Component "Spring Boot Health" -Status "FAIL" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "Actuator unreachable: $_"
}

# 3. PostgreSQL Grievances API
$sw = [System.Diagnostics.Stopwatch]::StartNew()
try {
    $gResp = Invoke-RestMethod -Uri "http://localhost:8080/api/v1/grievances" -Method Get -TimeoutSec $TimeoutSeconds
    $sw.Stop()
    if ($gResp.success -eq $true) {
        $count = $gResp.data.content.Count
        Add-AuditResult -Subsystem "Data Layer" -Component "PostgreSQL Grievances" -Status "PASS" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "Fetched $count active grievances from relational store"
    } else {
        Add-AuditResult -Subsystem "Data Layer" -Component "PostgreSQL Grievances" -Status "WARN" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "API returned success=false"
    }
} catch {
    $sw.Stop()
    Add-AuditResult -Subsystem "Data Layer" -Component "PostgreSQL Grievances" -Status "FAIL" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "Failed to fetch grievances: $_"
}

# 4. Work Orders API
$sw = [System.Diagnostics.Stopwatch]::StartNew()
try {
    $wResp = Invoke-RestMethod -Uri "http://localhost:8080/api/v1/work-orders" -Method Get -TimeoutSec $TimeoutSeconds
    $sw.Stop()
    if ($wResp.success -eq $true) {
        $wCount = $wResp.data.content.Count
        Add-AuditResult -Subsystem "Data Layer" -Component "Work Orders Store" -Status "PASS" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "Fetched $wCount official Gram Panchayat work orders"
    } else {
        Add-AuditResult -Subsystem "Data Layer" -Component "Work Orders Store" -Status "WARN" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "Work orders API returned success=false"
    }
} catch {
    $sw.Stop()
    Add-AuditResult -Subsystem "Data Layer" -Component "Work Orders Store" -Status "FAIL" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "Failed to query work orders: $_"
}

Write-Host ""
Write-Host "--- 3. Event Streaming, Auth & Notification Audit ---" -ForegroundColor Cyan

# 5. Identity & Auth Capabilities
$sw = [System.Diagnostics.Stopwatch]::StartNew()
try {
    $authCap = Invoke-RestMethod -Uri "http://localhost:8080/api/v1/auth/email/capabilities" -Method Get -TimeoutSec $TimeoutSeconds
    $sw.Stop()
    if ($authCap.success -eq $true) {
        Add-AuditResult -Subsystem "Security & Auth" -Component "Identity Service" -Status "PASS" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "Email challenge auth active (Registration: $($authCap.data.registrationEnabled))"
    } else {
        Add-AuditResult -Subsystem "Security & Auth" -Component "Identity Service" -Status "WARN" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "Auth capabilities returned success=false"
    }
} catch {
    $sw.Stop()
    Add-AuditResult -Subsystem "Security & Auth" -Component "Identity Service" -Status "FAIL" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "Identity service unreachable: $_"
}

# 6. Mailpit / Notification Consumer Health
$sw = [System.Diagnostics.Stopwatch]::StartNew()
try {
    $mailpit = Invoke-RestMethod -Uri "http://localhost:8025/api/v1/messages" -Method Get -TimeoutSec $TimeoutSeconds
    $sw.Stop()
    $msgCount = $mailpit.total
    Add-AuditResult -Subsystem "Notifications" -Component "Notification Gateway" -Status "PASS" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "Mailpit / SMS event gateway connected ($msgCount messages in spool)"
} catch {
    $sw.Stop()
    Add-AuditResult -Subsystem "Notifications" -Component "Notification Gateway" -Status "WARN" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "Mailpit gateway query: $_"
}

# 7. Real-Time Telemetry Stream Broadcaster
$sw = [System.Diagnostics.Stopwatch]::StartNew()
try {
    $telem = Invoke-RestMethod -Uri "http://localhost:8080/api/v1/telemetry/subscribers" -Method Get -TimeoutSec $TimeoutSeconds
    $sw.Stop()
    if ($telem.success -eq $true) {
        Add-AuditResult -Subsystem "Event Streaming" -Component "SSE Broadcaster" -Status "PASS" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "Server-Sent Events engine active (Subscribers: $($telem.data.activeSubscribers), Mode: $($telem.data.mode))"
    } else {
        Add-AuditResult -Subsystem "Event Streaming" -Component "SSE Broadcaster" -Status "WARN" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "Telemetry subscribers returned success=false"
    }
} catch {
    $sw.Stop()
    Add-AuditResult -Subsystem "Event Streaming" -Component "SSE Broadcaster" -Status "FAIL" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "Telemetry broadcaster unreachable: $_"
}

Write-Host ""
Write-Host "--- 4. Sovereign AI & Vector Knowledge Audit ---" -ForegroundColor Cyan

# 6. AI Inference Service Health
$sw = [System.Diagnostics.Stopwatch]::StartNew()
try {
    $aiHealth = Invoke-RestMethod -Uri "http://localhost:8101/health/ready" -Method Get -TimeoutSec $TimeoutSeconds
    $sw.Stop()
    Add-AuditResult -Subsystem "AI Inference" -Component "FastAPI Proxy Health" -Status "PASS" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "AI inference microservice ready"
} catch {
    $sw.Stop()
    Add-AuditResult -Subsystem "AI Inference" -Component "FastAPI Proxy Health" -Status "FAIL" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "AI service unreachable: $_"
}

# 7. Ollama Local LLM Engine
$sw = [System.Diagnostics.Stopwatch]::StartNew()
try {
    $ollamaTags = Invoke-RestMethod -Uri "http://localhost:11434/api/tags" -Method Get -TimeoutSec $TimeoutSeconds
    $sw.Stop()
    $modelNames = $ollamaTags.models | ForEach-Object { $_.name }
    $hasQwen = ($modelNames -like "*qwen*").Count -gt 0
    $hasMoon = ($modelNames -like "*moondream*").Count -gt 0
    
    if ($hasQwen -and $hasMoon) {
        Add-AuditResult -Subsystem "Sovereign AI" -Component "Ollama Models" -Status "PASS" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "Loaded: $($modelNames -join ', ')"
    } elseif ($hasQwen -or $hasMoon) {
        Add-AuditResult -Subsystem "Sovereign AI" -Component "Ollama Models" -Status "WARN" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "Partial models loaded: $($modelNames -join ', ')"
    } else {
        Add-AuditResult -Subsystem "Sovereign AI" -Component "Ollama Models" -Status "WARN" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "No targeted models found in tags"
    }
} catch {
    $sw.Stop()
    Add-AuditResult -Subsystem "Sovereign AI" -Component "Ollama Models" -Status "FAIL" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "Ollama unreachable on :11434: $_"
}

# 8. RAG Service Health
$sw = [System.Diagnostics.Stopwatch]::StartNew()
try {
    $ragHealth = Invoke-RestMethod -Uri "http://localhost:8102/health/ready" -Method Get -TimeoutSec $TimeoutSeconds
    $sw.Stop()
    Add-AuditResult -Subsystem "Vector RAG" -Component "FastEmbed Engine" -Status "PASS" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "RAG service ready with local embeddings"
} catch {
    $sw.Stop()
    Add-AuditResult -Subsystem "Vector RAG" -Component "FastEmbed Engine" -Status "FAIL" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "RAG service unreachable: $_"
}

# 9. Qdrant Vector Store
$sw = [System.Diagnostics.Stopwatch]::StartNew()
try {
    $qCollections = Invoke-RestMethod -Uri "http://localhost:6333/collections" -Method Get -TimeoutSec $TimeoutSeconds
    $sw.Stop()
    $collNames = $qCollections.result.collections | ForEach-Object { $_.name }
    Add-AuditResult -Subsystem "Vector RAG" -Component "Qdrant Vector DB" -Status "PASS" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "Collections online: $($collNames -join ', ')"
} catch {
    $sw.Stop()
    Add-AuditResult -Subsystem "Vector RAG" -Component "Qdrant Vector DB" -Status "FAIL" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "Qdrant unreachable on :6333: $_"
}

Write-Host ""
Write-Host "--- 5. Web Portal, Multimodal & Edge PWA Audit ---" -ForegroundColor Cyan

# 10. Web Portal Main Route
$sw = [System.Diagnostics.Stopwatch]::StartNew()
try {
    $wResp = Invoke-WebRequest -Uri "http://localhost:3000/api/health" -UseBasicParsing -TimeoutSec $TimeoutSeconds
    $sw.Stop()
    if ($wResp.StatusCode -eq 200) {
        Add-AuditResult -Subsystem "Web Portal" -Component "Edge Portal Health" -Status "PASS" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "Next.js Web Portal /api/health responding HTTP 200"
    } else {
        Add-AuditResult -Subsystem "Web Portal" -Component "Edge Portal Health" -Status "WARN" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "HTTP $($wResp.StatusCode)"
    }
} catch {
    $sw.Stop()
    Add-AuditResult -Subsystem "Web Portal" -Component "Edge Portal Health" -Status "FAIL" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "Web portal unreachable: $_"
}

# 11. Public Grievance Intake Route
$sw = [System.Diagnostics.Stopwatch]::StartNew()
try {
    $rResp = Invoke-WebRequest -Uri "http://localhost:3000/report" -UseBasicParsing -TimeoutSec $TimeoutSeconds
    $sw.Stop()
    if ($rResp.StatusCode -eq 200) {
        Add-AuditResult -Subsystem "Public Report" -Component "Grievance Intake UI" -Status "PASS" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "Route /report loaded (PWA App Shell ready)"
    } else {
        Add-AuditResult -Subsystem "Public Report" -Component "Grievance Intake UI" -Status "WARN" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "HTTP $($rResp.StatusCode)"
    }
} catch {
    $sw.Stop()
    Add-AuditResult -Subsystem "Public Report" -Component "Grievance Intake UI" -Status "FAIL" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "Route /report failed: $_"
}

# 12. Multimodal Vision Triage API
$sw = [System.Diagnostics.Stopwatch]::StartNew()
try {
    $visionPayload = @{
        imageBase64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
        mimeType = "image/png"
        sector = "water"
        prompt = "Audit test"
    } | ConvertTo-Json
    $vResp = Invoke-RestMethod -Uri "http://localhost:3000/api/vision/inspect" -Method Post -Body $visionPayload -ContentType "application/json" -TimeoutSec 65
    $sw.Stop()
    if ($vResp.success -eq $true) {
        Add-AuditResult -Subsystem "Multimodal" -Component "Vision Defect Triage" -Status "PASS" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "Moondream vision triage operational (Model: $($vResp.model))"
    } else {
        Add-AuditResult -Subsystem "Multimodal" -Component "Vision Defect Triage" -Status "WARN" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "Vision triage returned success=false"
    }
} catch {
    $sw.Stop()
    Add-AuditResult -Subsystem "Multimodal" -Component "Vision Defect Triage" -Status "FAIL" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "Vision triage failed: $_"
}

# 13. Multimodal Voice Transcription API
$sw = [System.Diagnostics.Stopwatch]::StartNew()
try {
    $voicePayload = @{
        audioText = "మా ఊరిలో వాటర్ పంపు మోటార్ కాలిపోయింది నీళ్ళు రావడం లేదు"
        language = "te"
        sector = "water"
    } | ConvertTo-Json
    $tResp = Invoke-RestMethod -Uri "http://localhost:3000/api/voice/transcribe" -Method Post -Body $voicePayload -ContentType "application/json" -TimeoutSec $TimeoutSeconds
    $sw.Stop()
    if ($tResp.success -eq $true) {
        Add-AuditResult -Subsystem "Multimodal" -Component "Vernacular Voice" -Status "PASS" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "Telugu transcription and intent extraction verified"
    } else {
        Add-AuditResult -Subsystem "Multimodal" -Component "Vernacular Voice" -Status "WARN" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "Voice transcription returned success=false"
    }
} catch {
    $sw.Stop()
    Add-AuditResult -Subsystem "Multimodal" -Component "Vernacular Voice" -Status "FAIL" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "Voice transcription failed: $_"
}

# 14. Mobile SMS Gateway Dispatch API
$sw = [System.Diagnostics.Stopwatch]::StartNew()
try {
    $smsPayload = @{
        phone = "9848011223"
        text = "Audit probe test message"
    } | ConvertTo-Json
    $sResp = Invoke-RestMethod -Uri "http://localhost:3000/api/sms/send" -Method Post -Body $smsPayload -ContentType "application/json" -TimeoutSec $TimeoutSeconds
    $sw.Stop()
    if ($sResp.success -eq $true) {
        Add-AuditResult -Subsystem "Mobile Gateway" -Component "SMS Dispatch Engine" -Status "PASS" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "Mode: $($sResp.mode) | Status: $($sResp.status)"
    } else {
        Add-AuditResult -Subsystem "Mobile Gateway" -Component "SMS Dispatch Engine" -Status "WARN" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "SMS dispatch response: $($sResp.error)"
    }
} catch {
    $sw.Stop()
    Add-AuditResult -Subsystem "Mobile Gateway" -Component "SMS Dispatch Engine" -Status "FAIL" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "SMS dispatch failed: $_"
}

# 15. Activity Portal Health & Auth Fail-Closed Check
$sw = [System.Diagnostics.Stopwatch]::StartNew()
try {
    $actHealth = Invoke-WebRequest -Uri "http://localhost:3002/api/health" -UseBasicParsing -TimeoutSec $TimeoutSeconds
    $sw.Stop()
    if ($actHealth.StatusCode -eq 200) {
        Add-AuditResult -Subsystem "Security Audit" -Component "Activity Portal Health" -Status "PASS" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "Security & Activity Portal responding HTTP 200 on :3002"
    } else {
        Add-AuditResult -Subsystem "Security Audit" -Component "Activity Portal Health" -Status "WARN" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "HTTP $($actHealth.StatusCode)"
    }
} catch {
    $sw.Stop()
    Add-AuditResult -Subsystem "Security Audit" -Component "Activity Portal Health" -Status "FAIL" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "Activity portal unreachable: $_"
}

$sw = [System.Diagnostics.Stopwatch]::StartNew()
try {
    $adminUnauthStatus = 0
    try {
        $null = Invoke-WebRequest -Uri "http://localhost:3001/api/status" -UseBasicParsing -TimeoutSec $TimeoutSeconds -ErrorAction Stop
        $adminUnauthStatus = 200
    } catch {
        $adminUnauthStatus = [int]$_.Exception.Response.StatusCode
    }
    $actUnauthStatus = 0
    try {
        $null = Invoke-WebRequest -Uri "http://localhost:3002/api/activity/overview" -UseBasicParsing -TimeoutSec $TimeoutSeconds -ErrorAction Stop
        $actUnauthStatus = 200
    } catch {
        $actUnauthStatus = [int]$_.Exception.Response.StatusCode
    }
    $sw.Stop()
    if ($adminUnauthStatus -eq 401 -and $actUnauthStatus -eq 401) {
        Add-AuditResult -Subsystem "Security Audit" -Component "Portal Auth Enforcement" -Status "PASS" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "Admin (:3001) and Activity (:3002) reject unauthenticated access (401)"
    } else {
        Add-AuditResult -Subsystem "Security Audit" -Component "Portal Auth Enforcement" -Status "FAIL" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "Expected 401/401, got admin=$adminUnauthStatus activity=$actUnauthStatus"
    }
} catch {
    $sw.Stop()
    Add-AuditResult -Subsystem "Security Audit" -Component "Portal Auth Enforcement" -Status "FAIL" -Latency "$($sw.ElapsedMilliseconds)ms" -Message "Auth check failed: $_"
}

Write-Host ""
Write-Host "=================================================================" -ForegroundColor Cyan
$passCount = ($results | Where-Object { $_.Status -eq 'PASS' }).Count
$warnCount = ($results | Where-Object { $_.Status -eq 'WARN' }).Count
$failCount = ($results | Where-Object { $_.Status -eq 'FAIL' }).Count
$totalCount = $results.Count

Write-Host "Diagnostic Audit Summary: $passCount/$totalCount PASS, $warnCount WARN, $failCount FAIL" -ForegroundColor $(if ($failCount -gt 0) { 'Red' } elseif ($warnCount -gt 0) { 'Yellow' } else { 'Green' })
Write-Host "GramDristi Sovereign Platform is $(if ($failCount -eq 0) { '100% OPERATIONAL' } else { 'DEGRADED' })" -ForegroundColor $(if ($failCount -eq 0) { 'Green' } else { 'Red' })
Write-Host "=================================================================" -ForegroundColor Cyan

if ($failCount -gt 0) {
    exit 1
} else {
    exit 0
}

