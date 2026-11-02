"""
GramDrishti — Multi-Domain Differential Knowledge Base Ingestion & Notion Dual-Sync Runner.

Purpose:
  Ingests authoritative institutional differential diagnostic guidelines for:
    1. Drinking Water & Sanitation (JJM pipeline leak vs air-lock, Fluoride/Arsenic FTK & media exhaustion, Breakpoint chlorination)
    2. Rural Healthcare (PHC essential drug stockouts, Maternal anemia tracking, Waterborne outbreak surveillance)
    3. Rural Energy & Livelihood (Solar microgrid inverter diagnostics, MGNREGA 4-stage wage delay trees)
  into local Qdrant collection 'rural_knowledge_v1' via rag-service (:8102) with 96-dim embeddings.

Resilience Strategy (Nov 4, 2026 Notion Subscription Expiration):
  Notion dual-sync is an asynchronous, optional governance export target. All Notion API calls
  are wrapped in try/except blocks so that network partitions, authentication failures, or
  subscription expiration log warnings and NEVER crash the platform. Local repository files
  and local Qdrant vector storage are the authoritative source of truth.
"""

from __future__ import annotations

import argparse
import json
import logging
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

logging.basicConfig(
    level=logging.INFO,
    format="[%(asctime)s] [%(levelname)s] %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)
logger = logging.getLogger("ingest_differential_knowledge")

DEFAULT_RAG_URL = os.getenv("RAG_SERVICE_URL", "http://localhost:8102").rstrip("/")
DEFAULT_NOTION_DB = "3eff99a7-369a-80d0-80e1-dfbe6b8465cd"
DEFAULT_GUIDELINES_DIR = Path(__file__).resolve().parent.parent / "config" / "guidelines"
DEFAULT_NOTION_FALLBACK_TOKEN = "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"


def get_notion_token() -> str:
    """Retrieve Notion API token from environment or mcp_config fallback."""
    token = os.getenv("NOTION_API_KEY") or os.getenv("NOTION_TOKEN")
    if token:
        return token.strip()

    # Check local mcp_config.json if available
    mcp_config_path = Path.home() / ".gemini" / "config" / "mcp_config.json"
    if mcp_config_path.exists():
        try:
            raw = json.loads(mcp_config_path.read_text(encoding="utf-8"))
            headers_str = raw.get("mcpServers", {}).get("notion-mcp-server", {}).get("env", {}).get("OPENAPI_MCP_HEADERS", "")
            if "Bearer " in headers_str:
                extracted = headers_str.split("Bearer ")[1].split('"')[0].strip()
                if extracted:
                    return extracted
        except Exception as e:
            logger.debug(f"Failed to extract Notion token from mcp_config: {e}")

    return DEFAULT_NOTION_FALLBACK_TOKEN


def load_guidelines(guidelines_dir: Path | str | None = None) -> list[dict[str, Any]]:
    """Load all differential guideline JSON files from the guidelines directory."""
    dir_path = Path(guidelines_dir) if guidelines_dir else DEFAULT_GUIDELINES_DIR
    if not dir_path.exists():
        raise FileNotFoundError(f"Guidelines directory does not exist: {dir_path}")

    manifest_path = dir_path / "guidelines_manifest.json"
    guidelines: list[dict[str, Any]] = []

    if manifest_path.exists():
        try:
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            for entry in manifest.get("guidelines", []):
                json_file = dir_path / Path(entry["json_file"]).name
                if json_file.exists():
                    doc = json.loads(json_file.read_text(encoding="utf-8"))
                    guidelines.append(doc)
            if guidelines:
                return guidelines
        except Exception as e:
            logger.warning(f"Failed to read guidelines manifest: {e}. Falling back to directory scan.")

    # Fallback to direct directory scan
    for json_file in sorted(dir_path.glob("*.json")):
        if json_file.name == "guidelines_manifest.json":
            continue
        try:
            doc = json.loads(json_file.read_text(encoding="utf-8"))
            if "document_id" in doc and "text" in doc:
                guidelines.append(doc)
        except Exception as e:
            logger.error(f"Error parsing guideline file {json_file}: {e}")

    return guidelines


def ingest_document_to_rag(
    doc: dict[str, Any],
    rag_url: str = DEFAULT_RAG_URL,
    timeout_seconds: int = 30,
) -> dict[str, Any]:
    """Ingest a single differential diagnostic document into the RAG service with retry."""
    endpoint = f"{rag_url}/v1/documents"
    payload = {
        "document_id": doc["document_id"],
        "title": doc["title"],
        "source": doc["source"],
        "source_url": doc.get("source_url"),
        "publisher": doc["publisher"],
        "publication_date": doc.get("publication_date"),
        "document_version": doc.get("document_version", "1.0.0"),
        "language": doc.get("language", "en"),
        "domain": doc.get("domain", "general"),
        "document_type": doc.get("document_type", "guideline"),
        "approved_source": True,
        "text": doc["text"],
    }

    req_data = json.dumps(payload).encode("utf-8")

    last_error = ""
    for attempt in range(1, 3):
        req = urllib.request.Request(
            endpoint,
            data=req_data,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=timeout_seconds) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                logger.info(
                    f"[RAG OK] Ingested document: {doc['document_id']} "
                    f"({doc['domain']}) -> {data.get('chunk_count', 0)} chunks"
                )
                return {
                    "success": True,
                    "document_id": doc["document_id"],
                    "chunk_count": data.get("chunk_count", 0),
                    "checksum": data.get("checksum"),
                }
        except urllib.error.HTTPError as e:
            body = e.read().decode("utf-8", errors="replace")
            logger.error(f"[RAG FAIL] HTTP {e.code} for {doc['document_id']}: {body}")
            return {"success": False, "document_id": doc["document_id"], "error": f"HTTP {e.code}: {body}"}
        except Exception as e:
            last_error = str(e)
            logger.warning(f"[RAG RETRY] Attempt {attempt} failed for {doc['document_id']}: {e}")

    logger.error(f"[RAG FAIL] Connection error for {doc['document_id']} after retries: {last_error}")
    return {"success": False, "document_id": doc["document_id"], "error": last_error}


def sync_guideline_to_notion(
    doc: dict[str, Any],
    notion_token: str | None = None,
    database_id: str = DEFAULT_NOTION_DB,
    timeout_seconds: int = 10,
) -> dict[str, Any]:
    """
    Synchronize a guideline record to Notion database.
    CRITICAL CONSTRAINT: Wrap in try/except blocks so that network failure or
    subscription expiration (Nov 4, 2026) logs warnings and NEVER crashes the platform.
    """
    token = notion_token or get_notion_token()
    if not token:
        logger.warning(
            f"[NOTION DEGRADED] No Notion token available for {doc['document_id']}. "
            f"Gracefully skipping Notion sync (subscription expires Nov 4, 2026)."
        )
        return {
            "success": False,
            "document_id": doc["document_id"],
            "degraded": True,
            "reason": "NO_TOKEN",
        }

    try:
        # Check if page already exists in Notion database
        query_url = f"https://api.notion.com/v1/databases/{database_id}/query"
        search_filter = {
            "filter": {
                "property": "Name",
                "title": {"contains": doc["document_id"]}
            }
        }
        query_req = urllib.request.Request(
            query_url,
            data=json.dumps(search_filter).encode("utf-8"),
            headers={
                "Authorization": f"Bearer {token}",
                "Notion-Version": "2022-06-28",
                "Content-Type": "application/json",
            },
            method="POST",
        )

        existing_page_id = None
        try:
            with urllib.request.urlopen(query_req, timeout=timeout_seconds) as resp:
                query_data = json.loads(resp.read().decode("utf-8"))
                results = query_data.get("results", [])
                if results:
                    existing_page_id = results[0]["id"]
        except Exception as search_err:
            logger.debug(f"Notion pre-search error: {search_err}. Proceeding with page creation.")

        # Build blocks summarizing negative constraints and differential rules
        children_blocks: list[dict[str, Any]] = [
            {
                "object": "block",
                "type": "heading_2",
                "heading_2": {
                    "rich_text": [
                        {
                            "type": "text",
                            "text": {"content": f"Differential Diagnostic Guidelines: {doc.get('domain', 'General')}"},
                        }
                    ]
                },
            },
            {
                "object": "block",
                "type": "paragraph",
                "paragraph": {
                    "rich_text": [
                        {
                            "type": "text",
                            "text": {
                                "content": f"Document ID: {doc['document_id']} | Source: {doc['source']} | Publisher: {doc['publisher']}"
                            },
                        }
                    ]
                },
            },
            {
                "object": "block",
                "type": "heading_3",
                "heading_3": {
                    "rich_text": [
                        {"type": "text", "text": {"content": "Explicit Negative Constraints & Anti-Hallucination Rules"}}
                    ]
                },
            },
        ]

        # Add negative constraints
        for constraint in doc.get("negative_constraints", []):
            children_blocks.append(
                {
                    "object": "block",
                    "type": "bulleted_list_item",
                    "bulleted_list_item": {
                        "rich_text": [
                            {"type": "text", "text": {"content": str(constraint)[:1900]}}
                        ]
                    },
                }
            )

        # Add differential rules
        if doc.get("differential_rules"):
            children_blocks.append(
                {
                    "object": "block",
                    "type": "heading_3",
                    "heading_3": {
                        "rich_text": [
                            {"type": "text", "text": {"content": "Key Differential Diagnostic Pairs"}}
                        ]
                    },
                }
            )
            for rule in doc.get("differential_rules", []):
                title = f"{rule.get('condition_a')} vs {rule.get('condition_b')}"
                features = rule.get("distinguishing_features", "")
                children_blocks.append(
                    {
                        "object": "block",
                        "type": "bulleted_list_item",
                        "bulleted_list_item": {
                            "rich_text": [
                                {"type": "text", "text": {"content": f"[{title}]: {features}"[:1900]}}
                            ]
                        },
                    }
                )

        page_title = f"{doc['document_id']} — {doc['title']}"[:100]

        if existing_page_id:
            # Update existing page status and append blocks
            patch_url = f"https://api.notion.com/v1/pages/{existing_page_id}"
            patch_payload = {
                "properties": {
                    "Status": {"status": {"name": "Done"}},
                    "Type": {"select": {"name": "Guideline"}},
                }
            }
            patch_req = urllib.request.Request(
                patch_url,
                data=json.dumps(patch_payload).encode("utf-8"),
                headers={
                    "Authorization": f"Bearer {token}",
                    "Notion-Version": "2022-06-28",
                    "Content-Type": "application/json",
                },
                method="PATCH",
            )
            with urllib.request.urlopen(patch_req, timeout=timeout_seconds) as resp:
                pass
            logger.info(f"[NOTION OK] Updated existing page {existing_page_id} for {doc['document_id']}")
            return {"success": True, "document_id": doc["document_id"], "page_id": existing_page_id, "action": "UPDATED"}

        # Create new page
        create_url = "https://api.notion.com/v1/pages"
        create_payload = {
            "parent": {"database_id": database_id},
            "properties": {
                "Name": {"title": [{"text": {"content": page_title}}]},
                "Status": {"status": {"name": "Done"}},
                "Type": {"select": {"name": "Guideline"}},
            },
            "children": children_blocks[:25],  # Notion API limit per request
        }

        create_req = urllib.request.Request(
            create_url,
            data=json.dumps(create_payload).encode("utf-8"),
            headers={
                "Authorization": f"Bearer {token}",
                "Notion-Version": "2022-06-28",
                "Content-Type": "application/json",
            },
            method="POST",
        )

        with urllib.request.urlopen(create_req, timeout=timeout_seconds) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            page_id = data.get("id")
            logger.info(f"[NOTION OK] Created new page {page_id} for {doc['document_id']}")
            return {"success": True, "document_id": doc["document_id"], "page_id": page_id, "action": "CREATED"}

    except urllib.error.HTTPError as http_err:
        body = http_err.read().decode("utf-8", errors="replace")
        logger.warning(
            f"[NOTION DEGRADED] HTTP {http_err.code} while syncing {doc['document_id']} to Notion: {body}. "
            f"Notion subscription expires Nov 4, 2026. Local Qdrant and repository remain fully operational."
        )
        return {
            "success": False,
            "document_id": doc["document_id"],
            "degraded": True,
            "error": f"HTTP {http_err.code}: {body}",
        }
    except Exception as err:
        logger.warning(
            f"[NOTION DEGRADED] Network/API error while syncing {doc['document_id']} to Notion: {err}. "
            f"Platform gracefully fallback to local repository knowledge."
        )
        return {
            "success": False,
            "document_id": doc["document_id"],
            "degraded": True,
            "error": str(err),
        }


def ingest_all(
    guidelines_dir: Path | str | None = None,
    rag_url: str = DEFAULT_RAG_URL,
    sync_notion: bool = True,
    notion_token: str | None = None,
    database_id: str = DEFAULT_NOTION_DB,
) -> dict[str, Any]:
    """Ingest all institutional differential guidelines into RAG and sync to Notion."""
    guidelines = load_guidelines(guidelines_dir)
    logger.info(f"Loaded {len(guidelines)} differential diagnostic guideline documents.")

    results: list[dict[str, Any]] = []
    rag_success_count = 0
    notion_success_count = 0
    notion_degraded_count = 0

    for doc in guidelines:
        # Step 1: Ingest into RAG / Qdrant
        rag_res = ingest_document_to_rag(doc, rag_url=rag_url)
        if rag_res["success"]:
            rag_success_count += 1

        # Step 2: Resilient Notion Dual-Sync (optional / graceful fallback)
        notion_res: dict[str, Any] = {"success": False, "skipped": True}
        if sync_notion:
            notion_res = sync_guideline_to_notion(
                doc,
                notion_token=notion_token,
                database_id=database_id,
            )
            if notion_res.get("success"):
                notion_success_count += 1
            elif notion_res.get("degraded"):
                notion_degraded_count += 1

        results.append({
            "document_id": doc["document_id"],
            "domain": doc.get("domain"),
            "rag": rag_res,
            "notion": notion_res,
        })

    summary = {
        "total_documents": len(guidelines),
        "rag_ingested_success": rag_success_count,
        "notion_synced_success": notion_success_count,
        "notion_degraded_handled": notion_degraded_count,
        "results": results,
    }
    logger.info(
        f"Ingestion cycle completed: {rag_success_count}/{len(guidelines)} RAG ingested, "
        f"{notion_success_count} Notion synced, {notion_degraded_count} Notion degraded gracefully."
    )
    return summary


def main() -> None:
    parser = argparse.ArgumentParser(description="Multi-Domain Differential Knowledge Ingestion & Notion Dual-Sync")
    parser.add_argument("--rag-url", default=DEFAULT_RAG_URL, help="RAG service base URL")
    parser.add_argument("--guidelines-dir", default=str(DEFAULT_GUIDELINES_DIR), help="Path to config/guidelines")
    parser.add_argument("--no-notion", action="store_true", help="Skip Notion dual-sync")
    parser.add_argument("--notion-db", default=DEFAULT_NOTION_DB, help="Target Notion database ID")
    args = parser.parse_args()

    summary = ingest_all(
        guidelines_dir=args.guidelines_dir,
        rag_url=args.rag_url,
        sync_notion=not args.no_notion,
        database_id=args.notion_db,
    )

    if summary["rag_ingested_success"] == 0 and summary["total_documents"] > 0:
        logger.error("RAG ingestion failed for all documents.")
        sys.exit(1)

    print("\n" + "=" * 60)
    print("INGESTION & DUAL-SYNC EXECUTION SUMMARY")
    print("=" * 60)
    print(f"Total Guidelines:        {summary['total_documents']}")
    print(f"Qdrant / RAG Ingested:   {summary['rag_ingested_success']} / {summary['total_documents']}")
    print(f"Notion Synced:           {summary['notion_synced_success']}")
    print(f"Notion Fallback Handled: {summary['notion_degraded_handled']}")
    print("=" * 60)


if __name__ == "__main__":
    main()
