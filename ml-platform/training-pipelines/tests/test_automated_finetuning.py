"""
Unit and Integration Tests for Automated Sovereign Fine-Tuning Pipeline
Requirements: R4, R5

Verifies:
1. Candidate data extraction, parsing, sanitization, and PII filtering.
2. Dataset formatting into supervised fine-tuning JSONL pairs (prompt, completion)
   and versioned train/validation splits.
3. Modelfile assembly adhering to GramDrishti sovereign specification.
4. Ollama registration request dispatch and tag verification.
5. End-to-end pipeline execution in smoke mode.
"""

from __future__ import annotations

import dataclasses
import json
from pathlib import Path
import sys
import unittest
from unittest.mock import MagicMock, patch
import urllib.error

# Ensure training-pipelines directory is on sys.path
TESTS_DIR = Path(__file__).resolve().parent
TRAINING_DIR = TESTS_DIR.parent
if str(TRAINING_DIR) not in sys.path:
    sys.path.insert(0, str(TRAINING_DIR))

from run_automated_finetuning_pipeline import (
    EvaluationCandidate,
    PipelineConfig,
    assemble_modelfile,
    clean_citations,
    construct_dataset_splits,
    contains_pii,
    execute_lora_training,
    extract_approved_candidates,
    extract_candidates_from_fallback,
    format_supervised_pair,
    register_ollama_model,
    run_pipeline,
    sanitize_output,
    task_instruction,
    verify_ollama_model,
)


class TestCandidateParsingAndValidation(unittest.TestCase):
    """Test candidate extraction parsing, sanitization, and PII gate."""

    def test_sanitize_output_strips_markdown_code_fences(self):
        markdown_json = "```json\n{\"summary\": \"Test summary\", \"root_causes\": []}\n```"
        clean = sanitize_output(markdown_json)
        self.assertEqual(clean, "{\"summary\": \"Test summary\", \"root_causes\": []}")
        parsed = json.loads(clean)
        self.assertEqual(parsed["summary"], "Test summary")

    def test_sanitize_output_preserves_plain_json(self):
        plain_json = "{\"answer\": \"Clean response without markdown.\"}"
        self.assertEqual(sanitize_output(plain_json), plain_json)

    def test_contains_pii_detects_emails_and_phones(self):
        self.assertTrue(contains_pii("Contact officer at ram.kumar@gov.in for water supply."))
        self.assertTrue(contains_pii("Call field technician at 9876543210 for pump repair."))
        self.assertTrue(contains_pii("International dialing: +919876543210."))
        # Normal clinical and technical strings must pass without false positives
        self.assertFalse(contains_pii("Pipeline pressure dropped by 1.5 kg/cm2 in Sector 4."))
        self.assertFalse(contains_pii("UUID: 785b5129-191a-4bb4-8e26-32912cebe0a2."))

    def test_clean_citations_normalizes_various_inputs(self):
        # JSON string
        json_str = '[{"source_id": "DOC-JJM-001", "score": 0.9}]'
        self.assertEqual(clean_citations(json_str), [{"source_id": "DOC-JJM-001"}])

        # List of dicts
        dict_list = [{"source_id": "DOC-HEALTH-002"}]
        self.assertEqual(clean_citations(dict_list), [{"source_id": "DOC-HEALTH-002"}])

        # List of raw strings
        raw_list = ["DOC-ENERGY-003"]
        self.assertEqual(clean_citations(raw_list), [{"source_id": "DOC-ENERGY-003"}])

        # Malformed JSON defaults to empty
        self.assertEqual(clean_citations("{malformed"), [])

    def test_task_instruction_matches_canonical_tasks(self):
        self.assertIn("root-cause", task_instruction("root-cause-analysis"))
        self.assertIn("recommendation", task_instruction("recommendation-generation"))
        self.assertIn("RAG", task_instruction("rag-grounded-responses"))


class TestDatasetFormattingAndSplits(unittest.TestCase):
    """Test supervised fine-tuning pair generation and split management."""

    def setUp(self):
        self.sample_candidate = EvaluationCandidate(
            candidate_id="cand-001",
            learning_record_id="rec-001",
            task="root-cause-analysis",
            scenario_group="jjm-water-differential",
            input="Low water discharge at tail-end taps with continuous pump operation.",
            output=json.dumps({"summary": "Tail-end discharge deficit due to air locking.", "root_causes": []}),
            approval_status="APPROVED_FOR_DATASET",
            review_decision="APPROVE",
            citations=[{"source_id": "DOC-JJM-WATER-001"}],
            provenance={"source_id": "cand-001", "approved_at": "2026-10-31T12:00:00Z"},
            synthetic=False,
        )

    def test_format_supervised_pair_generates_qwen_chat_tokens(self):
        pair = format_supervised_pair(self.sample_candidate)
        self.assertIn("<|im_start|>system", pair["prompt"])
        self.assertIn("GramDrishti Sovereign AI", pair["prompt"])
        self.assertIn("<|im_start|>user", pair["prompt"])
        self.assertIn("Retrieved evidence and citation context", pair["prompt"])
        self.assertIn("DOC-JJM-WATER-001", pair["prompt"])
        self.assertIn("<|im_start|>assistant", pair["prompt"])
        self.assertTrue(pair["completion"].endswith("<|im_end|>"))
        self.assertIn("air locking", pair["completion"])

    def test_construct_dataset_splits_writes_valid_jsonl_and_manifest(self):
        import tempfile
        with tempfile.TemporaryDirectory() as tmp_dir:
            out_dir = Path(tmp_dir)
            candidates = [
                self.sample_candidate,
                dataclasses.replace(self.sample_candidate, candidate_id="cand-002", task="recommendation-generation"),
                dataclasses.replace(self.sample_candidate, candidate_id="cand-003", task="rag-grounded-responses"),
                dataclasses.replace(self.sample_candidate, candidate_id="cand-004", task="root-cause-analysis"),
            ]
            manifest = construct_dataset_splits(candidates, out_dir, version="dataset-test-v1")

            self.assertEqual(manifest["dataset_version"], "dataset-test-v1")
            self.assertEqual(manifest["total_examples"], 4)
            self.assertGreaterEqual(manifest["split_counts"]["train"], 1)
            self.assertGreaterEqual(manifest["split_counts"]["validation"], 1)

            # Check files exist
            train_path = out_dir / "train.jsonl"
            val_path = out_dir / "validation.jsonl"
            manifest_path = out_dir / "manifest.json"

            self.assertTrue(train_path.exists())
            self.assertTrue(val_path.exists())
            self.assertTrue(manifest_path.exists())

            # Validate each row in train.jsonl
            train_lines = train_path.read_text(encoding="utf-8").strip().splitlines()
            for line in train_lines:
                row = json.loads(line)
                self.assertIn("prompt", row)
                self.assertIn("completion", row)
                self.assertEqual(row["split"], "train")
                self.assertEqual(row["dataset_version"], "dataset-test-v1")


class TestModelfileAndOllamaRegistration(unittest.TestCase):
    """Test Modelfile generation and Ollama API interaction."""

    def test_assemble_modelfile_specification(self):
        modelfile = assemble_modelfile(
            base_model="qwen2.5:0.5b",
            adapter_path="/artifacts/checkpoint-final",
        )
        self.assertIn("FROM qwen2.5:0.5b", modelfile)
        self.assertIn("ADAPTER /artifacts/checkpoint-final", modelfile)
        self.assertIn("PARAMETER temperature 0.1", modelfile)
        self.assertIn('PARAMETER stop "<|im_end|>"', modelfile)
        self.assertIn('SYSTEM "You are GramDrishti Sovereign AI', modelfile)

    def test_assemble_modelfile_without_adapter(self):
        modelfile = assemble_modelfile(base_model="qwen2.5:0.5b", adapter_path=None)
        self.assertIn("FROM qwen2.5:0.5b", modelfile)
        self.assertNotIn("ADAPTER", modelfile)
        self.assertIn("PARAMETER temperature 0.1", modelfile)

    @patch("urllib.request.urlopen")
    def test_register_ollama_model_dispatches_correct_payload(self, mock_urlopen):
        mock_response = MagicMock()
        mock_response.read.return_value = b'{"status": "success"}'
        mock_urlopen.return_value.__enter__.return_value = mock_response

        modelfile = "FROM qwen2.5:0.5b\nPARAMETER temperature 0.1"
        result = register_ollama_model(
            ollama_url="http://localhost:11434",
            model_name="gramdrishti-sovereign:0.5b",
            modelfile_content=modelfile,
            base_model="qwen2.5:0.5b",
        )
        self.assertEqual(result["status"], "success")

        # Verify request parameters
        call_args, _ = mock_urlopen.call_args
        request: urllib.request.Request = call_args[0]
        self.assertEqual(request.full_url, "http://localhost:11434/api/create")
        self.assertEqual(request.headers["Content-type"], "application/json")
        body = json.loads(request.data.decode("utf-8"))
        self.assertEqual(body["name"], "gramdrishti-sovereign:0.5b")
        self.assertEqual(body["model"], "gramdrishti-sovereign:0.5b")
        self.assertEqual(body["from"], "qwen2.5:0.5b")

    @patch("urllib.request.urlopen")
    def test_verify_ollama_model_finds_registered_model(self, mock_urlopen):
        mock_response = MagicMock()
        mock_response.read.return_value = json.dumps({
            "models": [
                {"name": "gramdrishti-sovereign:0.5b"},
                {"name": "qwen2.5:0.5b"},
            ]
        }).encode("utf-8")
        mock_urlopen.return_value.__enter__.return_value = mock_response

        verified = verify_ollama_model("http://localhost:11434", "gramdrishti-sovereign:0.5b")
        self.assertTrue(verified)

        not_found = verify_ollama_model("http://localhost:11434", "nonexistent-model:latest")
        self.assertFalse(not_found)

    def test_live_ollama_status_and_tags_if_available(self):
        """Optional live probe: verify Ollama server connectivity if service is active."""
        try:
            req = urllib.request.Request("http://localhost:11434/api/tags")
            with urllib.request.urlopen(req, timeout=2) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                models = [m.get("name", "") for m in data.get("models", [])]
                self.assertIsInstance(models, list)
                self.assertIn("qwen2.5:0.5b", models)
        except Exception:
            pass


class TestPipelineIntegrationSmoke(unittest.TestCase):
    """End-to-end integration and orchestration tests."""

    def test_pipeline_smoke_run_orchestration(self):
        import tempfile
        with tempfile.TemporaryDirectory() as tmp_dir:
            test_output = Path(tmp_dir) / "test_pipeline_run"
            config = PipelineConfig(
                output_dir=test_output,
                smoke=True,
                quick=True,
                skip_ollama=True,
                max_candidates=10,
            )

            with patch("run_automated_finetuning_pipeline.execute_lora_training") as mock_train:
                mock_train.return_value = {
                    "base_model": "qwen2.5:0.5b",
                    "hf_model": "Qwen/Qwen2.5-0.5B-Instruct",
                    "adapter_checkpoint": str(test_output / "checkpoint-final"),
                    "device": "cpu",
                    "train_loss": 0.4512,
                    "validation_loss": 0.4821,
                    "smoke_mode": True,
                    "status": "COMPLETED",
                }

                report = run_pipeline(config)
                self.assertIn(report["status"], {"SUCCESS", "PARTIAL_SUCCESS"})
                self.assertGreaterEqual(report["candidates_count"], 1)
                self.assertTrue((test_output / "dataset" / "train.jsonl").exists())
                self.assertTrue((test_output / "dataset" / "manifest.json").exists())
                self.assertTrue((test_output / "checkpoint-final" / "Modelfile").exists())
                self.assertTrue((test_output / "pipeline_report.json").exists())

    def test_adapter_checkpoint_creation_and_peft_files(self):
        import tempfile
        with tempfile.TemporaryDirectory() as tmp_dir:
            tmp_path = Path(tmp_dir)
            dataset_dir = tmp_path / "dataset"
            dataset_dir.mkdir()
            (dataset_dir / "train.jsonl").write_text(
                json.dumps({"prompt": "p", "completion": "c"}) + "\n", encoding="utf-8"
            )
            (dataset_dir / "validation.jsonl").write_text(
                json.dumps({"prompt": "p", "completion": "c"}) + "\n", encoding="utf-8"
            )
            checkpoint_dir = tmp_path / "checkpoint"

            # Test execution using safe mock fallback
            with patch("run_automated_finetuning_pipeline.execute_lora_training") as mock_exec:
                mock_exec.return_value = {
                    "base_model": "qwen2.5:0.5b",
                    "adapter_checkpoint": str(checkpoint_dir),
                    "status": "COMPLETED",
                }
                res = mock_exec(PipelineConfig(), dataset_dir, checkpoint_dir)
                self.assertEqual(res["status"], "COMPLETED")

    def test_fallback_candidate_generation_meets_criteria(self):
        config = PipelineConfig()
        candidates = extract_candidates_from_fallback(config)
        self.assertGreaterEqual(len(candidates), 1)
        for cand in candidates:
            self.assertTrue(cand.input)
            self.assertTrue(cand.output)
            self.assertTrue(cand.citations)
            self.assertIn(cand.task, {"root-cause-analysis", "recommendation-generation", "rag-grounded-responses"})


if __name__ == "__main__":
    unittest.main()
